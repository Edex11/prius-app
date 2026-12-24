import WidgetKit
import SwiftUI
import MapKit

// MARK: - "Parked here": where the car was left, with a small map and walking directions on tap


struct ParkSnap: Codable {
    var lat: Double
    var lon: Double
    var acc: Double?
    var at: Double            // ms
    var street: String?
    var area: String?
    var drv: Bool?
    var drvAt: Double?

    var date: Date { Date(timeIntervalSince1970: at / 1000) }
    /// a drive is on now (started after the spot was saved, and not left over from hours ago)
    var drivingNow: Bool {
        guard drv == true, let d = drvAt, d > at else { return false }
        return Date().timeIntervalSince1970 * 1000 - d < 6 * 3600 * 1000
    }
    /// a drive started after this spot but never finished saving a new one
    var maybeOld: Bool { drv == true && (drvAt ?? 0) > at && !drivingNow }
    var title: String { street ?? area ?? String(format: "%.5f, %.5f", lat, lon) }
    var subtitle: String? { street != nil ? area : nil }

    static let sample = ParkSnap(lat: 13.7466, lon: 100.5393, acc: 8, at: (Date().timeIntervalSince1970 - 5400) * 1000,
                                 street: "Ratchadamri Rd", area: "Lumphini", drv: false, drvAt: nil)
}

struct ParkEntry: TimelineEntry {
    let date: Date
    let spot: ParkSnap?
    let map: UIImage?
}

struct ParkProvider: TimelineProvider {
    private let cacheKey = "parkSnapCache"

    func placeholder(in context: Context) -> ParkEntry { ParkEntry(date: Date(), spot: .sample, map: nil) }

    func getSnapshot(in context: Context, completion: @escaping (ParkEntry) -> Void) {
        if context.isPreview { completion(ParkEntry(date: Date(), spot: .sample, map: nil)); return }
        load(context) { completion($0) }
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<ParkEntry>) -> Void) {
        load(context) { e in
            // one entry every 15 min so the short "2h" on the round widget keeps up
            let es = (0..<16).map { i in ParkEntry(date: e.date.addingTimeInterval(Double(i) * 900), spot: e.spot, map: e.map) }
            completion(Timeline(entries: es, policy: .after(Date().addingTimeInterval(4 * 3600))))
        }
    }

    private func load(_ context: Context, _ done: @escaping (ParkEntry) -> Void) {
        fetch { spot in
            let spot = spot ?? cached()
            guard let s = spot, needsMap(context.family) else { done(ParkEntry(date: Date(), spot: spot, map: nil)); return }
            // medium: the spot sits on the right, the words on the left
            mapImage(s, size: context.displaySize, x: context.family == .systemMedium ? 0.72 : 0.5) { img in done(ParkEntry(date: Date(), spot: s, map: img)) }
        }
    }

    private func needsMap(_ f: WidgetFamily) -> Bool { f == .systemSmall || f == .systemMedium || f == .systemLarge }

    private func fetch(_ done: @escaping (ParkSnap?) -> Void) {
        dbURL("park") { u in
        guard let url = u else { done(nil); return }
        var req = URLRequest(url: url)
        req.timeoutInterval = 8
        req.cachePolicy = .reloadIgnoringLocalCacheData
        URLSession.shared.dataTask(with: req) { data, _, _ in
            guard let data = data, let s = try? JSONDecoder().decode(ParkSnap.self, from: data) else { done(nil); return }
            if let enc = try? JSONEncoder().encode(s) { UserDefaults.standard.set(enc, forKey: cacheKey) }
            done(s)
        }.resume()
        }
    }

    private func cached() -> ParkSnap? {
        guard let d = UserDefaults.standard.data(forKey: cacheKey) else { return nil }
        return try? JSONDecoder().decode(ParkSnap.self, from: d)
    }

    /// a dark map around the spot, kept on disk so it is only drawn again when the spot changes
    private func mapImage(_ s: ParkSnap, size: CGSize, x: Double, _ done: @escaping (UIImage?) -> Void) {
        let w = max(Int(size.width), 100), h = max(Int(size.height), 100)
        let name = String(format: "park_%.5f_%.5f_%dx%d_%.2f.png", s.lat, s.lon, w, h, x)
        let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
        let file = dir.appendingPathComponent(name)
        if let img = UIImage(contentsOfFile: file.path) { done(img); return }
        let o = MKMapSnapshotter.Options()
        var r = MKCoordinateRegion(center: CLLocationCoordinate2D(latitude: s.lat, longitude: s.lon),
                                   latitudinalMeters: 420, longitudinalMeters: 420 * Double(w) / Double(h))
        r.center.longitude -= r.span.longitudeDelta * (x - 0.5)
        o.region = r
        o.size = CGSize(width: w, height: h)
        o.scale = 2
        o.traitCollection = UITraitCollection(userInterfaceStyle: .dark)
        o.pointOfInterestFilter = .excludingAll
        MKMapSnapshotter(options: o).start(with: .global(qos: .userInitiated)) { snap, _ in
            guard let img = snap?.image else { done(nil); return }
            // drop maps of older spots, keep this one (each widget size has its own)
            let mine = String(format: "park_%.5f_%.5f_", s.lat, s.lon)
            if let old = try? FileManager.default.contentsOfDirectory(atPath: dir.path) {
                for f in old where f.hasPrefix("park_") && !f.hasPrefix(mine) { try? FileManager.default.removeItem(at: dir.appendingPathComponent(f)) }
            }
            try? img.pngData()?.write(to: file)
            done(img)
        }
    }
}

