import Foundation
import UIKit
import WidgetKit

/// Keeps reading the car while the app is in the background (phone locked or another app open):
/// the core values only, published to the head unit through the same sync the web app uses.
/// When the app comes back, the page takes over again.
final class OBDPoller {
    weak var bridge: BLEBridge?

    /// adapter header the background reader last set (nil = unknown, the page may have changed it)
    var headerKnown: String?

    private var background = false
    private var looping = false
    private var cycle = 0
    private var bgTask: UIBackgroundTaskIdentifier = .invalid
    private var lastGood = Date()
    private var lastPublish = Date.distantPast
    private var lastPageSeen = Date.distantPast
    private var lastWidget = Date.distantPast

    /// ask iOS to refresh the home screen / CarPlay widget (iOS limits how often it really does)
    private func refreshWidget(force: Bool = false) {
        let gap: TimeInterval = background ? 300 : 60
        if !force && Date().timeIntervalSince(lastWidget) < gap { return }
        lastWidget = Date()
        DispatchQueue.main.asyncAfter(deadline: .now() + 3) { WidgetCenter.shared.reloadAllTimelines() }
    }

    // settings + last values sent by the page
    private var pageOn = false
    private var adapterName = "OBD adapter"
    private var pageValues: [String: Any] = [:]
    private var rangeKm: Double?
    private var syncBase: String?
    private var pageCarAt: Date?         // when the car last answered the page
    private var syncDev = ""
    private var syncName = "iPhone"
    private var syncLive = true
    private var us = false
    private var invertI = false
    // tire pressures read in the background (the page can't while the phone is locked)
    private var tpmsAuto = true
    private var tpmsExt: String?
    private var tpmsTires: [Double]?
    private var tpmsAt: Date?
    private var lastTpmsTry = Date.distantPast
    private var tpmsFails = 0
    private var tiresShown: [Any]?       // what the app's tire card shows (car sensors or typed-in readings)
    private var trip: TripInfo?          // the page's trip, carried on by the background reader
    private var tripId: String?          // same id as the page's trip log entry (or a new one for a drive the app did alone)
    private var tripStart: Date?
    private var tripSoc0: Double?
    private var lastTripSave = Date.distantPast
    private var lastTripStep: Date?
    private var curH = "7E2", curC = "2198", socH = "7E2", socC = "015B"

    // fresh values read in the background
    private var fresh: [String: Double] = [:]

    // MARK: auto session (the adapter connected by itself, app not open)
    private let savedKey = "hybrid.pageSettings"
    private var lastSave = Date.distantPast
    private var autoSession = false

    // MARK: battery saver — when the iPhone isn't charging (or is in Low Power Mode): screen may sleep,
    // slower reading in the background. "auto" / "on" / "off" from the page's settings.
    private var saverMode = "auto"
    var saverOn: Bool {
        if saverMode == "on" { return true }
        if saverMode == "off" { return false }
        let st = UIDevice.current.batteryState
        return !(st == .charging || st == .full) || ProcessInfo.processInfo.isLowPowerModeEnabled
    }
    /// the charger was plugged in / out, or Low Power Mode changed
    func powerChanged() {
        if pageOn { UIApplication.shared.isIdleTimerDisabled = !saverOn }
    }
    private var restoring = false         // loading the saved settings (old login keys must not replace newer ones)
    private var parkedEarly = false       // the parked spot was saved as soon as the car went quiet

    /// keep the page's settings so the background reader can run without the page
    private func saveSettings(_ a: [String: Any]) {
        guard Date().timeIntervalSince(lastSave) > 30 else { return }
        lastSave = Date()
        var d = a
        d.removeValue(forKey: "trip")
        if let data = try? JSONSerialization.data(withJSONObject: d) { UserDefaults.standard.set(data, forKey: savedKey) }
    }

