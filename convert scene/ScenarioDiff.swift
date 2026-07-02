import Foundation

enum ScenarioDiff {
    private static let minimumSceneSimilarity = 0.30

    static func renderElements(old oldElements: [ScriptElement], new newElements: [ScriptElement]) -> [ScriptElement] {
        let newCoverElements = newElements.filter { isCoverElement($0.type) }
        let oldScenes = sceneGroups(from: oldElements.filter { !isCoverElement($0.type) })
        let newScenes = sceneGroups(from: newElements.filter { !isCoverElement($0.type) })

        return newCoverElements + diffScenes(old: oldScenes, new: newScenes)
    }

    static func renderChangedScenesOnly(old oldElements: [ScriptElement], new newElements: [ScriptElement]) -> [ScriptElement] {
        let oldScenes = sceneGroups(from: oldElements.filter { !isCoverElement($0.type) })
        let newScenes = sceneGroups(from: newElements.filter { !isCoverElement($0.type) })
        return changedSceneElements(old: oldScenes, new: newScenes)
    }

    private struct SceneGroup {
        var number: Int
        var elements: [ScriptElement]

        var signature: String {
            elements
                .map { "\($0.type)|\(normalizedText($0.text))" }
                .joined(separator: "\n")
        }

        var headingText: String {
            elements.first { $0.type == .sceneHeading }?.text ?? ""
        }

        var bodyText: String {
            elements
                .filter { $0.type != .sceneHeading }
                .map { $0.text }
                .joined(separator: "\n")
        }

        var characterNames: Set<String> {
            Set(
                elements
                    .filter { $0.type == .character }
                    .map { normalizedText($0.text) }
                    .filter { !$0.isEmpty }
            )
        }

        var elementTypes: [ElementType] {
            elements.map { $0.type }
        }

        func elementsWithChangeType(_ changeType: ScriptChangeType) -> [ScriptElement] {
            elements.map { element in
                element.withChangeType(
                    changeType,
                    sceneNumberOverride: sceneNumberOverride(for: element)
                )
            }
        }

        func sceneNumberOverride(for element: ScriptElement) -> Int? {
            element.type == .sceneHeading && number > 0 ? number : nil
        }
    }

    private enum SceneEdit {
        case unchanged(SceneGroup)
        case modified(old: SceneGroup, new: SceneGroup)
        case deleted(SceneGroup)
        case added(SceneGroup)
    }

    private enum SceneChoice {
        case none
        case match
        case delete
        case insert
    }

    private struct SceneScoreCell {
        var score: Double
        var choice: SceneChoice
    }

    private static func diffScenes(old: [SceneGroup], new: [SceneGroup]) -> [ScriptElement] {
        alignedSceneEdits(old: old, new: new).flatMap { edit in
            switch edit {
            case .unchanged(let scene):
                return scene.elementsWithChangeType(.unchanged)
            case .modified(let oldScene, let newScene):
                return diffMatchedScene(old: oldScene, new: newScene)
            case .deleted(let scene):
                return scene.elementsWithChangeType(.deleted)
            case .added(let scene):
                return scene.elementsWithChangeType(.added)
            }
        }
    }

    private static func changedSceneElements(old: [SceneGroup], new: [SceneGroup]) -> [ScriptElement] {
        alignedSceneEdits(old: old, new: new).flatMap { edit in
            switch edit {
            case .unchanged:
                return [] as [ScriptElement]
            case .modified(_, let newScene):
                return newScene.elementsWithChangeType(.sceneChanged)
            case .deleted(let scene):
                return scene.elementsWithChangeType(.sceneChanged)
            case .added(let scene):
                return scene.elementsWithChangeType(.sceneChanged)
            }
        }
    }

    private static func diffMatchedScene(old oldScene: SceneGroup, new newScene: SceneGroup) -> [ScriptElement] {
        diffBody(old: oldScene.elements, new: newScene.elements).map { element in
            element.withChangeType(
                element.changeType,
                textRuns: element.textRuns,
                sceneNumberOverride: element.type == .sceneHeading ? newScene.number : nil
            )
        }
    }

