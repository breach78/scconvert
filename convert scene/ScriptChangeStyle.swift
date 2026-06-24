import AppKit

enum ScriptChangeStyle {
    static func baseAttributes(
        _ attributes: [NSAttributedString.Key: Any],
        for runs: [ScriptTextRun]
    ) -> [NSAttributedString.Key: Any] {
        guard runs.contains(where: { $0.changeType == .deleted }) else {
            return attributes
        }

        var styledAttributes = attributes
        let foregroundColor = attributes[.foregroundColor] as? NSColor ?? NSColor.black
        styledAttributes[.foregroundColor] = foregroundColor.withAlphaComponent(0.35)
        return styledAttributes
    }

    static func attributes(
        _ attributes: [NSAttributedString.Key: Any],
        changeType: ScriptChangeType
    ) -> [NSAttributedString.Key: Any] {
        var styledAttributes = attributes

        switch changeType {
        case .unchanged:
            break
        case .added:
            styledAttributes[.backgroundColor] = NSColor(
                calibratedRed: 1.0,
                green: 0.92,
                blue: 0.20,
                alpha: 0.55
            )
        case .deleted:
            let foregroundColor = styledAttributes[.foregroundColor] as? NSColor ?? NSColor.black
            styledAttributes[.foregroundColor] = foregroundColor.withAlphaComponent(0.35)
            styledAttributes[.backgroundColor] = NSColor(
                calibratedRed: 1.0,
                green: 0.55,
                blue: 0.55,
                alpha: 0.35
            )
        case .sceneChanged:
            styledAttributes[.backgroundColor] = NSColor(
                calibratedRed: 1.0,
                green: 0.96,
                blue: 0.45,
                alpha: 0.28
            )
        }

        return styledAttributes
    }

    static func attributedString(
        runs: [ScriptTextRun],
        baseAttributes: [NSAttributedString.Key: Any],
        transform: (String) -> String = { $0 }
    ) -> NSAttributedString {
        let result = NSMutableAttributedString(string: "")
        let fadedBaseAttributes = Self.baseAttributes(baseAttributes, for: runs)

        for run in runs {
            let attributes = attributes(fadedBaseAttributes, changeType: run.changeType)
            result.append(NSAttributedString(string: transform(run.text), attributes: attributes))
        }

        return result
    }
}
