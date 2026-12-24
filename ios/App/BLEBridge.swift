import Foundation
import CoreBluetooth
import UIKit
import WebKit

typealias Reply = (Any?, String?) -> Void

/// The page's Bluetooth (navigator.bluetooth) backed by CoreBluetooth.
/// The adapter's text channel is shared: the page talks to it while the app is open, and the
/// background reader (OBDPoller) takes turns with it while the app is in the background.
final class BLEBridge: NSObject, CBCentralManagerDelegate, CBPeripheralDelegate {
    static let shared = BLEBridge()

    weak var web: WKWebView?
    let poller = OBDPoller()

    private var central: CBCentralManager!
    private var waitOn: [() -> Void] = []

    // devices seen while scanning
    private var seen: [UUID: CBPeripheral] = [:]
    private var seenName: [UUID: String] = [:]
    private var seenRSSI: [UUID: Int] = [:]

    // calls waiting for an answer from the adapter
    private var connectReply: [UUID: Reply] = [:]
    private var discoverLeft: [UUID: Int] = [:]
    private var notifyReply: [String: Reply] = [:]
    private var writeReply: [String: [Reply]] = [:]
    private var readReply: [String: [Reply]] = [:]

    // adapter list
    private var picker: AdapterPicker?
    private var pickerReply: Reply?

    // the OBD text channel the page opened
    private(set) var link: CBPeripheral?
    private var rxChar: CBCharacteristic?
    private var txChar: CBCharacteristic?

    // who is talking to the adapter right now
    private enum Owner { case idle, page, native }
    private var owner: Owner = .idle
    private var queued: [(Data, Bool, Reply)] = []
    private var nativeBuf = ""
    private var nativeIsDone: ((String) -> Bool)?
    private var nativeDone: ((String?) -> Void)?
    private var nativeTimer: Timer?
    private(set) var lastPageWrite = Date.distantPast

    private let knownKey = "hybrid.knownAdapters"

    // MARK: auto-connect when you get in the car
    // The adapter used last (and its data channel) is remembered. iOS is asked to connect to it
    // whenever it shows up, even with the app closed in the background, so the link comes back
    // by itself when the car is turned on or after a dropout.
    private let autoKey = "hybrid.autoAdapter"          // [id, svc, rx, tx]
    static let autoOnKey = "hybrid.autoConnect"          // the user's setting (default on)
    private var autoConnecting = Set<UUID>()
    private var autoNotify: UUID?
    private var watchCb: (() -> Void)?
    var autoEnabled: Bool { UserDefaults.standard.object(forKey: BLEBridge.autoOnKey) as? Bool ?? true }

    /// Car off: the app lets go of the adapter so it can sleep (it uses battery while kept busy), and only
    /// checks back after a pause that grows: 1, 2.5, 6, then every 10 minutes. 0 = car on / app open.
    private var restDelay: TimeInterval = 0       // -1: resting, but connect the moment the adapter shows up
    private var restSince: Date?                  // when the car was turned off

    /// the car is off: let the adapter sleep
    func restAdapter() {
        // app open on screen: check every 20 s (you're there); in the background: 1, 2.5, 6, then every 10 minutes
        if restSince == nil { restSince = Date() }
        let mins = Date().timeIntervalSince(restSince!) / 60
        if UIApplication.shared.applicationState == .active {
            restDelay = 20                                         // you're looking at the app
        } else if mins < 30 {
            // the Vgate stays awake about 30 min after the car is off: check now and then (a quick restart is caught)
            restDelay = restDelay <= 0 || restDelay == 20 ? 60 : min(600, max(150, restDelay * 2.5))
        } else {
            // by now it sleeps (about 2.7 mA) and wakes by itself when the car starts: just wait for it to appear,
            // without poking it awake. If it was still awake, look again in 30 min.
            restDelay = restDelay < 0 ? 1800 : -1
        }
        stopWatch()
        if let p = link, p.state != .disconnected { central.cancelPeripheralConnection(p) }   // → disconnected → armAuto with the pause
        else { armAuto() }
    }