    private static func alignedSceneEdits(old: [SceneGroup], new: [SceneGroup]) -> [SceneEdit] {
        let oldCount = old.count
        let newCount = new.count
        var table = Array(
            repeating: Array(
                repeating: SceneScoreCell(score: 0, choice: .none),
                count: newCount + 1
            ),
            count: oldCount + 1
        )

        if oldCount > 0 {
            for oldIndex in stride(from: oldCount - 1, through: 0, by: -1) {
                table[oldIndex][newCount] = SceneScoreCell(score: 0, choice: .delete)
            }
        }

        if newCount > 0 {
            for newIndex in stride(from: newCount - 1, through: 0, by: -1) {
                table[oldCount][newIndex] = SceneScoreCell(score: 0, choice: .insert)
            }
        }

        if oldCount > 0 && newCount > 0 {
            for oldIndex in stride(from: oldCount - 1, through: 0, by: -1) {
                for newIndex in stride(from: newCount - 1, through: 0, by: -1) {
                    let similarity = sceneSimilarity(old[oldIndex], new[newIndex])
                    let canMatch = similarity >= minimumSceneSimilarity
                    let matchScore = canMatch ? table[oldIndex + 1][newIndex + 1].score + similarity : -Double.infinity
                    let deleteScore = table[oldIndex + 1][newIndex].score
                    let insertScore = table[oldIndex][newIndex + 1].score

                    if matchScore >= deleteScore && matchScore >= insertScore {
                        table[oldIndex][newIndex] = SceneScoreCell(score: matchScore, choice: .match)
                    } else if deleteScore >= insertScore {
                        table[oldIndex][newIndex] = SceneScoreCell(score: deleteScore, choice: .delete)
                    } else {
                        table[oldIndex][newIndex] = SceneScoreCell(score: insertScore, choice: .insert)
                    }
                }
            }
        }

        var edits: [SceneEdit] = []
        var oldIndex = 0
        var newIndex = 0

        while oldIndex < oldCount || newIndex < newCount {
            switch table[oldIndex][newIndex].choice {
            case .match:
                if old[oldIndex].signature == new[newIndex].signature {
                    edits.append(.unchanged(new[newIndex]))
                } else {
                    edits.append(.modified(old: old[oldIndex], new: new[newIndex]))
                }
                oldIndex += 1
                newIndex += 1
            case .delete:
                edits.append(.deleted(old[oldIndex]))
                oldIndex += 1
            case .insert:
                edits.append(.added(new[newIndex]))
                newIndex += 1
            case .none:
                if oldIndex < oldCount {
                    edits.append(.deleted(old[oldIndex]))
                    oldIndex += 1
                } else if newIndex < newCount {
                    edits.append(.added(new[newIndex]))
                    newIndex += 1
                }
            }
        }

        return edits
    }

