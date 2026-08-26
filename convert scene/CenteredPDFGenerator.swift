import AppKit
import PDFKit
import CoreText

class CenteredPDFGenerator {
    let config: LayoutConfig
    let pageWidth: CGFloat = 595.2   // A4 width
    let pageHeight: CGFloat = 841.8  // A4 height
    
    // 폰트 이름 설정
    let regularFontName = "SansMonoCJKFinalDraft"
    let boldFontName = "SansMonoCJKFinalDraft-Bold"
    
    var sceneCounter = 0
    var cursorY: CGFloat = 0
    var pageNumber = 1
    
    private var context: CGContext?
    private var isFirstPage = true
    private let renderSafetySlack: CGFloat = 2.0
    
    init(config: LayoutConfig) {
        self.config = config
        self.cursorY = LayoutConfig.CenteredLayout.marginTop
    }
    
    func generate(from elements: [ScriptElement]) -> Data {
        let pdfData = NSMutableData()
        var mediaBox = CGRect(x: 0, y: 0, width: pageWidth, height: pageHeight)
        
        guard let consumer = CGDataConsumer(data: pdfData as CFMutableData),
              let ctx = CGContext(consumer: consumer, mediaBox: &mediaBox, nil) else {
            return Data()
        }
        
        self.context = ctx
        
        // 1. 표지 vs 본문 분리
        let titleElements = elements.filter { element in
            switch element.type {
            case .title, .revision, .date, .author, .company, .contact: return true
            default: return false
            }
        }
        
        let scriptElements = elements.filter { element in
            switch element.type {
            case .title, .revision, .date, .author, .company, .contact: return false
            default: return true
            }
        }
        
        // 2. 표지 생성 (Regular 폰트 사용)
        if !titleElements.isEmpty {
            drawTitlePage(elements: titleElements)
        }
        
        // 3. 본문 시작 초기화
        self.sceneCounter = 0
        self.cursorY = LayoutConfig.CenteredLayout.marginTop
        self.pageNumber = 1
        self.isFirstPage = true
        
        beginNewPage()
        
        // 4. 본문 요소 그리기
        for (index, element) in scriptElements.enumerated() {
            processElement(element, index: index, allElements: scriptElements)
        }
        
        ctx.endPDFPage()
        ctx.closePDF()
        
        return pdfData as Data
    }
    
