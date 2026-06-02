import SwiftUI

@main
struct ScenarioConverterApp: App {
    var body: some Scene {
        WindowGroup {
            ContentView()
        }
        .commands {
            CommandMenu("Obsidian") {
                Button("Obsidian 플러그인 설치...") {
                    ObsidianPluginInstaller.install()
                }
            }
        }
    }
}
