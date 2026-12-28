import SwiftUI
import WidgetKit

/// Home screen / lock screen / CarPlay widgets in a clean, Tesla-like style.
/// Values come from the same sync the head unit uses; iOS refreshes widgets every few minutes at most.
private let widgetFolder = "/w/" + syncCode

/// where a widget reads `path` ("live", "cfg", "park"): the account's folder when the widget shares the app's login,
/// otherwise the small private copy the app keeps for its widgets
func dbURL(_ path: String, _ done: @escaping (URL?) -> Void) {
    if FBAuth.keys != nil { FBAuth.url(path, done) } else { done(syncCode.isEmpty ? nil : URL(string: widgetFolder + "/" + path + ".json")) }
}
private let cacheKey = "hybrid.status.v2"

struct CarSnap: Codable {
    var soc: Double?
    var fuel: Double?
    var range: Double?        // km on the fuel left (the app's estimate)
    var v12: Double?
    var coolant: Double?
    var tires: [Double]?      // kPa: front-left, front-right, rear-left, rear-right
    var doorsOpen: Int?       // how many doors are open
    var beltOff: Bool?
    var kw: Double?
    var speed: Double?        // km/h as the car's speedometer shows it
    var mode: String?         // EV, Regen, Engine, Assist, Charging, Idle, Ready
    var at: Double            // ms since 1970, when these values were read
    var live: Bool            // connected to the car right now
    var tireUnit: String? = nil   // psi, kpa or bar (the app's setting)
    var tireLow: Double? = nil    // kPa
    var tiresTyped: Bool? = nil   // true = the pressures were typed in the app, not read from sensors
    var tripKm: Double? = nil     // last / current drive
    var tripFuel: Double? = nil   // litres
    var tripMoveT: Double? = nil  // seconds moving
    var tripEvT: Double? = nil    // seconds moving with the engine off
}

struct CarEntry: TimelineEntry {
    let date: Date
    let snap: CarSnap?
}

private func num(_ v: Any?) -> Double? {
    if let d = v as? Double { return d }
    if let i = v as? Int { return Double(i) }
    if let n = v as? NSNumber { return n.doubleValue }
    return nil
}

private func list(_ v: Any?) -> [Double]? {
    if let a = v as? [Any] { let r = a.compactMap(num); return r.count == 4 ? r : nil }
    if let d = v as? [String: Any] { let r = ["0", "1", "2", "3"].compactMap { num(d[$0]) }; return r.count == 4 ? r : nil }
    return nil
}

/// same drive-mode rules as the app
private func modeOf(speed: Double?, rpm: Double?, current: Double?, maf: Double?) -> String {
    let mv = (speed ?? 0) > 1, eng = (rpm ?? 0) > 400
    guard let cur = current else { return !mv ? (eng ? "Engine" : "Ready") : (eng ? "Engine" : "EV") }
    let dis = cur > 2, chg = cur < -2, coasting = eng && chg && (maf ?? 99) < 1.5
    if !mv { return eng && chg ? "Charging" : eng ? "Idle" : "Ready" }
    if !eng || coasting { return chg ? "Regen" : "EV" }
    return dis ? "Assist" : chg ? "Charging" : "Engine"
}

struct StatusProvider: TimelineProvider {
    static let sample = CarSnap(soc: 57, fuel: 24, range: 430, v12: 14.1, coolant: 88, tires: [227, 227, 220, 220], doorsOpen: 0,
                                beltOff: false, kw: 1.2, speed: 0, mode: "Ready", at: Date().timeIntervalSince1970 * 1000, live: false)

    func placeholder(in context: Context) -> CarEntry { CarEntry(date: Date(), snap: Self.sample) }

