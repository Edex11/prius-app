import Foundation
import CoreLocation
import UIKit
import WidgetKit

/// Remembers where the Prius was parked.
/// While the car is on it follows the phone's location; when the car goes quiet it keeps the last
/// fix taken while the car was still answering (not where you walked to afterwards), gives it a
/// street name, and saves it next to the live data so the "Parked here" widget can show it.
final class ParkSpot: NSObject, CLLocationManagerDelegate {
    static let shared = ParkSpot()
    static let savedKey = "hybrid.parkSpot"
    /// parking is switched off: no location is asked for, followed or saved
    static let enabled = false

    private let lm = CLLocationManager()
    private var driving = false
    private var updating = false
    private var fixes: [CLLocation] = []          // the last few minutes of the drive
    private var pending: (cutoff: Date, base: String?, trip: String?)?
    private var bgTask: UIBackgroundTaskIdentifier = .invalid
    private var parkedAt: Date?                   // when the spot was last saved
    private var coarse = false                    // rough location while cruising (saves battery), exact when slow

    private override init() {
        super.init()
        lm.delegate = self
        lm.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
        lm.distanceFilter = 10
        lm.activityType = .automotiveNavigation
        lm.pausesLocationUpdatesAutomatically = false
    }

    private var allowed: Bool {
        let s = lm.authorizationStatus
        return s == .authorizedAlways || s == .authorizedWhenInUse
    }

    /// the car is on (`heardAt`: when it last answered). After a spot is saved, only an answer from
    /// the car that comes later starts following the phone again.
    func drive(base: String?, heardAt: Date = Date()) {
        guard Self.enabled else { UserDefaults.standard.removeObject(forKey: Self.savedKey); return }
        guard !driving else { return }
        if let p = parkedAt, heardAt <= p { return }
        parkedAt = nil
        driving = true
        fixes.removeAll()
        pending = nil
        switch lm.authorizationStatus {
        case .notDetermined:
            lm.requestWhenInUseAuthorization()            // updates start once it's allowed
        case .authorizedWhenInUse:
            // "Always" lets the spot be saved when the car turns off with the app in the background
            if UIApplication.shared.applicationState == .active { lm.requestAlwaysAuthorization() }
            start()
        default:
            start()
        }
        // tell the widget a drive is on, so it doesn't show the old spot as where the car is now
        if let base = base { send(base + "/park.json", ["drv": true, "drvAt": Self.ms(Date())], method: "PATCH") }
    }

    /// the car went quiet: `carLastHeard` is when it last answered
    func park(carLastHeard: Date, base: String?, tripId: String?) {
        guard driving else { return }
        driving = false
        parkedAt = Date()
        guard allowed else { stop(); return }
        pending = (carLastHeard, base, tripId)
        if bgTask == .invalid {
            bgTask = UIApplication.shared.beginBackgroundTask(withName: "park") { [weak self] in self?.finish() }
        }
        if chosen(carLastHeard) != nil {
            finish()
        } else {
            // nothing from this drive yet: ask for one fix now, give up after 20 s
            if !updating { lm.requestLocation() }
            DispatchQueue.main.asyncAfter(deadline: .now() + 20) { [weak self] in self?.finish() }
        }
    }

    /// the car's speed (km/h): rough location above ~35 km/h, exact again below ~25 km/h so the parked spot is precise
    func carSpeed(_ kmh: Double) {
        guard driving else { return }
        let want = coarse ? kmh > 25 : kmh > 35
        guard want != coarse else { return }
        coarse = want
        lm.desiredAccuracy = want ? kCLLocationAccuracyHundredMeters : kCLLocationAccuracyNearestTenMeters
        lm.distanceFilter = want ? 100 : 10
    }

    private func start() {
        guard allowed, !updating else { return }
        updating = true
        coarse = false
        lm.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
        lm.distanceFilter = 10
        lm.allowsBackgroundLocationUpdates = true
        lm.showsBackgroundLocationIndicator = false
        lm.startUpdatingLocation()
    }

    private func stop() {
        if updating { lm.stopUpdatingLocation() }
        updating = false
        lm.allowsBackgroundLocationUpdates = false
    }

    /// the last good fix taken while the car was still answering
    private func chosen(_ cutoff: Date) -> CLLocation? {
        let good = fixes.filter { $0.horizontalAccuracy >= 0 && $0.horizontalAccuracy <= 100 }
        // prefer an exact fix from the last couple of minutes before parking (the slow part), else the last good one
        if let l = good.last(where: { $0.horizontalAccuracy <= 30 && $0.timestamp <= cutoff.addingTimeInterval(3)
                                       && $0.timestamp >= cutoff.addingTimeInterval(-150) }) { return l }
        if let l = good.last(where: { $0.timestamp <= cutoff.addingTimeInterval(3) }) { return l }
        return good.first      // no fix from before the car went quiet: the first one after it
    }

