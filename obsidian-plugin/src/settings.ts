export type ScenarioFormat = "korean" | "centered";
export type KoreanCharacterAlignment = "right" | "left";

export interface ScenarioConverterSettings {
  helperPath?: string;
  centeredFontSize: number;
  centeredIsCharacterBold: boolean;
  centeredIsSceneHeadingBold: boolean;
  centeredShowRightSceneNumber: boolean;
  koreanFontSize: number;
  koreanIsSceneBold: boolean;
  koreanIsCharacterBold: boolean;
  koreanCharacterAlignment: KoreanCharacterAlignment;
}

export const DEFAULT_SETTINGS: ScenarioConverterSettings = {
  centeredFontSize: 12,
  centeredIsCharacterBold: true,
  centeredIsSceneHeadingBold: true,
  centeredShowRightSceneNumber: false,
  koreanFontSize: 11,
  koreanIsSceneBold: true,
  koreanIsCharacterBold: true,
  koreanCharacterAlignment: "right"
};
