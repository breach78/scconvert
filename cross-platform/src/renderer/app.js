const DEFAULT_MARKDOWN_TEXT = `# 제목
## 몇고
### 작업일
#### 작가 이름
##### 제작사
###### 연락처

^^^^
이 영역은 노트 영역입니다.

위의 \`^^^^\`부터 아래의 \`^^^^\`까지는 렌더링되지 않습니다.
간단한 시놉시스, 방향, 참고사항, 작업 메모 등을 자유롭게 적어두면 됩니다.

<사용 설명서>

원하는 텍스트 에디터에서 글을 쓴 뒤 이곳에 복사해 붙여넣으면,
오른쪽 창에 시나리오가 렌더링됩니다.

사용 가능한 에디터 예:
아래한글, 워드, 윈도 메모장, 애플 노트, 옵시디언 등

0. 맨 위 형식

문서 맨 위의 \`#\`, \`##\`, \`###\`, \`####\`, \`#####\`, \`######\`는 표지로 렌더링됩니다.

# 제목
## 몇고
### 작업일
#### 작가 이름
##### 제작사
###### 연락처

1. 렌더링 형식

렌더링 형식은 두 가지입니다.

- 중앙정렬식: 파이널드래프트에 가까운 미국식 시나리오 서식
- 한국식: 한국에서 주로 쓰던 시나리오 서식

두 형식 모두 여백, 행간, 자간, 요소별 위치는 고정되어 있습니다.
설정에서는 폰트 크기 등 일부 항목만 조절할 수 있습니다.

2. 기본 작성 규칙

특정 기호나 형식으로 문단을 시작하면 앱이 해당 요소로 인식합니다.
이 방식은 파운틴 문법을 바탕으로 합니다.

각 요소는 기본적으로 빈 줄로 구분합니다.
즉, 문단과 문단 사이에는 엔터를 한 번 더 눌러 빈 줄을 만들어야 합니다.

씬 헤딩:
\`INT.\`, \`EXT.\`, 또는 \`.\`으로 시작하면 씬 헤딩입니다.

캐릭터:
\`@\`로 시작하면 캐릭터 이름입니다.

지시문:
\`(\`로 시작하고 \`)\`로 끝나면 지시문입니다.

대사:
캐릭터 이름 아래에 빈 줄 없이 이어서 쓰면 대사입니다.
대사와 지시문은 캐릭터 아래에서 한 묶음으로 이어서 씁니다.

트랜지션:
문장이 \`:\`로 끝나면 오른쪽 끝에 붙는 트랜지션으로 렌더링됩니다.

예:
CUT TO:
CUT BACK TO:
FADE OUT:

3. 메모

표지 이후에 나오는 \`#\`, \`##\`, \`###\`, \`####\` 등은 렌더링되지 않습니다.
시놉시스, 트리트먼트, 장면 메모, 작업 메모를 적는 용도로 쓰면 됩니다.

예:
# 개요
## 시놉시스
### 트리트먼트
#### 기타 메모

이 내용은 최종 시나리오 PDF에 나오지 않습니다.

4. 씬번호

씬번호는 에디터에서는 쓰지 않습니다. 씬 번호 신경 안쓰고 시나리오만 쓰세요.

앱이 자동으로 번호 순서로 렌더링 합니다.
^^^^

# 개요
## 시놉시스
### 트리트먼트
#### 기타 메모 - 렌더링되지 않습니다.

# 씬 헤딩은 EXT., INT., 또는 .으로 시작합니다.

INT. 카페 - 낮

# 캐릭터는 @으로 시작합니다.
# 캐릭터 아래에는 빈 줄 없이 대사와 지시문을 이어서 씁니다.

@민수
커피 한 잔 주세요.
(잠시 머뭇거리며)
그리고 조용한 자리로 부탁합니다.

지문은 이런 식으로 작성합니다.

@수민
커피 네 잔 주세요.
(잠시)
그리고 조용한 자리로 부탁합니다. 그리고 조용한 자리로 부탁합니다. 제발요. 그리고 조용한 자리로 부탁합니다. 긴 대사를 하고 싶어서요.

지문과 지문은 한 줄 비워서 구분합니다.

지문과 지문은 한 줄 비워서 구분합니다.

# 문단 뒤에 :를 넣으면 오른쪽 끝에 붙는 트랜지션이 됩니다.

CUT TO:

# **강조할 문구**처럼 쓰면 굵게 표시됩니다.
# >가운데 정렬할 문구<처럼 쓰면 가운데 정렬됩니다.

이렇게 **강조를 하면** 됩니다.

>가운데 문구를 쓰고 싶으면<

이렇게 합니다.

.몽타지

내용을 적습니다.

<끝>
`;

