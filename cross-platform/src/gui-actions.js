const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { exportPdfWithElectron } = require("./export/electron-pdf");
const { installObsidianPlugin: installPlugin } = require("./obsidian-plugin-installer");

async function openMarkdownFile({ dialog, ownerWindow }) {
  const result = await dialog.showOpenDialog(ownerWindow, {
    filters: [
      { name: "Markdown", extensions: ["md", "markdown", "txt"] },
      { name: "All Files", extensions: ["*"] },
    ],
    properties: ["openFile"],
    title: "원고 열기",
  });

  if (result.canceled || result.filePaths.length === 0) {
    return { canceled: true };
  }

  const filePath = result.filePaths[0];
  return {
    canceled: false,
    filePath,
    source: await fs.readFile(filePath, "utf8"),
  };
}

async function chooseObsidianVault({ dialog, ownerWindow }) {
  const result = await dialog.showOpenDialog(ownerWindow, {
    buttonLabel: "선택",
    properties: ["openDirectory"],
    title: "Obsidian 볼트 선택",
  });

  if (result.canceled || result.filePaths.length === 0) {
    return { canceled: true };
  }

  return {
    canceled: false,
    vaultPath: result.filePaths[0],
  };
}

async function installObsidianPlugin({
  appPath,
  dialog,
  ownerWindow,
  pluginSourceDir,
  vaultPath,
}) {
  const result = await installPlugin({ appPath, pluginSourceDir, vaultPath });

  if (dialog?.showMessageBox) {
    await dialog.showMessageBox(ownerWindow, {
      buttons: ["확인"],
      defaultId: 0,
      detail: "Obsidian에서 플러그인을 활성화하면 바로 사용할 수 있습니다.",
      message: "Obsidian 플러그인이 설치되었습니다.",
      title: "설치 완료",
      type: "info",
    });
  }

  return result;
}

async function savePdfFromSource({
  BrowserWindow,
  dialog,
  exporter = exportPdfWithElectron,
  format = "centered",
  now = new Date(),
  oldSource = "",
  ownerWindow,
  comparisonMode = false,
  showChangedScenesOnly = false,
  settings = {},
  source,
}) {
  if (typeof source !== "string" || source.trim().length === 0) {
    throw new Error("저장할 원고가 없습니다.");
  }

  const result = await dialog.showSaveDialog(ownerWindow, {
    defaultPath: defaultPdfName(source, now),
    filters: [{ name: "PDF", extensions: ["pdf"] }],
    title: "PDF 저장",
  });

  if (result.canceled || !result.filePath) {
    return { canceled: true };
  }

  const outputPath = ensurePdfExtension(result.filePath);
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-gui-"));

  try {
    const { inputPath, oldInputPath, settingsPath } = await writeExportInputs(tempDir, source, settings, {
      oldSource: comparisonMode ? oldSource : "",
    });
    const exportResult = await exporter(BrowserWindow, {
      mode: "exportPdf",
      comparisonMode,
      inputPath,
      oldInputPath,
      outputPath,
      format,
      settingsPath,
      showChangedScenesOnly,
    });

    return {
      canceled: false,
      backend: exportResult.backend,
      outputPath: exportResult.outputPath,
    };
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

async function renderPreviewPdfFromSource({
  BrowserWindow,
  exporter = exportPdfWithElectron,
  format = "centered",
  oldSource = "",
  comparisonMode = false,
  showChangedScenesOnly = false,
  settings = {},
  source,
}) {
  if (typeof source !== "string" || source.trim().length === 0) {
    throw new Error("미리보기할 원고가 없습니다.");
  }

  const previewDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-preview-"));
  const outputPath = path.join(previewDir, "preview.pdf");
  const { inputPath, oldInputPath, settingsPath } = await writeExportInputs(previewDir, source, settings, {
    oldSource: comparisonMode ? oldSource : "",
  });
  const exportResult = await exporter(BrowserWindow, {
    mode: "exportPdf",
    comparisonMode,
    inputPath,
    oldInputPath,
    outputPath,
    format,
    settingsPath,
    showChangedScenesOnly,
  });

  return {
    backend: exportResult.backend,
    fileUrl: pathToFileURL(outputPath).href,
    outputPath,
    previewDir,
  };
}

async function writeExportInputs(tempDir, source, settings, { oldSource = "" } = {}) {
  const inputPath = path.join(tempDir, "source.md");
  const oldInputPath = oldSource ? path.join(tempDir, "old-source.md") : null;
  const settingsPath = path.join(tempDir, "settings.json");

  await fs.writeFile(inputPath, source, "utf8");
  if (oldInputPath) {
    await fs.writeFile(oldInputPath, oldSource, "utf8");
  }
  await fs.writeFile(settingsPath, `${JSON.stringify(settings ?? {}, null, 2)}\n`, "utf8");

  return { inputPath, oldInputPath, settingsPath };
}

function defaultPdfName(source, now = new Date()) {
  const title = firstHeadingValue(source, 1) || "scenario";
  const draft = firstHeadingValue(source, 2);
  const base = sanitizeFileName([title, draft].filter(Boolean).join(" "));
  return `${base}_${timestamp(now)}.pdf`;
}

function firstHeadingValue(source, level) {
  const prefix = `${"#".repeat(level)} `;
  const line = String(source)
    .split(/\r?\n/)
    .find((value) => value.startsWith(prefix));
  return line ? line.slice(prefix.length).trim() : "";
}

function sanitizeFileName(value) {
  return value
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120) || "scenario";
}

function timestamp(now) {
  const pad = (value) => String(value).padStart(2, "0");
  return [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
    "_",
    pad(now.getHours()),
    pad(now.getMinutes()),
  ].join("");
}

function ensurePdfExtension(filePath) {
  return path.extname(filePath).toLowerCase() === ".pdf"
    ? filePath
    : `${filePath}.pdf`;
}

module.exports = {
  chooseObsidianVault,
  defaultPdfName,
  ensurePdfExtension,
  installObsidianPlugin,
  openMarkdownFile,
  renderPreviewPdfFromSource,
  savePdfFromSource,
};
