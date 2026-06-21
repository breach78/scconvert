import Foundation

enum ElementType: Equatable {
    // 본문용 (공통)
    case sceneHeading
    case action
    case character
    case dialogue
    case parenthetical
    case transition
    case centered
    
    // 표지용 - 중앙정렬식
    case title          // #
    case revision       // ##
    case date           // ###
    case author         // ####
    case company        // #####
    case contact        // ######
    
    // 표지용 - 한국식
    case coverTitle         // #
    case coverVersion       // ##
    case coverDate          // ###
    case coverAuthor        // ####
    case coverProduction    // #####
    case coverContact       // ######
}

enum ScriptChangeType: Equatable {
    case unchanged
    case added
    case deleted
}

struct ScriptTextRun: Equatable {
    var text: String
    var changeType: ScriptChangeType
}

struct ScriptElement {
    var type: ElementType
    var text: String
    var changeType: ScriptChangeType
    var textRuns: [ScriptTextRun]

    init(
        type: ElementType,
        text: String,
        changeType: ScriptChangeType = .unchanged,
        textRuns: [ScriptTextRun] = []
    ) {
        self.type = type
        self.text = text
        self.changeType = changeType
        self.textRuns = textRuns
    }
}
