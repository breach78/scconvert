const path = require("node:path");
const fs = require("node:fs/promises");
const { app, BrowserWindow, dialog, ipcMain } = require("electron");
const { parseExportArgs } = require("./export/cli");
const { exportPdfWithElectron } = require("./export/electron-pdf");
const {
  chooseObsidianVault,
  installObsidianPlugin,
  openMarkdownFile,
  renderPreviewPdfFromSource,
  savePdfFromSource,
} = require("./gui-actions");

let startupCommand;
let ipcHandlersRegistered = false;
let previousPreviewDir = null;
try {
  startupCommand = parseExportArgs(process.argv);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

function createMainWindow() {
  const window = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: "시나리오 완고",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  window.loadFile(path.join(__dirname, "renderer", "index.html"));
  return window;
}

function registerIpcHandlers() {
  if (ipcHandlersRegistered) {
    return;
  }
  ipcHandlersRegistered = true;

  ipcMain.handle("scconvert:open-markdown", (event) => openMarkdownFile({
    dialog,
    ownerWindow: BrowserWindow.fromWebContents(event.sender),
  }));

  ipcMain.handle("scconvert:choose-obsidian-vault", (event) => chooseObsidianVault({
    dialog,
    ownerWindow: BrowserWindow.fromWebContents(event.sender),
  }));

  ipcMain.handle("scconvert:install-obsidian-plugin", (event, payload = {}) => installObsidianPlugin({
    dialog,
    ownerWindow: BrowserWindow.fromWebContents(event.sender),
    vaultPath: payload.vaultPath,
  }));

  ipcMain.handle("scconvert:save-pdf", (event, payload = {}) => savePdfFromSource({
    BrowserWindow,
    comparisonMode: payload.comparisonMode,
    dialog,
    format: payload.format,
    oldSource: payload.oldSource,
    ownerWindow: BrowserWindow.fromWebContents(event.sender),
    settings: payload.settings,
    showChangedScenesOnly: payload.showChangedScenesOnly,
    source: payload.source,
  }));

  ipcMain.handle("scconvert:preview-pdf", async (event, payload = {}) => {
    const result = await renderPreviewPdfFromSource({
      BrowserWindow,
      comparisonMode: payload.comparisonMode,
      format: payload.format,
      oldSource: payload.oldSource,
      settings: payload.settings,
      showChangedScenesOnly: payload.showChangedScenesOnly,
      source: payload.source,
    });
    const stalePreviewDir = previousPreviewDir;
    previousPreviewDir = result.previewDir;
    if (stalePreviewDir) {
      fs.rm(stalePreviewDir, { recursive: true, force: true }).catch(() => {});
    }
    return result;
  });
}

app.whenReady().then(async () => {
  if (startupCommand.mode === "exportPdf") {
    try {
      const result = await exportPdfWithElectron(BrowserWindow, startupCommand);
      console.log(`PDF exported: ${result.outputPath}`);
      app.exit(0);
    } catch (error) {
      console.error(error);
      app.exit(1);
    }
    return;
  }

  createMainWindow();
  registerIpcHandlers();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