    func getSnapshot(in context: Context, completion: @escaping (CarEntry) -> Void) {
        completion(CarEntry(date: Date(), snap: context.isPreview ? Self.sample : (loadCache() ?? Self.sample)))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<CarEntry>) -> Void) {
        fetch { snap in
            let entry = CarEntry(date: Date(), snap: snap ?? loadCache())
            let next = Date().addingTimeInterval(snap?.live == true ? 5 * 60 : 15 * 60)
            completion(Timeline(entries: [entry], policy: .after(next)))
        }
    }

    private func loadCache() -> CarSnap? {
        guard let d = UserDefaults.standard.data(forKey: cacheKey) else { return nil }
        return try? JSONDecoder().decode(CarSnap.self, from: d)
    }

    private func saveCache(_ s: CarSnap) {
        if let d = try? JSONEncoder().encode(s) { UserDefaults.standard.set(d, forKey: cacheKey) }
    }

    private func fetch(_ done: @escaping (CarSnap?) -> Void) {
        dbURL("live") { u in self.fetchLive(u, done) }
    }

    private func fetchLive(_ url: URL?, _ done: @escaping (CarSnap?) -> Void) {
        guard let url = url else { done(nil); return }
        var req = URLRequest(url: url)
        req.timeoutInterval = 10
        req.cachePolicy = .reloadIgnoringLocalCacheData
        URLSession.shared.dataTask(with: req) { data, _, _ in
            guard let data = data, let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { done(nil); return }
            var snap = loadCache() ?? CarSnap(at: 0, live: false)
            if (snap.fuel ?? 1) < 0.5 { snap.fuel = nil }       // drop a 0 L saved by older builds
            if (snap.range ?? 1) < 1 { snap.range = nil }
            let at = num(obj["at"]) ?? 0
            let off = (obj["off"] as? Bool) ?? false
            let fresh = !off && Date().timeIntervalSince1970 * 1000 - at < 60_000
            // also when the car is off: those are the readings from when it was parked
            if let s = obj["s"] as? [String: Any], (obj["demo"] as? Bool) != true {
                snap.soc = num(s["soc"]) ?? snap.soc
                if let f = num(s["fuel"]), f >= 0.5 { snap.fuel = f }      // 0 L = the meter powering down, not a reading
                if let r = num(obj["rng"]), r >= 1 { snap.range = r }
                snap.v12 = num(s["v12"]) ?? snap.v12
                snap.coolant = num(s["coolant"]) ?? snap.coolant
                snap.tires = list(s["tires"]) ?? list(obj["tn"]) ?? snap.tires
                if let d = s["doors"] as? [String: Any] { snap.doorsOpen = d.values.filter { ($0 as? Bool) == true }.count }
                if let b = s["belt"] as? Bool { snap.beltOff = b }
                let cur = num(s["current"])
                snap.kw = cur.map { (num(s["packV"]) ?? 210) * $0 / 1000 }
                snap.speed = num(s["speed"]).map { $0 * 1.04 }
                snap.mode = modeOf(speed: num(s["speed"]), rpm: num(s["rpm"]), current: cur, maf: num(s["maf"]))
                if off { snap.kw = nil; snap.speed = nil }          // parked: no power or speed to show
                snap.at = at
                if let tr = obj["trip"] as? [String: Any], let km = num(tr["dist"]), km >= 0.3 {
                    snap.tripKm = km
                    snap.tripFuel = num(tr["fuel"])
                    snap.tripMoveT = num(tr["moveT"])
                    snap.tripEvT = num(tr["evT"])
                }
            }
            snap.live = fresh
            if snap.tires != nil && list(s0(obj)["tires"]) != nil { snap.tiresTyped = false }
            // the app's settings: tire unit, low limit, and the pressures typed in by hand
            fetchCfg { c in
                if let c = c {
                    if let u = c["tireUnit"] as? String { snap.tireUnit = u }
                    // fuel: the last reading the app kept, when the car hasn't sent a newer one
                    if snap.fuel == nil, let fl = c["fuelLast"] as? [String: Any], let v = num(fl["v"]), v >= 0.5 { snap.fuel = v }
                    if let l = num(c["tireLow"]) { snap.tireLow = l }
                    let manualOnly = (c["tpmsSrc"] as? String) == "manual"
                    if let m = c["tiresMan"] as? [String: Any], let k = list(m["k"]),
                       manualOnly || snap.tires == nil || snap.tiresTyped != false {
                        snap.tires = k
                        snap.tiresTyped = true
                        if snap.at == 0 { snap.at = num(m["at"]) ?? Date().timeIntervalSince1970 * 1000 }
                    }
                }
                // range: the last one the app kept, else worked out from the fuel the same way the app does
                if snap.range == nil, let c = c, let rl = c["rangeLast"] as? [String: Any], let v = num(rl["v"]), v >= 1 { snap.range = v }
                if snap.range == nil, let f = snap.fuel { snap.range = max(0, f - 1.5) * 20.5 }
                if snap.at > 0 { saveCache(snap) }
                done(snap.at > 0 ? snap : nil)
            }
        }.resume()
    }

    private func s0(_ obj: [String: Any]) -> [String: Any] { (obj["s"] as? [String: Any]) ?? [:] }

    private func fetchCfg(_ done: @escaping ([String: Any]?) -> Void) {
        dbURL("cfg") { u in
        guard let url = u else { done(nil); return }
        var req = URLRequest(url: url)
        req.timeoutInterval = 8
        req.cachePolicy = .reloadIgnoringLocalCacheData
        URLSession.shared.dataTask(with: req) { data, _, _ in
            guard let data = data, let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { done(nil); return }
            done(obj["data"] as? [String: Any])
        }.resume()
        }
    }
}

// MARK: - look
private enum T {
    static let green = Color(red: 0.25, green: 0.82, blue: 0.44)      // battery / all good
    static let amber = Color(red: 1.0, green: 0.73, blue: 0.24)
    static let red = Color(red: 0.96, green: 0.30, blue: 0.30)
    static let blue = Color(red: 0.36, green: 0.62, blue: 1.0)
    static let label = Color.white.opacity(0.55)
    static let faint = Color.white.opacity(0.32)
    static let chip = Color.white.opacity(0.09)
    static let bgTop = Color(red: 0.13, green: 0.135, blue: 0.145)
    static let bgBottom = Color(red: 0.02, green: 0.02, blue: 0.025)
}

