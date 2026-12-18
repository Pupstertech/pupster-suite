// Sprocket is a local, prepared-answer assistant. Chats live in the local
// server's SQLite database, independently of the WebKit browsing session.
// There is deliberately no JavaScript-to-native message bridge.
import AppKit
import WebKit
import Darwin

@available(macOS 11.3, *)
final class AssistantDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    private struct Readiness: Decodable {
        let app: String
        let version: String
        let port: Int
        let pid: Int
    }

    private let appName = "Pupster Assistant"
    private let appVersion = "0.2.0"
    private let bundleID = "co.nz.pupster.assistant"
    private let launchToken = UUID().uuidString + UUID().uuidString
    private var window: NSWindow!
    private var web: WKWebView!
    private var server: Process?
    private var stdoutPipe: Pipe?
    private var log: FileHandle?
    private var readinessTimer: Timer?
    private var readinessBuffer = Data()
    private var serverPort: Int?
    private var ready = false
    private var closing = false
    private var failed = false
    private let readinessLimit = 16_384

    func applicationDidFinishLaunching(_ notification: Notification) {
        // Only activate a known instance of this app. Never reuse a service
        // discovered at a shared or fixed local port.
        if let other = NSRunningApplication.runningApplications(withBundleIdentifier: bundleID)
            .first(where: { $0.processIdentifier != ProcessInfo.processInfo.processIdentifier }) {
            other.activate(options: [.activateAllWindows, .activateIgnoringOtherApps])
            NSApp.terminate(nil)
            return
        }

        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        configuration.preferences.javaScriptCanOpenWindowsAutomatically = false
        web = WKWebView(frame: .zero, configuration: configuration)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = false

        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1200, height: 820),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
        window.title = "Sprocket | Pupster Assistant"
        window.minSize = NSSize(width: 820, height: 600)
        window.contentView = web
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        buildMenu()
        web.loadHTMLString("""
            <!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head>
            <body style="font:18px -apple-system,sans-serif;padding:56px;background:#f7f7f4;color:#26342b">
            <h1>Sprocket</h1><p>Opening Pupster Assistant on this computer…</p></body></html>
            """, baseURL: nil)
        startServer()
    }

    private func buildMenu() {
        let main = NSMenu()
        let appItem = NSMenuItem()
        let appMenu = NSMenu(title: appName)
        appMenu.addItem(withTitle: "Quit Pupster Assistant", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu
        main.addItem(appItem)

        let editItem = NSMenuItem()
        editItem.title = "Edit"
        let edit = NSMenu(title: "Edit")
        edit.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
        let redo = edit.addItem(withTitle: "Redo", action: Selector(("redo:")), keyEquivalent: "z")
        redo.keyEquivalentModifierMask = [.command, .shift]
        edit.addItem(.separator())
        edit.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = edit
        main.addItem(editItem)

        let viewItem = NSMenuItem()
        viewItem.title = "View"
        let view = NSMenu(title: "View")
        let reload = view.addItem(withTitle: "Reload Assistant", action: #selector(reloadAssistant), keyEquivalent: "r")
        reload.target = self
        viewItem.submenu = view
        main.addItem(viewItem)
        NSApp.mainMenu = main
    }

    @objc private func reloadAssistant() {
        guard ready, !closing, !failed, let origin = originURL else { return }
        web.load(URLRequest(url: origin))
    }

    private var originURL: URL? {
        guard let port = serverPort else { return nil }
        return URL(string: "http://127.0.0.1:\(port)/")
    }

    private func openLog() throws -> FileHandle {
        let manager = FileManager.default
        let folder = manager.urls(for: .libraryDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Logs/Pupster", isDirectory: true)
        try manager.createDirectory(at: folder, withIntermediateDirectories: true,
                                    attributes: [.posixPermissions: 0o700])
        let attributes = try manager.attributesOfItem(atPath: folder.path)
        guard (attributes[.type] as? FileAttributeType) == .typeDirectory else {
            throw NSError(domain: "PupsterAssistant", code: 1,
                          userInfo: [NSLocalizedDescriptionKey: "The Pupster log folder is not a directory."])
        }
        try manager.setAttributes([.posixPermissions: 0o700], ofItemAtPath: folder.path)
        let path = folder.appendingPathComponent("Assistant.log").path
        // O_NOFOLLOW avoids replacing or writing through a log-file symlink.
        let descriptor = Darwin.open(path, O_WRONLY | O_APPEND | O_CREAT | O_NOFOLLOW, mode_t(0o600))
        guard descriptor >= 0 else { throw NSError(domain: NSPOSIXErrorDomain, code: Int(errno)) }
        var status = stat()
        guard fstat(descriptor, &status) == 0,
              (status.st_mode & mode_t(S_IFMT)) == mode_t(S_IFREG),
              fchmod(descriptor, mode_t(0o600)) == 0 else {
            let code = errno
            Darwin.close(descriptor)
            throw NSError(domain: NSPOSIXErrorDomain, code: Int(code))
        }
        return FileHandle(fileDescriptor: descriptor, closeOnDealloc: true)
    }

    private func startServer() {
        guard let resources = Bundle.main.resourceURL else {
            fail("The application resources are missing. Reinstall Pupster Assistant.")
            return
        }
        #if arch(arm64)
        let architecture = "arm64"
        #else
        let architecture = "x64"
        #endif
        let runtime = resources.appendingPathComponent("runtime/\(architecture)/node")
        let source = resources.appendingPathComponent("Assistant", isDirectory: true)
        let script = source.appendingPathComponent("server/local.mjs")
        guard FileManager.default.isExecutableFile(atPath: runtime.path),
              FileManager.default.fileExists(atPath: script.path) else {
            fail("The bundled local runtime or assistant files are missing. Rebuild or reinstall Pupster Assistant.")
            return
        }

        let process = Process()
        process.executableURL = runtime
        process.arguments = [script.path]
        process.currentDirectoryURL = source
        var environment = ProcessInfo.processInfo.environment
        // A parent shell must not inject Node modules or startup code.
        environment.removeValue(forKey: "NODE_OPTIONS")
        environment.removeValue(forKey: "NODE_PATH")
        environment["HOST"] = "127.0.0.1"
        environment["PORT"] = "0"
        environment["PUPSTER_ASSISTANT_TOKEN"] = launchToken
        process.environment = environment
        process.standardInput = FileHandle.nullDevice
        let output = Pipe()
        stdoutPipe = output
        process.standardOutput = output
        server = process

        // FileHandle callbacks may arrive away from the main thread. Every
        // readiness/state mutation is dispatched to the main queue.
        output.fileHandleForReading.readabilityHandler = { [weak self] handle in
            let data = handle.availableData
            DispatchQueue.main.async { [weak self] in self?.consumeReadiness(data) }
        }
        process.terminationHandler = { [weak self] _ in
            DispatchQueue.main.async { [weak self] in
                guard let self = self, !self.closing, !self.failed else { return }
                self.fail("The local assistant stopped unexpectedly. Your saved chats remain on this computer. Reopen the app. Details are in ~/Library/Logs/Pupster/Assistant.log.")
            }
        }

        do {
            log = try openLog()
            process.standardError = log
            try process.run()
            readinessTimer = Timer.scheduledTimer(withTimeInterval: 15, repeats: false) { [weak self] _ in
                guard let self = self, !self.ready, !self.closing else { return }
                self.fail("The local assistant did not become ready. Reopen the app. Details are in ~/Library/Logs/Pupster/Assistant.log.")
            }
        } catch {
            // Do not show the process environment or readiness text: it holds
            // the private launch token.
            fail("Pupster Assistant could not start its local service. Check the app files and write access to your user folder. Details are in ~/Library/Logs/Pupster/Assistant.log.")
        }
    }

    private func consumeReadiness(_ data: Data) {
        guard !closing, !failed else { return }
        if data.isEmpty {
            stdoutPipe?.fileHandleForReading.readabilityHandler = nil
            return
        }
        // Once ready, drain stdout without logging it or retaining it.
        guard !ready else { return }
        guard data.count <= readinessLimit,
              readinessBuffer.count <= readinessLimit - data.count else {
            fail("The local service returned an invalid startup response. Rebuild or reinstall Pupster Assistant.")
            return
        }
        readinessBuffer.append(data)
        guard let newline = readinessBuffer.firstIndex(of: 0x0A) else { return }
        let line = readinessBuffer.prefix(upTo: newline)
        guard let value = try? JSONDecoder().decode(Readiness.self, from: Data(line)),
              value.app == appName, value.version == appVersion,
              (1...65535).contains(value.port),
              let process = server, process.isRunning,
              value.pid == Int(process.processIdentifier) else {
            fail("The local service returned an unexpected startup response. Rebuild or reinstall Pupster Assistant.")
            return
        }
        ready = true
        serverPort = value.port
        readinessBuffer.removeAll(keepingCapacity: false)
        readinessTimer?.invalidate()
        readinessTimer = nil
        guard let origin = originURL,
              var launch = URLComponents(url: origin.appendingPathComponent("launch"), resolvingAgainstBaseURL: false) else {
            fail("The local assistant address could not be prepared.")
            return
        }
        launch.queryItems = [URLQueryItem(name: "token", value: launchToken)]
        guard let launchURL = launch.url else { fail("The local assistant address could not be prepared."); return }
        // /launch establishes an HttpOnly session cookie, then redirects to /.
        web.load(URLRequest(url: launchURL))
    }

    private func isLocal(_ url: URL) -> Bool {
        guard let port = serverPort else { return false }
        return url.scheme == "http" && url.host == "127.0.0.1" && url.port == port
            && url.user == nil && url.password == nil
    }

    private func isTrusted(_ frame: WKFrameInfo) -> Bool {
        guard let port = serverPort else { return false }
        let origin = frame.securityOrigin
        return origin.protocol == "http" && origin.host == "127.0.0.1" && origin.port == port
    }

    private func downloadType(_ response: URLResponse) -> String? {
        guard let url = response.url, isLocal(url), url.path.hasPrefix("/api/") else { return nil }
        let mime = response.mimeType?.lowercased()
        if mime == "text/plain" { return "txt" }
        if url.path == "/api/backup" && mime == "application/json" { return "json" }
        return nil
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard !failed, !closing, let url = action.request.url else { decisionHandler(.cancel); return }
        if url.absoluteString == "about:blank" { decisionHandler(.allow); return }
        if isLocal(url) {
            if action.shouldPerformDownload {
                decisionHandler(url.path.hasPrefix("/api/") ? .download : .cancel)
            } else if action.targetFrame == nil {
                web.load(action.request)
                decisionHandler(.cancel)
            } else {
                decisionHandler(.allow)
            }
            return
        }
        // Only an actual link click on the trusted app may open the user's
        // browser/mail app. Scripted navigation never opens external programs.
        if action.navigationType == .linkActivated, isTrusted(action.sourceFrame),
           url.user == nil, url.password == nil,
           url.scheme == "https" || url.scheme == "mailto" {
            NSWorkspace.shared.open(url)
        }
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        guard let url = response.response.url else { decisionHandler(.cancel); return }
        if url.absoluteString == "about:blank" { decisionHandler(.allow); return }
        guard isLocal(url), !failed, !closing else { decisionHandler(.cancel); return }
        let attachment = (response.response as? HTTPURLResponse)?
            .value(forHTTPHeaderField: "Content-Disposition")?.lowercased().hasPrefix("attachment") == true
        if attachment || !response.canShowMIMEType {
            decisionHandler(downloadType(response.response) == nil ? .cancel : .download)
        } else {
            decisionHandler(.allow)
        }
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                  suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        guard let suffix = downloadType(response), !closing, !failed else { completionHandler(nil); return }
        var filename = URL(fileURLWithPath: suggestedFilename).lastPathComponent
            .components(separatedBy: .controlCharacters).joined()
        if filename.isEmpty { filename = "Sprocket-export.\(suffix)" }
        if URL(fileURLWithPath: filename).pathExtension.lowercased() != suffix {
            filename = URL(fileURLWithPath: filename).deletingPathExtension().lastPathComponent + "." + suffix
        }
        let panel = NSSavePanel()
        panel.title = "Save Sprocket Export"
        panel.nameFieldStringValue = filename
        panel.allowedFileTypes = [suffix]
        panel.allowsOtherFileTypes = false
        panel.canCreateDirectories = true
        panel.isExtensionHidden = false
        panel.beginSheetModal(for: window) { result in completionHandler(result == .OK ? panel.url : nil) }
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        guard !closing, !failed, (error as NSError).code != NSURLErrorCancelled else { return }
        let alert = NSAlert()
        alert.messageText = "The export did not finish"
        alert.informativeText = "Try exporting again, and choose a folder you can write to. Your saved chats are still on this computer."
        alert.runModal()
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        handleNavigationFailure(error)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        handleNavigationFailure(error)
    }

    private func handleNavigationFailure(_ error: Error) {
        let problem = error as NSError
        guard problem.domain != NSURLErrorDomain || problem.code != NSURLErrorCancelled else { return }
        guard ready, !closing, !failed else { return }
        fail("Sprocket could not open its local workspace. Your chats are saved separately on this computer. Reopen Pupster Assistant.")
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        guard isTrusted(frame), !closing, !failed else { completionHandler(); return }
        let alert = NSAlert()
        alert.messageText = "Sprocket"
        alert.informativeText = message
        alert.runModal()
        completionHandler()
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        guard isTrusted(frame), !closing, !failed else { completionHandler(false); return }
        let alert = NSAlert()
        alert.messageText = "Sprocket"
        alert.informativeText = message
        alert.addButton(withTitle: "Continue")
        alert.addButton(withTitle: "Cancel")
        completionHandler(alert.runModal() == .alertFirstButtonReturn)
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String,
                 defaultText: String?, initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping (String?) -> Void) {
        guard isTrusted(frame), !closing, !failed else { completionHandler(nil); return }
        let alert = NSAlert()
        alert.messageText = "Sprocket"
        alert.informativeText = prompt
        let input = NSTextField(string: defaultText ?? "")
        input.frame = NSRect(x: 0, y: 0, width: 360, height: 24)
        alert.accessoryView = input
        alert.addButton(withTitle: "Save")
        alert.addButton(withTitle: "Cancel")
        alert.window.initialFirstResponder = input
        completionHandler(alert.runModal() == .alertFirstButtonReturn ? input.stringValue : nil)
    }

    private func fail(_ message: String) {
        guard !failed, !closing else { return }
        failed = true
        readinessTimer?.invalidate()
        web?.stopLoading()
        let alert = NSAlert()
        alert.alertStyle = .critical
        alert.messageText = appName
        alert.informativeText = message
        alert.runModal()
        NSApp.terminate(nil)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        window?.makeKeyAndOrderFront(nil)
        return true
    }

    func applicationWillTerminate(_ notification: Notification) {
        closing = true
        readinessTimer?.invalidate()
        stdoutPipe?.fileHandleForReading.readabilityHandler = nil
        server?.terminationHandler = nil
        if let process = server, process.isRunning {
            process.terminate()
            let deadline = Date().addingTimeInterval(0.3)
            while process.isRunning && Date() < deadline { Thread.sleep(forTimeInterval: 0.02) }
            if process.isRunning { Darwin.kill(process.processIdentifier, SIGKILL) }
        }
        try? stdoutPipe?.fileHandleForReading.close()
        try? log?.close()
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.regular)
if #available(macOS 11.3, *) {
    let delegate = AssistantDelegate()
    app.delegate = delegate
    // NSApplication holds its delegate weakly; retain it throughout the loop.
    withExtendedLifetime(delegate) { app.run() }
} else {
    let alert = NSAlert()
    alert.messageText = "Pupster Assistant"
    alert.informativeText = "Pupster Assistant requires macOS 11.3 or later."
    alert.runModal()
}