    private static func diffBody(old: [ScriptElement], new: [ScriptElement]) -> [ScriptElement] {
        let oldCount = old.count
        let newCount = new.count
        var table = Array(
            repeating: Array(repeating: 0, count: newCount + 1),
            count: oldCount + 1
        )

        if oldCount > 0 && newCount > 0 {
            for oldIndex in stride(from: oldCount - 1, through: 0, by: -1) {
                for newIndex in stride(from: newCount - 1, through: 0, by: -1) {
                    if isSameElement(old[oldIndex], new[newIndex]) {
                        table[oldIndex][newIndex] = table[oldIndex + 1][newIndex + 1] + 1
                    } else {
                        table[oldIndex][newIndex] = max(
                            table[oldIndex + 1][newIndex],
                            table[oldIndex][newIndex + 1]
                        )
                    }
                }
            }
        }

        var result: [ScriptElement] = []
        var oldIndex = 0
        var newIndex = 0

        while oldIndex < oldCount || newIndex < newCount {
            if oldIndex < oldCount,
               newIndex < newCount,
               isSameElement(old[oldIndex], new[newIndex]) {
                result.append(new[newIndex].withChangeType(.unchanged))
                oldIndex += 1
                newIndex += 1
                continue
            }

            var deletedElements: [ScriptElement] = []
            var addedElements: [ScriptElement] = []

            while oldIndex < oldCount || newIndex < newCount {
                if oldIndex < oldCount,
                   newIndex < newCount,
                   isSameElement(old[oldIndex], new[newIndex]) {
                    break
                }

                if oldIndex < oldCount,
                   (newIndex == newCount || table[oldIndex + 1][newIndex] >= table[oldIndex][newIndex + 1]) {
                    deletedElements.append(old[oldIndex])
                    oldIndex += 1
                    continue
                }

                if newIndex < newCount {
                    addedElements.append(new[newIndex])
                    newIndex += 1
                }
            }

            result.append(contentsOf: interleavedChanges(deleted: deletedElements, added: addedElements))
        }

        return result
    }

    private static func sceneGroups(from elements: [ScriptElement]) -> [SceneGroup] {
        var groups: [SceneGroup] = []
        var currentElements: [ScriptElement] = []
        var currentNumber = 0

        for element in elements {
            if element.type == .sceneHeading {
                if !currentElements.isEmpty {
                    groups.append(SceneGroup(number: currentNumber, elements: currentElements))
                }
                currentNumber += 1
                currentElements = [element]
            } else {
                currentElements.append(element)
            }
        }

        if !currentElements.isEmpty {
            groups.append(SceneGroup(number: currentNumber, elements: currentElements))
        }

        return groups
    }

    private static func interleavedChanges(deleted: [ScriptElement], added: [ScriptElement]) -> [ScriptElement] {
        var result: [ScriptElement] = []
        var deletedIndex = 0
        var addedIndex = 0

        while deletedIndex < deleted.count || addedIndex < added.count {
            if deletedIndex < deleted.count,
               addedIndex < added.count,
               deleted[deletedIndex].type == added[addedIndex].type {
                let pairedElements = inlineChangedElements(
                    old: deleted[deletedIndex],
                    new: added[addedIndex]
                )
                result.append(contentsOf: pairedElements)
                deletedIndex += 1
                addedIndex += 1
                continue
            }

            if deletedIndex < deleted.count {
                result.append(deleted[deletedIndex].withChangeType(.deleted))
                deletedIndex += 1
            }

            if addedIndex < added.count {
                result.append(
                    added[addedIndex].withChangeType(
                        .added,
                        textRuns: addedWordRuns(for: added[addedIndex].text)
                    )
                )
                addedIndex += 1
            }
        }

        return result
    }

    private static func inlineChangedElements(
        old oldElement: ScriptElement,
        new newElement: ScriptElement
    ) -> [ScriptElement] {
        let diff = inlineRuns(old: oldElement.text, new: newElement.text)
        let oldTextRuns = mergeRuns(diff.old)
        let newTextRuns = mergeRuns(
            highlightedNewRuns(diff.new, deletionOffsets: diff.deletionOffsets)
        )
        let hasDeletedText = oldTextRuns.contains { $0.changeType == .deleted }
        let hasAddedText = newTextRuns.contains { $0.changeType == .added }

        if !hasDeletedText && hasAddedText {
            return [newElement.withChangeType(.added, textRuns: newTextRuns)]
        }

        return [
            oldElement.withChangeType(.deleted, textRuns: oldTextRuns),
            newElement.withChangeType(.added, textRuns: newTextRuns)
        ]
    }

    private static func addedWordRuns(for text: String) -> [ScriptTextRun] {
        let runs = text.map { character in
            ScriptTextRun(text: String(character), changeType: .added)
        }
        return mergeRuns(highlightedNewRuns(runs, deletionOffsets: []))
    }

