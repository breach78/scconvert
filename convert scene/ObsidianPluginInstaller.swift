import AppKit
import Foundation

enum ObsidianPluginInstaller {
    static func install() {
        let panel = NSOpenPanel()
        panel.title = "Obsidian Vault 선택"
        panel.message = "Scenario Converter 플러그인을 설치할 Obsidian vault 폴더를 선택하세요."
        panel.canChooseFiles = false
        panel.canChooseDirectories = true
        panel.allowsMultipleSelection = false

        panel.begin { response in
            guard response == .OK, let vaultURL = panel.url else { return }

            do {
                try installPlugin(in: vaultURL)
                showAlert(
                    title: "설치 완료",
                    message: "Obsidian에서 Reload app without saving을 실행하거나 앱을 재시작한 뒤 플러그인을 활성화하세요."
                )
            } catch {
                showAlert(title: "설치 실패", message: error.localizedDescription)
            }
        }
    }

    private static func installPlugin(in vaultURL: URL) throws {
        guard let resourceURL = Bundle.main.resourceURL else {
            throw InstallerError.missingBundleResources
        }

        let sourceURL = resourceURL
        let helperURL = sourceURL.appendingPathComponent("scconvert-helper")
        let fileManager = FileManager.default

        guard fileManager.fileExists(atPath: helperURL.path) else {
            throw InstallerError.missingHelper
        }

        let pluginsURL = vaultURL
            .appendingPathComponent(".obsidian", isDirectory: true)
            .appendingPathComponent("plugins", isDirectory: true)
        let destinationURL = pluginsURL.appendingPathComponent("scenario-converter", isDirectory: true)

        try fileManager.createDirectory(at: pluginsURL, withIntermediateDirectories: true)
        if fileManager.fileExists(atPath: destinationURL.path) {
            try fileManager.removeItem(at: destinationURL)
        }
        try fileManager.createDirectory(at: destinationURL, withIntermediateDirectories: true)

        for fileName in ["manifest.json", "main.js"] {
            try fileManager.copyItem(
                at: sourceURL.appendingPathComponent(fileName),
                to: destinationURL.appendingPathComponent(fileName)
            )
        }

        let data = PluginInstallData(
            helperPath: helperURL.path,
            appPath: Bundle.main.bundleURL.path,
            bundleIdentifier: Bundle.main.bundleIdentifier ?? "",
            installedAt: ISO8601DateFormatter().string(from: Date())
        )
        let encoded = try JSONEncoder.prettyPrinted.encode(data)
        try encoded.write(to: destinationURL.appendingPathComponent("data.json"))
    }

    private static func showAlert(title: String, message: String) {
        let alert = NSAlert()
        alert.messageText = title
        alert.informativeText = message
        alert.addButton(withTitle: "확인")
        alert.runModal()
    }
}

private struct PluginInstallData: Encodable {
    let helperPath: String
    let appPath: String
    let bundleIdentifier: String
    let installedAt: String
}

private enum InstallerError: LocalizedError {
    case missingBundleResources
    case missingHelper

    var errorDescription: String? {
        switch self {
        case .missingBundleResources:
            return "앱 리소스 폴더를 찾을 수 없습니다."
        case .missingHelper:
            return "앱 안에 PDF 변환 헬퍼가 없습니다."
        }
    }
}

private extension JSONEncoder {
    static var prettyPrinted: JSONEncoder {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        return encoder
    }
}