private func socColor(_ v: Double?) -> Color { guard let v = v else { return T.faint }; return v < 25 ? T.amber : T.green }
private func pct(_ v: Double?) -> String { v.map { "\(Int($0.rounded()))" } ?? "—" }
private func tireStr(_ kpa: Double, _ s: CarSnap?) -> String { tireText(kpa, s?.tireUnit ?? "psi") }
private func tireUnitOf(_ s: CarSnap?) -> String { tireUnitLabel(s?.tireUnit ?? "psi") }
private func lowLimit(_ s: CarSnap?) -> Double { s?.tireLow ?? 200 }

/// 12 V: green while the car charges it, amber/red when it sits low while parked
private func v12Color(_ s: CarSnap?) -> Color {
    guard let v = s?.v12 else { return .white }
    if s?.live == true { return v >= 13.0 ? T.green : v < 12.2 ? T.red : .white }
    return v < 11.6 ? T.red : v < 11.8 ? T.amber : .white     // parked: ~12 V on the adapter is normal
}

/// coolant is only meaningful while running or just after: hide it once the car has sat a while
private func coolantStale(_ s: CarSnap?) -> Bool {
    guard let s = s, !s.live, s.at > 0 else { return false }
    return Date().timeIntervalSince1970 * 1000 - s.at > 20 * 60 * 1000
}

private func lastDriveText(_ s: CarSnap?) -> String? {
    guard let s = s, let km = s.tripKm else { return nil }
    var parts = ["\(km < 10 ? String(format: "%.1f", km) : "\(Int(km.rounded()))") km"]
    if let f = s.tripFuel, f > 0.01 { parts.append(String(format: "%.1f km/L", km / f)) }
    if let m = s.tripMoveT, m > 30, let e = s.tripEvT { parts.append("\(Int((e / m * 100).rounded()))% EV") }
    return parts.joined(separator: " · ")
}

/// tapping a part of the widget opens that page in the app
private func openURL(_ to: String) -> URL { URL(string: "hybridsystem://open?to=\(to)")! }

private func statusLine(_ s: CarSnap?) -> String {
    guard let s = s else { return "Not connected yet" }
    if s.live {
        if let v = s.speed, v > 1 { return "Driving · \(Int(v.rounded())) km/h" }
        return s.mode == "Idle" || s.mode == "Charging" ? "Engine running" : "Parked · Ready"
    }
    return "Parked"
}

private func modeColor(_ m: String?) -> Color {
    switch m ?? "" {
    case "EV": return T.green
    case "Regen": return T.blue
    case "Charging": return Color(red: 0.72, green: 0.61, blue: 1.0)
    case "Engine", "Assist", "Idle": return T.amber
    default: return T.blue
    }
}

// MARK: - pieces
/// numbers roll to their new value when the widget refreshes
private struct Num: View {
    let value: Double?
    let text: String
    let size: CGFloat
    var weight: Font.Weight = .medium
    var color: Color = .white
    var body: some View {
        Text(text)
            .font(.system(size: size, weight: weight))
            .foregroundColor(color)
            .monospacedDigit()
            .contentTransition(.numericText(value: value ?? 0))
            .lineLimit(1)
            .minimumScaleFactor(0.6)
    }
}

/// Tesla-style horizontal battery
private struct BatteryGlyph: View {
    let soc: Double?
    var w: CGFloat = 26
    var h: CGFloat = 12
    var body: some View {
        HStack(spacing: 1.5) {
            ZStack(alignment: .leading) {
                RoundedRectangle(cornerRadius: h * 0.3).stroke(Color.white.opacity(0.5), lineWidth: 1.2)
                RoundedRectangle(cornerRadius: h * 0.18)
                    .fill(socColor(soc))
                    .frame(width: max(2, (w - 4) * CGFloat(min(100, max(0, soc ?? 0)) / 100)))
                    .padding(2)
            }
            .frame(width: w, height: h)
            RoundedRectangle(cornerRadius: 1).fill(Color.white.opacity(0.5)).frame(width: 2, height: h * 0.4)
        }
    }
}

private struct BatteryLine: View {
    let snap: CarSnap?
    var size: CGFloat = 20
    var body: some View {
        HStack(spacing: 7) {
            BatteryGlyph(soc: snap?.soc, w: size * 1.25, h: size * 0.58)
            HStack(alignment: .firstTextBaseline, spacing: 1) {
                Num(value: snap?.soc, text: pct(snap?.soc), size: size)
                Text("%").font(.system(size: size * 0.62, weight: .medium)).foregroundColor(T.label)
            }
        }
    }
}

