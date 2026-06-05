import Foundation

class MarkdownParser {
    let formatType: FormatType
    
    init(formatType: FormatType) {
        self.formatType = formatType
    }
    
    func parse(_ text: String) -> [ScriptElement] {
        var elements: [ScriptElement] = []
        let lines = text.components(separatedBy: .newlines)
        var isSkippingExcludedSection = false
        var hasClosedExcludedSection = false
        
        for line in lines {
            let trimmed = line.trimmingCharacters(in: .whitespaces)
            
            // 빈 줄 무시
            if trimmed.isEmpty { continue }

            if trimmed.hasPrefix("^^^^") {
                if isSkippingExcludedSection {
                    hasClosedExcludedSection = true
                }
                isSkippingExcludedSection.toggle()
                continue
            }

            if isSkippingExcludedSection { continue }

            if hasClosedExcludedSection && trimmed.hasPrefix("#") {
                continue
            }
            
            // 표지 정보 파싱 (포맷에 따라 다른 타입 사용)
            if trimmed.hasPrefix("######") {
                let content = String(trimmed.dropFirst(6)).trimmingCharacters(in: .whitespaces)
                let type: ElementType = formatType == .centered ? .contact : .coverContact
                if formatType == .korean || !content.isEmpty {
                    elements.append(ScriptElement(type: type, text: content))
                }
                continue
            }
            if trimmed.hasPrefix("#####") {
                let content = String(trimmed.dropFirst(5)).trimmingCharacters(in: .whitespaces)
                let type: ElementType = formatType == .centered ? .company : .coverProduction
                if formatType == .korean || !content.isEmpty {
                    elements.append(ScriptElement(type: type, text: content))
                }
                continue
            }
            if trimmed.hasPrefix("####") {
                let content = String(trimmed.dropFirst(4)).trimmingCharacters(in: .whitespaces)
                let type: ElementType = formatType == .centered ? .author : .coverAuthor
                if formatType == .korean || !content.isEmpty {
                    elements.append(ScriptElement(type: type, text: content))
                }
                continue
            }
            if trimmed.hasPrefix("###") {
                let content = String(trimmed.dropFirst(3)).trimmingCharacters(in: .whitespaces)
                let type: ElementType = formatType == .centered ? .date : .coverDate
                if formatType == .korean || !content.isEmpty {
                    elements.append(ScriptElement(type: type, text: content))
                }
                continue
            }
            if trimmed.hasPrefix("##") {
                let content = String(trimmed.dropFirst(2)).trimmingCharacters(in: .whitespaces)
                let type: ElementType = formatType == .centered ? .revision : .coverVersion
                if formatType == .korean || !content.isEmpty {
                    elements.append(ScriptElement(type: type, text: content))
                }
                continue
            }
            if trimmed.hasPrefix("#") {
                let content = String(trimmed.dropFirst(1)).trimmingCharacters(in: .whitespaces)
                let type: ElementType = formatType == .centered ? .title : .coverTitle
                if formatType == .korean || !content.isEmpty {
                    elements.append(ScriptElement(type: type, text: content))
                }
                continue
            }
            
            // 센터 정렬 (>텍스트<)
            if trimmed.hasPrefix(">") && trimmed.hasSuffix("<") {
                var cleanText = trimmed
                cleanText.removeFirst()
                cleanText.removeLast()
                cleanText = cleanText.replacingOccurrences(of: "**", with: "")
                elements.append(ScriptElement(type: .centered, text: cleanText))
                continue
            }
            
            // 씬 헤딩 (. 으로 시작)
            if trimmed.hasPrefix(".") {
                let content = String(trimmed.dropFirst()).trimmingCharacters(in: .whitespaces)
                if !content.isEmpty {
                    elements.append(ScriptElement(type: .sceneHeading, text: content))
                }
                continue
            }
            
            // 씬 헤딩 (EXT. / INT. 으로 시작)
            if trimmed.uppercased().hasPrefix("EXT.") || trimmed.uppercased().hasPrefix("INT.") {
                elements.append(ScriptElement(type: .sceneHeading, text: trimmed))
                continue
            }
            
            // 캐릭터 (@로 시작)
            if trimmed.hasPrefix("@") {
                let characterName = String(trimmed.dropFirst())
                elements.append(ScriptElement(type: .character, text: characterName))
                continue
            }
            
            // 괄호 지문
            if trimmed.hasPrefix("(") && trimmed.hasSuffix(")") {
                elements.append(ScriptElement(type: .parenthetical, text: trimmed))
                continue
            }
            
            // 트랜지션
            if isTransition(trimmed) {
                elements.append(ScriptElement(type: .transition, text: trimmed))
                continue
            }
            
            // 대사 (직전 요소가 character 또는 parenthetical인 경우)
            if let lastElement = elements.last,
               lastElement.type == .character || lastElement.type == .parenthetical {
                elements.append(ScriptElement(type: .dialogue, text: trimmed))
                continue
            }
            
            // 기본값: 액션
            elements.append(ScriptElement(type: .action, text: trimmed))
        }
        
        return elements
    }

    private func isTransition(_ text: String) -> Bool {
        if text.hasSuffix(":") {
            return true
        }

        let uppercased = text.uppercased()
        return uppercased == "FADE IN" || uppercased == "FADE OUT"
    }
}
