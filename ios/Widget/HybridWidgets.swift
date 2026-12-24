import SwiftUI
import WidgetKit

@main
struct HybridWidgets: WidgetBundle {
    var body: some Widget {
        HybridStatusWidget()
        PriusGlanceWidget()
        PriusTiresWidget()
        PriusFuelWidget()
        Prius12VWidget()
    }
}
