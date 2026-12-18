// Pupster HQ is a local desktop app with its database on this computer.
// The bundled runtime binds only to localhost. Account data stays outside the app.
import AppKit
import WebKit

@available(macOS 11.3, *)
final class HQDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, WKDownloadDelegate {
    private var window: NSWindow!
    private var web: WKWebView!
    private var server: Process?
    private var log: FileHandle?
    private var attempts = 0
    private var session: URLSession!
    private let origin = URL(string: "http://localhost:4387")!

    func applicationDidFinishLaunching(_ notification: Notification) {
        if let id = Bundle.main.bundleIdentifier,
           let other = NSRunningApplication.runningApplications(withBundleIdentifier: id)
            .first(where: { $0.processIdentifier != ProcessInfo.processInfo.processIdentifier }) {
            other.activate(options: [.activateAllWindows, .activateIgnoringOtherApps]); NSApp.terminate(nil); return
        }
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.userContentController.add(self, name: "pupsterPrint")
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self; web.uiDelegate = self
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1400, height: 900),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = "Pupster HQ"; window.minSize = NSSize(width: 760, height: 620); window.contentView = web
        window.center(); window.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true)
        buildMenu()
        let networking = URLSessionConfiguration.ephemeral
        networking.timeoutIntervalForRequest = 1; networking.timeoutIntervalForResource = 2
        networking.connectionProxyDictionary = [:] // Local health checks never go through a network proxy.
        session = URLSession(configuration: networking)
        web.loadHTMLString("<html><body style='font:18px system-ui;padding:60px;background:#f4f4f4'><h1>Pupster HQ</h1><p>Opening your workspace…</p></body></html>", baseURL: nil)
        checkExisting()
    }

    private func buildMenu() {
        let menu = NSMenu(); let item = NSMenuItem(); menu.addItem(item)
        let app = NSMenu(); app.addItem(withTitle: "Quit Pupster HQ", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q"); item.submenu = app
        let edit = NSMenuItem(); menu.addItem(edit); edit.title = "Edit"; let actions = NSMenu(title: "Edit")
        actions.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
        actions.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        actions.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        actions.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        actions.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a"); edit.submenu = actions
        let view = NSMenuItem(); menu.addItem(view); view.title = "View"; let viewMenu = NSMenu(title: "View")
        let reload = NSMenuItem(title: "Reload workspace", action: #selector(reloadWorkspace), keyEquivalent: "r"); reload.target = self; viewMenu.addItem(reload); view.submenu = viewMenu
        NSApp.mainMenu = menu
    }

    @objc private func reloadWorkspace() { web.load(URLRequest(url: origin)) }
    private func validHealth(_ data: Data?, _ response: URLResponse?) -> Bool {
        guard (response as? HTTPURLResponse)?.statusCode == 200, let data = data,
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              json["app"] as? String == "Pupster HQ",
              json["version"] as? String == Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String else { return false }
        return true
    }
    private func checkExisting() {
        session.dataTask(with: origin.appendingPathComponent("api/health")) { data, response, error in
            DispatchQueue.main.async {
                if self.validHealth(data, response) { self.reloadWorkspace(); return }
                if response != nil { self.fatalAlert("Local port 4387 is already in use by another service. Close it and reopen Pupster HQ."); return }
                self.startServer()
            }
        }.resume()
    }
    private func startServer() {
        guard let resources = Bundle.main.resourceURL else { fatalAlert("Pupster HQ resources are missing."); return }
        #if arch(arm64)
        let architecture = "arm64"
        #else
        let architecture = "x64"
        #endif
        let node = resources.appendingPathComponent("runtime/" + architecture + "/node")
        let app = resources.appendingPathComponent("HQ")
        let process = Process(); process.executableURL = node; process.arguments = [app.appendingPathComponent("server/local.mjs").path]
        process.currentDirectoryURL = app
        var environment = ProcessInfo.processInfo.environment; environment["PORT"] = "4387"; environment["HOST"] = "127.0.0.1"
        process.environment = environment
        do {
            let folder = FileManager.default.urls(for: .libraryDirectory, in: .userDomainMask)[0].appendingPathComponent("Logs/Pupster")
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
            let path = folder.appendingPathComponent("HQ.log")
            if !FileManager.default.fileExists(atPath: path.path) { FileManager.default.createFile(atPath: path.path, contents: nil, attributes: [.posixPermissions: 0o600]) }
            log = try FileHandle(forWritingTo: path); log?.seekToEndOfFile()
            process.standardOutput = log; process.standardError = log
            try process.run(); server = process; pollReady()
        } catch { fatalAlert("Pupster HQ could not start. " + error.localizedDescription) }
    }
    private func pollReady() {
        attempts += 1
        session.dataTask(with: origin.appendingPathComponent("api/health")) { data, response, error in
            DispatchQueue.main.async {
                if self.validHealth(data, response) { self.reloadWorkspace(); return }
                if self.attempts >= 60 || self.server?.isRunning == false { self.fatalAlert("The local workspace did not start. Details are in Library/Logs/Pupster/HQ.log in your user folder."); return }
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { self.pollReady() }
            }
        }.resume()
    }
    private func isLocal(_ url: URL) -> Bool { url.scheme == "http" && url.host == "localhost" && url.port == 4387 && url.user == nil && url.password == nil }
    private func fatalAlert(_ text: String) { let alert = NSAlert(); alert.messageText = "Pupster HQ"; alert.informativeText = text; alert.runModal(); NSApp.terminate(nil) }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ notification: Notification) { session?.invalidateAndCancel(); if server?.isRunning == true { server?.terminate() }; try? log?.close() }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if url.scheme == "about" { decisionHandler(.allow); return }
        if isLocal(url) || url.scheme == "blob" {
            if action.shouldPerformDownload { decisionHandler(.download) }
            else if action.targetFrame == nil { web.load(action.request); decisionHandler(.cancel) }
            else { decisionHandler(.allow) }
        } else { if url.scheme == "https" || url.scheme == "mailto" { NSWorkspace.shared.open(url) }; decisionHandler(.cancel) }
    }
    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        let attachment = (response.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition")?.lowercased().hasPrefix("attachment") == true
        decisionHandler(attachment || !response.canShowMIMEType ? .download : .allow)
    }
    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let panel = NSSavePanel(); panel.nameFieldStringValue = URL(fileURLWithPath: suggestedFilename).lastPathComponent
        panel.beginSheetModal(for: window) { result in completionHandler(result == .OK ? panel.url : nil) }
    }
    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) { let alert = NSAlert(); alert.messageText = "Download did not finish"; alert.informativeText = error.localizedDescription; alert.runModal() }
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel(); panel.canChooseFiles = true; panel.canChooseDirectories = false; panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.beginSheetModal(for: window) { result in completionHandler(result == .OK ? panel.urls : nil) }
    }
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) { let alert = NSAlert(); alert.messageText = "Pupster HQ"; alert.informativeText = message; alert.runModal(); completionHandler() }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) { let alert = NSAlert(); alert.messageText = "Pupster HQ"; alert.informativeText = message; alert.addButton(withTitle: "Continue"); alert.addButton(withTitle: "Cancel"); completionHandler(alert.runModal() == .alertFirstButtonReturn) }
    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) { let alert = NSAlert(); alert.messageText = "Pupster HQ"; alert.informativeText = prompt; let input = NSTextField(string: defaultText ?? ""); input.frame = NSRect(x: 0, y: 0, width: 320, height: 24); alert.accessoryView = input; alert.addButton(withTitle: "Save"); alert.addButton(withTitle: "Cancel"); completionHandler(alert.runModal() == .alertFirstButtonReturn ? input.stringValue : nil) }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "pupsterPrint", message.frameInfo.isMainFrame,
              message.frameInfo.securityOrigin.host == "localhost", message.frameInfo.securityOrigin.port == 4387 else { return }
        let operation = web.printOperation(with: NSPrintInfo.shared); operation.showsPrintPanel = true; operation.showsProgressPanel = true; operation.run()
    }
}

// Keep the delegate alive for the entire application event loop.
let app = NSApplication.shared
app.setActivationPolicy(.regular)
let delegate = HQDelegate()
app.delegate = delegate
app.run()
