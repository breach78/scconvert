const fs = require("node:fs/promises");
const path = require("node:path");
const { resolveCenteredFontAssets } = require("./font-paths");
const { writeCenteredPdfFromHtml } = require("./pdfkit-centered-pdf");

async function exportPdfWithElectron(BrowserWindow, command, options = {}) {
  const cwd = options.cwd ?? process.cwd();
  const inputPath = path.resolve(cwd, command.inputPath);
  const outputPath = path.resolve(cwd, command.outputPath);
  const settings = command.settingsPath
    ? await readJson(path.resolve(cwd, command.settingsPath))
    : {};
  if (command.format !== "centered" && command.format !== "korean") {
    throw new Error(`Unsupported export format: ${command.format}`);
  }

  const resolveFontAssets = options.resolveFontAssets ?? resolveCenteredFontAssets;
  const writePdfFromHtml = options.writePdfFromHtml ?? writeCenteredPdfFromHtml;
  const fontAssets = await resolveFontAssets({
    cwd,
    resourcesPath: options.resourcesPath ?? process.resourcesPath,
    settings,
  });
  const source = await fs.readFile(inputPath, "utf8");
  const oldSource = command.oldInputPath
    ? await fs.readFile(path.resolve(cwd, command.oldInputPath), "utf8")
    : "";
  const window = new BrowserWindow({
    show: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      sandbox: false,
    },
  });

  try {
    await window.loadFile(path.join(__dirname, "centered-export-page.html"));
    const rendererName = command.format === "korean"
      ? "renderKoreanDocument"
      : "renderCenteredDocument";
    const renderResult = await window.webContents.executeJavaScript(
      `window.scconvertExport.${rendererName}(${JSON.stringify({
        comparisonMode: Boolean(command.comparisonMode),
        oldSource,
        showChangedScenesOnly: Boolean(command.showChangedScenesOnly),
        source,
        config: settings,
        fontSources: fontAssets.sources,
      })})`,
      true
    );

    await writePdfFromHtml({
      html: renderResult.html,
      outputPath,
      regularFontPath: fontAssets.paths.regular,
      boldFontPath: fontAssets.paths.bold,
    });

    return {
      ...renderResult,
      backend: "pdfkit",
      outputPath,
    };
  } finally {
    window.destroy();
  }
}

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, "utf8"));
}

module.exports = {
  exportPdfWithElectron,
};