/// estimated range on the fuel left (the app's estimate)
private struct RangeText: View {
    let snap: CarSnap?
    var size: CGFloat = 13
    var long = true            // "Est. range 420 km"; false = "420 km est." for the small widget
    var body: some View {
        if let r = snap?.range {
            HStack(alignment: .firstTextBaseline, spacing: 3) {
                if long {
                    Image(systemName: "fuelpump").font(.system(size: size * 0.8)).foregroundColor(T.faint)
                    Text("Est. range").font(.system(size: size, weight: .regular)).foregroundColor(T.faint)
                }
                Num(value: r, text: "\(Int(r.rounded()))", size: size, weight: .medium, color: T.label)
                Text(long ? "km" : "km est.").font(.system(size: size, weight: .regular)).foregroundColor(T.label)
            }
            .lineLimit(1)
            .minimumScaleFactor(0.7)
        } else if let f = snap?.fuel {
            Num(value: f, text: "\(Int(f.rounded())) L fuel", size: size, weight: .regular, color: T.label)
        } else {
            Text("—").font(.system(size: size)).foregroundColor(T.label)
        }
    }
}

private struct Title: View {
    let snap: CarSnap?
    var size: CGFloat = 16
    var showTrip = false
    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text("Prius").font(.system(size: size, weight: .semibold)).foregroundColor(.white)
            HStack(spacing: 5) {
                if snap?.live == true {
                    Circle().fill(modeColor(snap?.mode)).frame(width: 6, height: 6)
                }
                Text(statusLine(snap)).font(.system(size: size * 0.72, weight: .regular)).foregroundColor(T.label).lineLimit(1)
            }
            if let s = snap, !s.live, s.at > 0 {
                Text(Date(timeIntervalSince1970: s.at / 1000), style: .relative)
                    .font(.system(size: size * 0.62)).foregroundColor(T.faint).lineLimit(1)
                if showTrip, let t = lastDriveText(s) {
                    Text("Last drive " + t)
                        .font(.system(size: size * 0.6, weight: .medium)).foregroundColor(T.label)
                        .lineLimit(1).minimumScaleFactor(0.8)
                        .padding(.top, 3)
                }
            }
        }
    }
}

/// the car picture (rendered from the app's 3D Prius) on a soft floor shadow
private struct Car: View {
    let image: String
    let snap: CarSnap?
    var body: some View {
        ZStack(alignment: .bottom) {
            Ellipse().fill(Color.black.opacity(0.75)).frame(height: 14).padding(.horizontal, 10).blur(radius: 7).offset(y: 2)
            if snap?.live == true {
                Ellipse().fill(modeColor(snap?.mode).opacity(0.35)).frame(height: 10).padding(.horizontal, 30).blur(radius: 10).offset(y: 1)
            }
            Image(image).resizable().scaledToFit()
        }
    }
}

/// round status badges (like Tesla's control buttons, but read-only)
private struct Badge: View {
    let icon: String
    let ok: Bool?
    var d: CGFloat = 34
    var body: some View {
        ZStack {
            Circle().fill(ok == false ? T.red.opacity(0.22) : T.chip)
            Image(systemName: icon)
                .font(.system(size: d * 0.42, weight: .medium))
                .foregroundColor(ok == false ? T.red : ok == true ? .white : T.faint)
        }
        .frame(width: d, height: d)
    }
}

/// read-only status icons (medium widget), same order as the large widget's row
private struct Badges: View {
    let snap: CarSnap?
    var d: CGFloat = 34
    var body: some View {
        HStack(spacing: 0) {
            Badge(icon: (snap?.doorsOpen ?? 0) > 0 ? "car.side.front.open" : "lock.fill", ok: snap?.doorsOpen.map { $0 == 0 }, d: d)
            Spacer(minLength: 4)
            Badge(icon: "minus.plus.batteryblock", ok: snap?.v12.map { v12OK($0, live: snap?.live == true) }, d: d)
            Spacer(minLength: 4)
            Badge(icon: "thermometer.medium", ok: snap?.coolant.map { $0 < 108 }, d: d)
            Spacer(minLength: 4)
            Badge(icon: "tirepressure", ok: snap?.tires.map { $0.allSatisfy { $0 >= lowLimit(snap) } }, d: d)
        }
    }
}

/// doors: a small chip next to the battery instead of a badge in the row
private struct DoorChip: View {
    let snap: CarSnap?
    var body: some View {
        if let open = snap?.doorsOpen {
            HStack(spacing: 4) {
                Image(systemName: open > 0 ? "car.side.front.open" : "lock.fill")
                    .font(.system(size: 10, weight: .semibold))
                Text(open == 0 ? "Doors closed" : open == 1 ? "Door open" : "\(open) doors open")
                    .font(.system(size: 11, weight: .medium))
                    .lineLimit(1)
            }
            .foregroundColor(open > 0 ? T.red : T.label)
            .padding(.horizontal, 8)
            .padding(.vertical, 3)
            .background(Capsule().fill(open > 0 ? T.red.opacity(0.18) : T.chip))
        }
    }
}

