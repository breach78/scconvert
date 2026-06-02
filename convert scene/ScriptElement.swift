import Foundation

enum ElementType {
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

struct ScriptElement {
    var type: ElementType
    var text: String
}
