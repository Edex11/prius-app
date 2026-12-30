import CoreBluetooth
import Foundation

/// The Bluetooth LE link to the OBD adapter, one at a time. It only carries text; what is asked is decided in link.js, which only reads.
final class Adapter: NSObject, CBCentralManagerDelegate, CBPeripheralDelegate {
    var tell: (String, Any?) -> Void = { _, _ in }
    var power: (Bool) -> Void = { _ in }

    /// service, listen, write: the usual OBD adapters
    private static let channels: [(String, String, String)] = [
        ("18F0", "2AF0", "2AF1"),
        ("E7810A71-73AE-499D-8C15-FAA9AEF0C3F2", "BEF8D6C9-9C21-4C9E-B632-BD58C1009F9F", "BEF8D6C9-9C21-4C9E-B632-BD58C1009F9F"),
        ("FFF0", "FFF1", "FFF2"),
        ("FFE0", "FFE1", "FFE1"),
    ]
    private static let services = channels.map { CBUUID(string: $0.0) }

    private var central: CBCentralManager?
    private var whenOn: (() -> Void)?
    private var seen: [UUID: CBPeripheral] = [:]
    private var told = Set<UUID>()
    private var scanEnd: DispatchWorkItem?
    private var late: DispatchWorkItem?

    private var link: CBPeripheral?
    private var tx: CBCharacteristic?
    private var rx: CBCharacteristic?
    private var up = false
    private var tries = 0
    private var left = 0
    private var queue: [Data] = []
    private var sending = false

    // MARK: Bluetooth itself
    private func start(_ run: @escaping () -> Void) {
        if central == nil { central = CBCentralManager(delegate: self, queue: .main, options: [CBCentralManagerOptionShowPowerAlertKey: true]) }
        if central?.state == .poweredOn { run() } else { whenOn = run; if let c = central, c.state != .unknown, c.state != .resetting { centralManagerDidUpdateState(c) } }
    }
    func centralManagerDidUpdateState(_ c: CBCentralManager) {
        power(c.state == .poweredOn || c.state == .unknown || c.state == .resetting)
        switch c.state {
        case .poweredOn: let r = whenOn; whenOn = nil; r?()
        case .unauthorized: whenOn = nil; drop(why: "Prius Flow is not allowed to use Bluetooth. Turn it on in Settings, Privacy & Security, Bluetooth.")
        case .poweredOff: whenOn = nil; drop(why: "Bluetooth is off. Turn it on, then connect.")
        case .unsupported: whenOn = nil; drop(why: "This device has no Bluetooth LE.")
        default: break
        }
    }

    // MARK: the adapter list
    func look(_ on: Bool) {
        scanEnd?.cancel()
        guard on else { central?.stopScan(); if link == nil { whenOn = nil }; return }
        start { [weak self] in
            guard let self = self, let c = self.central else { return }
            self.told.removeAll()
            // an adapter this iPhone already holds does not show itself in a search
            for p in c.retrieveConnectedPeripherals(withServices: Adapter.services) { self.found(p, p.name) }
            c.scanForPeripherals(withServices: nil, options: nil)
            let end = DispatchWorkItem { [weak self] in self?.central?.stopScan(); self?.tell("scanned", nil) }
            self.scanEnd = end
            DispatchQueue.main.asyncAfter(deadline: .now() + 12, execute: end)
        }
    }
    private func found(_ p: CBPeripheral, _ name: String?) {
        seen[p.identifier] = p
        guard let n = name, !n.isEmpty, told.insert(p.identifier).inserted else { return }
        tell("found", ["id": "le:" + p.identifier.uuidString, "name": n, "paired": false] as [String: Any])
    }
    func centralManager(_ c: CBCentralManager, didDiscover p: CBPeripheral, advertisementData ad: [String: Any], rssi: NSNumber) {
        found(p, ad[CBAdvertisementDataLocalNameKey] as? String ?? p.name)
    }

