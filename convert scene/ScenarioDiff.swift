import Foundation

enum ScenarioDiff {
    static func renderElements(old oldElements: [ScriptElement], new newElements: [ScriptElement]) -> [ScriptElement] {
        let newCoverElements = newElements.filter { isCoverElement($0.type) }
        let oldBodyElements = oldElements.filter { !isCoverElement($0.type) }
        let newBodyElements = newElements.filter { !isCoverElement($0.type) }

        return newCoverElements + diffBody(old: oldBodyElements, new: newBodyElements)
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

    private static func interleavedChanges(deleted: [ScriptElement], added: [ScriptElement]) -> [ScriptElement] {
        var result: [ScriptElement] = []
        var deletedIndex = 0
        var addedIndex = 0

        while deletedIndex < deleted.count || addedIndex < added.count {
            if deletedIndex < deleted.count,
               addedIndex < added.count,
               deleted[deletedIndex].type == added[addedIndex].type {
                let pairedElements = inlineChangedPair(
                    old: deleted[deletedIndex],
                    new: added[addedIndex]
                )
                result.append(pairedElements.old)
                result.append(pairedElements.new)
                deletedIndex += 1
                addedIndex += 1
                continue
            }

            if deletedIndex < deleted.count {
                result.append(deleted[deletedIndex].withChangeType(.deleted))
                deletedIndex += 1
            }

            if addedIndex < added.count {
                result.append(added[addedIndex].withChangeType(.added))
                addedIndex += 1
            }
        }

        return result
    }

    private static func inlineChangedPair(
        old oldElement: ScriptElement,
        new newElement: ScriptElement
    ) -> (old: ScriptElement, new: ScriptElement) {
        let runs = inlineRuns(old: oldElement.text, new: newElement.text)
        let oldTextRuns = mergeRuns(runs.old)

        return (
            oldElement.withChangeType(.deleted, textRuns: oldTextRuns),
            newElement.withChangeType(.added)
        )
    }

    private static func inlineRuns(
        old oldText: String,
        new newText: String
    ) -> (old: [ScriptTextRun], new: [ScriptTextRun]) {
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
                oldIndex += 1
                continue
            }

            if newIndex < newCount {
                newRuns.append(ScriptTextRun(text: String(newCharacters[newIndex]), changeType: .added))
                newIndex += 1
            }
        }

        return (oldRuns, newRuns)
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
        textRuns: [ScriptTextRun] = []
    ) -> ScriptElement {
        ScriptElement(type: type, text: text, changeType: changeType, textRuns: textRuns)
    }
}
