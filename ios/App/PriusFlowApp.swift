import UIKit
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, configurationForConnecting session: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let c = UISceneConfiguration(name: nil, sessionRole: session.role)
        c.delegateClass = SceneDelegate.self
        return c
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let s = scene as? UIWindowScene else { return }
        let w = UIWindow(windowScene: s)
        w.rootViewController = FlowController()
        w.overrideUserInterfaceStyle = .dark
        w.makeKeyAndVisible()
        window = w
    }
}

/// WebKit keeps a strong hold on its message handler; this one lets the screen go.
private final class Ears: NSObject, WKScriptMessageHandler {
    weak var to: FlowController?
    init(_ to: FlowController) { self.to = to }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard m.frameInfo.isMainFrame, let b = m.body as? [String: Any], let op = b["op"] as? String else { return }
        to?.hear(op, b["v"])
    }
}

/// Shows Prius Flow full screen from the files inside the app. Works with no internet.
final class FlowController: UIViewController, WKNavigationDelegate {
    private var web: WKWebView!
    private let adapter = Adapter()

    override func loadView() {
        let cfg = WKWebViewConfiguration(), info = UIDevice.current
        let about = "\(info.model), iOS \(info.systemVersion), app \(Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "")"
        // the page talks to window.PF, the same way it does in the Android app
        let shim = """
        (function(){var s=function(op,v){window.webkit.messageHandlers.pf.postMessage({op:op,v:v==null?null:v})};
        window.PF={ios:true,on:true,about:function(){return \(FlowController.quote(about))},bluetoothOn:function(){return PF.on},look:function(v){s('look',!!v)},open:function(v){s('open',v)},write:function(v){s('write',v)},close:function(){s('close')},awake:function(v){s('awake',!!v)},bluetooth:function(){s('settings')}}})();
        """
        cfg.userContentController.addUserScript(WKUserScript(source: shim, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        #if DEBUG
        // the build's own check: hold the best graphics level and write its speed and any graphics error on the screen
        if ProcessInfo.processInfo.arguments.contains("--best") {
            let probe = """
            (function(){localStorage.setItem('flow1',JSON.stringify({draw:'best',g31:1,scene:'coast',theme:'\(ProcessInfo.processInfo.arguments.contains("--light") ? "light" : "dark")',smooth:'\(ProcessInfo.processInfo.arguments.contains("--plain") ? "off" : "on")'}));var e=[],n=0,t=Date.now(),w=console.warn;console.warn=function(m){e.push('warn '+m);w.apply(console,arguments)};
            window.onerror=function(m,s,l){e.push(m+' line '+l)};function f(){n++;requestAnimationFrame(f)}requestAnimationFrame(f);
            setInterval(function(){var d=document.getElementById('probe');if(!d){d=document.createElement('pre');d.id='probe';d.style.cssText='position:fixed;left:8px;top:40%;z-index:99;color:#fff;background:#000;font:16px monospace;white-space:pre-wrap;max-width:90%';document.body.appendChild(d)}
            var g=document.createElement('canvas').getContext('webgl'),x=g&&g.getExtension('WEBGL_debug_renderer_info');d.textContent='best '+document.body.classList.contains('night')+' | '+(n*1000/(Date.now()-t)).toFixed(1)+' fps '+(window.View?View.smooth():'')+' | '+(g?g.getParameter(x?x.UNMASKED_RENDERER_WEBGL:g.RENDERER):'no webgl')+' | errors '+e.length+' '+e.slice(0,2).join(' / ');if(g){var q=g.getExtension('WEBGL_lose_context');q&&q.loseContext()}n=0;t=Date.now()},5000)})();
            """
            cfg.userContentController.addUserScript(WKUserScript(source: probe, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        #endif
        cfg.userContentController.add(Ears(self), name: "pf")
        web = WKWebView(frame: .zero, configuration: cfg)
        web.navigationDelegate = self
        let ground = UIColor(red: 4 / 255, green: 8 / 255, blue: 10 / 255, alpha: 1)
        web.isOpaque = false
        web.backgroundColor = ground
        web.scrollView.backgroundColor = ground
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.bounces = false
        view = web
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        adapter.tell = { [weak self] what, data in self?.tell(what, data) }
        adapter.power = { [weak self] on in self?.web.evaluateJavaScript("window.PF&&(PF.on=\(on))", completionHandler: nil) }
        NotificationCenter.default.addObserver(self, selector: #selector(back), name: UIApplication.didBecomeActiveNotification, object: nil)
        load()
    }
    private func load() {
        guard let dir = Bundle.main.url(forResource: "www", withExtension: nil) else { return }
        web.loadFileURL(dir.appendingPathComponent("index.html"), allowingReadAccessTo: dir)
    }
    @objc private func back() { tell("show", nil) }

    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }

    fileprivate func hear(_ op: String, _ v: Any?) {
        switch op {
        case "look": adapter.look(v as? Bool ?? false)
        case "open": if let id = v as? String { adapter.open(id) }
        case "write": if let s = v as? String { adapter.write(s) }
        case "close": adapter.close()
        case "awake": UIApplication.shared.isIdleTimerDisabled = v as? Bool ?? false
        case "settings": if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) }
        default: break
        }
    }

    private static func quote(_ s: String) -> String {
        guard let d = try? JSONSerialization.data(withJSONObject: [s]), let a = String(data: d, encoding: .utf8) else { return "\"\"" }
        return String(a.dropFirst().dropLast())
    }
    private func tell(_ what: String, _ data: Any?) {
        var d = "null"
        if let s = data as? String { d = FlowController.quote(s) }
        else if let o = data, JSONSerialization.isValidJSONObject(o), let j = try? JSONSerialization.data(withJSONObject: o), let s = String(data: j, encoding: .utf8) { d = s }
        web.evaluateJavaScript("window.flowOn&&flowOn('\(what)',\(d))", completionHandler: nil)
    }

    #if targetEnvironment(simulator)
    // the build's own check: open the app and play the demo drive
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard ProcessInfo.processInfo.arguments.contains("--demo") else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { webView.evaluateJavaScript("document.getElementById('sDemo').click()", completionHandler: nil) }
    }
    #endif

    // links open in Safari; the app itself only ever shows its own page
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = action.request.url, !u.isFileURL, u.scheme != "about" else { decisionHandler(.allow); return }
        if u.scheme == "https" { UIApplication.shared.open(u) }
        decisionHandler(.cancel)
    }
    // iOS may clear a page from memory: start it again
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { adapter.close(); load() }
}