/// one column: the icon sits right above its own label and value
private struct Info<V: View>: View {
    let icon: String
    let label: String
    let ok: Bool?
    var d: CGFloat = 38
    @ViewBuilder let value: () -> V
    var body: some View {
        VStack(spacing: 5) {
            Badge(icon: icon, ok: ok, d: d)
            Text(label).font(.system(size: 11, weight: .regular)).foregroundColor(T.label).lineLimit(1)
            value()
        }
        .frame(maxWidth: .infinity, alignment: .top)
    }
}

/// all four tires: front-left, front-right / rear-left, rear-right
private struct TireMini: View {
    let tires: [Double]?
    var snap: CarSnap? = nil
    var body: some View {
        if let t = tires, t.count == 4 {
            Grid(horizontalSpacing: 7, verticalSpacing: 1) {
                GridRow { one(t[0]); one(t[1]) }
                GridRow { one(t[2]); one(t[3]) }
            }
        } else {
            Num(value: nil, text: "—", size: 17)
        }
    }

    private func one(_ kpa: Double) -> some View {
        Text(tireStr(kpa, snap))
            .font(.system(size: 14, weight: .medium))
            .monospacedDigit()
            .foregroundColor(kpa < lowLimit(snap) ? T.red : .white)
            .contentTransition(.numericText(value: kpa))
    }
}

/// Fuel · 12 V · Coolant · Tires — icon, label and value lined up in one column each
private struct InfoRow: View {
    let snap: CarSnap?
    var d: CGFloat = 38
    var body: some View {
        let stale = coolantStale(snap)
        HStack(alignment: .top, spacing: 4) {
            Link(destination: openURL("fuel")) {
                Info(icon: "fuelpump.fill", label: "Fuel", ok: snap?.fuel.map { $0 >= 6 }, d: d) {
                    Num(value: snap?.fuel, text: snap?.fuel.map { "\(Int($0.rounded())) L" } ?? "—", size: 17,
                        color: (snap?.fuel ?? 99) < 6 ? T.red : .white)
                }
            }
            Link(destination: openURL("battery")) {
                Info(icon: "minus.plus.batteryblock", label: snap?.live == true && (snap?.v12 ?? 0) >= 13.0 ? "12 V · charging" : "12 V",
                     ok: snap?.v12.map { v12OK($0, live: snap?.live == true) }, d: d) {
                    Num(value: snap?.v12, text: snap?.v12.map { String(format: "%.1f V", $0) } ?? "—", size: 17, color: v12Color(snap))
                }
            }
            Link(destination: openURL("coolant")) {
                Info(icon: "thermometer.medium", label: "Coolant", ok: stale ? nil : snap?.coolant.map { $0 < 108 }, d: d) {
                    Num(value: stale ? nil : snap?.coolant, text: stale ? "—" : snap?.coolant.map { "\(Int($0.rounded()))°C" } ?? "—", size: 17,
                        color: stale ? T.faint : (snap?.coolant ?? 0) >= 108 ? T.red : .white)
                }
            }
            Link(destination: openURL("tires")) {
                Info(icon: "tirepressure", label: "Tires \(tireUnitOf(snap))", ok: snap?.tires.map { $0.allSatisfy { $0 >= lowLimit(snap) } }, d: d) {
                    TireMini(tires: snap?.tires, snap: snap)
                }
            }
        }
    }
}

// MARK: - sizes
private struct SmallW: View {          // home screen small + CarPlay
    let snap: CarSnap?
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Title(snap: snap, size: 15)
            Spacer(minLength: 2)
            Car(image: "PriusFront", snap: snap).frame(maxWidth: .infinity).frame(height: 50)
            Spacer(minLength: 3)
            HStack(alignment: .firstTextBaseline) {
                BatteryLine(snap: snap, size: 18)
                Spacer(minLength: 2)
                RangeText(snap: snap, size: 11, long: false)
            }
            HStack(spacing: 5) {
                Image(systemName: "fuelpump.fill").font(.system(size: 9)).foregroundColor(T.label)
                GeometryReader { g in
                    ZStack(alignment: .leading) {
                        Capsule().fill(Color.white.opacity(0.12))
                        Capsule().fill((snap?.fuel ?? 99) < 6 ? T.red : Color.white.opacity(0.8))
                            .frame(width: g.size.width * CGFloat(min(1, max(0, (snap?.fuel ?? 0) / 45))))
                    }
                }
                .frame(height: 4)
                Text(snap?.fuel.map { "\(Int($0.rounded())) L" } ?? "—").font(.system(size: 10, weight: .medium)).foregroundColor(T.label)
                if let t = snap?.tires, t.count == 4, let lo = t.min() {
                    Image(systemName: "tirepressure").font(.system(size: 9)).foregroundColor(T.label)
                    Text(tireStr(lo, snap)).font(.system(size: 10, weight: .semibold)).monospacedDigit()
                        .foregroundColor(lo < lowLimit(snap) ? T.red : T.label)
                }
            }
            .padding(.top, 3)
        }
    }
}

