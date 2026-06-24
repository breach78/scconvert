import SwiftUI
import PDFKit
import UniformTypeIdentifiers
import Combine

struct ContentView: View {
    private static let defaultMarkdownText = """
# 제목
## 몇고
### 작업일
#### 작가 이름
##### 제작사
###### 연락처

^^^^
여기는 노트 영역.
이 안의 내용은 전부 결과물에 나오지 않음. 마음것 확장해서 노트하세요.

# 이 제목도 나오지 않음
INT. 이 씬도 나오지 않음
@캐릭터
이 대사도 나오지 않음
^^^^

# 개요
## 시놉시스
### 트리트먼트
#### 기타 등등을 쓰면 된다. - 렌더링에 적용되지 않음.

# 신 헤딩은 아래 처럼, EXT. INT. 로 시작하거나 . 으로 시작하면 씬헤딩으로 렌더링.

INT. 카페 - 낮

# 캐릭터는 아래처럼 @으로 시작.
## 모두 줄 공백없이 이어서 작성.
### 캐릭터 다음이나 대사 사이에 지시문은 괄호안에 넣으면 된다.

@민수
커피 한 잔 주세요.
(잠시 머뭇거리며)
그리고 조용한 자리로 부탁합니다.

지문은 이런 식으로 작성한다.

지문과 지문은 한줄 떼야 한다.

# 문단 뒤에 :를 넣으면 오른쪽 끝에 붙는다.

CUT TO:

# 강조는 **강조할 문구** 하면 굵은 색으로 표시되고,
# 가운데 정렬할 문구는 >가운데 정렬할 문구< 로 하면 된다.

<끝>
"""

    @StateObject private var config = LayoutConfig()
    @State private var oldMarkdownText: String = ""
    @State private var latestMarkdownText: String = ContentView.defaultMarkdownText
    @State private var comparisonMode = false
    @State private var showChangedScenesOnly = false
    @State private var pdfData: Data?
    @State private var shouldRegenerate = false
    
    var body: some View {
        HSplitView {
            leftPanel
            rightPanel
        }
        .onAppear {
            regeneratePDF()
        }
        .onReceive(config.objectWillChange) { _ in
            shouldRegenerate = true
        }
        .onChange(of: oldMarkdownText) { _, _ in
            shouldRegenerate = true
        }
        .onChange(of: latestMarkdownText) { _, _ in
            shouldRegenerate = true
        }
        .onChange(of: comparisonMode) { _, _ in
            shouldRegenerate = true
        }
        .onChange(of: showChangedScenesOnly) { _, _ in
            shouldRegenerate = true
        }
        .onReceive(Timer.publish(every: 0.3, on: .main, in: .common).autoconnect()) { _ in
            if shouldRegenerate {
                shouldRegenerate = false
                regeneratePDF()
            }
        }
    }
    
    private var leftPanel: some View {
        TabView {
            editorTab
            settingsTab
        }
        .frame(minWidth: 400)
    }
    
    private var editorTab: some View {
        VStack(spacing: 0) {
            HStack {
                Text(comparisonMode ? "버전 비교" : "마크다운 편집기")
                    .font(.headline)

                Spacer()

                Picker("입력 모드", selection: $comparisonMode) {
                    Text("단일").tag(false)
                    Text("비교").tag(true)
                }
                .pickerStyle(.segmented)
                .frame(width: 160)

                if comparisonMode {
                    Toggle("수정 씬만", isOn: $showChangedScenesOnly)
                        .toggleStyle(.checkbox)
                }
            }
            .padding([.top, .horizontal])

            if comparisonMode {
                HSplitView {
                    editorPane(title: "구버전", text: $oldMarkdownText)
                    editorPane(title: "신버전", text: $latestMarkdownText)
                }
            } else {
                editorPane(title: "원고", text: $latestMarkdownText)
            }
        }
        .tabItem {
            Label("Editor", systemImage: "doc.text")
        }
    }

