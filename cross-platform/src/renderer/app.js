const editor = document.querySelector(".editor");
const openButton = document.querySelector(".open-button");
const saveButton = document.querySelector(".save-button");
const statusBar = document.querySelector(".status-bar");

editor.value = `# 제목
## 몇고
### 작업일
#### 작가 이름
##### 제작사
###### 연락처

EXT. 조창 옆 넓은 길 - 낮

서길이 뒷짐을 지고 성큼성큼 걷는다.

@길
천하에 두려운 것은!
`;

openButton.addEventListener("click", async () => {
  await runAction(async () => {
    const result = await window.scconvert.openMarkdown();
    if (result.canceled) {
      setStatus("열기를 취소했습니다.");
      return;
    }
    editor.value = result.source;
    setStatus(`열었습니다: ${result.filePath}`);
  });
});

saveButton.addEventListener("click", async () => {
  if (editor.value.trim().length === 0) {
    setStatus("저장할 원고가 없습니다.", true);
    return;
  }

  await runAction(async () => {
    setBusy(true);
    setStatus("PDF 저장 중...");
    const result = await window.scconvert.savePdf(editor.value);
    if (result.canceled) {
      setStatus("PDF 저장을 취소했습니다.");
      return;
    }
    setStatus(`PDF 저장 완료: ${result.outputPath}`);
  });
});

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
  openButton.disabled = isBusy;
  saveButton.disabled = isBusy;
}

function setStatus(message, isError = false) {
  statusBar.textContent = message;
  statusBar.classList.toggle("is-error", isError);
}
