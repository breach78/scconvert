import AppKit
import PDFKit
import CoreText

class KoreanPDFGenerator {
    let config: LayoutConfig
    let pageWidth: CGFloat = 595.2   // A4 width
    let pageHeight: CGFloat = 841.8  // A4 height
    let fontName = "Sans Mono CJK Final Draft"
    
    // 대사 블록 안전 마진
    let safetyMargin: CGFloat = 20.0
    private let renderSafetySlack: CGFloat = 2.0
    
    var sceneCounter = 0
    
    init(config: LayoutConfig) {
        self.config = config
    }
    
    func generate(from elements: [ScriptElement]) -> Data {
        let pdfData = NSMutableData()
        var mediaBox = CGRect(x: 0, y: 0, width: pageWidth, height: pageHeight)
        
        guard let consumer = CGDataConsumer(data: pdfData as CFMutableData),
              let context = CGContext(consumer: consumer, mediaBox: &mediaBox, nil) else {
            return Data()
        }
        
        // 1. 표지와 본문 분리
        let coverElements = elements.filter { isCoverElement($0.type) }
        let scriptElements = elements.filter { !isCoverElement($0.type) }
        
        // 2. 표지 그리기
        if !coverElements.isEmpty {
            context.beginPDFPage(nil)
            setupGraphicsContext(context)
            drawCoverPage(context: context, elements: coverElements)
            context.endPDFPage()
        }
        
        // 3. 본문 그리기 (기존 로직 유지)
        if !scriptElements.isEmpty {
            sceneCounter = 0
            var cursorY = LayoutConfig.KoreanLayout.marginTop // 변경: LayoutConfig 사용
            var pageNumber = 1
            
            context.beginPDFPage(nil)
            setupGraphicsContext(context)
            
            var index = 0
            var previousElementType: ElementType? = nil
            
            while index < scriptElements.count {
                let element = scriptElements[index]
                
                var currentSceneNumber: Int? = nil
                if element.type == .sceneHeading {
                    if let sceneNumberOverride = element.sceneNumberOverride {
                        currentSceneNumber = sceneNumberOverride
                        sceneCounter = max(sceneCounter, sceneNumberOverride)
                    } else if isDeletedSceneHeadingRevision(at: index, elements: scriptElements) {
                        currentSceneNumber = sceneCounter + 1
                    } else if element.changeType != .deleted {
                        sceneCounter += 1
                        currentSceneNumber = sceneCounter
                    }
                }
                
                let (attributedString, width, itemsConsumed, currentType) = processElement(at: index, elements: scriptElements, sceneNumber: currentSceneNumber)
                
                let spacing: CGFloat
                if isFirstLineOfPage(cursorY) {
                    spacing = 0
                } else {
                    // 변경: LayoutConfig 사용
                    if currentType == .sceneHeading {
                        spacing = LayoutConfig.KoreanLayout.paragraphSpacing * 2.5
                    } else if previousElementType == .dialogue && currentType == .dialogue {
                        spacing = LayoutConfig.KoreanLayout.lineSpacing
                    } else {
                        spacing = LayoutConfig.KoreanLayout.paragraphSpacing
                    }
                }
                
                var nextElementMinHeight: CGFloat = 0.0
                if currentType == .sceneHeading {
                    let nextIndex = index + itemsConsumed
                    if nextIndex < scriptElements.count {
                        let (nextAttr, nextWidth, _, nextType) = processElement(at: nextIndex, elements: scriptElements, sceneNumber: nil)
                        let gap = LayoutConfig.KoreanLayout.paragraphSpacing // 변경: LayoutConfig 사용
                        
                        if nextType == .action {
                            let maxContentHeight = pageHeight - LayoutConfig.KoreanLayout.marginTop - LayoutConfig.KoreanLayout.marginBottom
                            let minimumHeight = nextAttr.length > 0 && calculateHeight(of: nextAttr, width: nextWidth) <= maxContentHeight
                                ? calculateHeight(of: nextAttr, width: nextWidth)
                                : config.koreanFontSize * 2.4
                            nextElementMinHeight = gap + minimumHeight
                        } else {
                            let h = calculateHeight(of: nextAttr, width: nextWidth)
                            nextElementMinHeight = gap + h
                        }
                    }
                }
                
                let height = calculateHeight(of: attributedString, width: width)
                let availableHeight = pageHeight - LayoutConfig.KoreanLayout.marginBottom - cursorY - spacing // 변경: LayoutConfig 사용
                
                if currentType == .action && height > availableHeight && availableHeight > 0 {
                    cursorY += spacing
                    _ = drawSplittedText(
                        attributedString,
                        in: context,
                        width: width,
                        xPos: getXPosition(for: currentType),
                        cursorY: &cursorY,
                        pageNumber: &pageNumber
                    )
                    previousElementType = currentType
                    index += itemsConsumed
                    continue
                } else {
                    let requiredTotalHeight = height + nextElementMinHeight
                    
                    if cursorY + spacing + requiredTotalHeight > pageHeight - LayoutConfig.KoreanLayout.marginBottom { // 변경: LayoutConfig 사용
                        context.endPDFPage()
                        context.beginPDFPage(nil)
                        setupGraphicsContext(context)
                        cursorY = LayoutConfig.KoreanLayout.marginTop // 변경: LayoutConfig 사용
                        pageNumber += 1
                        drawPageNumber(pageNumber, in: context)
                        cursorY += 0
                    } else {
                        cursorY += spacing
                    }
                    
                    let xPos: CGFloat = (currentType == .dialogue) ? safetyMargin : getXPosition(for: currentType)
                    let drawHeight = height + renderSafetySlack
                    let yPos = pageHeight - cursorY - drawHeight
                    let rect = CGRect(x: xPos, y: yPos, width: width, height: drawHeight)
                    
                    attributedString.draw(in: rect)
                    
                    cursorY += height
                    previousElementType = currentType
                    index += itemsConsumed
                }
            }
            context.endPDFPage()
        }
        
        context.closePDF()
        return pdfData as Data
    }
    