    // MARK: - 표지 그리기
    private func drawTitlePage(elements: [ScriptElement]) {
        guard let ctx = context else { return }
        
        ctx.beginPDFPage(nil)
        
        var titleText = ""
        var companyText = ""
        
        let centerStyle = NSMutableParagraphStyle()
        centerStyle.alignment = .center
        
        // Y 좌표 배치 기준
        var topCursor = pageHeight * 0.35
        var bottomCursor = pageHeight * 0.65
        
        // 사용자가 설정한 fontSize와 제목 볼드 설정을 따름
        let coverFontSize: CGFloat = config.centeredFontSize
        
        for element in elements {
            if element.type == .title { titleText = element.text }
            if element.type == .company { companyText = element.text }
            
            var isTopGroup = true
            switch element.type {
            case .title, .revision, .date:
                isTopGroup = true
            case .author, .company, .contact:
                isTopGroup = false
            default: break
            }

            let isTitleBold = element.type == .title && config.centeredIsTitleBold
            let coverFontName = isTitleBold ? boldFontName : regularFontName
            let coverFont = NSFont(name: coverFontName, size: coverFontSize)
                            ?? NSFont.monospacedSystemFont(
                                ofSize: coverFontSize,
                                weight: isTitleBold ? .bold : .regular
                            )
            
            let attrStr = NSAttributedString(string: element.text, attributes: [
                .font: coverFont,
                .paragraphStyle: centerStyle,
                .foregroundColor: NSColor.black
            ])
            
            let width = pageWidth - 108.0
            let height = calculateHeight(of: attrStr, width: width)
            
            let drawY: CGFloat
            if isTopGroup {
                drawY = pageHeight - topCursor - height
                topCursor += height + 15.0
            } else {
                drawY = pageHeight - bottomCursor - height
                bottomCursor += height + 10.0
            }
            
            let rect = CGRect(x: 54.0, y: drawY, width: width, height: height)
            
            NSGraphicsContext.saveGraphicsState()
            let nsContext = NSGraphicsContext(cgContext: ctx, flipped: false)
            NSGraphicsContext.current = nsContext
            attrStr.draw(in: rect)
            NSGraphicsContext.restoreGraphicsState()
        }
        
        // 법적 고지문 (7pt, Regular) - 고정
        let disclaimerFontSize: CGFloat = 7.0
        let disclaimerFont = NSFont(name: regularFontName, size: disclaimerFontSize) ?? NSFont.systemFont(ofSize: disclaimerFontSize)
        
        let displayTitle = titleText.isEmpty ? "제목미정" : titleText
        let displayCompany = companyText.isEmpty ? "작가/제작사" : companyText
        
        let disclaimerText = """
        본 시나리오 '\(displayTitle)'은 \(displayCompany)의 자산이며, 복제, 재생산, 배포 및 공개는 그 전부 또는 일부를 불문하고 엄격히 금지됩니다. This screenplay, titled \(displayTitle), is the exclusive property of \(displayCompany). Any unauthorized duplication, reproduction, distribution, or disclosure of this material, in whole or in part, is strictly prohibited.
        """
        
        let disclaimerAttr = NSAttributedString(string: disclaimerText, attributes: [
            .font: disclaimerFont,
            .paragraphStyle: centerStyle,
            .foregroundColor: NSColor.black
        ])
        
        let disclaimerHeight = calculateHeight(of: disclaimerAttr, width: pageWidth - 108.0)
        let disclaimerY = LayoutConfig.CenteredLayout.marginBottom
        
        let disclaimerRect = CGRect(x: 54.0, y: disclaimerY, width: pageWidth - 108.0, height: disclaimerHeight)
        
        NSGraphicsContext.saveGraphicsState()
        let nsContext = NSGraphicsContext(cgContext: ctx, flipped: false)
        NSGraphicsContext.current = nsContext
        disclaimerAttr.draw(in: disclaimerRect)
        NSGraphicsContext.restoreGraphicsState()
        
        ctx.endPDFPage()
    }
    
    // MARK: - 본문 페이지 처리
    private func beginNewPage() {
        if !isFirstPage {
            context?.endPDFPage()
        }
        context?.beginPDFPage(nil)
        
        if !isFirstPage {
            pageNumber += 1
            drawPageNumber(pageNumber)
        }
        
        cursorY = LayoutConfig.CenteredLayout.marginTop
        isFirstPage = false
    }
    
    private func processElement(_ element: ScriptElement, index: Int, allElements: [ScriptElement]) {
        var currentSceneNumber: Int? = nil
        if element.type == .sceneHeading {
            if let sceneNumberOverride = element.sceneNumberOverride {
                currentSceneNumber = sceneNumberOverride
                sceneCounter = max(sceneCounter, sceneNumberOverride)
            } else if isDeletedSceneHeadingRevision(at: index, elements: allElements) {
                currentSceneNumber = sceneCounter + 1
            } else if element.changeType != .deleted {
                sceneCounter += 1
                currentSceneNumber = sceneCounter
            }
        }
        
        let attributedString = createAttributedString(for: element)
        let width = getWidth(for: element.type)
        let xPos = getXPosition(for: element.type)
        
        let isTop = (abs(cursorY - LayoutConfig.CenteredLayout.marginTop) < 1.0)
        let spacing = isTop ? 0.0 : config.centeredParagraphSpacing
        let actualSpacing: CGFloat = (element.type == .dialogue || element.type == .parenthetical) ? 0.0 : spacing
        
        // [캐릭터 블록 보호]
        if element.type == .character {
            var blockHeight = calculateHeight(of: attributedString, width: width)
            var nextIndex = index + 1
            while nextIndex < allElements.count {
                let nextElem = allElements[nextIndex]
                if nextElem.type == .dialogue || nextElem.type == .parenthetical {
                    let nextStr = createAttributedString(for: nextElem)
                    let nextH = calculateHeight(of: nextStr, width: getWidth(for: nextElem.type))
                    blockHeight += nextH
                    nextIndex += 1
                } else { break }
            }
            
            let availableHeight = pageHeight - LayoutConfig.CenteredLayout.marginBottom - cursorY
            let maxPageContentHeight = pageHeight - LayoutConfig.CenteredLayout.marginTop - LayoutConfig.CenteredLayout.marginBottom
            
            if blockHeight <= maxPageContentHeight && (actualSpacing + blockHeight > availableHeight) {
                beginNewPage()
                cursorY += 0
            } else {
                cursorY += actualSpacing
            }
            
            drawUnsplittableText(attributedString, x: xPos, width: width, sceneNumber: nil)
            return
        }
        
        // [씬 헤딩 고아 방지]
        if element.type == .sceneHeading {
            let headingHeight = calculateHeight(of: attributedString, width: width)
            let nextProtectedHeight = protectedHeightAfterSceneHeading(at: index, elements: allElements)
            
            if cursorY + actualSpacing + headingHeight + nextProtectedHeight > pageHeight - LayoutConfig.CenteredLayout.marginBottom {
                beginNewPage()
                cursorY += 0
            } else {
                cursorY += actualSpacing
            }
            
            drawUnsplittableText(attributedString, x: xPos, width: width, sceneNumber: currentSceneNumber)
            
        } else {
            // [일반 문단 처리]
            cursorY += actualSpacing
            drawSplittableText(attributedString, x: xPos, width: width)
        }
    }