// MARK: - look
private let parkBlue = Color(red: 0.36, green: 0.62, blue: 1.0)
private let dim = Color.white.opacity(0.6)

private struct PPin: View {
    var size: CGFloat = 30
    var body: some View {
        ZStack {
            Circle().fill(parkBlue.opacity(0.28)).frame(width: size * 1.9, height: size * 1.9)
            Circle().fill(parkBlue).frame(width: size, height: size)
                .overlay(Circle().stroke(Color.white, lineWidth: size * 0.09))
                .shadow(color: .black.opacity(0.5), radius: 4, y: 2)
            Text("P").font(.system(size: size * 0.58, weight: .heavy, design: .rounded)).foregroundColor(.white)
        }
    }
}

private struct MapBack: View {
    let map: UIImage?
    var body: some View {
        if let m = map {
            Image(uiImage: m).resizable().scaledToFill()
        } else {
            LinearGradient(colors: [Color(red: 0.13, green: 0.135, blue: 0.145), Color(red: 0.02, green: 0.02, blue: 0.025)],
                           startPoint: .top, endPoint: .bottom)
        }
    }
}

private func ago(_ d: Date) -> Text { Text(d, style: .relative) + Text(" ago") }

/// "5m", "2h", "3d" for the small round widget
private func shortAgo(_ d: Date, now: Date) -> String {
    let m = max(0, Int(now.timeIntervalSince(d) / 60))
    if m < 60 { return "\(m)m" }
    if m < 48 * 60 { return "\(m / 60)h" }
    return "\(m / 1440)d"
}

private struct ParkSmall: View {
    let e: ParkEntry
    var body: some View {
        if let s = e.spot, !s.drivingNow {
            GeometryReader { g in
                ZStack(alignment: .bottomLeading) {
                    PPin(size: 26).position(x: g.size.width / 2, y: g.size.height / 2)
                    LinearGradient(colors: [.clear, .black.opacity(0.85)], startPoint: .center, endPoint: .bottom)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(s.maybeOld ? "LAST SAVED" : "PARKED")
                            .font(.system(size: 10, weight: .bold)).tracking(0.8).foregroundColor(parkBlue)
                        Text(s.title).font(.system(size: 15, weight: .semibold)).foregroundColor(.white)
                            .lineLimit(2).minimumScaleFactor(0.75)
                        ago(s.date).font(.system(size: 11, weight: .medium)).foregroundColor(dim).lineLimit(1)
                    }
                    .padding(12)
                }
            }
        } else {
            DrivingOrEmpty(driving: e.spot?.drivingNow == true)
        }
    }
}

