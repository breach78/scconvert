const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { exportPdfWithElectron } = require("./export/electron-pdf");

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

async function savePdfFromSource({
  BrowserWindow,
  dialog,
  exporter = exportPdfWithElectron,
  now = new Date(),
  ownerWindow,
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
  const inputPath = path.join(tempDir, "source.md");

  try {
    await fs.writeFile(inputPath, source, "utf8");
    const exportResult = await exporter(BrowserWindow, {
      mode: "exportPdf",
      inputPath,
      outputPath,
      format: "centered",
      settingsPath: null,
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
  defaultPdfName,
  ensurePdfExtension,
  openMarkdownFile,
  savePdfFromSource,
};