    private func isDeletedSceneHeadingRevision(at index: Int, elements: [ScriptElement]) -> Bool {
        guard index + 1 < elements.count else { return false }
        let element = elements[index]
        let nextElement = elements[index + 1]

        return element.type == .sceneHeading
            && element.changeType == .deleted
            && nextElement.type == .sceneHeading
            && nextElement.changeType == .added
    }

    private func protectedHeightAfterSceneHeading(at index: Int, elements: [ScriptElement]) -> CGFloat {
        let nextIndex = index + 1
        guard nextIndex < elements.count else { return 0 }

        let nextElement = elements[nextIndex]
        let nextSpacing: CGFloat = (nextElement.type == .dialogue || nextElement.type == .parenthetical)
            ? 0.0
            : config.centeredParagraphSpacing
        let maxContentHeight = pageHeight - LayoutConfig.CenteredLayout.marginTop - LayoutConfig.CenteredLayout.marginBottom
        let blockHeight = nextElement.type == .character
            ? centeredDialogueBlockHeight(startIndex: nextIndex, elements: elements)
            : elementHeight(nextElement)
        let protectedContentHeight = blockHeight <= maxContentHeight
            ? blockHeight
            : min(blockHeight, config.centeredFontSize * 2.4)

        return nextSpacing + protectedContentHeight
    }

    private func centeredDialogueBlockHeight(startIndex: Int, elements: [ScriptElement]) -> CGFloat {
        var height = elementHeight(elements[startIndex])
        var nextIndex = startIndex + 1

        while nextIndex < elements.count {
            let nextElement = elements[nextIndex]
            if nextElement.type == .dialogue || nextElement.type == .parenthetical {
                height += elementHeight(nextElement)
                nextIndex += 1
            } else {
                break
            }
        }

        return height
    }

    private func elementHeight(_ element: ScriptElement) -> CGFloat {
        let attributedString = createAttributedString(for: element)
        return calculateHeight(of: attributedString, width: getWidth(for: element.type))
    }
    
    private func drawUnsplittableText(_ attrString: NSAttributedString, x: CGFloat, width: CGFloat, sceneNumber: Int?) {
        guard let ctx = context else { return }
        
        let height = calculateHeight(of: attrString, width: width)
        let drawHeight = height + renderSafetySlack
        let yPos = pageHeight - cursorY - drawHeight
        let rect = CGRect(x: x, y: yPos, width: width, height: drawHeight)
        
        NSGraphicsContext.saveGraphicsState()
        let nsContext = NSGraphicsContext(cgContext: ctx, flipped: false)
        NSGraphicsContext.current = nsContext
        
        attrString.draw(in: rect)
        
        // [씬 번호 그리기]
        if let num = sceneNumber {
            drawLeftSceneNumber(num, at: yPos, height: height)
            
            if config.centeredShowRightSceneNumber {
                drawRightSceneNumber(num, at: yPos, height: height)
            }
        }

        NSGraphicsContext.restoreGraphicsState()
        
        cursorY += height
    }
    