private struct ParkMedium: View {
    let e: ParkEntry
    var body: some View {
        if let s = e.spot, !s.drivingNow {
            GeometryReader { g in
                ZStack(alignment: .leading) {
                    PPin(size: 28).position(x: g.size.width * 0.72, y: g.size.height / 2)
                    LinearGradient(colors: [.black.opacity(0.9), .black.opacity(0.55), .clear], startPoint: .leading, endPoint: .trailing)
                        .frame(width: g.size.width * 0.62)
                    VStack(alignment: .leading, spacing: 3) {
                        HStack(spacing: 5) {
                            Image(systemName: "car.fill").font(.system(size: 11))
                            Text(s.maybeOld ? "LAST SAVED SPOT" : "PARKED HERE").font(.system(size: 10, weight: .bold)).tracking(0.8)
                        }
                        .foregroundColor(parkBlue)
                        Text(s.title).font(.system(size: 18, weight: .semibold)).foregroundColor(.white)
                            .lineLimit(2).minimumScaleFactor(0.7)
                        if let a = s.subtitle { Text(a).font(.system(size: 13)).foregroundColor(dim).lineLimit(1) }
                        Spacer(minLength: 2)
                        ago(s.date).font(.system(size: 12, weight: .medium)).foregroundColor(.white).lineLimit(1)
                        HStack(spacing: 4) {
                            Image(systemName: "figure.walk").font(.system(size: 10))
                            Text("Tap for directions").font(.system(size: 10))
                        }
                        .foregroundColor(dim)
                    }
                    .padding(14)
                    .frame(width: g.size.width * 0.6, alignment: .leading)
                }
            }
        } else {
            DrivingOrEmpty(driving: e.spot?.drivingNow == true)
        }
    }
}

private struct DrivingOrEmpty: View {
    let driving: Bool
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Image(systemName: driving ? "car.fill" : "parkingsign.circle.fill").font(.system(size: 22)).foregroundColor(parkBlue)
            Spacer(minLength: 0)
            Text(driving ? "Driving" : "No spot yet").font(.system(size: 16, weight: .semibold)).foregroundColor(.white)
            Text(driving ? "Your spot is saved when you turn the car off." : "Saved when you turn the car off with the app connected.")
                .font(.system(size: 11)).foregroundColor(dim).lineLimit(3).minimumScaleFactor(0.8)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .padding(12)
    }
}

private struct ParkRect: View {
    let e: ParkEntry
    var body: some View {
        if let s = e.spot, !s.drivingNow {
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 4) {
                    Image(systemName: "parkingsign.circle.fill").font(.system(size: 11))
                    Text(s.maybeOld ? "Last saved spot" : "Parked").font(.system(size: 12, weight: .semibold))
                }
                Text(s.title).font(.system(size: 15, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.7)
                ago(s.date).font(.system(size: 12)).lineLimit(1).opacity(0.75)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            VStack(alignment: .leading, spacing: 0) {
                Label(e.spot?.drivingNow == true ? "Driving" : "Parked", systemImage: "parkingsign.circle.fill")
                    .font(.system(size: 12, weight: .semibold))
                Text(e.spot?.drivingNow == true ? "Spot saved when you park" : "No spot saved yet")
                    .font(.system(size: 13)).lineLimit(2).opacity(0.75)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

private struct ParkCircle: View {
    let e: ParkEntry
    var body: some View {
        ZStack {
            AccessoryWidgetBackground()
            VStack(spacing: 0) {
                Image(systemName: "parkingsign").font(.system(size: 17, weight: .bold))
                if let s = e.spot, !s.drivingNow {
                    Text(shortAgo(s.date, now: e.date)).font(.system(size: 11, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.6)
                }
            }
            .padding(4)
        }
    }
}

struct ParkView: View {
    @Environment(\.widgetFamily) var family
    let e: ParkEntry
    var body: some View {
        switch family {
        case .systemMedium: ParkMedium(e: e)
        case .accessoryRectangular: ParkRect(e: e)
        case .accessoryCircular: ParkCircle(e: e)
        case .accessoryInline:
            if let s = e.spot, !s.drivingNow { Text("🅿︎ \(s.title) · ") + Text(s.date, style: .relative) } else { Text("🅿︎ No parking spot yet") }
        default: ParkSmall(e: e)
        }
    }
}

private func parkLink(_ s: ParkSnap?) -> URL {
    guard let s = s else { return URL(string: "hybridsystem://open?to=park")! }
    return URL(string: String(format: "hybridsystem://open?to=park&ll=%.6f,%.6f", s.lat, s.lon))!
}

struct PriusParkWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "PriusPark", provider: ParkProvider()) { entry in
            ParkView(e: entry)
                .widgetURL(parkLink(entry.spot))
                .containerBackground(for: .widget) { MapBack(map: entry.spot?.drivingNow == true ? nil : entry.map) }
        }
        .configurationDisplayName("Parked here")
        .description("Where you left your Prius, saved when the car turns off. Tap for directions in Apple Maps, Google Maps or Waze.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryCircular, .accessoryInline])
        .contentMarginsDisabled()
    }
}
