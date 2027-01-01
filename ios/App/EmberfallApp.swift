import AVFoundation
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
        w.rootViewController = GameController()
        w.overrideUserInterfaceStyle = .dark
        w.makeKeyAndVisible()
        window = w
    }
}

/// WebKit keeps a strong hold on its message handler; this one lets the screen go.
private final class Ears: NSObject, WKScriptMessageHandler {
    weak var to: GameController?
    init(_ to: GameController) { self.to = to }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard m.frameInfo.isMainFrame, let b = m.body as? [String: Any], let op = b["op"] as? String else { return }
        to?.hear(op, b["v"] as? String ?? "")
    }
}

/// Shows the game full screen from the files inside the app. Works with no internet.
final class GameController: UIViewController, WKNavigationDelegate {
    private var web: WKWebView!
    private let saveKey = "save"
    private let light = UIImpactFeedbackGenerator(style: .light)
    private let medium = UIImpactFeedbackGenerator(style: .medium)
    private let heavy = UIImpactFeedbackGenerator(style: .heavy)
    private let note = UINotificationFeedbackGenerator()
    private let tap = UISelectionFeedbackGenerator()
    private var lastBuzz = Date.distantPast

    override func loadView() {
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        // the page talks to window.EMB. If iOS cleared the page's own storage, the copy kept by the app is put back first.
        let kept = UserDefaults.standard.string(forKey: saveKey) ?? ""
        let start = """
        (function(){window.EMB={send:function(op,v){window.webkit.messageHandlers.emb.postMessage({op:op,v:String(v==null?'':v)})}};
        try{var k=\(GameController.quote(kept));if(k&&!localStorage.getItem('emberfall1'))localStorage.setItem('emberfall1',k)}catch(e){}})();
        """
        cfg.userContentController.addUserScript(WKUserScript(source: start, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        cfg.userContentController.add(Ears(self), name: "emb")
        web = WKWebView(frame: .zero, configuration: cfg)
        web.navigationDelegate = self
        let night = UIColor(red: 12 / 255, green: 28 / 255, blue: 34 / 255, alpha: 1)
        web.isOpaque = false
        web.backgroundColor = night
        web.scrollView.backgroundColor = night
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.bounces = false
        web.scrollView.isScrollEnabled = false
        web.scrollView.pinchGestureRecognizer?.isEnabled = false
        web.allowsLinkPreview = false
        view = web
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        // game sound mixes with your own music and follows the silent switch
        try? AVAudioSession.sharedInstance().setCategory(.ambient, options: [.mixWithOthers])
        UIApplication.shared.isIdleTimerDisabled = true
        load()
    }

    private func load() {
        guard let dir = Bundle.main.url(forResource: "www", withExtension: nil) else { return }
        web.loadFileURL(dir.appendingPathComponent("index.html"), allowingReadAccessTo: dir)
    }

    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { false }
    // the first swipe from the edge belongs to the game, the second one to iOS
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all }

    fileprivate func hear(_ op: String, _ v: String) {
        switch op {
        case "save": if v.count < 400_000 { UserDefaults.standard.set(v, forKey: saveKey) }
        case "buzz": buzz(v)
        default: break
        }
    }

    private func buzz(_ kind: String) {
        let now = Date()
        guard now.timeIntervalSince(lastBuzz) > 0.09 else { return }
        lastBuzz = now
        switch kind {
        case "tap": tap.selectionChanged()
        case "light": light.impactOccurred()
        case "medium": medium.impactOccurred()
        case "heavy": heavy.impactOccurred()
        case "good": note.notificationOccurred(.success)
        case "bad": note.notificationOccurred(.error)
        default: break
        }
    }

    private static func quote(_ s: String) -> String {
        guard let d = try? JSONSerialization.data(withJSONObject: [s]), let a = String(data: d, encoding: .utf8) else { return "\"\"" }
        return String(a.dropFirst().dropLast())
    }

    #if targetEnvironment(simulator)
    // the build's own check: start as a knight and let auto battle play
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard ProcessInfo.processInfo.arguments.contains("--demo") else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 6) {
            webView.evaluateJavaScript("document.getElementById('go').click();document.querySelector('[data-a=\"cls:knight\"]')&&document.querySelector('[data-a=\"cls:knight\"]').click();document.querySelector('[data-a=clsok]')&&document.querySelector('[data-a=clsok]').click();setTimeout(function(){setAuto(true)},1500)", completionHandler: nil)
        }
    }
    #endif

    // the app only ever shows its own page
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = action.request.url, !u.isFileURL, u.scheme != "about" else { decisionHandler(.allow); return }
        if u.scheme == "https" { UIApplication.shared.open(u) }
        decisionHandler(.cancel)
    }
    // iOS may clear a page from memory: start it again
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { load() }
}
