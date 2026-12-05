import Observation
import SwiftUI
import UIKit

enum MealPilotTab: String, CaseIterable {
    case discover, recipes, shopping, week, profile

    var title: String {
        switch self {
        case .discover: "Entdecken"
        case .recipes: "Rezepte"
        case .shopping: "Einkauf"
        case .week: "Woche"
        case .profile: "Profil"
        }
    }

    var icon: String {
        switch self {
        case .discover: "house"
        case .recipes: "book"
        case .shopping: "basket"
        case .week: "calendar"
        case .profile: "person.crop.circle"
        }
    }
}

@MainActor
@Observable
final class MealPilotNavigation {
    var selectedTab: MealPilotTab?
    @ObservationIgnored weak var browser: MealPilotBrowser?

    func select(_ tab: MealPilotTab) {
        browser?.select(tab)
    }
}

@MainActor
enum MealPilotTheme {
    // Matches the website canvas, including WebKit's overscroll area.
    static let canvas = UIColor(red: 245.0 / 255, green: 248.0 / 255, blue: 239.0 / 255, alpha: 1)
    static let accent = Color(red: 23.0 / 255, green: 77.0 / 255, blue: 33.0 / 255)
}

struct MealPilotShell: View {
    @State private var navigation = MealPilotNavigation()
    @State private var keyboardVisible = false

    var body: some View {
        MealPilotWebView(navigation: navigation)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background {
                Color(uiColor: MealPilotTheme.canvas).ignoresSafeArea()
            }
            .overlay(alignment: .bottom) {
                if let selected = navigation.selectedTab, !keyboardVisible {
                    MealPilotTabBar(selected: selected, select: navigation.select)
                        .frame(maxWidth: 520)
                        .padding(.horizontal, 12)
                        .padding(.bottom, 6)
                }
            }
            .tint(MealPilotTheme.accent)
            .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in
                keyboardVisible = true
            }
            .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)) { _ in
                keyboardVisible = false
            }
    }
}

private struct MealPilotTabBar: View {
    let selected: MealPilotTab
    let select: (MealPilotTab) -> Void

    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Namespace private var selection

    var body: some View {
        material
            .animation(reduceMotion ? nil : .spring(response: 0.34, dampingFraction: 0.84), value: selected)
            .sensoryFeedback(.selection, trigger: selected)
    }

    @ViewBuilder private var material: some View {
        if #available(iOS 26, *) {
            buttons.glassEffect(.regular.interactive(), in: Capsule())
        } else {
            buttons.background(.regularMaterial, in: Capsule())
        }
    }

    private var buttons: some View {
        HStack(spacing: 2) {
            ForEach(MealPilotTab.allCases, id: \.self) { tab in
                Button {
                    select(tab)
                } label: {
                    VStack(spacing: 4) {
                        Image(systemName: tab.icon)
                            .font(.system(size: 19, weight: selected == tab ? .semibold : .medium))
                        if !dynamicTypeSize.isAccessibilitySize {
                            Text(tab.title)
                                .font(.caption2.weight(.semibold))
                                .lineLimit(1)
                                .minimumScaleFactor(0.75)
                        }
                    }
                    .frame(maxWidth: .infinity)
                    .frame(height: 52)
                    .contentShape(Capsule())
                    .foregroundStyle(selected == tab ? MealPilotTheme.accent : Color.primary)
                    .background {
                        if selected == tab {
                            Capsule()
                                .fill(MealPilotTheme.accent.opacity(0.16))
                                .matchedGeometryEffect(id: "selection", in: selection)
                        }
                    }
                }
                .buttonStyle(.plain)
                .accessibilityLabel(tab == .week ? "Wochenplan" : tab.title)
                .accessibilityAddTraits(selected == tab ? .isSelected : [])
            }
        }
        .padding(5)
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Hauptnavigation")
    }
}
