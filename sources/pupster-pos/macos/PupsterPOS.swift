// Pupster POS: local macOS window, durable user data, export and printing.
// The launcher remains its existing native Rust application.
import AppKit
import WebKit

enum POSError: LocalizedError {
    case message(String)
    var errorDescription: String? { if case .message(let text) = self { return text }; return nil }
}

final class POSDelegate: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
    private var window: NSWindow!
    private var web: WKWebView!
    private var printWeb: WKWebView?
    private var printReply: String?
    private let files = FileManager.default
    private var resources: URL { Bundle.main.resourceURL!.appendingPathComponent("web", isDirectory: true) }
    private var dataFolder: URL {
        files.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Pupster POS", isDirectory: true)
    }
    private var dataURL: URL { dataFolder.appendingPathComponent("Pupster-POS.json") }
    private let maxBytes = 16 * 1024 * 1024

    func applicationDidFinishLaunching(_ notification: Notification) {
        if let identifier = Bundle.main.bundleIdentifier,
           let other = NSRunningApplication.runningApplications(withBundleIdentifier: identifier)
            .first(where: { $0.processIdentifier != ProcessInfo.processInfo.processIdentifier }) {
            other.activate(options: [.activateAllWindows, .activateIgnoringOtherApps])
            NSApp.terminate(nil)
            return
        }
        let config = WKWebViewConfiguration()
        config.userContentController.add(self, name: "pupster")
        config.websiteDataStore = .nonPersistent()
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1360, height: 900),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = "Pupster POS"
        window.minSize = NSSize(width: 740, height: 640)
        window.contentView = web
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        buildMenu()
        let entry = resources.appendingPathComponent("index.html")
        guard files.fileExists(atPath: entry.path) else { fatalAlert("Pupster POS resources are missing. Rebuild the app from the suite source."); return }
        web.loadFileURL(entry, allowingReadAccessTo: resources)
    }

    private func buildMenu() {
        let bar = NSMenu()
        let appItem = NSMenuItem(); bar.addItem(appItem)
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "About Pupster POS", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Hide Pupster POS", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        appMenu.addItem(withTitle: "Quit Pupster POS", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu
        let editItem = NSMenuItem(); bar.addItem(editItem)
        let edit = NSMenu(title: "Edit")
        for (title, selector, key) in [("Undo", "undo:", "z"), ("Cut", "cut:", "x"), ("Copy", "copy:", "c"), ("Paste", "paste:", "v"), ("Select All", "selectAll:", "a")] {
            edit.addItem(withTitle: title, action: Selector(selector), keyEquivalent: key)
        }
        editItem.submenu = edit
        let windowItem = NSMenuItem(); bar.addItem(windowItem)
        let windowMenu = NSMenu(title: "Window")
        windowMenu.addItem(withTitle: "Minimise", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windowMenu.addItem(withTitle: "Zoom", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        windowItem.submenu = windowMenu
        NSApp.mainMenu = bar; NSApp.windowsMenu = windowMenu
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        let allowed = url.isFileURL && url.standardizedFileURL.path.hasPrefix(resources.standardizedFileURL.path + "/")
        decisionHandler(allowed || url.absoluteString == "about:blank" ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.canChooseDirectories = false; panel.allowsMultipleSelection = false
        panel.allowedFileTypes = ["json", "csv"]
        panel.beginSheetModal(for: window) { response in completionHandler(response == .OK ? panel.urls : nil) }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.webView === web,
              let url = web.url, url.isFileURL, url.standardizedFileURL.path.hasPrefix(resources.standardizedFileURL.path + "/"),
              let body = message.body as? [String: Any], let id = body["id"] as? String, id.count <= 100,
              let action = body["action"] as? String else { return }
        do {
            switch action {
            case "read":
                if files.fileExists(atPath: dataURL.path) {
                    let data = try readLimited(dataURL)
                    guard let text = String(data: data, encoding: .utf8) else { throw POSError.message("Saved data is unreadable. Restore a known backup.") }
                    reply(id, value: text)
                } else { reply(id, value: NSNull()) }
            case "write", "recover":
                guard let payload = body["payload"] as? [String: Any], payload["schema"] as? Int == 1,
                      JSONSerialization.isValidJSONObject(payload) else { throw POSError.message("Invalid POS data.") }
                let data = try JSONSerialization.data(withJSONObject: payload, options: [.sortedKeys])
                guard data.count <= maxBytes else { throw POSError.message("The saved data exceeds 16 MB. Export a backup before continuing.") }
                try save(data, revision: payload["revision"] as? Int, recovery: action == "recover")
                reply(id, value: true)
            case "export":
                guard let payload = body["payload"] as? [String: Any], let name = payload["name"] as? String,
                      let content = payload["content"] as? String, content.utf8.count <= maxBytes else { throw POSError.message("Invalid export.") }
                let panel = NSSavePanel()
                panel.nameFieldStringValue = URL(fileURLWithPath: name).lastPathComponent
                panel.canCreateDirectories = true
                panel.beginSheetModal(for: window) { [weak self] response in
                    guard let self = self else { return }
                    do {
                        if response == .OK, let destination = panel.url { try content.write(to: destination, atomically: true, encoding: .utf8); self.reply(id, value: true) }
                        else { self.reply(id, value: false) }
                    } catch { self.reply(id, error: error.localizedDescription) }
                }
            case "showData":
                try ensureDataFolder(); NSWorkspace.shared.open(dataFolder); reply(id, value: true)
            case "print":
                guard printWeb == nil else { throw POSError.message("A print window is already open.") }
                guard let html = body["payload"] as? String, html.utf8.count < 500000 else { throw POSError.message("Invalid print document.") }
                let printer = WKWebView(frame: NSRect(x: 0, y: 0, width: 340, height: 900))
                printer.navigationDelegate = self
                printWeb = printer; printReply = id
                let css = "body{font:13px -apple-system;color:#000;padding:12px}img{width:42px;height:42px;filter:grayscale(1)}.receipt-head{text-align:center;margin-bottom:18px}.receipt-head p{white-space:pre-wrap}.receipt-meta,small{font-size:11px}.receipt-line,.total-row{display:flex;justify-content:space-between;gap:15px;padding:5px 0}.receipt-line small{display:block}.receipt-lines{border-block:1px dashed #888;padding:12px 0;margin:12px 0}.receipt-total{font-weight:bold;font-size:20px}.notice{white-space:pre-wrap}"
                printer.loadHTMLString("<!doctype html><html><head><meta charset='utf-8'><style>" + css + "</style></head><body>" + html + "</body></html>", baseURL: resources)
            default: throw POSError.message("Unknown app action.")
            }
        } catch { reply(id, error: error.localizedDescription) }
    }

    private func ensureDataFolder() throws {
        try files.createDirectory(at: dataFolder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
    }
    private func readLimited(_ url: URL) throws -> Data {
        let size = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
        guard size <= maxBytes else { throw POSError.message("Saved data is too large. The data file has been preserved.") }
        return try Data(contentsOf: url)
    }
    private func save(_ data: Data, revision: Int?, recovery: Bool) throws {
        try ensureDataFolder()
        var coordinationError: NSError?, writeError: Error?
        NSFileCoordinator(filePresenter: nil).coordinate(writingItemAt: dataURL, options: .forReplacing, error: &coordinationError) { destination in
            do {
                let exists = files.fileExists(atPath: destination.path)
                if recovery && exists {
                    let name = "Pupster-POS.before-restore-\(UUID().uuidString).json"
                    try files.copyItem(at: destination, to: dataFolder.appendingPathComponent(name))
                }
                let previous = exists && !recovery ? try readLimited(destination) : nil
                if !recovery {
                    var oldRevision = 0
                    if let before = previous {
                        guard let object = try JSONSerialization.jsonObject(with: before) as? [String: Any],
                              let savedRevision = object["revision"] as? Int else { throw POSError.message("Saved data is unreadable. Restore a known backup.") }
                        oldRevision = savedRevision
                    }
                    guard let next = revision, oldRevision < Int.max, next == oldRevision + 1 else {
                        throw POSError.message("Your data changed in another window. Reopen Pupster POS before saving.")
                    }
                }
                if let before = previous {
                    try before.write(to: dataFolder.appendingPathComponent("Pupster-POS.previous.json"), options: .atomic)
                }
                try data.write(to: destination, options: .atomic)
                try files.setAttributes([.posixPermissions: 0o600], ofItemAtPath: destination.path)
            } catch { writeError = error }
        }
        if let failure = coordinationError { throw failure }
        if let failure = writeError { throw failure }
    }
    private func reply(_ id: String, value: Any = NSNull(), error: String? = nil) {
        var result: [String: Any] = ["id": id, "value": value]
        if let error = error { result["error"] = error }
        guard let bytes = try? JSONSerialization.data(withJSONObject: result, options: [.fragmentsAllowed]),
              let json = String(data: bytes, encoding: .utf8) else { return }
        web.evaluateJavaScript("window.PupsterNativeReply(" + json + ")", completionHandler: nil)
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard webView === printWeb else { return }
        let info = NSPrintInfo.shared.copy() as! NSPrintInfo
        let operation = webView.printOperation(with: info)
        operation.showsPrintPanel = true; operation.showsProgressPanel = true
        operation.runModal(for: window, delegate: self, didRun: #selector(printFinished(_:success:context:)), contextInfo: nil)
    }
    @objc private func printFinished(_ operation: NSPrintOperation, success: Bool, context: UnsafeMutableRawPointer?) {
        if let id = printReply { reply(id, value: success) }
        printReply = nil; printWeb = nil
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        if webView === printWeb { if let id = printReply { reply(id, error: error.localizedDescription) }; printReply = nil; printWeb = nil }
    }
    private func fatalAlert(_ message: String) {
        let alert = NSAlert(); alert.messageText = "Pupster POS could not open"; alert.informativeText = message; alert.runModal(); NSApp.terminate(nil)
    }
}

let app = NSApplication.shared
let delegate = POSDelegate()
app.setActivationPolicy(.regular)
app.delegate = delegate
app.run()