private struct MediumW: View {
    let snap: CarSnap?
    var body: some View {
        HStack(spacing: 12) {
            Car(image: "PriusSide", snap: snap).frame(maxWidth: .infinity)
            VStack(alignment: .leading, spacing: 8) {
                Title(snap: snap, size: 16)
                VStack(alignment: .leading, spacing: 2) {
                    BatteryLine(snap: snap, size: 24)
                    RangeText(snap: snap, size: 12)
                }
                Spacer(minLength: 0)
                Badges(snap: snap, d: 28)
            }
            .frame(width: 138)
        }
    }
}

private struct LargeW: View {
    let snap: CarSnap?
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top) {
                Title(snap: snap, size: 20, showTrip: true)
                Spacer()
                VStack(alignment: .trailing, spacing: 4) {
                    BatteryLine(snap: snap, size: 22)
                    RangeText(snap: snap, size: 12)
                    DoorChip(snap: snap)
                }
            }
            Spacer(minLength: 0)
            Car(image: "PriusSide", snap: snap).frame(maxWidth: .infinity).frame(height: 96)
            Spacer(minLength: 0)
            Rectangle().fill(Color.white.opacity(0.08)).frame(height: 1)
            InfoRow(snap: snap, d: 38)
        }
    }
}

private struct ExtraLargeW: View {     // iPad
    let snap: CarSnap?
    var body: some View {
        HStack(spacing: 24) {
            VStack(alignment: .leading, spacing: 10) {
                Title(snap: snap, size: 24, showTrip: true)
                Spacer(minLength: 0)
                Car(image: "PriusSide", snap: snap).frame(maxWidth: .infinity)
                Spacer(minLength: 0)
            }
            VStack(alignment: .leading, spacing: 14) {
                BatteryLine(snap: snap, size: 40)
                RangeText(snap: snap, size: 16)
                DoorChip(snap: snap)
                Rectangle().fill(Color.white.opacity(0.08)).frame(height: 1)
                Spacer(minLength: 0)
                InfoRow(snap: snap, d: 46)
            }
            .frame(width: 300)
        }
    }
}

private struct CircleW: View {         // lock screen, round
    let snap: CarSnap?
    var body: some View {
        Gauge(value: min(100, max(0, snap?.soc ?? 0)), in: 0...100) {
            Image(systemName: "car.side.fill")
        } currentValueLabel: {
            Text(pct(snap?.soc)).contentTransition(.numericText(value: snap?.soc ?? 0))
        }
        .gaugeStyle(.accessoryCircularCapacity)
    }
}

private struct RectW: View {           // lock screen, rectangle
    let snap: CarSnap?
    var body: some View {
        HStack(spacing: 8) {
            Image(systemName: "car.side.fill").font(.system(size: 22))
            VStack(alignment: .leading, spacing: 1) {
                Text("Prius · \(pct(snap?.soc))%").font(.system(size: 14, weight: .semibold))
                Text([snap?.range.map { "\(Int($0.rounded())) km" }, snap?.fuel.map { "\(Int($0.rounded())) L" }].compactMap { $0 }.joined(separator: " · "))
                    .font(.system(size: 12)).lineLimit(1)
                Text(statusLine(snap)).font(.system(size: 11)).opacity(0.7).lineLimit(1)
            }
        }
    }
}

struct HybridStatusView: View {
    @Environment(\.widgetFamily) var family
    let entry: CarEntry
    var body: some View {
        switch family {
        case .systemMedium: MediumW(snap: entry.snap)
        case .systemLarge: LargeW(snap: entry.snap)
        case .systemExtraLarge: ExtraLargeW(snap: entry.snap)
        case .accessoryRectangular: RectW(snap: entry.snap)
        case .accessoryCircular: CircleW(snap: entry.snap)
        case .accessoryInline:
            Text("Prius \(pct(entry.snap?.soc))% · \(entry.snap?.range.map { "\(Int($0.rounded())) km est." } ?? "—")")
        default: SmallW(snap: entry.snap)
        }
    }
}

struct HybridStatusWidget: Widget {
    let kind = "HybridStatus"
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: StatusProvider()) { entry in
            HybridStatusView(entry: entry)
                .widgetURL(openURL("dash"))
                .containerBackground(for: .widget) {
                    LinearGradient(colors: [T.bgTop, T.bgBottom], startPoint: .top, endPoint: .bottom)
                }
        }
        .configurationDisplayName("Prius Gen 3")
        .description("Your Prius at a glance: hybrid battery, range, fuel, 12 V battery, coolant, tires and doors.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .systemExtraLarge,
                            .accessoryRectangular, .accessoryCircular, .accessoryInline])
    }
}


