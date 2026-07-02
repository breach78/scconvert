const path = require("node:path");
const { app, BrowserWindow } = require("electron");
const { parseExportArgs } = require("./export/cli");
const { exportPdfWithElectron } = require("./export/electron-pdf");

let startupCommand;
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
    title: "Scenario Converter",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  window.loadFile(path.join(__dirname, "renderer", "index.html"));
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
