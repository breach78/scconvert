const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { BOLD_FONT_FILE, REGULAR_FONT_FILE } = require("../src/export/font-paths");
const {
  centeredFontTargetPaths,
  prepareCenteredFonts,
} = require("../scripts/prepare-fonts");

test("copies explicit centered font files into build fonts", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-prepare-fonts-"));
  const sourceRegular = path.join(tmpDir, "source", "regular.otf");
  const sourceBold = path.join(tmpDir, "source", "bold.otf");

  await writeFile(sourceRegular, "regular");
  await writeFile(sourceBold, "bold");

  try {
    const result = await prepareCenteredFonts({
      cwd: tmpDir,
      env: {
        SCONVERT_REGULAR_FONT: sourceRegular,
        SCONVERT_BOLD_FONT: sourceBold,
      },
      homeDir: path.join(tmpDir, "home"),
    });
    const targets = centeredFontTargetPaths(tmpDir);

    assert.deepEqual(result, targets);
    assert.equal(await fs.readFile(targets.regular, "utf8"), "regular");
    assert.equal(await fs.readFile(targets.bold, "utf8"), "bold");
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("copies centered fonts from a configured source directory", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-prepare-fonts-"));
  const fontDir = path.join(tmpDir, "font-source");

  await writeFile(path.join(fontDir, REGULAR_FONT_FILE), "regular");
  await writeFile(path.join(fontDir, BOLD_FONT_FILE), "bold");

  try {
    const result = await prepareCenteredFonts({
      cwd: tmpDir,
      env: { SCONVERT_FONT_DIR: fontDir },
      homeDir: path.join(tmpDir, "home"),
    });

    assert.equal(await fs.readFile(result.regular, "utf8"), "regular");
    assert.equal(await fs.readFile(result.bold, "utf8"), "bold");
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("fails when no centered font pair can be prepared", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-prepare-fonts-"));

  try {
    await assert.rejects(
      () => prepareCenteredFonts({
        cwd: tmpDir,
        env: {},
        homeDir: path.join(tmpDir, "home"),
      }),
      /Unable to prepare centered PDF fonts/
    );
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

async function writeFile(filePath, content) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, content);
}