    /// the car is on, or the app was opened: connect as soon as the adapter is around
    func wakeAdapter() {
        guard restDelay != 0 else { return }
        restDelay = 0
        restSince = nil
        if let a = UserDefaults.standard.array(forKey: autoKey) as? [String], let id = UUID(uuidString: a.first ?? ""),
           let p = central.retrievePeripherals(withIdentifiers: [id]).first, p.state == .connecting, link == nil {
            central.cancelPeripheralConnection(p)       // drop the delayed attempt, start a direct one
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { [weak self] in self?.armAuto() }
        }
    }

    override init() {
        super.init()
        central = CBCentralManager(delegate: self, queue: .main, options: [
            CBCentralManagerOptionShowPowerAlertKey: true,
            CBCentralManagerOptionRestoreIdentifierKey: "hybrid.central",   // iOS may relaunch the app to finish a connection
        ])
        poller.bridge = self
        let nc = NotificationCenter.default
        nc.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in
            self?.poller.setBackground(true)
        }
        // battery saver follows the charger and Low Power Mode
        UIDevice.current.isBatteryMonitoringEnabled = true
        for n in [UIDevice.batteryStateDidChangeNotification, Notification.Name.NSProcessInfoPowerStateDidChange] {
            nc.addObserver(forName: n, object: nil, queue: .main) { [weak self] _ in self?.pushPower() }
        }
        nc.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in
            self?.pushPower()
            self?.wakeAdapter()
            FBAuth.flush()
            self?.poller.setBackground(false)
        }
    }

    /// tell the page and the background reader whether the iPhone is charging / in Low Power Mode
    func pushPower() {
        let st = UIDevice.current.batteryState
        let charging = st == .charging || st == .full
        let low = ProcessInfo.processInfo.isLowPowerModeEnabled
        js("window.__nbPower&&__nbPower({charging:\(charging),low:\(low)})")
        poller.powerChanged()
    }

    // MARK: messages from the page
    func handle(op: String, args: [String: Any], reply: @escaping Reply) {
        switch op {
        case "available":
            reply(central.state != .unsupported, nil)
        case "request":
            whenOn(reply) { self.showPicker(reply) }
        case "known":
            reply(knownList(), nil)
        case "connect":
            whenOn(reply) { self.connect(args, reply) }
        case "disconnect":
            disconnect(args)
            reply(true, nil)
        case "notify":
            setNotify(args, reply)
        case "write":
            write(args, reply)
        case "read":
            read(args, reply)
        case "forget":
            forget(args)
            reply(true, nil)
        case "live":
            poller.fromPage(args)
            reply(true, nil)
        default:
            reply(nil, "NotSupportedError: \(op)")
        }
    }

    func js(_ code: String) {
        guard let w = web else { return }
        w.evaluateJavaScript(code, completionHandler: nil)
    }

    // MARK: Bluetooth on/off
    private func whenOn(_ reply: @escaping Reply, _ run: @escaping () -> Void) {
        switch central.state {
        case .poweredOn:
            run()
        case .unknown, .resetting:
            waitOn.append(run)
            DispatchQueue.main.asyncAfter(deadline: .now() + 6) { [weak self] in
                guard let self = self, !self.waitOn.isEmpty, self.central.state != .poweredOn else { return }
                self.waitOn.removeAll()
                reply(nil, "NetworkError: Bluetooth is not ready yet. Try again in a moment.")
            }
        case .unauthorized:
            reply(nil, "SecurityError: Bluetooth permission is off for Hybrid System. Turn it on in Settings → Privacy & Security → Bluetooth.")
        case .poweredOff:
            reply(nil, "NetworkError: Bluetooth is turned off. Turn it on in Control Center, then try again.")
        default:
            reply(nil, "NotSupportedError: This device has no Bluetooth LE.")
        }
    }

    func centralManagerDidUpdateState(_ central: CBCentralManager) {
        if central.state == .poweredOn {
            let w = waitOn
            waitOn.removeAll()
            w.forEach { $0() }
            armAuto()
        }
    }

    func centralManager(_ central: CBCentralManager, willRestoreState dict: [String: Any]) {
        for p in (dict[CBCentralManagerRestoredStatePeripheralsKey] as? [CBPeripheral]) ?? [] {
            p.delegate = self
            seen[p.identifier] = p
            if p.state == .connected, link == nil { autoConnecting.insert(p.identifier); p.discoverServices(nil) }
        }
    }

    private func saveAuto(id: UUID? = nil, svc: String? = nil, rx: String? = nil, tx: String? = nil) {
        var a = (UserDefaults.standard.array(forKey: autoKey) as? [String]) ?? ["", "", "", ""]
        if a.count < 4 { a = ["", "", "", ""] }
        if let id = id, a[0] != id.uuidString { a = [id.uuidString, "", "", ""] }
        if let v = svc { a[1] = v }
        if let v = rx { a[2] = v }
        if let v = tx { a[3] = v }
        UserDefaults.standard.set(a, forKey: autoKey)
    }

    /// ask iOS to connect to the remembered adapter as soon as it is around (no time limit)
    func armAuto() {
        guard autoEnabled, !userStopped, central.state == .poweredOn,
              let a = UserDefaults.standard.array(forKey: autoKey) as? [String], a.count == 4,
              let id = UUID(uuidString: a[0]), !a[2].isEmpty, !a[3].isEmpty,
              let p = central.retrievePeripherals(withIdentifiers: [id]).first else { return }
        seen[id] = p
        p.delegate = self
        guard p.state == .disconnected else { return }
        // after the car is turned off, wait before trying again so the adapter can rest (iOS waits, even with the app closed)
        central.connect(p, options: restDelay > 0 ? [CBConnectPeripheralOptionStartDelayKey: NSNumber(value: restDelay)] : nil)
    }

    /// the remembered adapter connected by itself: open its data channel
    private func startAuto(_ p: CBPeripheral) {
        autoConnecting.remove(p.identifier)
        guard let a = UserDefaults.standard.array(forKey: autoKey) as? [String], a.count == 4, a[0] == p.identifier.uuidString else { return }
        let svc = (p.services ?? []).first { BLEBridge.full($0.uuid) == a[1] } ?? (p.services ?? []).first { s in (s.characteristics ?? []).contains { BLEBridge.full($0.uuid) == a[2] } }
        guard let sv = svc, let rx = sv.characteristics?.first(where: { BLEBridge.full($0.uuid) == a[2] }),
              let tx = (p.services ?? []).flatMap({ $0.characteristics ?? [] }).first(where: { BLEBridge.full($0.uuid) == a[3] }) else { return }
        link = p
        rxChar = rx
        txChar = tx
        owner = .idle
        if rx.isNotifying { poller.autoStart(name: p.name ?? "OBD adapter") }
        else { autoNotify = p.identifier; p.setNotifyValue(true, for: rx) }
    }

    /// the app came to the front while the background reader holds the link: hand it to the page
    func handOverToPage() {
        stopWatch()
        guard let p = link, p.state == .connected else { return }
        let id = p.identifier.uuidString
        js("window.__nbResume&&__nbResume('\(id)')")
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) { [weak self] in self?.js("window.__nbResume&&__nbResume('\(id)')") }
    }

    /// parked with the link up: listen for the car waking up (CAN traffic) without asking anything
    func nativeWatch(_ cb: @escaping () -> Void) {
        guard canNative, let p = link, let tx = txChar, owner != .native else { return }
        owner = .native
        nativeBuf = ""
        nativeIsDone = nil
        nativeDone = nil
        nativeTimer?.invalidate()
        nativeTimer = nil
        watchCb = cb
        rawWrite(p, tx, Data("ATMA\r".utf8), false, nil)
    }

    func stopWatch() {
        guard watchCb != nil else { return }
        watchCb = nil
        if let p = link, let tx = txChar { rawWrite(p, tx, Data("\r".utf8), false, nil) }
        owner = .idle
    }

    // MARK: adapter list
    private func showPicker(_ reply: @escaping Reply) {
        if pickerReply != nil { reply(nil, "InvalidStateError: The adapter list is already open."); return }
        pickerReply = reply
        let p = AdapterPicker()
        p.onPick = { [weak self] id in self?.finishPick(id) }
        picker = p
        // adapters already connected to this phone don't advertise: list them too
        let services = [CBUUID(string: "18F0"), CBUUID(string: "FFF0"), CBUUID(string: "FFE0"), CBUUID(string: "E7810A71-73AE-499D-8C15-FAA9AEF0C3F2")]
        for per in central.retrieveConnectedPeripherals(withServices: services) {
            seen[per.identifier] = per
            if let n = per.name { seenName[per.identifier] = n }
            seenRSSI[per.identifier] = -40
        }
        central.scanForPeripherals(withServices: nil, options: [CBCentralManagerScanOptionAllowDuplicatesKey: true])
        let nav = UINavigationController(rootViewController: p)
        nav.presentationController?.delegate = p
        topController()?.present(nav, animated: true)
        p.update(list())
    }

    private func list() -> [AdapterPicker.Item] {
        seenName.compactMap { (id, name) -> AdapterPicker.Item? in
            AdapterPicker.Item(id: id, name: name, rssi: seenRSSI[id] ?? -100, known: isKnown(id))
        }
        .sorted { a, b in a.known != b.known ? a.known : a.rssi > b.rssi }
    }

    private func finishPick(_ id: UUID?) {
        central.stopScan()
        let r = pickerReply
        pickerReply = nil
        picker = nil
        guard let id = id, let per = seen[id] else { r?(NSNull(), nil); return }
        let name = seenName[id] ?? per.name ?? "OBD adapter"
        remember(id, name: name)
        r?(["id": id.uuidString, "name": name], nil)
    }

    func centralManager(_ central: CBCentralManager, didDiscover peripheral: CBPeripheral,
                        advertisementData: [String: Any], rssi RSSI: NSNumber) {
        let id = peripheral.identifier
        seen[id] = peripheral
        let name = (advertisementData[CBAdvertisementDataLocalNameKey] as? String) ?? peripheral.name
        if let n = name, !n.isEmpty { seenName[id] = n }
        let r = RSSI.intValue
        if r < 0 && r > -127 { seenRSSI[id] = r }
        picker?.update(list())
    }

    private func topController() -> UIViewController? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        var vc = scenes.flatMap { $0.windows }.first { $0.isKeyWindow }?.rootViewController
            ?? scenes.first?.windows.first?.rootViewController
        while let p = vc?.presentedViewController { vc = p }
        return vc
    }

    // MARK: remembered adapters
    private func knownRaw() -> [[String: String]] {
        (UserDefaults.standard.array(forKey: knownKey) as? [[String: String]]) ?? []
    }
    private func isKnown(_ id: UUID) -> Bool { knownRaw().contains { $0["id"] == id.uuidString } }
    private func remember(_ id: UUID, name: String) {
        var a = knownRaw().filter { $0["id"] != id.uuidString }
        a.insert(["id": id.uuidString, "name": name], at: 0)
        UserDefaults.standard.set(Array(a.prefix(8)), forKey: knownKey)
    }
    private func knownList() -> [[String: String]] { knownRaw() }
    private func forget(_ a: [String: Any]) {
        guard let s = a["dev"] as? String else { return }
        UserDefaults.standard.set(knownRaw().filter { $0["id"] != s }, forKey: knownKey)
    }

    // MARK: connect / disconnect
    private func peripheral(for idString: String) -> CBPeripheral? {
        guard let id = UUID(uuidString: idString) else { return nil }
        if let p = seen[id] { return p }
        if let p = central.retrievePeripherals(withIdentifiers: [id]).first { seen[id] = p; return p }
        return nil
    }

    private func connect(_ a: [String: Any], _ reply: @escaping Reply) {
        userStopped = false
        stopWatch()
        guard let s = a["dev"] as? String, let per = peripheral(for: s) else {
            reply(nil, "NotFoundError: That adapter is not nearby. Turn the car on and try again.")
            return
        }
        per.delegate = self
        if per.state == .connected, let svcs = per.services, !svcs.isEmpty, svcs.allSatisfy({ $0.characteristics != nil }) {
            reply(describe(per), nil)
            return
        }
        if let old = connectReply[per.identifier] { old(nil, "NetworkError: Connection attempt replaced") }
        connectReply[per.identifier] = reply
        if per.state == .connected { per.discoverServices(nil) } else { central.connect(per, options: nil) }
    }

    /// set when the person taps Disconnect: no auto-connect until they connect again
    private var userStopped = false

    private func disconnect(_ a: [String: Any]) {
        guard let s = a["dev"] as? String, let per = peripheral(for: s) else { return }
        if (a["quiet"] as? Bool) != true { userStopped = true }
        if let r = connectReply.removeValue(forKey: per.identifier) { r(nil, "AbortError: Connection cancelled") }
        central.cancelPeripheralConnection(per)
    }

    /// The background reader ends the link when the car is turned off, so the adapter can sleep.
    func dropLink() {
        if let p = link { central.cancelPeripheralConnection(p) }
    }

    func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
        peripheral.delegate = self
        if connectReply[peripheral.identifier] == nil { autoConnecting.insert(peripheral.identifier) }
        peripheral.discoverServices(nil)
    }

    func centralManager(_ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?) {
        if let r = connectReply.removeValue(forKey: peripheral.identifier) {
            r(nil, "NetworkError: " + (error?.localizedDescription ?? "Could not connect to the adapter."))
        }
        autoConnecting.remove(peripheral.identifier)
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak self] in self?.armAuto() }
    }

    func centralManager(_ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: Error?) {
        let id = peripheral.identifier
        if let r = connectReply.removeValue(forKey: id) { r(nil, "NetworkError: The adapter disconnected.") }
        let prefix = id.uuidString + "|"
        for k in notifyReply.keys where k.hasPrefix(prefix) { notifyReply.removeValue(forKey: k)?(nil, "NetworkError: The adapter disconnected.") }
        for k in writeReply.keys where k.hasPrefix(prefix) { writeReply.removeValue(forKey: k)?.forEach { $0(nil, "NetworkError: The adapter disconnected.") } }
        for k in readReply.keys where k.hasPrefix(prefix) { readReply.removeValue(forKey: k)?.forEach { $0(nil, "NetworkError: The adapter disconnected.") } }
        if link?.identifier == id {
            link = nil
            rxChar = nil
            txChar = nil
            let q = queued
            queued.removeAll()
            q.forEach { $0.2(nil, "NetworkError: The adapter disconnected.") }
            watchCb = nil
            if owner == .native { finishNative(nil) }
            owner = .idle
            poller.linkLost()
        }
        autoConnecting.remove(id)
        js("window.__nb&&__nb.gone('\(id.uuidString)')")
        armAuto()       // come back by itself when the adapter is around again
    }

    // MARK: services
    func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
        let svcs = peripheral.services ?? []
        if svcs.isEmpty { finishDiscover(peripheral); return }
        discoverLeft[peripheral.identifier] = svcs.count
        svcs.forEach { peripheral.discoverCharacteristics(nil, for: $0) }
    }

    func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?) {
        let left = (discoverLeft[peripheral.identifier] ?? 1) - 1
        discoverLeft[peripheral.identifier] = left
        if left <= 0 { finishDiscover(peripheral) }
    }

    private func finishDiscover(_ p: CBPeripheral) {
        discoverLeft[p.identifier] = nil
        if let r = connectReply.removeValue(forKey: p.identifier) { r(describe(p), nil); return }
        if autoConnecting.contains(p.identifier) { startAuto(p) }
    }

    private func describe(_ p: CBPeripheral) -> [String: Any] {
        let svcs: [[String: Any]] = (p.services ?? []).map { s in
            let chars: [[String: Any]] = (s.characteristics ?? []).map { c in
                ["uuid": BLEBridge.full(c.uuid),
                 "read": c.properties.contains(.read),
                 "write": c.properties.contains(.write),
                 "wwr": c.properties.contains(.writeWithoutResponse),
                 "notify": c.properties.contains(.notify),
                 "indicate": c.properties.contains(.indicate)]
            }
            return ["uuid": BLEBridge.full(s.uuid), "chars": chars]
        }
        return ["services": svcs]
    }

    static func full(_ u: CBUUID) -> String {
        let s = u.uuidString.lowercased()
        if s.count == 4 { return "0000\(s)-0000-1000-8000-00805f9b34fb" }
        if s.count == 8 { return "\(s)-0000-1000-8000-00805f9b34fb" }
        return s
    }

    private func key(_ p: CBPeripheral, _ c: CBCharacteristic) -> String {
        p.identifier.uuidString + "|" + BLEBridge.full(c.uuid)
    }

    private func char(_ a: [String: Any]) -> (CBPeripheral, CBCharacteristic)? {
        guard let d = a["dev"] as? String, let svc = a["svc"] as? String, let chr = a["chr"] as? String,
              let per = peripheral(for: d) else { return nil }
        let s = (per.services ?? []).first { BLEBridge.full($0.uuid) == svc }
        guard let c = (s?.characteristics ?? []).first(where: { BLEBridge.full($0.uuid) == chr }) else { return nil }
        return (per, c)
    }

    // MARK: notifications
    private func setNotify(_ a: [String: Any], _ reply: @escaping Reply) {
        guard let (per, c) = char(a) else { reply(nil, "NotFoundError: That data channel was not found."); return }
        let on = (a["on"] as? Bool) ?? true
        if on {
            link = per
            rxChar = c
            saveAuto(id: per.identifier, svc: BLEBridge.full(c.service?.uuid ?? c.uuid), rx: BLEBridge.full(c.uuid))
        }
        if c.isNotifying == on { reply(true, nil); return }
        notifyReply[key(per, c)] = reply
        per.setNotifyValue(on, for: c)
    }

    func peripheral(_ peripheral: CBPeripheral, didUpdateNotificationStateFor characteristic: CBCharacteristic, error: Error?) {
        if let r = notifyReply.removeValue(forKey: key(peripheral, characteristic)) {
            if let e = error { r(nil, "NetworkError: " + e.localizedDescription) } else { r(true, nil) }
            return
        }
        if autoNotify == peripheral.identifier, characteristic === rxChar, error == nil, characteristic.isNotifying {
            autoNotify = nil
            poller.autoStart(name: peripheral.name ?? "OBD adapter")
        }
    }

    // MARK: reading
    private func read(_ a: [String: Any], _ reply: @escaping Reply) {
        guard let (per, c) = char(a) else { reply(nil, "NotFoundError: That data channel was not found."); return }
        readReply[key(per, c), default: []].append(reply)
        per.readValue(for: c)
    }

    func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: Error?) {
        let k = key(peripheral, characteristic)
        if var rs = readReply[k], !rs.isEmpty {
            let r = rs.removeFirst()
            readReply[k] = rs.isEmpty ? nil : rs
            if let e = error { r(nil, "NetworkError: " + e.localizedDescription) } else { r((characteristic.value ?? Data()).base64EncodedString(), nil) }
            return
        }
        guard let data = characteristic.value, !data.isEmpty else { return }
        let text = String(decoding: data, as: UTF8.self)
        let isRx = characteristic === rxChar

        if let cb = watchCb, owner == .native && isRx {
            nativeBuf += text
            let up = nativeBuf.uppercased()
            let frame = up.components(separatedBy: CharacterSet(charactersIn: "\r\n>")).contains { l in
                let h = l.replacingOccurrences(of: " ", with: "")
                return h.count >= 8 && h.allSatisfy { $0.isHexDigit }
            }
            if frame || up.contains("BUFFER FULL") {
                stopWatch()
                nativeBuf = ""
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { cb() }
            } else if nativeBuf.count > 400 {
                nativeBuf = String(nativeBuf.suffix(200))
            }
            return
        }
        if owner == .native && isRx {
            nativeBuf += text
            if nativeBuf.contains(">") {
                if nativeIsDone?(nativeBuf) ?? true {
                    finishNative(nativeBuf)
                } else if let last = nativeBuf.range(of: ">", options: .backwards) {
                    nativeBuf = String(nativeBuf[last.upperBound...])   // stray prompt (e.g. a monitor that stopped): keep waiting
                }
            }
            return
        }
        if owner == .page && isRx && text.contains(">") { owner = .idle }
        let svc = characteristic.service.map { BLEBridge.full($0.uuid) } ?? ""
        js("window.__nb&&__nb.data('\(peripheral.identifier.uuidString)','\(svc)','\(BLEBridge.full(characteristic.uuid))','\(data.base64EncodedString())')")
    }

    // MARK: writing (shared with the background reader)
    private func write(_ a: [String: Any], _ reply: @escaping Reply) {
        guard let (per, c) = char(a), let b64 = a["data"] as? String, let data = Data(base64Encoded: b64) else {
            reply(nil, "NotFoundError: That data channel was not found.")
            return
        }
        let resp = (a["resp"] as? Bool) ?? true
        stopWatch()
        if txChar !== c { saveAuto(id: per.identifier, tx: BLEBridge.full(c.uuid)) }
        txChar = c
        if link == nil { link = per }
        poller.pageAlive()
        if owner == .native {
            queued.append((data, resp, reply))
            return
        }
        owner = .page
        lastPageWrite = Date()
        poller.headerKnown = nil
        rawWrite(per, c, data, resp, reply)
    }

    private func rawWrite(_ p: CBPeripheral, _ c: CBCharacteristic, _ data: Data, _ resp: Bool, _ reply: Reply?) {
        let canNoResp = c.properties.contains(.writeWithoutResponse)
        let canResp = c.properties.contains(.write)
        let type: CBCharacteristicWriteType = ((resp && canResp) || !canNoResp) ? .withResponse : .withoutResponse
        p.writeValue(data, for: c, type: type)
        if type == .withResponse {
            writeReply[key(p, c), default: []].append(reply ?? { _, _ in })
        } else {
            reply?(true, nil)
        }
    }

    func peripheral(_ peripheral: CBPeripheral, didWriteValueFor characteristic: CBCharacteristic, error: Error?) {
        let k = key(peripheral, characteristic)
        guard var rs = writeReply[k], !rs.isEmpty else { return }
        let r = rs.removeFirst()
        writeReply[k] = rs.isEmpty ? nil : rs
        if let e = error { r(nil, "NetworkError: " + e.localizedDescription) } else { r(true, nil) }
    }

    // MARK: background reader access
    var canNative: Bool {
        guard let p = link, let rx = rxChar, txChar != nil else { return false }
        return p.state == .connected && rx.isNotifying
    }

    /// Send one command for the background reader; `done` gets the adapter's answer (nil on timeout).
    func nativeSend(_ cmd: String, timeout: TimeInterval = 2.5, isDone: @escaping (String) -> Bool, done: @escaping (String?) -> Void) {
        guard canNative, let p = link, let tx = txChar else { done(nil); return }
        if owner == .native { done(nil); return }
        if owner == .page && Date().timeIntervalSince(lastPageWrite) < 2.5 {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [weak self] in
                self?.nativeSend(cmd, timeout: timeout, isDone: isDone, done: done)
            }
            return
        }
        owner = .native
        nativeBuf = ""
        nativeIsDone = isDone
        nativeDone = done
        nativeTimer?.invalidate()
        nativeTimer = Timer.scheduledTimer(withTimeInterval: timeout, repeats: false) { [weak self] _ in
            self?.finishNative(nil)
        }
        let bytes = Array((cmd + "\r").utf8)
        var i = 0
        while i < bytes.count {
            let chunk = Data(bytes[i..<min(i + 20, bytes.count)])
            rawWrite(p, tx, chunk, false, nil)
            i += 20
        }
    }

    private func finishNative(_ result: String?) {
        nativeTimer?.invalidate()
        nativeTimer = nil
        let cb = nativeDone
        nativeDone = nil
        nativeIsDone = nil
        owner = .idle
        // the page wrote while we were busy: send its bytes now
        let q = queued
        queued.removeAll()
        if !q.isEmpty, let p = link, let tx = txChar {
            owner = .page
            lastPageWrite = Date()
            poller.headerKnown = nil
            for (d, resp, rep) in q { rawWrite(p, tx, d, resp, rep) }
        }
        cb?(result)
    }
}

