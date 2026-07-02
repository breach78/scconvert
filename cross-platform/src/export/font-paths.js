const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const REGULAR_FONT_FILE = "Sans Mono CJK Final Draft.otf";
const BOLD_FONT_FILE = "Sans Mono CJK Final Draft Bold.otf";

async function resolveCenteredFontAssets(options = {}) {
  const settings = options.settings ?? {};
  const cwd = options.cwd ?? process.cwd();
  const resourcesPath = options.resourcesPath ?? process.resourcesPath;
  const homeDir = options.homeDir ?? os.homedir();

  for (const candidate of centeredFontCandidates({
    cwd,
    homeDir,
    resourcesPath,
    settings,
  })) {
    if (await isReadable(candidate.regular) && await isReadable(candidate.bold)) {
      return {
        paths: {
          regular: candidate.regular,
          bold: candidate.bold,
        },
        sources: {
          regular: pathToFileURL(candidate.regular).href,
          bold: pathToFileURL(candidate.bold).href,
        },
      };
    }
  }

  throw new Error(
    `Missing centered PDF fonts. Expected ${REGULAR_FONT_FILE} and ${BOLD_FONT_FILE} in configured settings, packaged resources/fonts, build/fonts, or the macOS user Fonts folder.`
  );
}

function centeredFontCandidates({ cwd, homeDir, resourcesPath, settings }) {
  return [
    {
      regular: settings.centeredRegularFontPath,
      bold: settings.centeredBoldFontPath,
    },
    fontPair(resourcesPath && path.join(resourcesPath, "fonts")),
    fontPair(path.join(cwd, "build", "fonts")),
    fontPair(path.join(homeDir, "Library", "Fonts")),
  ].filter((candidate) => candidate.regular && candidate.bold);
}

function fontPair(dirPath) {
  return {
    regular: dirPath && path.join(dirPath, REGULAR_FONT_FILE),
    bold: dirPath && path.join(dirPath, BOLD_FONT_FILE),
  };
}

async function isReadable(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  BOLD_FONT_FILE,
  REGULAR_FONT_FILE,
  centeredFontCandidates,
  resolveCenteredFontAssets,
};