    private func drawSplittableText(_ attrString: NSAttributedString, x: CGFloat, width: CGFloat) {
        guard let ctx = context else { return }
        
        let lineStrings = makeWordWrappedLines(from: attrString, width: width)
        NSGraphicsContext.saveGraphicsState()
        let nsContext = NSGraphicsContext(cgContext: ctx, flipped: false)
        NSGraphicsContext.current = nsContext
        
        for lineString in lineStrings {
            let line = CTLineCreateWithAttributedString(lineString as CFAttributedString)
            var ascent: CGFloat = 0
            var descent: CGFloat = 0
            var leading: CGFloat = 0
            CTLineGetTypographicBounds(line, &ascent, &descent, &leading)
            let lineHeight = ceil(ascent + descent + leading + LayoutConfig.CenteredLayout.lineSpacing)
            let availableHeight = pageHeight - LayoutConfig.CenteredLayout.marginBottom - cursorY

            if availableHeight < lineHeight + renderSafetySlack {
                beginNewPage()
            }

            let drawHeight = lineHeight + renderSafetySlack
            let yPos = pageHeight - cursorY - drawHeight
            let rect = CGRect(x: x, y: yPos, width: width, height: drawHeight)
            lineString.draw(in: rect)
            cursorY += lineHeight
        }

        NSGraphicsContext.restoreGraphicsState()
    }

    private func makeWordWrappedLines(from string: NSAttributedString, width: CGFloat) -> [NSAttributedString] {
        let raw = string.string as NSString
        var lines: [NSAttributedString] = []
        var lineStart = 0
        var lineEnd = 0
        var wordStart = 0

        while wordStart < raw.length {
            while wordStart < raw.length && isWhitespace(raw.character(at: wordStart)) {
                wordStart += 1
            }
            if wordStart >= raw.length { break }

            var wordEnd = wordStart
            while wordEnd < raw.length && !isWhitespace(raw.character(at: wordEnd)) {
                wordEnd += 1
            }

            let candidateStart = lineEnd > lineStart ? lineStart : wordStart
            let candidateRange = NSRange(location: candidateStart, length: wordEnd - candidateStart)
            let candidate = string.attributedSubstring(from: candidateRange)

            if lineEnd == lineStart || measuredLineWidth(candidate) <= width {
                lineStart = candidateStart
                lineEnd = wordEnd
                wordStart = wordEnd
                continue
            }

            lines.append(string.attributedSubstring(from: NSRange(location: lineStart, length: lineEnd - lineStart)))
            lineStart = wordStart
            lineEnd = wordStart
        }

        if lineEnd > lineStart {
            lines.append(string.attributedSubstring(from: NSRange(location: lineStart, length: lineEnd - lineStart)))
        }

        return lines.flatMap { splitLongLineIfNeeded($0, width: width) }
    }

    private func splitLongLineIfNeeded(_ string: NSAttributedString, width: CGFloat) -> [NSAttributedString] {
        guard measuredLineWidth(string) > width else { return [string] }

        let typesetter = CTTypesetterCreateWithAttributedString(string as CFAttributedString)
        var result: [NSAttributedString] = []
        var start = 0

        while start < string.length {
            let count = CTTypesetterSuggestLineBreak(typesetter, start, Double(width))
            let length = max(count, 1)
            result.append(string.attributedSubstring(from: NSRange(location: start, length: min(length, string.length - start))))
            start += length
        }

        return result
    }

    private func measuredLineWidth(_ string: NSAttributedString) -> CGFloat {
        let line = CTLineCreateWithAttributedString(string as CFAttributedString)
        return CGFloat(CTLineGetTypographicBounds(line, nil, nil, nil))
    }

    private func isWhitespace(_ value: unichar) -> Bool {
        guard let scalar = UnicodeScalar(Int(value)) else { return false }
        return CharacterSet.whitespacesAndNewlines.contains(scalar)
    }
    