    private func editorPane(title: String, text: Binding<String>) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title)
                .font(.subheadline)
                .foregroundColor(.secondary)

            TextEditor(text: text)
                .font(.system(.body, design: .monospaced))
                .accessibilityLabel(title)
        }
        .padding()
    }
    
    private var settingsTab: some View {
        SettingsView(config: config)
            .tabItem {
                Label("Settings", systemImage: "slider.horizontal.3")
            }
    }
    
    private var rightPanel: some View {
        VStack(spacing: 0) {
            toolbar
            previewArea
        }
        .frame(minWidth: 500)
    }
    
    private var toolbar: some View {
        HStack {
            Text("미리보기")
                .font(.headline)
            Spacer()
            Button(action: exportPDF) {
                Label("PDF 저장", systemImage: "square.and.arrow.down")
            }
            .buttonStyle(.borderedProminent)
        }
        .padding()
        .background(Color(NSColor.windowBackgroundColor))
    }
    
    private var previewArea: some View {
        Group {
            if let data = pdfData {
                PDFPreviewView(data: data)
            } else {
                VStack {
                    ProgressView()
                    Text("PDF 생성 중...")
                        .foregroundColor(.secondary)
                        .padding()
                }
            }
        }
    }
    
    private func regeneratePDF() {
        let oldText = oldMarkdownText
        let newText = latestMarkdownText
        let shouldCompare = comparisonMode
        let shouldShowChangedScenesOnly = comparisonMode && showChangedScenesOnly

        DispatchQueue.global(qos: .userInitiated).async {
            let parser = MarkdownParser(formatType: config.formatType)
            let newElements = parser.parse(newText)
            let elements: [ScriptElement]
            if shouldCompare {
                let oldElements = parser.parse(oldText)
                elements = shouldShowChangedScenesOnly
                    ? ScenarioDiff.renderChangedScenesOnly(old: oldElements, new: newElements)
                    : ScenarioDiff.renderElements(old: oldElements, new: newElements)
            } else {
                elements = newElements
            }
            
            let generator = PDFGenerator(config: config)
            let data = generator.generatePDF(from: elements)
            
            DispatchQueue.main.async {
                self.pdfData = data
            }
        }
    }
    
    private func exportPDF() {
        guard let data = pdfData else { return }
        
        let panel = NSSavePanel()
        panel.allowedContentTypes = [.pdf]
        panel.nameFieldStringValue = defaultExportFilename()
        panel.canCreateDirectories = true
        
        panel.begin { response in
            if response == .OK, let url = panel.url {
                do {
                    try data.write(to: url)
                } catch {
                    print("Error saving PDF: \(error)")
                }
            }
        }
    }

    private func defaultExportFilename() -> String {
        let elements = MarkdownParser(formatType: config.formatType).parse(latestMarkdownText)
        let title = elements.first(where: {
            switch $0.type {
            case .title, .coverTitle: return true
            default: return false
            }
        })?.text
        let revision = elements.first(where: {
            switch $0.type {
            case .revision, .coverVersion: return true
            default: return false
            }
        })?.text
        let name = [title, revision]
            .compactMap { $0?.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty }
            .joined(separator: " ")
        let safeName = sanitizeFilename(name.isEmpty ? "Scenario" : name)

        let formatter = DateFormatter()
        formatter.dateFormat = "yyyyMMdd_HHmm"
        return "\(safeName)_\(formatter.string(from: Date())).pdf"
    }

    private func sanitizeFilename(_ value: String) -> String {
        let invalidCharacters = CharacterSet(charactersIn: "/\\:?*\"<>|")
        return value.components(separatedBy: invalidCharacters).joined()
    }
}

struct PDFPreviewView: NSViewRepresentable {
    let data: Data
    
    func makeNSView(context: Context) -> PDFView {
        let pdfView = PDFView()
        pdfView.autoScales = true
        pdfView.displayMode = .singlePageContinuous
        pdfView.displayDirection = .vertical
        return pdfView
    }
    
    func updateNSView(_ pdfView: PDFView, context: Context) {
        if let document = PDFDocument(data: data) {
            pdfView.document = document
            if let firstPage = document.page(at: 0) {
                pdfView.go(to: firstPage)
            }
        }
    }
}
