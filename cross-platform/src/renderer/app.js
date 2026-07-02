const DEFAULT_MARKDOWN_TEXT = `# 제목
## 몇고
### 작업일
#### 작가 이름
##### 제작사
###### 연락처

^^^^
여기는 노트 영역.
이 안의 내용은 전부 결과물에 나오지 않음. 마음것 확장해서 노트하세요.

# 이 제목도 나오지 않음
INT. 이 씬도 나오지 않음
@캐릭터
이 대사도 나오지 않음
^^^^

# 개요
## 시놉시스
### 트리트먼트
#### 기타 등등을 쓰면 된다. - 렌더링에 적용되지 않음.

# 신 헤딩은 아래 처럼, EXT. INT. 로 시작하거나 . 으로 시작하면 씬헤딩으로 렌더링.

INT. 카페 - 낮

# 캐릭터는 아래처럼 @으로 시작.
## 모두 줄 공백없이 이어서 작성.
### 캐릭터 다음이나 대사 사이에 지시문은 괄호안에 넣으면 된다.

@민수
커피 한 잔 주세요.
(잠시 머뭇거리며)
그리고 조용한 자리로 부탁합니다.

지문은 이런 식으로 작성한다.

지문과 지문은 한줄 떼야 한다.

# 문단 뒤에 :를 넣으면 오른쪽 끝에 붙는다.

CUT TO:

# 강조는 **강조할 문구** 하면 굵은 색으로 표시되고,
# 가운데 정렬할 문구는 >가운데 정렬할 문구< 로 하면 된다.

<끝>
`;

const DEFAULT_CONFIG = Object.freeze({
  formatType: "centered",
  centeredFontSize: 12.0,
  centeredIsCharacterBold: true,
  centeredIsSceneHeadingBold: true,
  centeredIsTransitionBold: false,
  centeredShowRightSceneNumber: false,
  koreanFontSize: 11.0,
  koreanIsSceneBold: true,
  koreanIsCharacterBold: true,
  koreanIsTransitionBold: false,
  koreanCharacterAlignment: "right",
});

const state = {
  activeTab: "editor",
  comparisonMode: false,
  showChangedScenesOnly: false,
  oldMarkdownText: "",
  latestMarkdownText: DEFAULT_MARKDOWN_TEXT,
  config: { ...DEFAULT_CONFIG },
  previewRequest: 0,
};

let previewTimer = null;

const elements = {
  tabButtons: Array.from(document.querySelectorAll(".tab-button")),
  tabPanels: Array.from(document.querySelectorAll(".tab-panel")),
  editorTitle: document.querySelector(".editor-title"),
  inputModeButtons: Array.from(document.querySelectorAll("[data-input-mode]")),
  changedScenesControl: document.querySelector(".changed-scenes-control"),
  changedScenesOnly: document.querySelector(".changed-scenes-only"),
  singleEditor: document.querySelector(".single-editor"),
  compareEditors: document.querySelector(".compare-editors"),
  latestEditor: document.querySelector(".latest-editor"),
  compareLatestEditor: document.querySelector(".compare-latest-editor"),
  oldEditor: document.querySelector(".old-editor"),
  formatButtons: Array.from(document.querySelectorAll("[data-format]")),
  formatPanels: Array.from(document.querySelectorAll("[data-format-panel]")),
  alignmentButtons: Array.from(document.querySelectorAll("[data-alignment]")),
  stepperButtons: Array.from(document.querySelectorAll("[data-stepper-setting] [data-stepper-direction]")),
  settingInputs: Array.from(document.querySelectorAll("[data-setting]")),
  centeredParagraphSpacing: document.querySelector(".centered-paragraph-spacing"),
  previewFrame: document.querySelector(".preview-frame"),
  previewLoading: document.querySelector(".preview-loading"),
  saveButton: document.querySelector(".save-button"),
  statusBar: document.querySelector(".status-bar"),
};

hydrate();
bindEvents();
render();
schedulePreview();

function hydrate() {
  elements.latestEditor.value = state.latestMarkdownText;
  elements.compareLatestEditor.value = state.latestMarkdownText;
  elements.oldEditor.value = state.oldMarkdownText;
}

function bindEvents() {
  elements.tabButtons.forEach((button) => {
    button.addEventListener("click", () => {
      state.activeTab = button.dataset.tab;
      render();
    });
  });

  elements.inputModeButtons.forEach((button) => {
    button.addEventListener("click", () => {
      state.comparisonMode = button.dataset.inputMode === "compare";
      render();
      schedulePreview();
    });
  });

  elements.changedScenesOnly.addEventListener("change", () => {
    state.showChangedScenesOnly = elements.changedScenesOnly.checked;
    schedulePreview();
  });

  elements.latestEditor.addEventListener("input", () => {
    setLatestSource(elements.latestEditor.value);
  });

  elements.compareLatestEditor.addEventListener("input", () => {
    setLatestSource(elements.compareLatestEditor.value);
  });

  elements.oldEditor.addEventListener("input", () => {
    state.oldMarkdownText = elements.oldEditor.value;
    schedulePreview();
  });

  elements.formatButtons.forEach((button) => {
    button.addEventListener("click", () => {
      state.config.formatType = button.dataset.format;
      render();
      schedulePreview();
    });
  });

  elements.alignmentButtons.forEach((button) => {
    button.addEventListener("click", () => {
      state.config.koreanCharacterAlignment = button.dataset.alignment;
      render();
      schedulePreview();
    });
  });

  elements.stepperButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const setting = button.closest("[data-stepper-setting]")?.dataset.stepperSetting;
      stepFontSetting(setting, Number(button.dataset.stepperDirection));
    });
  });

  elements.settingInputs.forEach((input) => {
    input.addEventListener("input", () => {
      const key = input.dataset.setting;
      state.config[key] = input.checked;
      renderSettings();
      schedulePreview();
    });
  });

  elements.saveButton.addEventListener("click", savePdf);
}

