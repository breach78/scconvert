const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { PAGE } = require("../core/layout-config");
const { tryExportWithNativeHelper } = require("./native-helper");
const { normalizeChromiumA4MediaBox } = require("./pdf-mediabox");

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

  const fontSources = await resolveFontSources(settings);
  const source = await fs.readFile(inputPath, "utf8");
  let htmlPath = null;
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

    htmlPath = path.join(
      await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-export-")),
      "render.html"
    );
    await fs.writeFile(htmlPath, renderResult.html, "utf8");
    await window.loadFile(htmlPath);
    const pdf = await window.webContents.printToPDF({
      displayHeaderFooter: false,
      margins: { marginType: "none" },
      pageSize: {
        width: PAGE.width / 72,
        height: PAGE.height / 72,
      },
      preferCSSPageSize: true,
      printBackground: true,
      scale: 1,
    });

    const normalizedPdf = normalizeChromiumA4MediaBox(pdf);
    await fs.mkdir(path.dirname(outputPath), { recursive: true });
    await fs.writeFile(outputPath, normalizedPdf);

    return {
      ...renderResult,
      outputPath,
    };
  } finally {
    window.destroy();
    if (htmlPath) {
      await fs.rm(path.dirname(htmlPath), { recursive: true, force: true });
    }
  }
}

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, "utf8"));
}

async function resolveFontSources(settings) {
  const regularPath = settings.centeredRegularFontPath
    ?? path.join(os.homedir(), "Library", "Fonts", "Sans Mono CJK Final Draft.otf");
  const boldPath = settings.centeredBoldFontPath
    ?? path.join(os.homedir(), "Library", "Fonts", "Sans Mono CJK Final Draft Bold.otf");

  return {
    regular: await fileUrlIfReadable(regularPath),
    bold: await fileUrlIfReadable(boldPath),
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