const DEFAULT_CONFIG = Object.freeze({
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
});

const state = {
  activeTab: "editor",
  comparisonMode: false,
  obsidianPluginInstalled: loadObsidianPluginInstalled(),
  obsidianVaultPath: loadObsidianVaultPath(),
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
  obsidianVaultPath: document.querySelector(".obsidian-vault-path"),
  chooseObsidianVault: document.querySelector(".choose-obsidian-vault"),
  installObsidianPlugin: document.querySelector(".install-obsidian-plugin"),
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
  elements.chooseObsidianVault.addEventListener("click", chooseObsidianVault);
  elements.installObsidianPlugin.addEventListener("click", installObsidianPlugin);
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
  renderObsidianSettings();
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
  elements.editorTitle.textContent = state.comparisonMode ? "버전 비교" : "파운틴 편집기";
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

function renderObsidianSettings() {
  elements.obsidianVaultPath.value = state.obsidianVaultPath;
  elements.installObsidianPlugin.textContent = state.obsidianPluginInstalled
    ? "플러그인 재설치"
    : "플러그인 설치";
  elements.installObsidianPlugin.disabled = state.obsidianVaultPath.trim().length === 0;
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

async function chooseObsidianVault() {
  await runAction(async () => {
    setBusy(true);
    setStatus("Obsidian 볼트 선택 중...");
    const result = await window.scconvert.chooseObsidianVault();
    if (result.canceled) {
      setStatus("Obsidian 볼트 선택을 취소했습니다.");
      return;
    }
    if (state.obsidianVaultPath !== result.vaultPath) {
      state.obsidianPluginInstalled = false;
      saveObsidianPluginInstalled(false);
    }
    state.obsidianVaultPath = result.vaultPath;
    saveObsidianVaultPath(result.vaultPath);
    renderObsidianSettings();
    setStatus(`Obsidian 볼트 선택됨: ${result.vaultPath}`);
  });
}

async function installObsidianPlugin() {
  if (state.obsidianVaultPath.trim().length === 0) {
    setStatus("Obsidian 볼트를 먼저 선택하세요.", true);
    return;
  }

  await runAction(async () => {
    setBusy(true);
    setStatus("Obsidian 플러그인 설치 중...");
    const result = await window.scconvert.installObsidianPlugin(state.obsidianVaultPath);
    state.obsidianPluginInstalled = true;
    saveObsidianPluginInstalled(true);
    renderObsidianSettings();
    setStatus(`Obsidian 플러그인 설치 완료: ${result.pluginDir}`);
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
  elements.chooseObsidianVault.disabled = isBusy;
  elements.installObsidianPlugin.disabled = isBusy || state.obsidianVaultPath.trim().length === 0;
}

function setStatus(message, isError = false) {
  elements.statusBar.textContent = message;
  elements.statusBar.classList.toggle("is-error", isError);
}

function loadObsidianVaultPath() {
  try {
    return window.localStorage.getItem("scconvert.obsidianVaultPath") || "";
  } catch {
    return "";
  }
}

function saveObsidianVaultPath(vaultPath) {
  try {
    window.localStorage.setItem("scconvert.obsidianVaultPath", vaultPath);
  } catch {
    // Local storage can be unavailable in unusual embedded contexts.
  }
}

function loadObsidianPluginInstalled() {
  try {
    return window.localStorage.getItem("scconvert.obsidianPluginInstalled") === "true";
  } catch {
    return false;
  }
}

function saveObsidianPluginInstalled(isInstalled) {
  try {
    window.localStorage.setItem("scconvert.obsidianPluginInstalled", isInstalled ? "true" : "false");
  } catch {
    // Local storage can be unavailable in unusual embedded contexts.
  }
}