    // MARK: connecting
    func open(_ id: String) {
        close()
        tries = 0
        guard id.hasPrefix("le:"), let u = UUID(uuidString: String(id.dropFirst(3))) else { tell("fail", "Tap Change adapter and pick IOS-Vlink."); return }
        start { [weak self] in
            guard let self = self, let c = self.central else { return }
            guard let p = self.seen[u] ?? c.retrievePeripherals(withIdentifiers: [u]).first else { self.tell("fail", "The adapter was not found. Tap Change adapter and pick IOS-Vlink."); return }
            self.seen[u] = p
            self.link = p
            p.delegate = self
            self.attempt()
        }
    }
    private func attempt() {
        guard let p = link else { return }
        tries += 1
        late?.cancel()
        let l = DispatchWorkItem { [weak self] in self?.again("The adapter is not answering. Turn the car to READY and close other OBD apps.") }
        late = l
        DispatchQueue.main.asyncAfter(deadline: .now() + 14, execute: l)
        if p.state == .connected { p.discoverServices(nil) } else { central?.connect(p, options: nil) }
    }
    private func again(_ why: String) {
        guard let p = link, !up else { return }
        late?.cancel()
        if tries >= 2 { drop(why: why); return }
        central?.cancelPeripheralConnection(p)
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self] in if self?.link === p, self?.up == false { self?.attempt() } }
    }
    /// lets go of the adapter and says why, if the page was waiting for it
    private func drop(why: String) {
        let was = link != nil, live = up
        close()
        if live { tell("closed", nil) } else if was || central?.state != .poweredOn { tell("fail", why) }
    }
    func close() {
        late?.cancel()
        whenOn = nil
        let p = link
        link = nil; tx = nil; rx = nil; up = false; sending = false
        queue.removeAll()
        if let p = p, central?.state == .poweredOn { central?.cancelPeripheralConnection(p) }
    }

    func centralManager(_ c: CBCentralManager, didConnect p: CBPeripheral) {
        guard p === link else { c.cancelPeripheralConnection(p); return }
        p.discoverServices(nil)
    }
    func centralManager(_ c: CBCentralManager, didFailToConnect p: CBPeripheral, error: Error?) { if p === link { again("The adapter refused the connection. Close other OBD apps, then try again.") } }
    func centralManager(_ c: CBCentralManager, didDisconnectPeripheral p: CBPeripheral, error: Error?) {
        guard p === link, up else { return }           // while still opening, the timer or the next attempt decides
        close()
        tell("closed", nil)
    }

    // MARK: finding the text channel
    func peripheral(_ p: CBPeripheral, didDiscoverServices error: Error?) {
        guard p === link, !up else { return }
        let s = p.services ?? []
        left = s.count
        if s.isEmpty { again("The adapter connected but did not open."); return }
        s.forEach { p.discoverCharacteristics(nil, for: $0) }
    }
    func peripheral(_ p: CBPeripheral, didDiscoverCharacteristicsFor s: CBService, error: Error?) {
        guard p === link, !up else { return }
        left -= 1
        if left > 0 { return }
        let all = p.services ?? []
        for ch in Adapter.channels {
            guard let c = all.first(where: { $0.uuid == CBUUID(string: ch.0) })?.characteristics,
                  let r = c.first(where: { $0.uuid == CBUUID(string: ch.1) }), let w = c.first(where: { $0.uuid == CBUUID(string: ch.2) }) else { continue }
            rx = r
            tx = w
            p.setNotifyValue(true, for: r)
            return
        }
        drop(why: "That device is not an OBD adapter this app knows. Pick the one named IOS-Vlink.")
    }
    func peripheral(_ p: CBPeripheral, didUpdateNotificationStateFor c: CBCharacteristic, error: Error?) {
        guard p === link, c === rx, !up else { return }
        if error != nil || !c.isNotifying { again("The adapter's data channel did not open. Try again."); return }
        late?.cancel()
        up = true
        tell("open", nil)
    }

    // MARK: text in and out
    func peripheral(_ p: CBPeripheral, didUpdateValueFor c: CBCharacteristic, error: Error?) {
        guard p === link, c === rx, up, let d = c.value, let s = String(data: d, encoding: .isoLatin1) else { return }
        tell("data", s)
    }
    func write(_ s: String) {
        guard up, let d = s.data(using: .isoLatin1) else { return }
        var i = 0
        while i < d.count { let e = min(i + 20, d.count); queue.append(d.subdata(in: i..<e)); i = e }
        next()
    }
    private func next() {
        guard up, !sending, let p = link, let t = tx else { return }
        if t.properties.contains(.writeWithoutResponse) {
            while !queue.isEmpty, p.canSendWriteWithoutResponse { p.writeValue(queue.removeFirst(), for: t, type: .withoutResponse) }
        } else if !queue.isEmpty {
            sending = true
            p.writeValue(queue.removeFirst(), for: t, type: .withResponse)
        }
    }
    func peripheralIsReady(toSendWriteWithoutResponse p: CBPeripheral) { if p === link { next() } }
    func peripheral(_ p: CBPeripheral, didWriteValueFor c: CBCharacteristic, error: Error?) { if p === link { sending = false; next() } }
}