    /// called by the bridge when the remembered adapter's data channel is open
    func autoStart(name: String) {
        autoSession = true
        background = UIApplication.shared.applicationState != .active
        if let data = UserDefaults.standard.data(forKey: savedKey),
           var d = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] {
            d["on"] = true
            d["name"] = name
            let wasBg = background
            background = true          // the page isn't the one reading the car here
            restoring = true
            fromPage(d)
            restoring = false
            background = wasBg
            lastPageSeen = .distantPast
        } else {
            adapterName = name
        }
        trip = TripInfo(dist: 0, t: 0, moveT: 0, evT: 0, fuel: 0)
        tripId = nil
        lastTripStep = nil
        headerKnown = nil
        initAdapter { self.checkCar() }
    }

    /// ELM327 setup (the page does the same when it connects)
    private func initAdapter(_ done: @escaping () -> Void) {
        var cmds: [(String, TimeInterval)] = [("ATZ", 3), ("ATE0", 1.5), ("ATL0", 1.5), ("ATS0", 1.5), ("ATH0", 1.5), ("ATAT1", 1.5), ("ATSP6", 1.5)]
        func next() {
            guard !cmds.isEmpty else { done(); return }
            let (c, t) = cmds.removeFirst()
            bridge?.nativeSend(c, timeout: t, isDone: { _ in true }) { _ in next() }
        }
        next()
    }

    /// READY on? (the DC-DC converter lifts the 12 V battery to ~13.5 V) — then read, else wait for the car
    private func checkCar() {
        bridge?.nativeSend("ATRV", isDone: { $0.range(of: #"\d+(\.\d+)?\s*V"#, options: .regularExpression) != nil || $0.contains("?") }) { raw in
            var v: Double?
            if let raw = raw, let r = raw.range(of: #"\d+(\.\d+)?"#, options: .regularExpression) { v = Double(raw[r]) }
            if let v = v, v >= 12.9 {
                self.fresh["v12"] = v
                self.carOn()
            } else {
                self.waitForCar()
            }
        }
    }

    private func carOn() {
        pageOn = true
        lastGood = Date()
        bridge?.wakeAdapter()
        FBAuth.flush()
        ParkSpot.shared.drive(base: syncBase, heardAt: Date())
        if UIApplication.shared.applicationState == .active {
            autoSession = false
            bridge?.handOverToPage()           // app is open: the page takes it from here
            return
        }
        background = true
        if tripId == nil { newTrip() }         // a drive the app reads by itself: it gets its own trip log entry
        if bgTask == .invalid { bgTask = UIApplication.shared.beginBackgroundTask(withName: "obd") { [weak self] in self?.endTask() } }
        startLoop()
    }

    /// parked with the link up: wake up when the car does
    private func waitForCar() {
        looping = false
        endTask()
        // ask the adapter to go to sleep now (ATLP = low power; it wakes when the car starts or the app talks to it),
        // then let go of it; the app checks back now and then and when it's opened.
        // Adapters that don't know ATLP just answer "?" — nothing else happens.
        bridge?.nativeSend("ATLP", timeout: 1.5, isDone: { $0.contains("OK") || $0.contains("?") || $0.contains(">") }) { [weak self] _ in
            self?.bridge?.restAdapter()
        }
    }

    // MARK: from the page
    func fromPage(_ a: [String: Any]) {
        lastPageSeen = Date()
        let on = (a["on"] as? Bool) ?? false
        if let ac = a["autoConn"] as? Bool { UserDefaults.standard.set(ac, forKey: BLEBridge.autoOnKey) }
        if !on {
            if pageOn {
                refreshWidget(force: true)
                ParkSpot.shared.park(carLastHeard: pageCarAt ?? lastGood, base: syncBase, tripId: tripId)
            }
            pageOn = false
            UIApplication.shared.isIdleTimerDisabled = false
            return
        }
        saveSettings(a)
        if !pageOn { refreshWidget(force: true) } else { refreshWidget() }
        pageOn = true
        if let m = a["saver"] as? String { saverMode = m }
        UIApplication.shared.isIdleTimerDisabled = !saverOn     // battery saver: let the screen turn off
        if let n = a["name"] as? String { adapterName = n }
        if let s = a["s"] as? [String: Any] { pageValues = s }
        if let r = a["rng"] as? Double { rangeKm = r } else if let r = a["rng"] as? Int { rangeKm = Double(r) }
        if let sy = a["sync"] as? [String: Any] {
            // the account's own folder (…/u/<account id>); nothing when logged out
            let b = (sy["base"] as? String) ?? ""
            syncBase = b.contains("/u/") ? b : nil
            if !restoring {
                if let rt = sy["rt"] as? String, !rt.isEmpty, let key = sy["key"] as? String, b.contains("/u/") {
                    let exp = (sy["exp"] as? NSNumber)?.doubleValue ?? 0
                    let cur = FBAuth.keys
                    if cur == nil || cur!.base != b || cur!.rt != rt || exp > cur!.exp {
                        FBAuth.save(FBAuth.Keys(base: b, key: key, rt: rt, it: (sy["it"] as? String) ?? "", exp: exp, email: nil))
                        if cur == nil || cur!.base != b { DispatchQueue.main.asyncAfter(deadline: .now() + 2) { WidgetCenter.shared.reloadAllTimelines() } }
                    }
                } else if b.isEmpty, FBAuth.keys != nil {
                    FBAuth.signOut()                                  // logged out in the app
                    WidgetCenter.shared.reloadAllTimelines()
                }
            }
            syncDev = (sy["dev"] as? String) ?? syncDev
            syncName = (sy["name"] as? String) ?? syncName
            syncLive = (sy["live"] as? Bool) ?? true
        }
        if let la = (a["lastAt"] as? NSNumber)?.doubleValue, la > 0 { pageCarAt = Date(timeIntervalSince1970: la / 1000) }
        if let v = (pageValues["speed"] as? NSNumber)?.doubleValue { ParkSpot.shared.carSpeed(v) }
        if !background {                                                 // the page is reading the car
            ParkSpot.shared.drive(base: syncBase, heardAt: pageCarAt ?? Date())
            // the car stopped answering: save where it's parked now, not after the 30 s disconnect wait
            if let pc = pageCarAt, Date().timeIntervalSince(pc) >= 4 {
                ParkSpot.shared.park(carLastHeard: pc, base: syncBase, tripId: tripId)
            }
        }
        us = (a["us"] as? Bool) ?? false
        invertI = (a["invertI"] as? Bool) ?? false
        tiresShown = a["tn"] as? [Any]
        tpmsAuto = (a["tpmsSrc"] as? String) != "manual"
        if let e = a["tpmsExt"] as? String, !e.isEmpty { tpmsExt = e }
        if pageValues["tires"] is [Any] { tpmsTires = nil }      // the page has its own fresh reading
        if let t = a["trip"] as? [String: Any] {
            let n: (String) -> Double = { k in (t[k] as? NSNumber)?.doubleValue ?? 0 }
            trip = TripInfo(dist: n("dist"), t: n("t"), moveT: n("moveT"), evT: n("evT"), fuel: n("fuel"))
            if let id = t["id"] as? String, !id.isEmpty {
                tripId = id
                if let st = (t["start"] as? NSNumber)?.doubleValue { tripStart = Date(timeIntervalSince1970: st / 1000) }
                tripSoc0 = (t["soc0"] as? NSNumber)?.doubleValue
            }
        }
        lastTripStep = nil
        if let p = a["pids"] as? [String: Any] {
            if let c = p["cur"] as? [String: String] { curH = c["h"] ?? curH; curC = c["c"] ?? curC }
            if let c = p["soc"] as? [String: String] { socH = c["h"] ?? socH; socC = c["c"] ?? socC }
        }
        fresh.removeAll()
        lastGood = Date()
    }

    func pageAlive() { lastPageSeen = Date() }

    func linkLost() {
        looping = false
        autoSession = false
        endTask()
    }

    // MARK: app in the background / back in front
    func setBackground(_ bg: Bool) {
        background = bg
        if !bg && autoSession {
            // the background reader was running by itself: give the link to the page
            looping = false
            autoSession = false
            endTask()
            bridge?.handOverToPage()
            return
        }
        if bg {
            guard pageOn, bridge?.canNative == true else { return }
            bgTask = UIApplication.shared.beginBackgroundTask(withName: "obd") { [weak self] in self?.endTask() }
            lastGood = Date()
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) { [weak self] in self?.startLoop() }
        } else {
            endTask()
            // hand the newest values to the page so it doesn't think the car went quiet
            if !bgValues().isEmpty, let json = try? JSONSerialization.data(withJSONObject: bgValues()),
               let s = String(data: json, encoding: .utf8) {
                bridge?.js("window.__nbHdr&&__nbHdr();window.__nbBg&&__nbBg(\(s))")
            } else {
                bridge?.js("window.__nbHdr&&__nbHdr()")
            }
        }
    }

    private func endTask() {
        if bgTask != .invalid {
            UIApplication.shared.endBackgroundTask(bgTask)
            bgTask = .invalid
        }
    }

    private func startLoop() {
        guard background, pageOn, !looping, bridge?.canNative == true else { return }
        looping = true
        runCycle()
    }

    // MARK: one round of readings
    private struct Step { let h: String; let cmd: String; let key: String; let decode: ([UInt8]) -> Double? }

    private func steps() -> [Step] {
        let inv = invertI
        var a: [Step] = [
            Step(h: "7E0", cmd: "010D", key: "speed") { b in b.count >= 1 ? Double(b[0]) : nil },
            Step(h: "7E0", cmd: "010C", key: "rpm") { b in b.count >= 2 ? (Double(b[0]) * 256 + Double(b[1])) / 4 : nil },
            Step(h: "7E0", cmd: "0110", key: "maf") { b in b.count >= 2 ? (Double(b[0]) * 256 + Double(b[1])) / 100 : nil },
            Step(h: curH, cmd: curC, key: "current") { b in
                guard b.count >= 2 else { return nil }
                let v = (Double(b[0]) * 256 + Double(b[1])) / 100 - 327.68
                return inv ? -v : v
            },
        ]
        if cycle % 4 == 0 { a.append(Step(h: socH, cmd: socC, key: "soc") { b in b.count >= 1 ? Double(b[0]) * 20 / 51 : nil }) }
        if cycle % 8 == 2 { a.append(Step(h: "7E0", cmd: "0105", key: "coolant") { b in b.count >= 1 ? Double(b[0]) - 40 : nil }) }
        return a
    }

    private func runCycle() {
        guard looping, background, pageOn, bridge?.canNative == true else { looping = false; return }
        var list = steps()
        let withVolt = cycle % 8 == 6
        func next() {
            guard looping else { return }
            if list.isEmpty {
                let finish = { self.maybeTPMS { self.endOfCycle() } }
                if withVolt {
                    readVoltage(finish)
                } else {
                    finish()
                }
                return
            }
            let st = list.removeFirst()
            setHeader(st.h) { ok in
                guard ok else { next(); return }
                self.bridge?.nativeSend(st.cmd, isDone: { buf in OBDPoller.done(buf, st.cmd) }) { raw in
                    if let raw = raw, let b = OBDPoller.parse(raw, st.cmd), let v = st.decode(b), v.isFinite {
                        self.fresh[st.key] = v
                        self.lastGood = Date()
                    }
                    next()
                }
            }
        }
        next()
    }

    private func setHeader(_ h: String, _ done: @escaping (Bool) -> Void) {
        if headerKnown == h { done(true); return }
        bridge?.nativeSend("ATSH" + h, isDone: { $0.contains("OK") || $0.contains("?") }) { raw in
            let ok = raw?.contains("OK") ?? false
            self.headerKnown = ok ? h : nil
            self.bridge?.js("window.__nbHdr&&__nbHdr()")     // the page's own header memory is now out of date
            done(ok)
        }
    }

    // MARK: tire pressure (same as the web app's readTPMS: TPMS ECU at 750 + extended address, mode 21 PID 05)
    private func maybeTPMS(_ done: @escaping () -> Void) {
        let wait: TimeInterval = tpmsFails >= 2 ? 300 : tpmsTires == nil && tpmsFails == 0 ? 0 : 15
        guard tpmsAuto, Date().timeIntervalSince(lastTpmsTry) >= wait else { done(); return }
        lastTpmsTry = Date()
        var exts = tpmsExt.map { [$0] } ?? ["2A", "A7"]
        func tryNext() {
            guard looping, !exts.isEmpty else {
                tpmsFails += 1
                if tpmsFails >= 2 { tpmsExt = nil }
                done()
                return
            }
            let ext = exts.removeFirst()
            readTPMS(ext) { k in
                if let k = k {
                    self.tpmsTires = k
                    self.tpmsAt = Date()
                    self.tpmsExt = ext
                    self.tpmsFails = 0
                    done()
                } else {
                    tryNext()
                }
            }
        }
        tryNext()
    }

    private func readTPMS(_ ext: String, _ done: @escaping ([Double]?) -> Void) {
        let at: (String) -> Bool = { $0.contains("OK") || $0.contains("?") }
        guard let br = bridge else { done(nil); return }
        headerKnown = nil
        br.js("window.__nbHdr&&__nbHdr()")       // the page's header memory is out of date after this
        br.nativeSend("ATCRA758", isDone: at) { _ in
            br.nativeSend("ATCEA" + ext, isDone: at) { _ in
                br.nativeSend("ATSH750", isDone: at) { _ in
                    br.nativeSend("2105", timeout: 3, isDone: { OBDPoller.done($0, "2105") }) { raw in
                        var k: [Double]?
                        if let raw = raw, let b = OBDPoller.parse(raw, "2105"), b.count >= 8 {
                            let v = [b[1], b[3], b[5], b[7]].map { Double($0) * 1.373 }
                            if v.allSatisfy({ $0 > 40 && $0 < 450 }) { k = v }
                        }
                        br.nativeSend("ATCEA", isDone: at) { _ in
                            br.nativeSend("ATAR", isDone: at) { _ in done(k) }
                        }
                    }
                }
            }
        }
    }

    private func readVoltage(_ done: @escaping () -> Void) {
        bridge?.nativeSend("ATRV", isDone: { $0.range(of: #"\d+(\.\d+)?\s*V"#, options: .regularExpression) != nil || $0.contains("?") }) { raw in
            if let raw = raw, let r = raw.range(of: #"\d+(\.\d+)?"#, options: .regularExpression), let v = Double(raw[r]) {
                self.fresh["v12"] = v
            }
            done()
        }
    }

    private func endOfCycle() {
        cycle += 1
        // car turned off: nothing answers for 30 s -> end the session so the adapter can sleep
        if Date().timeIntervalSince(lastGood) > 30 {
            looping = false
            let tj = tripJSON()
            saveTrip()
            publishOff()
            ParkSpot.shared.park(carLastHeard: lastGood, base: syncBase, tripId: tripId)
            parkedEarly = false
            tripId = nil                       // the next drive starts a new trip
            pageOn = false
            refreshWidget(force: true)
            bridge?.js("window.__nbOff&&__nbOff(\(tj))")
            // keep the link and listen: when the car is turned on again the reading starts by itself
            autoSession = true
            waitForCar()
            return
        }
        // the car went quiet: save the parked spot now (the reading itself stops after 30 s)
        let quiet = Date().timeIntervalSince(lastGood)
        if quiet >= 4, !parkedEarly {
            parkedEarly = true
            saveTrip()
            ParkSpot.shared.park(carLastHeard: lastGood, base: syncBase, tripId: tripId)
        } else if quiet < 4, parkedEarly {
            parkedEarly = false                // it was only a pause: the car answered again
            ParkSpot.shared.drive(base: syncBase, heardAt: lastGood)
        }
        publish()
        if Date().timeIntervalSince(lastTripSave) > 60 { saveTrip() }
        refreshWidget()
        // the page is awake (WebKit still running it): keep its values fresh too
        if Date().timeIntervalSince(lastPageSeen) < 3, let json = try? JSONSerialization.data(withJSONObject: bgValues()),
           let s = String(data: json, encoding: .utf8) {
            bridge?.js("window.__nbBg&&__nbBg(\(s))")
        }
        // battery saver: about one reading a second in the background instead of as fast as possible
        DispatchQueue.main.asyncAfter(deadline: .now() + (saverOn ? 1.0 : 0.25)) { [weak self] in self?.runCycle() }
    }

    // MARK: derived values (same rules as the web app)
    private func value(_ k: String) -> Double? {
        if let v = fresh[k] { return v }
        if let v = pageValues[k] as? Double { return v }
        if let v = pageValues[k] as? Int { return Double(v) }
        return nil
    }

    /// last tire pressures the page read (kPa, FL FR RL RR); the background reader doesn't ask for TPMS
    private func tires() -> [Double]? {
        if let t = tpmsTires { return t.map { ($0 * 10).rounded() / 10 } }
        guard let a = (pageValues["tires"] as? [Any]) ?? tiresShown else { return nil }
        let k = a.compactMap { v -> Double? in
            if let d = v as? Double { return d }
            if let i = v as? Int { return Double(i) }
            return (v as? NSNumber)?.doubleValue
        }
        return k.count == 4 ? k.map { ($0 * 10).rounded() / 10 } : nil
    }

    private func mode() -> String {
        let speed = value("speed"), rpm = value("rpm"), I = value("current"), maf = value("maf")
        let mv = (speed ?? 0) > 1
        let eng = (rpm ?? 0) > 400
        guard let cur = I else { return !mv ? (eng ? "Engine" : "Ready") : (eng ? "Engine" : "EV") }
        let dis = cur > 2, chg = cur < -2
        let coasting = eng && chg && (maf ?? 99) < 1.5
        if !mv { return eng && chg ? "Charging" : eng ? "Idle" : "Ready" }
        if !eng || coasting { return chg ? "Regen" : "EV" }
        return dis ? "Assist" : chg ? "Charging" : "Engine"
    }

    /// keep the trip going while the page is asleep (same sums as the app's trip screen)
    private func stepTrip() {
        let now = Date()
        defer { lastTripStep = now }
        guard var t = trip, let last = lastTripStep else { return }
        let dt = min(5, now.timeIntervalSince(last))
        guard dt > 0 else { return }
        let spd = value("speed") ?? 0
        let eng = (value("rpm") ?? 0) > 400
        t.t += dt
        t.dist += spd * dt / 3600
        if spd > 1 {
            t.moveT += dt
            if !eng || mode() == "Regen" { t.evT += dt }
        }
        if eng, let maf = value("maf") { t.fuel += maf * 3600 / (14.7 * 745) * dt / 3600 }
        trip = t
    }

    /// values read in the background, handed to the page (incl. tire pressures)
    private func bgValues() -> [String: Any] {
        var o: [String: Any] = fresh
        if let id = tripId, let t = trip {
            o["trip"] = ["id": id, "dist": t.dist, "t": t.t, "moveT": t.moveT, "evT": t.evT, "fuel": t.fuel]
        }
        if let t = tpmsTires {
            o["tires"] = t
            o["tpmsNone"] = false
            if let at = tpmsAt { o["tiresAt"] = Int(at.timeIntervalSince1970 * 1000) }
        }
        return o
    }

    private func publish() {
        stepTrip()
        if let v = fresh["speed"] { ParkSpot.shared.carSpeed(v) }
        // head unit: same /live record the web app writes
        guard syncLive, let base = syncBase, Date().timeIntervalSince(lastPublish) >= 3 else { return }   // every 3 s saves battery
        lastPublish = Date()
        var s = pageValues
        for (k, v) in fresh { s[k] = v }
        if let t = tpmsTires { s["tires"] = t; s["tpmsNone"] = false }
        var body: [String: Any] = ["at": Int(Date().timeIntervalSince1970 * 1000), "dev": syncDev, "name": syncName, "demo": false, "s": s]
        if let r = rangeKm { body["rng"] = r }
        if let t = tires() { body["tn"] = t }
        if let t = trip { body["trip"] = ["dist": t.dist, "t": t.t, "moveT": t.moveT, "evT": t.evT, "fuel": t.fuel] }
        put(base + "/live.json", body)
    }

    /// this trip as JSON for the page (or "null")
    private func tripJSON() -> String {
        guard let id = tripId, let t = trip,
              let d = try? JSONSerialization.data(withJSONObject: ["id": id, "dist": t.dist, "t": t.t, "moveT": t.moveT, "evT": t.evT, "fuel": t.fuel]),
              let s = String(data: d, encoding: .utf8) else { return "null" }
        return s
    }

    // MARK: trip log (the same list as the app's "Past trips", kept online)
    private func newTrip() {
        let now = Date()
        tripId = String(Int(now.timeIntervalSince1970 * 1000), radix: 36) + String(Int.random(in: 46656..<1679616), radix: 36)
        tripStart = now
        tripSoc0 = nil
        trip = TripInfo(dist: 0, t: 0, moveT: 0, evT: 0, fuel: 0)
        lastTripStep = nil
    }

    /// add the drive to the online trip log; only the fields the background reader knows are
    /// written, so the page's fuller numbers for the same trip are kept
    private func saveTrip() {
        lastTripSave = Date()
        guard let base = syncBase, let id = tripId, let t = trip, t.dist >= 0.1 else { return }
        if tripSoc0 == nil { tripSoc0 = value("soc") }
        var r: [String: Any] = ["id": id, "end": Int(Date().timeIntervalSince1970 * 1000), "dev": syncName,
                                "dist": t.dist, "t": t.t, "moveT": t.moveT, "evT": t.evT, "fuel": t.fuel]
        if let st = tripStart { r["start"] = Int(st.timeIntervalSince1970 * 1000) }
        if let s0 = tripSoc0 { r["soc0"] = s0 }
        if let s1 = value("soc") { r["soc1"] = s1 }
        send(base + "/trips/" + id + ".json", r, method: "PATCH")
    }

    private func publishOff() {
        guard syncLive, let base = syncBase else { return }
        // mark it off but keep the last readings, so the widgets show the battery, coolant etc. from when you parked
        send(base + "/live.json", ["at": Int(Date().timeIntervalSince1970 * 1000), "dev": syncDev, "name": syncName, "off": true], method: "PATCH")
    }

    private func put(_ url: String, _ body: [String: Any]) { send(url, body, method: "PUT") }

    private func send(_ url: String, _ body: [String: Any], method: String) {
        FBAuth.send(url, body, method: method)        // with the logged-in account's key
    }

    // MARK: adapter answers (same as the web app's parse())
    static func done(_ buf: String, _ cmd: String) -> Bool {
        if parse(buf, cmd) != nil { return true }
        let up = buf.uppercased()
        return up.contains("NO DATA") || up.contains("ERROR") || up.contains("UNABLE") || up.contains("?")
    }

    static func parse(_ raw: String, _ cmd: String) -> [UInt8]? {
        let up = raw.uppercased()
        if up.range(of: "NO DATA|ERROR|UNABLE|STOPPED|TIMEOUT|BUS INIT|BUFFER|\\?", options: .regularExpression) != nil { return nil }
        let c = cmd.uppercased()
        let lines = up.replacingOccurrences(of: ">", with: "")
            .components(separatedBy: CharacterSet(charactersIn: "\r\n"))
            .map { $0.replacingOccurrences(of: " ", with: "").replacingOccurrences(of: "\t", with: "") }
            .filter { !$0.isEmpty && !$0.hasPrefix("SEARCHING") && $0 != c }
        let isHex: (Substring) -> Bool = { s in !s.isEmpty && s.allSatisfy { $0.isHexDigit } }
        var hex = ""
        for l in lines {
            if lines.count > 1 && l.count == 3 && isHex(Substring(l)) { continue }       // ISO-TP length line
            if l.count >= 2, l[l.index(after: l.startIndex)] == ":", l.first!.isHexDigit {   // "0:" "1:" frame lines
                let rest = l[l.index(l.startIndex, offsetBy: 2)...]
                if rest.isEmpty || isHex(rest) { hex += rest; continue }
            }
            if isHex(Substring(l)) { hex += l }
        }
        guard c.count >= 2, let first = UInt8(c.prefix(2), radix: 16) else { return nil }
        let pre = Array(String(format: "%02X", Int(first) + 0x40) + c.dropFirst(2))
        let h = Array(hex)
        var i = 0
        while i + pre.count <= h.count {
            if Array(h[i..<(i + pre.count)]) == pre {
                var b: [UInt8] = []
                var j = i + pre.count
                while j + 1 < h.count {
                    if let v = UInt8(String(h[j...(j + 1)]), radix: 16) { b.append(v) }
                    j += 2
                }
                return b
            }
            i += 2
        }
        return nil
    }
}
