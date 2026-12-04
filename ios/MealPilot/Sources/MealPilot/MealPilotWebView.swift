import SwiftUI
import UIKit
import WebKit

struct MealPilotWebView: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> MealPilotBrowser {
        MealPilotBrowser()
    }

    func updateUIViewController(_ controller: MealPilotBrowser, context: Context) {}
}

final class MealPilotBrowser: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private static let home = URL(string: "https://www.mealpilots.de/")!
    private static let hosts = ["mealpilots.de", "www.mealpilots.de"]
    private static let printMessage = "mealPilotPrint"

    private let refresh = UIRefreshControl()
    private var lastURL = home
    private var receivedPage = false

    private lazy var browser: WKWebView = {
        let controller = WKUserContentController()
        controller.add(PrintHandler(browser: self), name: Self.printMessage)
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

        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .default()
        configuration.userContentController = controller

        let browser = WKWebView(frame: .zero, configuration: configuration)
        browser.navigationDelegate = self
        browser.uiDelegate = self
        browser.allowsBackForwardNavigationGestures = true
        browser.underPageBackgroundColor = .systemBackground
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
        var state = UIContentUnavailableConfiguration.empty()
        state.image = UIImage(systemName: "wifi.exclamationmark")
        state.text = "Meal Pilot ist gerade nicht erreichbar"
        state.secondaryText = "Prüfe deine Internetverbindung und versuche es erneut."
        state.button = .filled()
        state.button.title = "Erneut versuchen"
        state.buttonProperties.primaryAction = UIAction { [weak self] _ in self?.loadPage() }
        contentUnavailableConfiguration = state
    }

    fileprivate func printPage(from message: WKScriptMessage) {
        guard message.name == Self.printMessage, message.frameInfo.isMainFrame,
              let url = message.frameInfo.request.url, Self.isMealPilotURL(url),
              view.window != nil, UIPrintInteractionController.isPrintingAvailable else { return }

        let printer = UIPrintInteractionController.shared
        let info = UIPrintInfo(dictionary: nil)
        info.jobName = "Meal Pilot"
        info.orientation = (message.body as? Bool) == true ? .landscape : .portrait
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
private final class PrintHandler: NSObject, WKScriptMessageHandler {
    private weak var browser: MealPilotBrowser?

    init(browser: MealPilotBrowser) {
        self.browser = browser
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        browser?.printPage(from: message)
    }
}
