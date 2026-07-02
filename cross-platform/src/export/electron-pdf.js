const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { tryExportWithNativeHelper } = require("./native-helper");
const { writeCenteredPdfFromHtml } = require("./pdfkit-centered-pdf");

async function exportPdfWithElectron(BrowserWindow, command, options = {}) {
  const cwd = options.cwd ?? process.cwd();
  const inputPath = path.resolve(cwd, command.inputPath);
  const outputPath = path.resolve(cwd, command.outputPath);
  const settings = command.settingsPath
    ? await readJson(path.resolve(cwd, command.settingsPath))
    : {};
  const nativeResult = await tryExportWithNativeHelper(command, {
    cwd,
    settings,
  });

  if (nativeResult) {
    return nativeResult;
  }

  if (command.format !== "centered") {
    throw new Error(`Unsupported export format without native helper: ${command.format}`);
  }

  const fontPaths = resolveFontPaths(settings);
  const fontSources = await resolveFontSources(fontPaths);
  const source = await fs.readFile(inputPath, "utf8");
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
    const renderResult = await window.webContents.executeJavaScript(
      `window.scconvertExport.renderCenteredDocument(${JSON.stringify({ source, config: settings, fontSources })})`,
      true
    );

    await writeCenteredPdfFromHtml({
      html: renderResult.html,
      outputPath,
      regularFontPath: fontPaths.regular,
      boldFontPath: fontPaths.bold,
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

function resolveFontPaths(settings) {
  return {
    regular: settings.centeredRegularFontPath
      ?? path.join(process.env.HOME || "", "Library", "Fonts", "Sans Mono CJK Final Draft.otf"),
    bold: settings.centeredBoldFontPath
      ?? path.join(process.env.HOME || "", "Library", "Fonts", "Sans Mono CJK Final Draft Bold.otf"),
  };
}

async function resolveFontSources(fontPaths) {
  return {
    regular: await fileUrlIfReadable(fontPaths.regular),
    bold: await fileUrlIfReadable(fontPaths.bold),
  };
}

async function fileUrlIfReadable(filePath) {
  try {
    await fs.access(filePath);
    return pathToFileURL(filePath).href;
  } catch {
    return null;
  }
}

module.exports = {
  exportPdfWithElectron,
};