    // ★ 표지 그리기 (원본 로직 복구)
    private func drawCoverPage(context: CGContext, elements: [ScriptElement]) {
        let titleText = elements.first(where: { $0.type == .coverTitle })?.text ?? "제목 미정"
        let companyText = elements.first(where: { $0.type == .coverProduction })?.text ?? "제작사 미정"
        
        // 1. 상단 그룹
        var currentY: CGFloat = pageHeight * 0.3
        for type in [ElementType.coverTitle, .coverVersion, .coverDate] {
            if let element = elements.first(where: { $0.type == type }) {
                let fontSize: CGFloat = 11.0
                let isBold = type == .coverTitle && config.koreanIsTitleBold
                
                let attrStr = createCoverString(text: element.text, fontSize: fontSize, isBold: isBold, align: .center, lineSpacing: 6.0)
                let width = pageWidth - 100
                let height = calculateHeight(of: attrStr, width: width)
                
                let x = 50.0
                let y = pageHeight - currentY - height
                attrStr.draw(in: CGRect(x: x, y: y, width: width, height: height))
                
                currentY += height + 25
            }
        }
        
        // 2. 하단 그룹
        currentY = pageHeight * 0.70
        for type in [ElementType.coverAuthor, .coverProduction, .coverContact] {
            if let element = elements.first(where: { $0.type == type }) {
                let attrStr = createCoverString(text: element.text, fontSize: 11.0, isBold: false, align: .center, lineSpacing: 6.0)
                let width = pageWidth - 100
                let height = calculateHeight(of: attrStr, width: width)
                
                let x = 50.0
                let y = pageHeight - currentY - height
                attrStr.draw(in: CGRect(x: x, y: y, width: width, height: height))
                
                currentY += height + 25
            }
        }
        
        // 3. 법적 고지 (행간 3.0 적용 - 원본 유지)
        let legalText = "본 시나리오 <\(titleText)>은 \(companyText)의 자산이며, 복제, 재생산, 배포 및 공개는 그 전부 또는 일부를 불문하고 엄격히 금지됩니다. This screenplay, titled \(titleText), is the exclusive property of \(companyText). Any unauthorized duplication, reproduction, distribution, or disclosure of this material, in whole or in part, is strictly prohibited."
        
        let legalAttrStr = createCoverString(text: legalText, fontSize: 9.0, isBold: false, align: .center, lineSpacing: 3.0)
        let width = pageWidth - 100
        let height = calculateHeight(of: legalAttrStr, width: width)
        
        let x = 50.0
        let y = LayoutConfig.KoreanLayout.marginBottom // 변경: LayoutConfig 사용
        legalAttrStr.draw(in: CGRect(x: x, y: y, width: width, height: height))
    }
    