    // MARK: - Helpers
    
    private func createAttributedString(for element: ScriptElement) -> NSAttributedString {
        let paragraphStyle = NSMutableParagraphStyle()
        paragraphStyle.lineSpacing = LayoutConfig.CenteredLayout.lineSpacing
        paragraphStyle.lineBreakMode = .byWordWrapping
        paragraphStyle.lineBreakStrategy = []
        paragraphStyle.allowsDefaultTighteningForTruncation = true
        
        var text = element.text
        var font: NSFont
        var textTransform: (String) -> String = { $0 }
        
        let shouldUseBold: Bool
        switch element.type {
        case .sceneHeading:
            shouldUseBold = config.centeredIsSceneHeadingBold
            textTransform = { $0.uppercased() }
            text = textTransform(text)
        case .character:
            shouldUseBold = config.centeredIsCharacterBold
        case .centered:
            shouldUseBold = true
            paragraphStyle.alignment = .center
        case .transition:
            shouldUseBold = config.centeredIsTransitionBold
            textTransform = { $0.uppercased() }
            text = textTransform(text)
            paragraphStyle.alignment = .right
        default:
            shouldUseBold = false
        }
        
        let targetFontName = shouldUseBold ? boldFontName : regularFontName
        
        if let customFont = NSFont(name: targetFontName, size: config.centeredFontSize) {
            font = customFont
        } else {
            font = shouldUseBold
                ? NSFont.monospacedSystemFont(ofSize: config.centeredFontSize, weight: .bold)
                : NSFont.monospacedSystemFont(ofSize: config.centeredFontSize, weight: .regular)
        }
        
        let baseAttributes: [NSAttributedString.Key: Any] = [
            .font: font,
            .paragraphStyle: paragraphStyle,
            .foregroundColor: NSColor.black
        ]

        if !element.textRuns.isEmpty {
            return ScriptChangeStyle.attributedString(
                runs: element.textRuns,
                baseAttributes: baseAttributes,
                transform: textTransform
            )
        }

        let attributes = ScriptChangeStyle.attributes(baseAttributes, changeType: element.changeType)

        return NSAttributedString(string: text, attributes: attributes)
    }
    
    private func drawPageNumber(_ number: Int) {
        guard let ctx = context else { return }
        
        let font = NSFont(name: regularFontName, size: config.centeredFontSize)
            ?? NSFont.monospacedSystemFont(ofSize: config.centeredFontSize, weight: .regular)
            
        let attrStr = NSAttributedString(string: "\(number).", attributes: [.font: font, .foregroundColor: NSColor.black])
        
        let extraOffset: CGFloat = 28.35
        let x = pageWidth - LayoutConfig.CenteredLayout.pageNumberRight - 30
        let y = pageHeight - LayoutConfig.CenteredLayout.pageNumberTop - extraOffset
        
        NSGraphicsContext.saveGraphicsState()
        let nsContext = NSGraphicsContext(cgContext: ctx, flipped: false)
        NSGraphicsContext.current = nsContext
        attrStr.draw(at: CGPoint(x: x, y: y))
        NSGraphicsContext.restoreGraphicsState()
    }
    
    // 왼쪽 씬 번호 (기존 위치)
    private func drawLeftSceneNumber(_ number: Int, at y: CGFloat, height: CGFloat) {
        let font = NSFont(name: regularFontName, size: config.centeredFontSize)
            ?? NSFont.monospacedSystemFont(ofSize: config.centeredFontSize, weight: .regular)
        
        let paragraphStyle = NSMutableParagraphStyle()
        paragraphStyle.alignment = .right
        
        let attrStr = NSAttributedString(string: "\(number)", attributes: [
            .font: font,
            .foregroundColor: NSColor.black,
            .paragraphStyle: paragraphStyle
        ])
        
        let width: CGFloat = 50.0
        let centerX = LayoutConfig.CenteredLayout.sceneLeft / 2.0
        let x = centerX - (width / 2.0) - 14.175
        
        let rect = CGRect(x: x, y: y, width: width, height: height)
        attrStr.draw(in: rect)
    }
    