    private static func inlineRuns(
        old oldText: String,
        new newText: String
    ) -> (old: [ScriptTextRun], new: [ScriptTextRun], deletionOffsets: [Int]) {
        let oldCharacters = Array(oldText)
        let newCharacters = Array(newText)
        let oldCount = oldCharacters.count
        let newCount = newCharacters.count
        var table = Array(
            repeating: Array(repeating: 0, count: newCount + 1),
            count: oldCount + 1
        )

        if oldCount > 0 && newCount > 0 {
            for oldIndex in stride(from: oldCount - 1, through: 0, by: -1) {
                for newIndex in stride(from: newCount - 1, through: 0, by: -1) {
                    if oldCharacters[oldIndex] == newCharacters[newIndex] {
                        table[oldIndex][newIndex] = table[oldIndex + 1][newIndex + 1] + 1
                    } else {
                        table[oldIndex][newIndex] = max(
                            table[oldIndex + 1][newIndex],
                            table[oldIndex][newIndex + 1]
                        )
                    }
                }
            }
        }

        var oldRuns: [ScriptTextRun] = []
        var newRuns: [ScriptTextRun] = []
        var deletionOffsets: [Int] = []
        var oldIndex = 0
        var newIndex = 0

        while oldIndex < oldCount || newIndex < newCount {
            if oldIndex < oldCount,
               newIndex < newCount,
               oldCharacters[oldIndex] == newCharacters[newIndex] {
                let text = String(oldCharacters[oldIndex])
                oldRuns.append(ScriptTextRun(text: text, changeType: .unchanged))
                newRuns.append(ScriptTextRun(text: text, changeType: .unchanged))
                oldIndex += 1
                newIndex += 1
                continue
            }

            if oldIndex < oldCount,
               (newIndex == newCount || table[oldIndex + 1][newIndex] >= table[oldIndex][newIndex + 1]) {
                oldRuns.append(ScriptTextRun(text: String(oldCharacters[oldIndex]), changeType: .deleted))
                deletionOffsets.append(newIndex)
                oldIndex += 1
                continue
            }

            if newIndex < newCount {
                newRuns.append(ScriptTextRun(text: String(newCharacters[newIndex]), changeType: .added))
                newIndex += 1
            }
        }

        return (oldRuns, newRuns, deletionOffsets)
    }

    private static func highlightedNewRuns(
        _ runs: [ScriptTextRun],
        deletionOffsets: [Int]
    ) -> [ScriptTextRun] {
        let characters = runs.flatMap { run in
            run.text.map { character in
                (character: character, changeType: run.changeType)
            }
        }
        guard !characters.isEmpty else { return [] }

        let newCharacters = characters.map { $0.character }
        var highlighted = Array(repeating: false, count: characters.count)

        for index in characters.indices where characters[index].changeType == .added {
            let range = wordRange(containing: index, in: newCharacters)
            for highlightedIndex in range {
                highlighted[highlightedIndex] = true
            }
        }

        for offset in deletionOffsets {
            let range = contextWordRange(containingOffset: offset, in: newCharacters)
            for highlightedIndex in range {
                highlighted[highlightedIndex] = true
            }
        }

        return characters.indices.map { index in
            ScriptTextRun(
                text: String(characters[index].character),
                changeType: highlighted[index] ? .added : .unchanged
            )
        }
    }

    private static func wordRange(containing index: Int, in characters: [Character]) -> Range<Int> {
        guard characters.indices.contains(index), !characters[index].isWhitespace else {
            return index..<index
        }

        var start = index
        while start > 0 && !characters[start - 1].isWhitespace {
            start -= 1
        }

        var end = index + 1
        while end < characters.count && !characters[end].isWhitespace {
            end += 1
        }

        return start..<end
    }

