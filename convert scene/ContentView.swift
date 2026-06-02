import SwiftUI
import PDFKit
import UniformTypeIdentifiers
import Combine

struct ContentView: View {
    @StateObject private var config = LayoutConfig()
    @State private var markdownText: String = """
# 제목
## 몇고
### 작업기간 (생략가능)
#### 작성자
##### 제작사
###### 연락처

EXT. 씬 헤딩 (INT. or EXT. or .)

>**가운데 강조**<

지문. 1 

지문. 2 (지문과 지문은 엔터 하나의 공간이 필요)

@캐릭터
대사 1 - 이런 저런 말을 적는다. 
(지시문을 적는다)
대사 2를 적는다. 모두 빈 칸 없이, 줄 바꿈 없이. 

@길
(지시문)
대사 1

CUT TO:

트랜지션은 오른쪽 끝에:

오른쪽 끝에 붙이면 된다. (페이드, 컷 투, 컷 백 투 등 모두 가능)
"""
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
        .onChange(of: markdownText) { _, _ in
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
        VStack {
            Text("마크다운 편집기")
                .font(.headline)
                .padding(.top)
            
            TextEditor(text: $markdownText)
                .font(.system(.body, design: .monospaced))
                .padding()
        }
        .tabItem {
            Label("Editor", systemImage: "doc.text")
        }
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
        DispatchQueue.global(qos: .userInitiated).async {
            let parser = MarkdownParser(formatType: config.formatType)
            let elements = parser.parse(markdownText)
            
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
        panel.nameFieldStringValue = "Scenario.pdf"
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
