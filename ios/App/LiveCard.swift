import ActivityKit
import Foundation

/// The app no longer has live cards (Live Activities): once the app was closed they only showed
/// frozen numbers. This just removes a card that an older version left on the lock screen.
func endOldLiveCards() {
    for a in Activity<HybridAttributes>.activities {
        Task { await a.end(nil, dismissalPolicy: .immediate) }
    }
    for a in Activity<HybridCarAttributes>.activities {
        Task { await a.end(nil, dismissalPolicy: .immediate) }
    }
}
