import AppKit
import PDFKit

class PDFGenerator {
    let config: LayoutConfig
    let formatType: FormatType
    
    init(config: LayoutConfig) {
        self.config = config
        self.formatType = config.formatType
    }
    
    func generatePDF(from elements: [ScriptElement]) -> Data {
        switch formatType {
        case .centered:
            return generateCenteredPDF(from: elements)
        case .korean:
            return generateKoreanPDF(from: elements)
        }
    }
    
    // MARK: - 중앙정렬식 PDF 생성 (앱1 로직)
    private func generateCenteredPDF(from elements: [ScriptElement]) -> Data {
        // 앱1의 전체 PDFGenerator 로직을 여기에 삽입
        // (파일이 매우 길어서 별도 파일로 분리하는 것이 좋음)
        let generator = CenteredPDFGenerator(config: config)
        return generator.generate(from: elements)
    }
    
    // MARK: - 한국식 PDF 생성 (앱2 로직)
    private func generateKoreanPDF(from elements: [ScriptElement]) -> Data {
        // 앱2의 전체 PDFGenerator 로직을 여기에 삽입
        let generator = KoreanPDFGenerator(config: config)
        return generator.generate(from: elements)
    }
}