function setLatestSource(value) {
  state.latestMarkdownText = value;
  if (elements.latestEditor.value !== value) {
    elements.latestEditor.value = value;
  }
  if (elements.compareLatestEditor.value !== value) {
    elements.compareLatestEditor.value = value;
  }
  schedulePreview();
}

function render() {
  renderTabs();
  renderEditorMode();
  renderSettings();
}

function renderTabs() {
  elements.tabButtons.forEach((button) => {
    button.classList.toggle("is-active", button.dataset.tab === state.activeTab);
  });
  elements.tabPanels.forEach((panel) => {
    panel.classList.toggle("is-active", panel.dataset.panel === state.activeTab);
  });
}

function renderEditorMode() {
  elements.editorTitle.textContent = state.comparisonMode ? "버전 비교" : "마크다운 편집기";
  elements.inputModeButtons.forEach((button) => {
    button.classList.toggle("is-active", button.dataset.inputMode === activeInputMode());
  });
  elements.changedScenesControl.classList.toggle("is-hidden", !state.comparisonMode);
  elements.changedScenesOnly.checked = state.showChangedScenesOnly;
  elements.singleEditor.classList.toggle("is-hidden", state.comparisonMode);
  elements.compareEditors.classList.toggle("is-hidden", !state.comparisonMode);
}

function renderSettings() {
  elements.formatButtons.forEach((button) => {
    button.classList.toggle("is-active", button.dataset.format === state.config.formatType);
  });
  elements.formatPanels.forEach((panel) => {
    panel.classList.toggle("is-hidden", panel.dataset.formatPanel !== state.config.formatType);
  });
  elements.alignmentButtons.forEach((button) => {
    button.classList.toggle("is-active", button.dataset.alignment === state.config.koreanCharacterAlignment);
  });
  elements.settingInputs.forEach((input) => {
    const value = state.config[input.dataset.setting];
    input.checked = Boolean(value);
  });
  setOutput("centeredFontSize", state.config.centeredFontSize);
  setOutput("koreanFontSize", state.config.koreanFontSize);
  elements.centeredParagraphSpacing.textContent = `${centeredParagraphSpacing().toFixed(1)} pt`;
}

function setOutput(name, value) {
  const output = document.querySelector(`[data-output="${name}"]`);
  if (output) {
    output.textContent = `${Number(value).toFixed(1)} pt`;
  }
}

function activeInputMode() {
  return state.comparisonMode ? "compare" : "single";
}

function stepFontSetting(setting, direction) {
  if (!setting || !Object.prototype.hasOwnProperty.call(state.config, setting)) {
    return;
  }

  const currentValue = Number(state.config[setting]);
  const nextValue = clampFontSize(currentValue + (direction < 0 ? -0.5 : 0.5));
  if (nextValue === currentValue) {
    return;
  }

  state.config[setting] = nextValue;
  renderSettings();
  schedulePreview();
}

function clampFontSize(value) {
  if (!Number.isFinite(value)) {
    return 12.0;
  }
  return Math.min(24.0, Math.max(8.0, Math.round(value * 2) / 2));
}

function centeredParagraphSpacing() {
  return 18.5 * Math.pow(state.config.centeredFontSize / 12.0, 6.0);
}

async function savePdf() {
  if (state.latestMarkdownText.trim().length === 0) {
    setStatus("저장할 원고가 없습니다.", true);
    return;
  }

  await runAction(async () => {
    setBusy(true);
    setStatus("PDF 저장 중...");
    const result = await window.scconvert.savePdf(state.latestMarkdownText, exportOptions());
    if (result.canceled) {
      setStatus("PDF 저장을 취소했습니다.");
      return;
    }
    setStatus(`PDF 저장 완료: ${result.outputPath}`);
  });
}

function schedulePreview() {
  window.clearTimeout(previewTimer);
  previewTimer = window.setTimeout(renderPreview, 300);
}

async function renderPreview() {
  if (state.latestMarkdownText.trim().length === 0) {
    elements.previewLoading.classList.add("is-hidden");
    return;
  }

  if (!window.scconvert.previewPdf) {
    elements.previewLoading.classList.add("is-hidden");
    setStatus("미리보기 기능을 사용할 수 없습니다.", true);
    return;
  }

  const requestId = state.previewRequest + 1;
  state.previewRequest = requestId;
  elements.previewLoading.classList.remove("is-hidden");

  try {
    const result = await window.scconvert.previewPdf(state.latestMarkdownText, exportOptions());
    if (requestId !== state.previewRequest) {
      return;
    }
    elements.previewFrame.src = `${result.fileUrl}#toolbar=0&view=FitH`;
    elements.previewLoading.classList.add("is-hidden");
    setStatus("준비됨");
  } catch (error) {
    if (requestId !== state.previewRequest) {
      return;
    }
    elements.previewLoading.classList.add("is-hidden");
    setStatus(error.message || String(error), true);
  }
}

function exportOptions() {
  return {
    format: state.config.formatType,
    settings: { ...state.config },
    comparisonMode: state.comparisonMode,
    oldSource: state.oldMarkdownText,
    showChangedScenesOnly: state.showChangedScenesOnly,
  };
}

async function runAction(action) {
  try {
    await action();
  } catch (error) {
    setStatus(error.message || String(error), true);
  } finally {
    setBusy(false);
  }
}

function setBusy(isBusy) {
  elements.saveButton.disabled = isBusy;
}

function setStatus(message, isError = false) {
  elements.statusBar.textContent = message;
  elements.statusBar.classList.toggle("is-error", isError);
}
