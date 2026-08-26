const PAGE = Object.freeze({
  width: 595.2,
  height: 841.8,
});

const CenteredLayout = Object.freeze({
  marginTop: 72.0,
  marginBottom: 72.0,
  marginLeft: 108.0,
  marginRight: 54.0,
  sceneLeft: 108.0,
  sceneRight: 54.0,
  actionLeft: 108.0,
  actionRight: 54.0,
  characterLeft: 252.0,
  characterRight: 73.0,
  dialogueLeft: 180.0,
  dialogueRight: 163.0,
  parentheticalLeft: 209.0,
  parentheticalRight: 199.0,
  transitionLeft: 396.0,
  transitionRight: 84.0,
  centeredLeft: 79.65,
  centeredRight: 82.35,
  lineSpacing: 0.0,
  pageNumberTop: 36.0,
  pageNumberRight: 54.0,
  sceneNumberGap: 10.0,
});

const KoreanLayout = Object.freeze({
  marginTop: 99.2,
  marginBottom: 85.0,
  marginLeft: 85.0,
  marginRight: 85.0,
  sceneLeft: 85.0,
  sceneRight: 85.0,
  actionLeft: 85.0,
  actionRight: 85.0,
  characterLeftAligned: 105.0,
  dialogueLeft: 85.0,
  dialogueRight: 113.35,
  dialogueIndent: 168.8,
  transitionLeft: 300.0,
  transitionRight: 85.0,
  centeredLeft: 85.0,
  centeredRight: 85.0,
  paragraphSpacing: 13.0,
  lineSpacing: 1.0,
  pageNumberTop: 74.0,
  pageNumberRight: 75.0,
});

function createDefaultConfig(overrides = {}) {
  return {
    formatType: "centered",
    centeredFontSize: 12.0,
    centeredIsTitleBold: true,
    centeredIsCharacterBold: true,
    centeredIsSceneHeadingBold: true,
    centeredIsTransitionBold: false,
    centeredShowRightSceneNumber: false,
    koreanFontSize: 11.0,
    koreanIsTitleBold: true,
    koreanIsSceneBold: true,
    koreanIsCharacterBold: true,
    koreanIsTransitionBold: false,
    koreanCharacterAlignment: "right",
    ...overrides,
  };
}

function centeredParagraphSpacing(config) {
  const fontSize = config.centeredFontSize ?? 12.0;
  return 18.5 * Math.pow(fontSize / 12.0, 6.0);
}

function centeredXPosition(type) {
  switch (type) {
    case "sceneHeading":
      return CenteredLayout.sceneLeft;
    case "action":
      return CenteredLayout.actionLeft;
    case "character":
      return CenteredLayout.characterLeft;
    case "dialogue":
      return CenteredLayout.dialogueLeft;
    case "parenthetical":
      return CenteredLayout.parentheticalLeft;
    case "transition":
      return CenteredLayout.transitionLeft;
    case "centered":
      return CenteredLayout.centeredLeft;
    default:
      return CenteredLayout.actionLeft;
  }
}

function centeredWidth(type) {
  switch (type) {
    case "sceneHeading":
      return PAGE.width - CenteredLayout.sceneLeft - CenteredLayout.sceneRight;
    case "action":
      return PAGE.width - CenteredLayout.actionLeft - CenteredLayout.actionRight;
    case "character":
      return PAGE.width - CenteredLayout.characterLeft - CenteredLayout.characterRight;
    case "dialogue":
      return PAGE.width - CenteredLayout.dialogueLeft - CenteredLayout.dialogueRight;
    case "parenthetical":
      return PAGE.width - CenteredLayout.parentheticalLeft - CenteredLayout.parentheticalRight;
    case "transition":
      return PAGE.width - CenteredLayout.transitionLeft - CenteredLayout.transitionRight;
    case "centered":
      return PAGE.width - CenteredLayout.centeredLeft - CenteredLayout.centeredRight;
    default:
      return PAGE.width - CenteredLayout.actionLeft - CenteredLayout.actionRight;
  }
}

function koreanXPosition(type) {
  switch (type) {
    case "sceneHeading":
      return KoreanLayout.sceneLeft;
    case "action":
      return KoreanLayout.actionLeft;
    case "transition":
      return KoreanLayout.transitionLeft;
    case "centered":
      return KoreanLayout.centeredLeft;
    default:
      return KoreanLayout.marginLeft;
  }
}

function koreanWidth(type) {
  switch (type) {
    case "sceneHeading":
      return PAGE.width - KoreanLayout.sceneLeft - KoreanLayout.sceneRight;
    case "action":
      return PAGE.width - KoreanLayout.actionLeft - KoreanLayout.actionRight;
    case "dialogue":
    case "character":
    case "parenthetical":
      return PAGE.width - KoreanLayout.dialogueLeft - KoreanLayout.dialogueRight;
    case "transition":
      return PAGE.width - KoreanLayout.transitionLeft - KoreanLayout.transitionRight;
    case "centered":
      return PAGE.width - KoreanLayout.centeredLeft - KoreanLayout.centeredRight;
    default:
      return PAGE.width - KoreanLayout.marginLeft - KoreanLayout.marginRight;
  }
}

module.exports = {
  PAGE,
  CenteredLayout,
  KoreanLayout,
  centeredParagraphSpacing,
  centeredWidth,
  centeredXPosition,
  createDefaultConfig,
  koreanWidth,
  koreanXPosition,
};