    // [수정됨] 오른쪽 씬 번호: "오른쪽 마진 안쪽"
    // 마진 영역이 아니라, 본문 영역의 오른쪽 끝(Right Margin Line)에 딱 붙여서 그림
    private func drawRightSceneNumber(_ number: Int, at y: CGFloat, height: CGFloat) {
        let font = NSFont(name: regularFontName, size: config.centeredFontSize)
            ?? NSFont.monospacedSystemFont(ofSize: config.centeredFontSize, weight: .regular)
        
        let paragraphStyle = NSMutableParagraphStyle()
        paragraphStyle.alignment = .right
        
        let attrStr = NSAttributedString(string: "\(number)", attributes: [
            .font: font,
            .foregroundColor: NSColor.black,
            .paragraphStyle: paragraphStyle
        ])
        
        // 위치 계산:
        // pageWidth - LayoutConfig.CenteredLayout.marginRight = 본문 오른쪽 끝 좌표
        // 텍스트 박스 너비(50)를 빼서, 박스의 오른쪽 끝이 본문 끝과 일치하게 함
        let width: CGFloat = 50.0
        let x = pageWidth - LayoutConfig.CenteredLayout.marginRight - width
        
        let rect = CGRect(x: x, y: y, width: width, height: height)
        attrStr.draw(in: rect)
    }
    
    private func getXPosition(for type: ElementType) -> CGFloat {
        switch type {
        case .sceneHeading: return LayoutConfig.CenteredLayout.sceneLeft
        case .action: return LayoutConfig.CenteredLayout.actionLeft
        case .character: return LayoutConfig.CenteredLayout.characterLeft
        case .dialogue: return LayoutConfig.CenteredLayout.dialogueLeft
        case .parenthetical: return LayoutConfig.CenteredLayout.parentheticalLeft
        case .transition: return LayoutConfig.CenteredLayout.transitionLeft
        case .centered: return LayoutConfig.CenteredLayout.centeredLeft
        default: return LayoutConfig.CenteredLayout.actionLeft
        }
    }
    
    private func getWidth(for type: ElementType) -> CGFloat {
        switch type {
        case .sceneHeading: return pageWidth - LayoutConfig.CenteredLayout.sceneLeft - LayoutConfig.CenteredLayout.sceneRight
        case .action: return pageWidth - LayoutConfig.CenteredLayout.actionLeft - LayoutConfig.CenteredLayout.actionRight
        case .character: return pageWidth - LayoutConfig.CenteredLayout.characterLeft - LayoutConfig.CenteredLayout.characterRight
        case .dialogue: return pageWidth - LayoutConfig.CenteredLayout.dialogueLeft - LayoutConfig.CenteredLayout.dialogueRight
        case .parenthetical: return pageWidth - LayoutConfig.CenteredLayout.parentheticalLeft - LayoutConfig.CenteredLayout.parentheticalRight
        case .transition: return pageWidth - LayoutConfig.CenteredLayout.transitionLeft - LayoutConfig.CenteredLayout.transitionRight
        case .centered: return pageWidth - LayoutConfig.CenteredLayout.centeredLeft - LayoutConfig.CenteredLayout.centeredRight
        default: return pageWidth - LayoutConfig.CenteredLayout.actionLeft - LayoutConfig.CenteredLayout.actionRight
        }
    }
    
    private func calculateHeight(of string: NSAttributedString, width: CGFloat) -> CGFloat {
        let rect = string.boundingRect(
            with: CGSize(width: width, height: .greatestFiniteMagnitude),
            options: [.usesLineFragmentOrigin, .usesFontLeading],
            context: nil
        )
        return ceil(rect.height)
    }

    private func paragraphAlignment(for string: NSAttributedString) -> NSTextAlignment {
        guard string.length > 0,
              let style = string.attribute(.paragraphStyle, at: 0, effectiveRange: nil) as? NSParagraphStyle else {
            return .left
        }
        return style.alignment
    }

    private func lineOffset(for alignment: NSTextAlignment, lineWidth: CGFloat, width: CGFloat) -> CGFloat {
        switch alignment {
        case .center:
            return max(0, (width - lineWidth) / 2.0)
        case .right:
            return max(0, width - lineWidth)
        default:
            return 0
        }
    }
}
