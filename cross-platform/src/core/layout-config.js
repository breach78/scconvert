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

function createDefaultConfig(overrides = {}) {
  return {
    formatType: "centered",
    centeredFontSize: 12.0,
    centeredIsCharacterBold: true,
    centeredIsSceneHeadingBold: true,
    centeredIsTransitionBold: false,
    centeredShowRightSceneNumber: false,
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

module.exports = {
  PAGE,
  CenteredLayout,
  centeredParagraphSpacing,
  centeredWidth,
  centeredXPosition,
  createDefaultConfig,
};