    private static func contextWordRange(
        containingOffset offset: Int,
        in characters: [Character]
    ) -> Range<Int> {
        guard !characters.isEmpty else { return 0..<0 }

        let clampedOffset = min(max(offset, 0), characters.count)
        let previousWordRange = wordRangeBefore(offset: clampedOffset, in: characters)
        let nextWordRange = wordRangeAfter(offset: clampedOffset, in: characters)

        let start = previousWordRange?.lowerBound ?? nextWordRange?.lowerBound ?? 0
        let end = nextWordRange?.upperBound ?? previousWordRange?.upperBound ?? 0

        return start..<end
    }

    private static func wordRangeBefore(offset: Int, in characters: [Character]) -> Range<Int>? {
        guard offset > 0 else { return nil }

        var index = offset - 1
        while index >= 0 && characters[index].isWhitespace {
            if index == 0 { return nil }
            index -= 1
        }

        return wordRange(containing: index, in: characters)
    }

    private static func wordRangeAfter(offset: Int, in characters: [Character]) -> Range<Int>? {
        var index = offset
        while index < characters.count && characters[index].isWhitespace {
            index += 1
        }

        guard index < characters.count else { return nil }
        return wordRange(containing: index, in: characters)
    }

    private static func mergeRuns(_ runs: [ScriptTextRun]) -> [ScriptTextRun] {
        var merged: [ScriptTextRun] = []

        for run in runs where !run.text.isEmpty {
            if let last = merged.last, last.changeType == run.changeType {
                merged[merged.count - 1].text += run.text
            } else {
                merged.append(run)
            }
        }

        return merged
    }

    private static func sceneSimilarity(_ lhs: SceneGroup, _ rhs: SceneGroup) -> Double {
        if lhs.signature == rhs.signature {
            return 1.0
        }

        var weightedScore = 0.0
        var totalWeight = 0.0

        addWeightedScore(
            textSimilarity(lhs.headingText, rhs.headingText),
            weight: 0.34,
            isAvailable: !lhs.headingText.isEmpty || !rhs.headingText.isEmpty,
            weightedScore: &weightedScore,
            totalWeight: &totalWeight
        )
        addWeightedScore(
            textSimilarity(lhs.bodyText, rhs.bodyText),
            weight: 0.44,
            isAvailable: !lhs.bodyText.isEmpty || !rhs.bodyText.isEmpty,
            weightedScore: &weightedScore,
            totalWeight: &totalWeight
        )
        addWeightedScore(
            setSimilarity(lhs.characterNames, rhs.characterNames),
            weight: 0.12,
            isAvailable: !lhs.characterNames.isEmpty || !rhs.characterNames.isEmpty,
            weightedScore: &weightedScore,
            totalWeight: &totalWeight
        )
        addWeightedScore(
            elementTypeSimilarity(lhs.elementTypes, rhs.elementTypes),
            weight: 0.10,
            isAvailable: !lhs.elementTypes.isEmpty || !rhs.elementTypes.isEmpty,
            weightedScore: &weightedScore,
            totalWeight: &totalWeight
        )

        guard totalWeight > 0 else { return 0 }
        return weightedScore / totalWeight
    }

    private static func addWeightedScore(
        _ score: Double,
        weight: Double,
        isAvailable: Bool,
        weightedScore: inout Double,
        totalWeight: inout Double
    ) {
        guard isAvailable else { return }
        weightedScore += score * weight
        totalWeight += weight
    }

    private static func textSimilarity(_ lhs: String, _ rhs: String) -> Double {
        let leftText = comparableText(lhs)
        let rightText = comparableText(rhs)

        if leftText.isEmpty && rightText.isEmpty { return 1.0 }
        if leftText.isEmpty || rightText.isEmpty { return 0.0 }
        if leftText == rightText { return 1.0 }

        return countedDiceSimilarity(
            left: ngramCounts(for: leftText),
            right: ngramCounts(for: rightText)
        )
    }

