import SwiftUI

struct SettingsView: View {
    @ObservedObject var config: LayoutConfig
    
    var body: some View {
        ScrollView {
            VStack(spacing: 20) {
                // 포맷 선택
                formatSelector
                
                Divider()
                
                // 선택된 포맷에 따른 설정 표시
                if config.formatType == .centered {
                    centeredSettings
                } else {
                    koreanSettings
                }
            }
            .padding()
        }
    }
    
    private var formatSelector: some View {
        GroupBox(label: Text("시나리오 포맷").font(.headline)) {
            Picker("포맷 선택", selection: $config.formatType) {
                ForEach(FormatType.allCases, id: \.self) { format in
                    Text(format.rawValue).tag(format)
                }
            }
            .pickerStyle(.segmented)
            .padding(8)
        }
    }
    
    // MARK: - 중앙정렬식 설정
    private var centeredSettings: some View {
        VStack(spacing: 20) {
            GroupBox(label: Text("폰트 & 스타일").font(.headline)) {
                VStack(spacing: 10) {
                    stepperRow("폰트 크기", value: $config.centeredFontSize, step: 0.5)
                    toggleRow("씬 헤딩 볼드", value: $config.centeredIsSceneHeadingBold)
                    toggleRow("캐릭터 볼드", value: $config.centeredIsCharacterBold)
                    toggleRow("트랜지션 볼드", value: $config.centeredIsTransitionBold)
                    toggleRow("오른쪽 씬 번호 표시", value: $config.centeredShowRightSceneNumber)
                }
                .padding(8)
            }
            
            GroupBox(label: Text("레이아웃 정보 (읽기 전용)").font(.headline)) {
                VStack(alignment: .leading, spacing: 8) {
                    infoRow("상단 여백", value: LayoutConfig.CenteredLayout.marginTop)
                    infoRow("하단 여백", value: LayoutConfig.CenteredLayout.marginBottom)
                    infoRow("문단 간격", value: config.centeredParagraphSpacing)
                    infoRow("캐릭터 Left", value: LayoutConfig.CenteredLayout.characterLeft)
                    infoRow("대사 Left", value: LayoutConfig.CenteredLayout.dialogueLeft)
                }
                .padding(8)
                .font(.caption)
                .foregroundColor(.secondary)
            }
        }
    }
    
    // MARK: - 한국식 설정
    private var koreanSettings: some View {
        VStack(spacing: 20) {
            GroupBox(label: Text("폰트 & 스타일").font(.headline)) {
                VStack(spacing: 10) {
                    stepperRow("폰트 크기", value: $config.koreanFontSize, step: 0.5)
                    toggleRow("씬 헤딩 볼드", value: $config.koreanIsSceneBold)
                    toggleRow("캐릭터 볼드", value: $config.koreanIsCharacterBold)
                    toggleRow("트랜지션 볼드", value: $config.koreanIsTransitionBold)
                    
                    Divider()
                    
                    // 캐릭터 이름 정렬
                    VStack(alignment: .leading, spacing: 8) {
                        Text("캐릭터 이름 정렬")
                            .font(.subheadline)
                        Picker("", selection: $config.koreanCharacterAlignment) {
                            ForEach(LayoutConfig.CharacterAlignment.allCases, id: \.self) { alignment in
                                Text(alignment.rawValue).tag(alignment)
                            }
                        }
                        .pickerStyle(.segmented)
                    }
                }
                .padding(8)
            }
            
            GroupBox(label: Text("레이아웃 정보 (읽기 전용)").font(.headline)) {
                VStack(alignment: .leading, spacing: 8) {
                    infoRow("상단 여백", value: LayoutConfig.KoreanLayout.marginTop)
                    infoRow("하단 여백", value: LayoutConfig.KoreanLayout.marginBottom)
                    infoRow("문단 간격", value: LayoutConfig.KoreanLayout.paragraphSpacing)
                    infoRow("대사 들여쓰기", value: LayoutConfig.KoreanLayout.dialogueIndent)
                }
                .padding(8)
                .font(.caption)
                .foregroundColor(.secondary)
            }
        }
    }
    
    // MARK: - Helper Views
    private func stepperRow(_ label: String, value: Binding<CGFloat>, step: Double = 1.0) -> some View {
        HStack {
            Text(label)
                .frame(width: 140, alignment: .leading)
            Spacer()
            Text(String(format: "%.1f pt", value.wrappedValue))
                .foregroundColor(.secondary)
                .frame(width: 60, alignment: .trailing)
            Stepper("", value: value, in: 8...24, step: step)
                .labelsHidden()
        }
    }
    
    private func toggleRow(_ label: String, value: Binding<Bool>) -> some View {
        Toggle(label, isOn: value)
            .toggleStyle(.switch)
    }
    
    private func infoRow(_ label: String, value: CGFloat) -> some View {
        HStack {
            Text(label + ":")
            Spacer()
            Text(String(format: "%.1f pt", value))
        }
    }
}
