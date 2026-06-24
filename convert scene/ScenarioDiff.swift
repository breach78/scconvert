import Foundation

enum ScenarioDiff {
    static func renderElements(old oldElements: [ScriptElement], new newElements: [ScriptElement]) -> [ScriptElement] {
        let newCoverElements = newElements.filter { isCoverElement($0.type) }
        let oldBodyElements = oldElements.filter { !isCoverElement($0.type) }
        let newBodyElements = newElements.filter { !isCoverElement($0.type) }

        return newCoverElements + diffBody(old: oldBodyElements, new: newBodyElements)
    }

    static func renderChangedScenesOnly(old oldElements: [ScriptElement], new newElements: [ScriptElement]) -> [ScriptElement] {
        let oldScenes = sceneGroups(from: oldElements.filter { !isCoverElement($0.type) })
        let newScenes = sceneGroups(from: newElements.filter { !isCoverElement($0.type) })
        return changedSceneGroups(old: oldScenes, new: newScenes).flatMap { $0.highlightedElements }
    }

    private struct SceneGroup {
        var number: Int
        var elements: [ScriptElement]

        var signature: String {
            elements
                .map { "\($0.type)|\(normalizedText($0.text))" }
                .joined(separator: "\n")
        }

        var highlightedElements: [ScriptElement] {
            elements.map { element in
                element.withChangeType(.sceneChanged, sceneNumberOverride: element.type == .sceneHeading ? number : nil)
            }
        }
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
            } else if !currentElements.isEmpty {
                currentElements.append(element)
            }
        }

        if !currentElements.isEmpty {
            groups.append(SceneGroup(number: currentNumber, elements: currentElements))
        }

        return groups
    }

    private static func changedSceneGroups(old: [SceneGroup], new: [SceneGroup]) -> [SceneGroup] {
        let oldCount = old.count
        let newCount = new.count
        var table = Array(
            repeating: Array(repeating: 0, count: newCount + 1),
            count: oldCount + 1
        )

        if oldCount > 0 && newCount > 0 {
            for oldIndex in stride(from: oldCount - 1, through: 0, by: -1) {
                for newIndex in stride(from: newCount - 1, through: 0, by: -1) {
                    if old[oldIndex].signature == new[newIndex].signature {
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

        var result: [SceneGroup] = []
        var oldIndex = 0
        var newIndex = 0

        while oldIndex < oldCount || newIndex < newCount {
            if oldIndex < oldCount,
               newIndex < newCount,
               old[oldIndex].signature == new[newIndex].signature {
                oldIndex += 1
                newIndex += 1
                continue
            }

            var deletedScenes: [SceneGroup] = []
            var addedScenes: [SceneGroup] = []

            while oldIndex < oldCount || newIndex < newCount {
                if oldIndex < oldCount,
                   newIndex < newCount,
                   old[oldIndex].signature == new[newIndex].signature {
                    break
                }

                if oldIndex < oldCount,
                   (newIndex == newCount || table[oldIndex + 1][newIndex] >= table[oldIndex][newIndex + 1]) {
                    deletedScenes.append(old[oldIndex])
                    oldIndex += 1
                    continue
                }

                if newIndex < newCount {
                    addedScenes.append(new[newIndex])
                    newIndex += 1
                }
            }

            result.append(contentsOf: changedScenes(deleted: deletedScenes, added: addedScenes))
        }

        return result
    }

    private static func changedScenes(deleted: [SceneGroup], added: [SceneGroup]) -> [SceneGroup] {
        var result: [SceneGroup] = []
        let pairCount = min(deleted.count, added.count)

        if pairCount > 0 {
            result.append(contentsOf: added.prefix(pairCount))
        }

        if deleted.count > pairCount {
            result.append(contentsOf: deleted.dropFirst(pairCount))
        }

        if added.count > pairCount {
            result.append(contentsOf: added.dropFirst(pairCount))
        }

        return result.sorted { $0.number < $1.number }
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