    private static func comparableText(_ text: String) -> String {
        let folded = text.folding(
            options: [.caseInsensitive, .widthInsensitive, .diacriticInsensitive],
            locale: Locale(identifier: "ko_KR")
        )
        let allowedCharacters = CharacterSet.letters.union(.decimalDigits)
        let scalars = folded.unicodeScalars.filter { allowedCharacters.contains($0) }
        return String(String.UnicodeScalarView(scalars))
    }

    private static func ngramCounts(for text: String) -> [String: Int] {
        let characters = Array(text)
        guard !characters.isEmpty else { return [:] }
        guard characters.count > 1 else { return [text: 1] }

        var counts: [String: Int] = [:]
        for index in 0..<(characters.count - 1) {
            let ngram = String(characters[index]) + String(characters[index + 1])
            counts[ngram, default: 0] += 1
        }
        return counts
    }

    private static func countedDiceSimilarity(left: [String: Int], right: [String: Int]) -> Double {
        let leftTotal = left.values.reduce(0, +)
        let rightTotal = right.values.reduce(0, +)
        guard leftTotal > 0 || rightTotal > 0 else { return 1.0 }
        guard leftTotal > 0 && rightTotal > 0 else { return 0.0 }

        let sharedCount = left.reduce(0) { result, item in
            result + min(item.value, right[item.key, default: 0])
        }
        return Double(sharedCount * 2) / Double(leftTotal + rightTotal)
    }

    private static func setSimilarity(_ lhs: Set<String>, _ rhs: Set<String>) -> Double {
        if lhs.isEmpty && rhs.isEmpty { return 1.0 }
        if lhs.isEmpty || rhs.isEmpty { return 0.0 }

        let sharedCount = lhs.intersection(rhs).count
        return Double(sharedCount * 2) / Double(lhs.count + rhs.count)
    }

    private static func elementTypeSimilarity(_ lhs: [ElementType], _ rhs: [ElementType]) -> Double {
        if lhs.isEmpty && rhs.isEmpty { return 1.0 }
        if lhs.isEmpty || rhs.isEmpty { return 0.0 }

        let matchCount = elementTypeLCSLength(lhs, rhs)
        return Double(matchCount) / Double(max(lhs.count, rhs.count))
    }

    private static func elementTypeLCSLength(_ lhs: [ElementType], _ rhs: [ElementType]) -> Int {
        var table = Array(
            repeating: Array(repeating: 0, count: rhs.count + 1),
            count: lhs.count + 1
        )

        for leftIndex in stride(from: lhs.count - 1, through: 0, by: -1) {
            for rightIndex in stride(from: rhs.count - 1, through: 0, by: -1) {
                if lhs[leftIndex] == rhs[rightIndex] {
                    table[leftIndex][rightIndex] = table[leftIndex + 1][rightIndex + 1] + 1
                } else {
                    table[leftIndex][rightIndex] = max(
                        table[leftIndex + 1][rightIndex],
                        table[leftIndex][rightIndex + 1]
                    )
                }
            }
        }

        return table[0][0]
    }

    private static func isSameElement(_ lhs: ScriptElement, _ rhs: ScriptElement) -> Bool {
        lhs.type == rhs.type && normalizedText(lhs.text) == normalizedText(rhs.text)
    }

    private static func normalizedText(_ text: String) -> String {
        text.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private static func isCoverElement(_ type: ElementType) -> Bool {
        switch type {
        case .title, .revision, .date, .author, .company, .contact,
             .coverTitle, .coverVersion, .coverDate, .coverAuthor, .coverProduction, .coverContact:
            return true
        default:
            return false
        }
    }
}

private extension ScriptElement {
    func withChangeType(
        _ changeType: ScriptChangeType,
        textRuns: [ScriptTextRun] = [],
        sceneNumberOverride: Int? = nil
    ) -> ScriptElement {
        ScriptElement(
            type: type,
            text: text,
            changeType: changeType,
            textRuns: textRuns,
            sceneNumberOverride: sceneNumberOverride ?? self.sceneNumberOverride
        )
    }
}
