import ActivityKit
import Foundation

/// The live cards of older versions. The app doesn't start them any more; the types stay only so it can
/// find and remove a card an older version left behind (see LiveCard.swift).
struct HybridAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var mode: String          // EV, Assist, Engine, Charging, Idle, Regen, Ready
        var kw: Double?           // + = from the battery, - = into the battery
        var soc: Int?             // hybrid battery %
        var speed: Int?           // as shown in the app (matches the car's speedometer)
        var unit: String          // km/h or mph
        var coolant: Int?
        var coolUnit: String      // °C or °F
        var live: Bool            // false = adapter disconnected
        var tires: [Double]? = nil    // kPa: front-left, front-right, rear-left, rear-right
        var tireUnit: String = "psi"  // psi, kpa or bar (the app's setting)
        var tireLow: Double = 200     // kPa: below this a tire shows red
        var trip: TripInfo? = nil     // this drive so far
        var econ: String = "kmpl"     // kmpl, l100, mpg, mpguk (the app's setting)
        var v12: Double? = nil        // 12 V battery
        var doorsOpen: Int? = nil     // how many doors are open
        var moving: Bool = false
        var fan: Double? = nil        // hybrid battery cooling fan, %
        var bTemp: Double? = nil      // hottest hybrid battery sensor, °C
        var driveMode: String? = nil  // Normal, ECO, PWR, EV (once the app has learnt it)
        var page: String = "drive"    // the CarPlay card: which view it shows right now
        var pageStart: Date? = nil    // when that view came up …
        var pageEnd: Date? = nil      // … and when it turns to the next one (nil = it stays)
    }

    var name: String              // adapter name, e.g. IOS-Vlink
    var kind: String = "drive"    // drive, tires, trip, health
}

struct HybridCarAttributes: ActivityAttributes {
    typealias ContentState = HybridAttributes.ContentState
    var name: String
}

/// the current trip, same numbers as the app's trip screen
struct TripInfo: Codable, Hashable {
    var dist: Double      // km
    var t: Double         // seconds since the trip started
    var moveT: Double     // seconds moving
    var evT: Double       // seconds moving with the engine off
    var fuel: Double      // litres used
}

/// `syncCode` / `syncCodeOld` (the private online database folder for this car) are in SyncCode.swift,
/// which is not kept in git. This public version has no sync, so the build leaves them empty.

/// 12 V battery: with the car on it should be charging (13+ V; under 12.2 V means it isn't).
/// Parked, the OBD adapter reads lower than a meter on the battery, and the car keeps
/// drawing a little for a while after switch-off, so ~12 V is normal; only under 11.6 V is it low.
func v12OK(_ v: Double, live: Bool) -> Bool { live ? v >= 12.2 : v >= 11.6 }

/// tire pressure as the user wants to read it
func tireText(_ kpa: Double?, _ unit: String) -> String {
    guard let k = kpa else { return "—" }
    switch unit {
    case "kpa": return "\(Int(k.rounded()))"
    case "bar": return String(format: "%.1f", k / 100)
    default: return "\(Int((k / 6.89476).rounded()))"
    }
}

func tireUnitLabel(_ unit: String) -> String {
    switch unit {
    case "kpa": return "kPa"
    case "bar": return "bar"
    default: return "psi"
    }
}
