import SwiftUI
import UIKit
import WebKit

struct MealPilotWebView: UIViewControllerRepresentable {
    let navigation: MealPilotNavigation

    func makeUIViewController(context: Context) -> MealPilotBrowser {
        MealPilotBrowser(navigation: navigation)
    }

    func updateUIViewController(_ controller: MealPilotBrowser, context: Context) {}
}

final class MealPilotBrowser: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private static let home = URL(string: "https://www.mealpilots.de/")!
    private static let hosts = ["mealpilots.de", "www.mealpilots.de"]
    private static let printMessage = "mealPilotPrint"
    private static let navigationMessage = "mealPilotNavigation"
    private static let navigationWorld = WKContentWorld.world(name: "MealPilotApp")

    private let navigation: MealPilotNavigation
    private let refresh = UIRefreshControl()
    private var lastURL = home
    private var receivedPage = false

    init(navigation: MealPilotNavigation) {
        self.navigation = navigation
        super.init(nibName: nil, bundle: nil)
        navigation.browser = self
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("init(coder:) is unavailable")
    }

    private lazy var browser: WKWebView = {
        let controller = WKUserContentController()
        let messages = PageMessageHandler(browser: self)
        controller.add(messages, name: Self.printMessage)
        controller.addUserScript(WKUserScript(
            source: """
                window.print = () => {
                    const landscape = document.querySelector('.print-shell.print-landscape') !== null;
                    window.webkit.messageHandlers.mealPilotPrint.postMessage(landscape);
                };
                """,
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        ))
        if let source = Self.navigationScript() {
            controller.add(messages, contentWorld: Self.navigationWorld, name: Self.navigationMessage)
            controller.addUserScript(WKUserScript(
                source: source,
                injectionTime: .atDocumentEnd,
                forMainFrameOnly: true,
                in: Self.navigationWorld
            ))
        }

        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .default()
        configuration.userContentController = controller

        let browser = WKWebView(frame: .zero, configuration: configuration)
        browser.navigationDelegate = self
        browser.uiDelegate = self
        browser.allowsBackForwardNavigationGestures = true
        browser.backgroundColor = MealPilotTheme.canvas
        browser.underPageBackgroundColor = MealPilotTheme.canvas
        browser.scrollView.backgroundColor = MealPilotTheme.canvas
        browser.scrollView.keyboardDismissMode = .interactive
        browser.scrollView.refreshControl = refresh
        browser.scrollView.alwaysBounceVertical = true
        return browser
    }()

    override func loadView() {
        view = browser
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        refresh.addTarget(self, action: #selector(reloadPage), for: .valueChanged)
        loadPage()
    }

    private static func navigationScript() -> String? {
        guard let scriptURL = Bundle.main.url(forResource: "MealPilotNavigation", withExtension: "js"),
              let swipeURL = Bundle.main.url(forResource: "MealPilotSwipe", withExtension: "js"),
              let styleURL = Bundle.main.url(forResource: "MealPilotAppearance", withExtension: "css"),
              let script = try? String(contentsOf: scriptURL, encoding: .utf8),
              let swipeScript = try? String(contentsOf: swipeURL, encoding: .utf8),
              let style = try? String(contentsOf: styleURL, encoding: .utf8),
              let encodedStyle = try? JSONEncoder().encode(style) else { return nil }
        return """
            (() => {
                const appearance = document.createElement('style');
                appearance.textContent = \(String(decoding: encodedStyle, as: UTF8.self));
                document.head.append(appearance);
                document.documentElement.dataset.mealpilotIos = '';
            })();
            \(script)
            \(swipeScript)
            """
    }

    func select(_ tab: MealPilotTab) {
        guard let url = browser.url, Self.isMealPilotURL(url) else { return }
        browser.callAsyncJavaScript(
            "return window.mealPilotNavigation?.select(tab);",
            arguments: ["tab": tab.rawValue],
            in: nil,
            in: Self.navigationWorld,
            completionHandler: nil
        )
    }

    @objc private func reloadPage() {
        if browser.reload() == nil {
            loadPage()
        }
    }

    private func loadPage() {
        if !receivedPage || contentUnavailableConfiguration != nil {
            contentUnavailableConfiguration = UIContentUnavailableConfiguration.loading()
        }
        browser.load(URLRequest(url: lastURL, timeoutInterval: 30))
    }

    private static func isMealPilotURL(_ url: URL) -> Bool {
        url.scheme == "https" && hosts.contains(url.host ?? "") && (url.port == nil || url.port == 443)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard action.targetFrame?.isMainFrame == true else { return .allow }
        guard let url = action.request.url else { return .cancel }
        if Self.isMealPilotURL(url) { return .allow }
        openExternalLink(url, from: action)
        return .cancel
    }

    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for action: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        guard let url = action.request.url else { return nil }
        if Self.isMealPilotURL(url) {
            webView.load(action.request)
        } else {
            openExternalLink(url, from: action)
        }
        return nil
    }

    private func openExternalLink(_ url: URL, from action: WKNavigationAction) {
        guard action.navigationType == .linkActivated,
              ["https", "http", "mailto", "tel"].contains(url.scheme ?? "") else { return }
        UIApplication.shared.open(url)
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        guard response.isForMainFrame else { return .allow }
        guard let url = response.response.url, Self.isMealPilotURL(url),
              let http = response.response as? HTTPURLResponse,
              (200..<400).contains(http.statusCode), response.canShowMIMEType else {
            showConnectionError()
            return .cancel
        }
        return .allow
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if let url = webView.url, Self.isMealPilotURL(url) {
            lastURL = url
        }
        receivedPage = true
        refresh.endRefreshing()
        contentUnavailableConfiguration = nil
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation pending: WKNavigation!) {
        navigation.selectedTab = nil
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: any Error) {
        handleNavigationError(error)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: any Error) {
        handleNavigationError(error)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        showConnectionError()
    }

    private func handleNavigationError(_ error: any Error) {
        let failure = error as NSError
        guard failure.domain != NSURLErrorDomain || failure.code != NSURLErrorCancelled else { return }
        showConnectionError()
    }

    private func showConnectionError() {
        refresh.endRefreshing()
        navigation.selectedTab = nil
        var state = UIContentUnavailableConfiguration.empty()
        state.image = UIImage(systemName: "wifi.exclamationmark")
        state.text = "Meal Pilot ist gerade nicht erreichbar"
        state.secondaryText = "Prüfe deine Internetverbindung und versuche es erneut."
        state.button = .filled()
        state.button.title = "Erneut versuchen"
        state.buttonProperties.primaryAction = UIAction { [weak self] _ in self?.loadPage() }
        contentUnavailableConfiguration = state
    }

    fileprivate func receive(_ message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame,
              let url = message.frameInfo.request.url, Self.isMealPilotURL(url) else { return }
        switch message.name {
        case Self.navigationMessage:
            navigation.selectedTab = (message.body as? String).flatMap(MealPilotTab.init(rawValue:))
        case Self.printMessage:
            printPage(landscape: (message.body as? Bool) == true)
        default:
            break
        }
    }

    private func printPage(landscape: Bool) {
        guard view.window != nil, UIPrintInteractionController.isPrintingAvailable else { return }

        let printer = UIPrintInteractionController.shared
        let info = UIPrintInfo(dictionary: nil)
        info.jobName = "Meal Pilot"
        info.orientation = landscape ? .landscape : .portrait
        printer.printInfo = info
        printer.printFormatter = browser.viewPrintFormatter()
        if traitCollection.userInterfaceIdiom == .pad {
            printer.present(from: browser.bounds, in: browser, animated: true)
        } else {
            printer.present(animated: true)
        }
    }
}

@MainActor
private final class PageMessageHandler: NSObject, WKScriptMessageHandler {
    private weak var browser: MealPilotBrowser?

    init(browser: MealPilotBrowser) {
        self.browser = browser
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        browser?.receive(message)
    }
}
