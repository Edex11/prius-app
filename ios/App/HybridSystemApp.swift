import SwiftUI
import UIKit

@main
struct HybridSystemApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    var body: some Scene {
        WindowGroup {
            WebContainer()
                .ignoresSafeArea()
                .background(Color.black)
                .preferredColorScheme(.dark)
                .onOpenURL { url in openFromWidget(url) }
        }
    }
}

final class AppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        endOldLiveCards()
        _ = BLEBridge.shared
        return true
    }
}

struct WebContainer: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> WebViewController { WebViewController() }
    func updateUIViewController(_ uiViewController: WebViewController, context: Context) {}
}

/// a tap on a widget: hybridsystem://open?to=tires|fuel|battery|coolant|dash
private func openFromWidget(_ url: URL) {
    let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
    guard url.scheme == "hybridsystem",
          let to = items.first(where: { $0.name == "to" })?.value,
          to.allSatisfy({ $0.isLetter }) else { return }
    if to == "park" {
        // the "Parked here" widget: walking directions back to the car
        let ll = (items.first(where: { $0.name == "ll" })?.value ?? "").split(separator: ",").compactMap { Double($0) }
        ParkSpot.openInMaps(lat: ll.count == 2 ? ll[0] : nil, lon: ll.count == 2 ? ll[1] : nil)
        return
    }
    let js = "window.__nbOpen&&__nbOpen('\(to)')"
    // the page may still be starting up after a cold launch: try now and again a moment later
    BLEBridge.shared.js(js)
    DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { BLEBridge.shared.js(js) }
}