    // 표지용 문자열 생성 (원본 유지)
    private func createCoverString(text: String, fontSize: CGFloat, isBold: Bool, align: NSTextAlignment, lineSpacing: CGFloat) -> NSAttributedString {
        var font = NSFont(name: fontName, size: fontSize) ?? NSFont.monospacedSystemFont(ofSize: fontSize, weight: .regular)
        if isBold {
            font = NSFontManager.shared.convert(font, toHaveTrait: .boldFontMask)
        }
        
        let style = NSMutableParagraphStyle()
        style.alignment = align
        style.lineSpacing = lineSpacing
        
        return NSAttributedString(string: text, attributes: [
            .font: font,
            .paragraphStyle: style,
            .foregroundColor: NSColor.black
        ])
    }
    
    private func isCoverElement(_ type: ElementType) -> Bool {
        switch type {
        case .coverTitle, .coverVersion, .coverDate, .coverAuthor, .coverProduction, .coverContact:
            return true
        default:
            return false
        }
    }
    
    // --- [본문 로직] ---
    
    private func drawSplittedText(_ attrString: NSAttributedString, in context: CGContext, width: CGFloat, xPos: CGFloat, cursorY: inout CGFloat, pageNumber: inout Int) -> NSAttributedString? {
        let framesetter = CTFramesetterCreateWithAttributedString(attrString as CFAttributedString)
        let path = CGPath(rect: CGRect(x: 0, y: 0, width: width, height: 10000), transform: nil)
        let frame = CTFramesetterCreateFrame(framesetter, CFRange(location: 0, length: 0), path, nil)
        let lines = CTFrameGetLines(frame) as! [CTLine]
        
        var currentY = cursorY
        for (_, line) in lines.enumerated() {
            var ascent: CGFloat = 0, descent: CGFloat = 0, leading: CGFloat = 0
            CTLineGetTypographicBounds(line, &ascent, &descent, &leading)
            let lineHeight = ascent + descent + LayoutConfig.KoreanLayout.lineSpacing // 변경: LayoutConfig 사용
            
            if currentY + lineHeight > pageHeight - LayoutConfig.KoreanLayout.marginBottom { // 변경: LayoutConfig 사용
                context.endPDFPage()
                context.beginPDFPage(nil)
                setupGraphicsContext(context)
                currentY = LayoutConfig.KoreanLayout.marginTop // 변경: LayoutConfig 사용
                pageNumber += 1
                drawPageNumber(pageNumber, in: context)
            }
            let lineRange = CTLineGetStringRange(line)
            let location = max(lineRange.location, 0)
            let length = min(lineRange.length, attrString.length - location)
            guard location < attrString.length, length > 0 else {
                currentY += lineHeight
                continue
            }

            let range = NSRange(location: location, length: length)
            let lineString = attrString.attributedSubstring(from: range)
            let drawHeight = lineHeight + renderSafetySlack
            let yPos = pageHeight - currentY - drawHeight
            lineString.draw(in: CGRect(x: xPos, y: yPos, width: width, height: drawHeight))
            currentY += lineHeight
        }
        cursorY = currentY
        return nil
    }
    
