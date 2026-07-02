export type ScenarioFormat = "korean" | "centered";
export type KoreanCharacterAlignment = "right" | "left";

export interface ScenarioConverterSettings {
  appPath?: string;
  helperPath?: string;
  centeredFontSize: number;
  centeredIsCharacterBold: boolean;
  centeredIsSceneHeadingBold: boolean;
  centeredIsTransitionBold: boolean;
  centeredShowRightSceneNumber: boolean;
  koreanFontSize: number;
  koreanIsSceneBold: boolean;
  koreanIsCharacterBold: boolean;
  koreanIsTransitionBold: boolean;
  koreanCharacterAlignment: KoreanCharacterAlignment;
}

export const DEFAULT_SETTINGS: ScenarioConverterSettings = {
  centeredFontSize: 12,
  centeredIsCharacterBold: true,
  centeredIsSceneHeadingBold: true,
  centeredIsTransitionBold: false,
  centeredShowRightSceneNumber: false,
  koreanFontSize: 11,
  koreanIsSceneBold: true,
  koreanIsCharacterBold: true,
  koreanIsTransitionBold: false,
  koreanCharacterAlignment: "right"
};