    private func finish() {
        guard let p = pending else { endTask(); return }
        pending = nil
        stop()
        guard let l = chosen(p.cutoff) else { endTask(); return }
        fixes.removeAll()
        let at = min(p.cutoff, Date())
        var spot: [String: Any] = ["lat": l.coordinate.latitude, "lon": l.coordinate.longitude,
                                   "acc": Int(l.horizontalAccuracy.rounded()), "at": Self.ms(at), "drv": false]
        // save the spot straight away, then again with the street name once Maps has looked it up
        save(spot, p)
        CLGeocoder().reverseGeocodeLocation(l) { [weak self] marks, _ in
            guard let self = self else { return }
            let pm = marks?.first
            var street = pm?.thoroughfare ?? pm?.name
            if let n = pm?.subThoroughfare, let s = pm?.thoroughfare, n.count <= 6 { street = n + " " + s }
            let area = pm?.subLocality ?? pm?.locality ?? pm?.subAdministrativeArea
            if let s = street { spot["street"] = s }
            if let a = area, a != street { spot["area"] = a }
            if street != nil || area != nil { self.save(spot, p) }
            DispatchQueue.main.asyncAfter(deadline: .now() + 2) { self.endTask() }
        }
    }

    private func save(_ spot: [String: Any], _ p: (cutoff: Date, base: String?, trip: String?)) {
        if let data = try? JSONSerialization.data(withJSONObject: spot) { UserDefaults.standard.set(data, forKey: Self.savedKey) }
        if let base = p.base {
            send(base + "/park.json", spot, method: "PUT")
            // and on the drive in the trip log, so every trip remembers where it ended
            if let id = p.trip {
                var tp = spot
                tp.removeValue(forKey: "drv")
                send(base + "/trips/" + id + ".json", ["park": tp], method: "PATCH")
            }
        }
        // give the upload a moment, then redraw the widgets
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { WidgetCenter.shared.reloadAllTimelines() }
    }

    private func endTask() {
        if bgTask != .invalid {
            UIApplication.shared.endBackgroundTask(bgTask)
            bgTask = .invalid
        }
    }

    // MARK: CLLocationManagerDelegate
    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        fixes.append(contentsOf: locations)
        let old = Date().addingTimeInterval(-600)
        fixes.removeAll { $0.timestamp < old }
        if fixes.count > 300 { fixes.removeFirst(fixes.count - 300) }
        if let p = pending, chosen(p.cutoff) != nil { finish() }
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {}

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        guard driving else { return }
        if manager.authorizationStatus == .authorizedWhenInUse, UIApplication.shared.applicationState == .active {
            manager.requestAlwaysAuthorization()
        }
        start()
    }

    // MARK: helpers
    private static func ms(_ d: Date) -> Int { Int(d.timeIntervalSince1970 * 1000) }

    private func send(_ url: String, _ body: [String: Any], method: String) {
        FBAuth.send(url, body, method: method)        // with the logged-in account's key
    }

    /// directions back to the saved spot: Apple Maps, Google Maps or Waze
    static func openInMaps(lat: Double?, lon: Double?) {
        var la = lat, lo = lon
        if la == nil || lo == nil, let data = UserDefaults.standard.data(forKey: savedKey),
           let d = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] {
            la = d["lat"] as? Double
            lo = d["lon"] as? Double
        }
        guard let a = la, let o = lo else { return }
        let apps: [(String, String)] = [
            ("Apple Maps", "https://maps.apple.com/?daddr=\(a),\(o)&dirflg=w"),
            ("Google Maps", "https://www.google.com/maps/dir/?api=1&destination=\(a),\(o)&travelmode=walking"),
            ("Waze", "https://waze.com/ul?ll=\(a),\(o)&navigate=yes"),
        ]
        // after a cold start from the widget the app's screen may not be up yet: give it a moment
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) {
            guard let root = UIApplication.shared.connectedScenes.compactMap({ ($0 as? UIWindowScene)?.keyWindow }).first?.rootViewController else {
                if let u = URL(string: apps[0].1) { UIApplication.shared.open(u) }
                return
            }
            var top = root
            while let p = top.presentedViewController { top = p }
            let sheet = UIAlertController(title: "Go to your car", message: "Open directions to where you parked in…", preferredStyle: .actionSheet)
            for (name, link) in apps {
                sheet.addAction(UIAlertAction(title: name, style: .default) { _ in
                    if let u = URL(string: link) { UIApplication.shared.open(u) }
                })
            }
            sheet.addAction(UIAlertAction(title: "Cancel", style: .cancel))
            if let pop = sheet.popoverPresentationController {           // iPad
                pop.sourceView = top.view
                pop.sourceRect = CGRect(x: top.view.bounds.midX, y: top.view.bounds.midY, width: 1, height: 1)
                pop.permittedArrowDirections = []
            }
            top.present(sheet, animated: true)
        }
    }
}
