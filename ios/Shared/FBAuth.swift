import Foundation

/// The logged-in account's keys for the online database (Firebase email login).
/// The page logs in and hands the keys to the app; the app keeps them where its widgets can read them too
/// (a shared "app group"), and both renew the 1-hour key by themselves with the stay-signed-in key.
enum FBAuth {
    struct Keys: Codable {
        var base: String      // https://…firebasedatabase.app/u/<account id>
        var key: String       // the project's Web API key (public)
        var rt: String        // stay-signed-in key
        var it: String        // 1-hour key
        var exp: Double       // when `it` runs out (ms)
        var email: String?
    }

    private static let storeKey = "hybrid.fbAuth"

    /// the app group named in this app's signing profile (a re-signing tool may rename it, so it's read, not assumed)
    static let groupID: String? = {
        var found: String?
        if let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"),
           let data = try? Data(contentsOf: url),
           let start = data.range(of: Data("<?xml".utf8)),
           let end = data.range(of: Data("</plist>".utf8), in: start.lowerBound..<data.endIndex),
           let plist = try? PropertyListSerialization.propertyList(from: data[start.lowerBound..<end.upperBound], format: nil) as? [String: Any],
           let ent = plist["Entitlements"] as? [String: Any],
           let groups = ent["com.apple.security.application-groups"] as? [String] {
            found = groups.first
        }
        let id = found ?? "group.com.edex11.hybridsystem"
        return FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: id) != nil ? id : nil
    }()

    /// true when the app and its widgets can share the login
    static var shared: Bool { groupID != nil }

    private static var store: UserDefaults { groupID.flatMap { UserDefaults(suiteName: $0) } ?? .standard }

    static var keys: Keys? {
        guard let d = store.data(forKey: storeKey), let k = try? JSONDecoder().decode(Keys.self, from: d), !k.base.isEmpty, !k.rt.isEmpty else { return nil }
        return k
    }

    static func save(_ k: Keys) {
        if let d = try? JSONEncoder().encode(k) { store.set(d, forKey: storeKey) }
    }

    static func signOut() { store.removeObject(forKey: storeKey) }

    private static let lock = NSLock()
    private static var waiting: [(String?) -> Void] = []

    /// a fresh 1-hour key (renewed when needed); nil when logged out or offline
    static func token(_ done: @escaping (String?) -> Void) {
        guard let k = keys else { done(nil); return }
        if !k.it.isEmpty && Date().timeIntervalSince1970 * 1000 < k.exp { done(k.it); return }
        lock.lock()
        waiting.append(done)
        let first = waiting.count == 1
        lock.unlock()
        guard first else { return }
        func finish(_ t: String?) {
            lock.lock(); let w = waiting; waiting = []; lock.unlock()
            w.forEach { $0(t) }
        }
        guard let u = URL(string: "https://securetoken.googleapis.com/v1/token?key=\(k.key)") else { finish(nil); return }
        var r = URLRequest(url: u)
        r.httpMethod = "POST"
        r.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        r.httpBody = Data("grant_type=refresh_token&refresh_token=\(k.rt.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? k.rt)".utf8)
        r.timeoutInterval = 10
        URLSession.shared.dataTask(with: r) { data, _, _ in
            guard let data = data, let j = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
                  let it = j["id_token"] as? String else { finish(nil); return }
            var n = keys ?? k
            n.it = it
            n.rt = (j["refresh_token"] as? String) ?? n.rt
            let secs = Double((j["expires_in"] as? String) ?? "") ?? (j["expires_in"] as? Double) ?? 3600
            n.exp = Date().timeIntervalSince1970 * 1000 + secs * 1000 - 120_000
            save(n)
            finish(it)
        }.resume()
    }

    /// a path in the account's folder ("live", "cfg", "park"), with a fresh key
    static func url(_ path: String, _ done: @escaping (URL?) -> Void) {
        guard let k = keys else { done(nil); return }
        withAuth(k.base + "/" + path + ".json", done)
    }

    /// add the key to a full database URL
    static func withAuth(_ url: String, _ done: @escaping (URL?) -> Void) {
        token { t in
            guard let t = t else { done(nil); return }
            let sep = url.contains("?") ? "&" : "?"
            done(URL(string: url + sep + "auth=" + (t.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? t)))
        }
    }

    /// the widgets' private copy (live / park), for when they can't share the login: /w/<the app's own code>
    static func widgetCopy(_ url: String, _ body: Any, method: String) {
        guard !syncCode.isEmpty, let k = keys, url.hasPrefix(k.base + "/") else { return }
        let path = String(url.dropFirst(k.base.count + 1))
        guard path == "live.json" || path == "park.json",
              let r0 = k.base.range(of: "/u/"), let data = try? JSONSerialization.data(withJSONObject: body),
              let u = URL(string: String(k.base[..<r0.lowerBound]) + "/w/" + syncCode + "/" + path) else { return }
        var r = URLRequest(url: u)
        r.httpMethod = method
        r.httpBody = data
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        r.timeoutInterval = 10
        URLSession.shared.dataTask(with: r).resume()
    }

    /// write to the database (PUT / PATCH) with the account's key.
    /// Trips, parked spot and settings that can't be sent (no signal) wait in an outbox and go when the signal is back;
    /// live readings don't wait (only the newest matter).
    static func send(_ url: String, _ body: Any, method: String) {
        if !shared { widgetCopy(url, body, method: method) }
        guard let data = try? JSONSerialization.data(withJSONObject: body) else { return }
        deliver(url, data, method) { ok in if ok { flush() } }
    }

    private static func deliver(_ url: String, _ data: Data, _ method: String, _ done: @escaping (Bool) -> Void) {
        let keep = !url.hasSuffix("/live.json")
        withAuth(url) { u in
            guard let u = u else { if keep { enqueue(url, data, method) }; done(false); return }
            var r = URLRequest(url: u)
            r.httpMethod = method
            r.httpBody = data
            r.setValue("application/json", forHTTPHeaderField: "Content-Type")
            r.timeoutInterval = 10
            URLSession.shared.dataTask(with: r) { _, resp, err in
                let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
                let ok = err == nil && (200..<300).contains(code)
                if !ok && keep && (err != nil || code >= 500) { enqueue(url, data, method) }
                done(ok)
            }.resume()
        }
    }

    // MARK: outbox (kept on the phone until it can be sent)
    private static let outboxKey = "hybrid.outbox"
    private static var flushing = false

    private static func enqueue(_ url: String, _ data: Data, _ method: String) {
        lock.lock(); defer { lock.unlock() }
        var box = (store.array(forKey: outboxKey) as? [[String: Any]]) ?? []
        box.removeAll { ($0["u"] as? String) == url && ($0["m"] as? String) == method }    // newest version only
        box.append(["u": url, "m": method, "d": data])
        if box.count > 60 { box.removeFirst(box.count - 60) }
        store.set(box, forKey: outboxKey)
    }

    /// send what was waiting (call when the signal is back, the app opens, or the car starts)
    static func flush() {
        lock.lock()
        guard !flushing, let box = store.array(forKey: outboxKey) as? [[String: Any]], !box.isEmpty else { lock.unlock(); return }
        flushing = true
        store.removeObject(forKey: outboxKey)
        lock.unlock()
        var left = box
        func next() {
            guard !left.isEmpty else { lock.lock(); flushing = false; lock.unlock(); return }
            let e = left.removeFirst()
            guard let u = e["u"] as? String, let m = e["m"] as? String, let d = e["d"] as? Data else { next(); return }
            deliver(u, d, m) { ok in
                if ok { next() } else {
                    // still no signal: what's left waits for next time (this one was put back by deliver)
                    for r in left { if let u = r["u"] as? String, let m = r["m"] as? String, let d = r["d"] as? Data { enqueue(u, d, m) } }
                    lock.lock(); flushing = false; lock.unlock()
                }
            }
        }
        next()
    }
}
