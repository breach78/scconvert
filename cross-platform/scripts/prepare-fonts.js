#!/usr/bin/env node
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const {
  BOLD_FONT_FILE,
  REGULAR_FONT_FILE,
} = require("../src/export/font-paths");

async function prepareCenteredFonts(options = {}) {
  const cwd = options.cwd ?? path.resolve(__dirname, "..");
  const env = options.env ?? process.env;
  const homeDir = options.homeDir ?? os.homedir();
  const targets = centeredFontTargetPaths(cwd);

  for (const candidate of centeredFontSourceCandidates({ env, homeDir })) {
    if (await isReadable(candidate.regular) && await isReadable(candidate.bold)) {
      await fs.mkdir(path.dirname(targets.regular), { recursive: true });
      await fs.copyFile(candidate.regular, targets.regular);
      await fs.copyFile(candidate.bold, targets.bold);
      return targets;
    }
  }

  throw new Error(
    "Unable to prepare centered PDF fonts. Set SCONVERT_FONT_DIR, or set both SCONVERT_REGULAR_FONT and SCONVERT_BOLD_FONT."
  );
}

function centeredFontTargetPaths(cwd) {
  const outputDir = path.join(cwd, "build", "fonts");
  return {
    regular: path.join(outputDir, REGULAR_FONT_FILE),
    bold: path.join(outputDir, BOLD_FONT_FILE),
  };
}

function centeredFontSourceCandidates({ env = {}, homeDir = os.homedir() } = {}) {
  return [
    {
      regular: env.SCONVERT_REGULAR_FONT,
      bold: env.SCONVERT_BOLD_FONT,
    },
    fontPairFromDir(env.SCONVERT_FONT_DIR),
    fontPairFromDir(path.join(homeDir, "Library", "Fonts")),
  ].filter((candidate) => candidate.regular && candidate.bold);
}

function fontPairFromDir(dirPath) {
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

async function main() {
  const targets = await prepareCenteredFonts();
  process.stdout.write(`Prepared centered PDF fonts:\n${targets.regular}\n${targets.bold}\n`);
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  });
}

module.exports = {
  centeredFontSourceCandidates,
  centeredFontTargetPaths,
  prepareCenteredFonts,
};