    private func setupGraphicsContext(_ context: CGContext) {
        let nsContext = NSGraphicsContext(cgContext: context, flipped: false)
        NSGraphicsContext.current = nsContext
    }
    
    private func isFirstLineOfPage(_ cursorY: CGFloat) -> Bool {
        return abs(cursorY - LayoutConfig.KoreanLayout.marginTop) < 0.5 // 변경: LayoutConfig 사용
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
    
    private func processElement(at index: Int, elements: [ScriptElement], sceneNumber: Int?) -> (NSAttributedString, CGFloat, Int, ElementType) {
        let element = elements[index]
        if element.type == .character { return createKoreanDialogueBlock(startIndex: index, elements: elements) }
        
        if element.type == .sceneHeading {
            let text = element.text.uppercased()
            let scenePrefix = sceneNumber != nil ? "\(sceneNumber!). " : ""
            let sceneText = scenePrefix + text
            
            // ★ 수정: 볼드 선택 로직 추가
            var font = NSFont(name: fontName, size: config.koreanFontSize) ?? NSFont.monospacedSystemFont(ofSize: config.koreanFontSize, weight: .regular)
            if config.koreanIsSceneBold {
                font = NSFontManager.shared.convert(font, toHaveTrait: .boldFontMask)
            }
            
            let style = createParagraphStyle(alignment: .left)
            let baseAttributes: [NSAttributedString.Key: Any] = [.font: font, .paragraphStyle: style, .foregroundColor: NSColor.black]

            if !element.textRuns.isEmpty {
                let runBaseAttributes = ScriptChangeStyle.baseAttributes(baseAttributes, for: element.textRuns)
                let attrStr = NSMutableAttributedString(string: scenePrefix, attributes: runBaseAttributes)
                attrStr.append(
                    ScriptChangeStyle.attributedString(
                        runs: element.textRuns,
                        baseAttributes: baseAttributes,
                        transform: { $0.uppercased() }
                    )
                )
                return (attrStr, getWidth(for: .sceneHeading), 1, .sceneHeading)
            }

            let attributes = ScriptChangeStyle.attributes(baseAttributes, changeType: element.changeType)
            let attrStr = NSAttributedString(string: sceneText, attributes: attributes)
            return (attrStr, getWidth(for: .sceneHeading), 1, .sceneHeading)
        }
        
        let attrStr = createAttributedString(for: element)
        let width = getWidth(for: element.type)
        return (attrStr, width, 1, element.type)
    }
    
    // ★ 중요: 원본 로직 유지 (캐릭터 이름 줄임 및 탭 계산)
    private func createKoreanDialogueBlock(startIndex: Int, elements: [ScriptElement]) -> (NSAttributedString, CGFloat, Int, ElementType) {
        let characterElement = elements[startIndex]
        var consumedCount = 1
        let finalText = NSMutableAttributedString()
        
        let gap: CGFloat = 8.0
        let baseFont = NSFont(name: fontName, size: config.koreanFontSize) ?? NSFont.monospacedSystemFont(ofSize: config.koreanFontSize, weight: .regular)
        
        // 볼드 선택
        var characterFont = baseFont
        if config.koreanIsCharacterBold {
            characterFont = NSFontManager.shared.convert(baseFont, toHaveTrait: .boldFontMask)
        }
        
        // 정렬에 따른 탭 위치 계산
        let nameTab: NSTextTab
        let nameLimitAbsolute: CGFloat
        let nameAnchorAbsolute: CGFloat
        let maxAllowedWidth: CGFloat
        
        if config.koreanCharacterAlignment == .right {
            // 오른쪽 정렬 (기존 방식)
            nameAnchorAbsolute = LayoutConfig.KoreanLayout.dialogueIndent - gap
            nameLimitAbsolute = LayoutConfig.KoreanLayout.actionLeft
            let relativeNameAnchor = nameAnchorAbsolute - safetyMargin
            nameTab = NSTextTab(textAlignment: .right, location: relativeNameAnchor, options: [:])
            maxAllowedWidth = nameAnchorAbsolute - nameLimitAbsolute
        } else {
            // 왼쪽 정렬 (새로운 방식)
            nameLimitAbsolute = LayoutConfig.KoreanLayout.characterLeftAligned
            nameAnchorAbsolute = LayoutConfig.KoreanLayout.dialogueIndent - gap
            let relativeNameStart = nameLimitAbsolute - safetyMargin
            nameTab = NSTextTab(textAlignment: .left, location: relativeNameStart, options: [:])
            maxAllowedWidth = nameAnchorAbsolute - nameLimitAbsolute
        }
        
        let relativeDialogueStart = LayoutConfig.KoreanLayout.dialogueIndent - safetyMargin
        let dialogueTab = NSTextTab(textAlignment: .left, location: relativeDialogueStart, options: [:])
        
        // 이름 길이 계산 및 축소
        let tempAttrs: [NSAttributedString.Key: Any] = [.font: characterFont]
        let actualNameWidth = characterElement.text.size(withAttributes: tempAttrs).width
        
        var expansionFactor: CGFloat = 0.0
        if actualNameWidth > maxAllowedWidth {
            expansionFactor = (maxAllowedWidth / actualNameWidth) - 1.0
        }
        
        let style = NSMutableParagraphStyle()
        style.lineSpacing = LayoutConfig.KoreanLayout.lineSpacing
        style.lineBreakMode = .byWordWrapping
        style.alignment = .left
        style.tabStops = [nameTab, dialogueTab]
        style.headIndent = relativeDialogueStart
        
        var baseNameAttrs: [NSAttributedString.Key: Any] = [.font: characterFont, .paragraphStyle: style, .foregroundColor: NSColor.black]
        if expansionFactor < 0 { baseNameAttrs[.expansion] = expansionFactor }
        
        if !characterElement.textRuns.isEmpty {
            finalText.append(NSAttributedString(string: "\t", attributes: baseNameAttrs))
            finalText.append(ScriptChangeStyle.attributedString(runs: characterElement.textRuns, baseAttributes: baseNameAttrs))
        } else {
            let nameAttrs = ScriptChangeStyle.attributes(baseNameAttrs, changeType: characterElement.changeType)
            finalText.append(NSAttributedString(string: "\t" + characterElement.text, attributes: nameAttrs))
        }

        let contentAttrs: [NSAttributedString.Key: Any] = [.font: baseFont, .paragraphStyle: style, .foregroundColor: NSColor.black]
        finalText.append(NSAttributedString(string: "\t", attributes: contentAttrs))
        
        var currentIndex = startIndex + 1
        while currentIndex < elements.count {
            let nextElement = elements[currentIndex]
            if nextElement.type == .dialogue || nextElement.type == .parenthetical {
                if !nextElement.textRuns.isEmpty {
                    finalText.append(ScriptChangeStyle.attributedString(runs: nextElement.textRuns, baseAttributes: contentAttrs))
                    finalText.append(NSAttributedString(string: " ", attributes: contentAttrs))
                } else {
                    let changedContentAttrs = ScriptChangeStyle.attributes(contentAttrs, changeType: nextElement.changeType)
                    finalText.append(NSAttributedString(string: nextElement.text + " ", attributes: changedContentAttrs))
                }
                consumedCount += 1
                currentIndex += 1
            } else { break }
        }
        
        let expandedWidth = pageWidth - safetyMargin - LayoutConfig.KoreanLayout.dialogueRight
        return (finalText, expandedWidth, consumedCount, .dialogue)
    }
    
    private func createParagraphStyle(alignment: NSTextAlignment) -> NSMutableParagraphStyle {
        let style = NSMutableParagraphStyle()
        style.lineSpacing = LayoutConfig.KoreanLayout.lineSpacing // 변경: LayoutConfig 사용
        style.lineBreakMode = .byWordWrapping
        style.alignment = alignment
        return style
    }
    
    private func createAttributedString(for element: ScriptElement) -> NSAttributedString {
        let paragraphStyle = NSMutableParagraphStyle()
        paragraphStyle.lineSpacing = LayoutConfig.KoreanLayout.lineSpacing // 변경: LayoutConfig 사용
        paragraphStyle.alignment = .left
        paragraphStyle.lineBreakMode = .byWordWrapping
        
        var font = NSFont(name: fontName, size: config.koreanFontSize) ?? NSFont.monospacedSystemFont(ofSize: config.koreanFontSize, weight: .regular)
        let text = element.text
        
        switch element.type {
        case .action:
            paragraphStyle.alignment = .left
            paragraphStyle.hyphenationFactor = 1.0
        case .transition:
            if config.koreanIsTransitionBold {
                font = NSFontManager.shared.convert(font, toHaveTrait: .boldFontMask)
            }
            paragraphStyle.alignment = .right
        case .centered:
            font = NSFontManager.shared.convert(font, toHaveTrait: .boldFontMask)
            paragraphStyle.alignment = .center
        case .sceneHeading:
            paragraphStyle.alignment = .left
        default: break
        }
        let baseAttributes: [NSAttributedString.Key: Any] = [.font: font, .paragraphStyle: paragraphStyle, .foregroundColor: NSColor.black]

        if !element.textRuns.isEmpty {
            return ScriptChangeStyle.attributedString(runs: element.textRuns, baseAttributes: baseAttributes)
        }

        let attributes = ScriptChangeStyle.attributes(baseAttributes, changeType: element.changeType)
        return NSAttributedString(string: text, attributes: attributes)
    }
    
    // 변경: LayoutConfig의 static 변수 사용
    private func getXPosition(for type: ElementType) -> CGFloat {
        switch type {
        case .sceneHeading: return LayoutConfig.KoreanLayout.sceneLeft
        case .action: return LayoutConfig.KoreanLayout.actionLeft
        case .transition: return LayoutConfig.KoreanLayout.transitionLeft
        case .centered: return LayoutConfig.KoreanLayout.centeredLeft
        default: return LayoutConfig.KoreanLayout.marginLeft
        }
    }
    
    // 변경: LayoutConfig의 static 변수 사용
    private func getWidth(for type: ElementType) -> CGFloat {
        switch type {
        case .sceneHeading: return pageWidth - LayoutConfig.KoreanLayout.sceneLeft - LayoutConfig.KoreanLayout.sceneRight
        case .action: return pageWidth - LayoutConfig.KoreanLayout.actionLeft - LayoutConfig.KoreanLayout.actionRight
        case .dialogue, .character, .parenthetical: return pageWidth - LayoutConfig.KoreanLayout.dialogueLeft - LayoutConfig.KoreanLayout.dialogueRight
        case .transition: return pageWidth - LayoutConfig.KoreanLayout.transitionLeft - LayoutConfig.KoreanLayout.transitionRight
        case .centered: return pageWidth - LayoutConfig.KoreanLayout.centeredLeft - LayoutConfig.KoreanLayout.centeredRight
        default: return pageWidth - LayoutConfig.KoreanLayout.marginLeft - LayoutConfig.KoreanLayout.marginRight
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
    
    private func drawPageNumber(_ number: Int, in context: CGContext) {
        if number == 1 { return }
        let text = "\(number)."
        let font = NSFont(name: fontName, size: config.koreanFontSize) ?? NSFont.monospacedSystemFont(ofSize: config.koreanFontSize, weight: .regular)
        let attributes: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: NSColor.black]
        let x = pageWidth - LayoutConfig.KoreanLayout.pageNumberRight - 20 // 변경: LayoutConfig 사용
        let y = pageHeight - LayoutConfig.KoreanLayout.pageNumberTop // 변경: LayoutConfig 사용
        NSAttributedString(string: text, attributes: attributes).draw(at: CGPoint(x: x, y: y))
    }
}
