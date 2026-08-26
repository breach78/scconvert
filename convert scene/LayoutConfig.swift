import SwiftUI
import Combine

class LayoutConfig: ObservableObject {
    // MARK: - 포맷 선택
    @Published var formatType: FormatType = .centered
    
    // MARK: - 중앙정렬식 설정
    @Published var centeredFontSize: CGFloat = 12.0
    @Published var centeredIsTitleBold: Bool = true
    @Published var centeredIsCharacterBold: Bool = true
    @Published var centeredIsSceneHeadingBold: Bool = true
    @Published var centeredIsTransitionBold: Bool = false
    @Published var centeredShowRightSceneNumber: Bool = false
    
    // MARK: - 한국식 설정
    @Published var koreanFontSize: CGFloat = 11.0
    @Published var koreanIsTitleBold: Bool = true
    @Published var koreanIsSceneBold: Bool = true
    @Published var koreanIsCharacterBold: Bool = true
    @Published var koreanIsTransitionBold: Bool = false
    @Published var koreanCharacterAlignment: CharacterAlignment = .right
    
    enum CharacterAlignment: String, CaseIterable {
        case right = "오른쪽"
        case left = "왼쪽"
    }
    
    // MARK: - 중앙정렬식 고정 레이아웃
    struct CenteredLayout {
        static let marginTop: CGFloat = 72.0
        static let marginBottom: CGFloat = 72.0
        static let marginLeft: CGFloat = 108.0
        static let marginRight: CGFloat = 54.0
        
        static let sceneLeft: CGFloat = 108.0
        static let sceneRight: CGFloat = 54.0
        
        static let actionLeft: CGFloat = 108.0
        static let actionRight: CGFloat = 54.0
        
        static let characterLeft: CGFloat = 252.0
        static let characterRight: CGFloat = 73.0
        
        static let dialogueLeft: CGFloat = 180.0
        static let dialogueRight: CGFloat = 163.0
        
        static let parentheticalLeft: CGFloat = 209.0
        static let parentheticalRight: CGFloat = 199.0
        
        static let transitionLeft: CGFloat = 396.0
        static let transitionRight: CGFloat = 84.0
        
        static let centeredLeft: CGFloat = 79.65
        static let centeredRight: CGFloat = 82.35
        
        static let lineSpacing: CGFloat = 0.0
        
        static let pageNumberTop: CGFloat = 36.0
        static let pageNumberRight: CGFloat = 54.0
        
        static let sceneNumberGap: CGFloat = 10.0
    }
    
    // MARK: - 한국식 고정 레이아웃
    struct KoreanLayout {
        static let marginTop: CGFloat = 99.2
        static let marginBottom: CGFloat = 85.0
        static let marginLeft: CGFloat = 85.0
        static let marginRight: CGFloat = 85.0
        
        static let sceneLeft: CGFloat = 85.0
        static let sceneRight: CGFloat = 85.0
        
        static let actionLeft: CGFloat = 85.0
        static let actionRight: CGFloat = 85.0
        
        // 캐릭터 왼쪽 정렬 시 위치 (지문보다 20pt 들여쓰기)
        static let characterLeftAligned: CGFloat = 105.0
        
        static let dialogueLeft: CGFloat = 85.0
        static let dialogueRight: CGFloat = 113.35
        
        static let dialogueIndent: CGFloat = 168.8
        
        static let transitionLeft: CGFloat = 300.0
        static let transitionRight: CGFloat = 85.0
        
        static let centeredLeft: CGFloat = 85.0
        static let centeredRight: CGFloat = 85.0
        
        static let paragraphSpacing: CGFloat = 13.0
        static let lineSpacing: CGFloat = 1.0
        
        static let pageNumberTop: CGFloat = 74.0
        static let pageNumberRight: CGFloat = 75.0
    }
    
    // MARK: - 중앙정렬식 동적 계산
    var centeredParagraphSpacing: CGFloat {
        let baseSpacing: CGFloat = 18.5
        let ratio = centeredFontSize / 12.0
        return baseSpacing * pow(ratio, 6.0)
    }
}