// MARK: - adapter list screen
final class AdapterPicker: UITableViewController, UIAdaptivePresentationControllerDelegate {
    struct Item { let id: UUID; let name: String; let rssi: Int; let known: Bool }

    var onPick: ((UUID?) -> Void)?
    private var items: [Item] = []
    private var done = false
    private var lastReload = Date.distantPast
    private var pendingReload = false

    override func viewDidLoad() {
        super.viewDidLoad()
        title = "Choose your OBD adapter"
        navigationItem.leftBarButtonItem = UIBarButtonItem(barButtonSystemItem: .cancel, target: self, action: #selector(cancel))
        tableView.register(UITableViewCell.self, forCellReuseIdentifier: "c")
        let spinner = UIActivityIndicatorView(style: .medium)
        spinner.startAnimating()
        navigationItem.rightBarButtonItem = UIBarButtonItem(customView: spinner)
    }

    func update(_ list: [Item]) {
        items = list
        let now = Date()
        if now.timeIntervalSince(lastReload) > 0.6 {
            lastReload = now
            tableView.reloadData()
        } else if !pendingReload {
            pendingReload = true
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { [weak self] in
                guard let self = self else { return }
                self.pendingReload = false
                self.lastReload = Date()
                self.tableView.reloadData()
            }
        }
    }

    override func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int { items.count }

    override func tableView(_ tableView: UITableView, titleForFooterInSection section: Int) -> String? {
        "Turn the car on (READY). Your iCar Pro shows as IOS-Vlink."
    }

    override func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
        let cell = tableView.dequeueReusableCell(withIdentifier: "c", for: indexPath)
        let it = items[indexPath.row]
        var cfg = cell.defaultContentConfiguration()
        cfg.text = it.name
        let bars = it.rssi > -60 ? "Strong signal" : it.rssi > -75 ? "Good signal" : it.rssi > -90 ? "Weak signal" : "Far away"
        cfg.secondaryText = (it.known ? "Used before · " : "") + bars
        let obd = it.name.range(of: "vlink|obd|elm|icar|vgate|veepeak|obdlink", options: [.regularExpression, .caseInsensitive]) != nil
        cfg.image = UIImage(systemName: obd ? "car.fill" : "dot.radiowaves.left.and.right")
        cell.contentConfiguration = cfg
        return cell
    }

    override func tableView(_ tableView: UITableView, didSelectRowAt indexPath: IndexPath) {
        let id = items[indexPath.row].id
        finish(id)
    }

    @objc private func cancel() { finish(nil) }

    func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
        if !done { done = true; onPick?(nil) }
    }

    private func finish(_ id: UUID?) {
        if done { return }
        done = true
        dismiss(animated: true)
        onPick?(id)
    }
}