// MARK: - more widgets: Tires, Fuel, 12 V battery, Glance
private func lowestTire(_ s: CarSnap?) -> (Double, Int)? {
    guard let t = s?.tires, t.count == 4, let i = t.indices.min(by: { t[$0] < t[$1] }) else { return nil }
    return (t[i], i)
}

/// tiny top-down car for the lock screen (monochrome)
private struct CarOutline: View {
    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 5).stroke(lineWidth: 1.4)
            RoundedRectangle(cornerRadius: 2).frame(height: 4).padding(.horizontal, 3).offset(y: -5)
        }
        .frame(width: 14, height: 30)
    }
}

private struct TiresView: View {
    @Environment(\.widgetFamily) var family
    let snap: CarSnap?
    var body: some View {
        let t = snap?.tires.flatMap { $0.count == 4 ? $0 : nil }
        let low = lowLimit(snap)
        switch family {
        case .accessoryCircular:
            if let lo = lowestTire(snap) {
                Gauge(value: min(max(lo.0, 140), 300), in: 140...300) {
                    Image(systemName: "tirepressure")
                } currentValueLabel: {
                    Text(tireStr(lo.0, snap)).monospacedDigit()
                }
                .gaugeStyle(.accessoryCircular)
            } else {
                ZStack { AccessoryWidgetBackground(); Image(systemName: "tirepressure").font(.system(size: 20)) }
            }
        case .accessoryInline:
            Text(t.map { "Tires " + $0.map { tireStr($0, snap) }.joined(separator: " ") } ?? "Tires —")
        case .accessoryRectangular:
            HStack(spacing: 8) {
                if let t = t {
                    VStack(alignment: .trailing, spacing: 8) { cell(t[0], low); cell(t[2], low) }
                    CarOutline()
                    VStack(alignment: .leading, spacing: 8) { cell(t[1], low); cell(t[3], low) }
                    VStack(alignment: .leading, spacing: 1) {
                        Text("Tires").font(.system(size: 13, weight: .semibold))
                        Text(tireUnitOf(snap)).font(.system(size: 11)).opacity(0.7)
                        if t.contains(where: { $0 < low }) {
                            Text("Low!").font(.system(size: 12, weight: .bold))
                        } else if snap?.tiresTyped == true {
                            Text("typed in").font(.system(size: 10)).opacity(0.6)
                        }
                    }
                } else {
                    Image(systemName: "tirepressure").font(.system(size: 22))
                    VStack(alignment: .leading) {
                        Text("Tires").font(.system(size: 14, weight: .semibold))
                        Text("No reading yet").font(.system(size: 11)).opacity(0.7)
                    }
                }
            }
        default:   // home screen, small: the 3D car from above with the four pressures
            VStack(spacing: 6) {
                HStack {
                    Text("Tires").font(.system(size: 14, weight: .semibold)).foregroundColor(.white)
                    Spacer()
                    Text(tireUnitOf(snap)).font(.system(size: 12)).foregroundColor(T.label)
                }
                HStack(spacing: 10) {
                    VStack(alignment: .trailing, spacing: 30) { big(t?[0], low); big(t?[2], low) }
                    Image("WidgetTop").resizable().scaledToFit().frame(height: 92)
                    VStack(alignment: .leading, spacing: 30) { big(t?[1], low); big(t?[3], low) }
                }
                .frame(maxWidth: .infinity)
            }
        }
    }

    private func cell(_ v: Double, _ low: Double) -> some View {
        Text(tireStr(v, snap)).font(.system(size: 15, weight: v < low ? .heavy : .semibold)).monospacedDigit()
            .underline(v < low)
    }

    private func big(_ v: Double?, _ low: Double) -> some View {
        Text(v.map { tireStr($0, snap) } ?? "—").font(.system(size: 20, weight: .medium)).monospacedDigit()
            .foregroundColor(v.map { $0 < low ? T.red : .white } ?? T.faint)
    }
}

private struct FuelView: View {
    @Environment(\.widgetFamily) var family
    let snap: CarSnap?
    var body: some View {
        let f = snap?.fuel
        switch family {
        case .accessoryCircular:
            Gauge(value: min(45, max(0, f ?? 0)), in: 0...45) {
                Image(systemName: "fuelpump.fill")
            } currentValueLabel: {
                Text(f.map { "\(Int($0.rounded()))" } ?? "—")
            }
            .gaugeStyle(.accessoryCircularCapacity)
        case .accessoryInline:
            Text("⛽ \(f.map { "\(Int($0.rounded())) L" } ?? "—") · \(snap?.range.map { "\(Int($0.rounded())) km" } ?? "—")")
        default:
            HStack(spacing: 8) {
                Image(systemName: "fuelpump.fill").font(.system(size: 20))
                VStack(alignment: .leading, spacing: 2) {
                    Text("Fuel · \(f.map { "\(Int($0.rounded())) L" } ?? "—")").font(.system(size: 14, weight: .semibold))
                    Gauge(value: min(45, max(0, f ?? 0)), in: 0...45) { EmptyView() }
                        .gaugeStyle(.accessoryLinearCapacity)
                    Text(snap?.range.map { "Est. range \(Int($0.rounded())) km" } ?? "Est. range —").font(.system(size: 11)).opacity(0.75)
                }
            }
        }
    }
}

private struct V12View: View {
    @Environment(\.widgetFamily) var family
    let snap: CarSnap?
    var body: some View {
        let v = snap?.v12
        let state = v.map { $0 >= 13.2 ? "Charging" : $0 >= 11.8 ? "Good" : $0 >= 11.6 ? "Fair" : "Low" } ?? "—"
        switch family {
        case .accessoryCircular:
            Gauge(value: min(14.8, max(11.5, v ?? 11.5)), in: 11.5...14.8) {
                Image(systemName: "minus.plus.batteryblock")
            } currentValueLabel: {
                Text(v.map { String(format: "%.1f", $0) } ?? "—")
            }
            .gaugeStyle(.accessoryCircular)
        case .accessoryInline:
            Text("12 V \(v.map { String(format: "%.1f V", $0) } ?? "—") · \(state)")
        default:
            HStack(spacing: 8) {
                Image(systemName: "minus.plus.batteryblock").font(.system(size: 20))
                VStack(alignment: .leading, spacing: 1) {
                    Text("12 V battery").font(.system(size: 13, weight: .semibold))
                    Text(v.map { String(format: "%.1f V", $0) } ?? "—").font(.system(size: 18, weight: .bold)).monospacedDigit()
                    Text(state).font(.system(size: 11)).opacity(0.75)
                }
            }
        }
    }
}

/// lock screen rectangle with everything at once
private struct GlanceView: View {
    let snap: CarSnap?
    var body: some View {
        let low = lowestTire(snap)
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 6) {
                Image(systemName: "car.side.fill").font(.system(size: 12))
                Text("\(pct(snap?.soc))%").font(.system(size: 14, weight: .bold))
                Text(snap?.range.map { "\(Int($0.rounded())) km" } ?? "").font(.system(size: 12)).opacity(0.8)
            }
            HStack(spacing: 10) {
                Label(snap?.fuel.map { "\(Int($0.rounded())) L" } ?? "—", systemImage: "fuelpump.fill")
                Label(snap?.v12.map { String(format: "%.1f V", $0) } ?? "—", systemImage: "minus.plus.batteryblock")
            }
            .font(.system(size: 12, weight: .medium))
            HStack(spacing: 10) {
                Label(low.map { "\(tireStr($0.0, snap)) \(tireUnitOf(snap))" } ?? "—", systemImage: "tirepressure")
                Label(snap?.coolant.map { "\(Int($0.rounded()))°" } ?? "—", systemImage: "thermometer.medium")
            }
            .font(.system(size: 12, weight: .medium))
        }
        .labelStyle(TightLabel())
        .lineLimit(1)
        .minimumScaleFactor(0.8)
    }
}

private struct TightLabel: LabelStyle {
    func makeBody(configuration: Configuration) -> some View {
        HStack(spacing: 3) { configuration.icon.font(.system(size: 10)); configuration.title }
    }
}

private func extraBackground() -> some View {
    LinearGradient(colors: [T.bgTop, T.bgBottom], startPoint: .top, endPoint: .bottom)
}

struct PriusTiresWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "PriusTires", provider: StatusProvider()) { entry in
            TiresView(snap: entry.snap).widgetURL(openURL("tires")).containerBackground(for: .widget) { extraBackground() }
        }
        .configurationDisplayName("Prius tires")
        .description("All four tire pressures, or the lowest one.")
        .supportedFamilies([.systemSmall, .accessoryRectangular, .accessoryCircular, .accessoryInline])
    }
}

struct PriusFuelWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "PriusFuel", provider: StatusProvider()) { entry in
            FuelView(snap: entry.snap).widgetURL(openURL("fuel")).containerBackground(for: .widget) { extraBackground() }
        }
        .configurationDisplayName("Prius fuel")
        .description("Fuel left and estimated range.")
        .supportedFamilies([.accessoryRectangular, .accessoryCircular, .accessoryInline])
    }
}

struct Prius12VWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Prius12V", provider: StatusProvider()) { entry in
            V12View(snap: entry.snap).widgetURL(openURL("battery")).containerBackground(for: .widget) { extraBackground() }
        }
        .configurationDisplayName("Prius 12 V battery")
        .description("The 12 V battery voltage and how it's doing.")
        .supportedFamilies([.accessoryRectangular, .accessoryCircular, .accessoryInline])
    }
}

struct PriusGlanceWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "PriusGlance", provider: StatusProvider()) { entry in
            GlanceView(snap: entry.snap).containerBackground(for: .widget) { extraBackground() }
        }
        .configurationDisplayName("Prius at a glance")
        .description("Hybrid battery, range, fuel, 12 V, lowest tire and coolant in one lock-screen widget.")
        .supportedFamilies([.accessoryRectangular])
    }
}
