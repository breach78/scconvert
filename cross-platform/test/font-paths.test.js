const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const {
  BOLD_FONT_FILE,
  REGULAR_FONT_FILE,
  resolveCenteredFontAssets,
} = require("../src/export/font-paths");

test("uses configured centered font paths before packaged fonts", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-font-test-"));
  const configuredRegular = path.join(tmpDir, "configured", REGULAR_FONT_FILE);
  const configuredBold = path.join(tmpDir, "configured", BOLD_FONT_FILE);
  const packagedRegular = path.join(tmpDir, "resources", "fonts", REGULAR_FONT_FILE);
  const packagedBold = path.join(tmpDir, "resources", "fonts", BOLD_FONT_FILE);

  await touch(configuredRegular);
  await touch(configuredBold);
  await touch(packagedRegular);
  await touch(packagedBold);

  try {
    const assets = await resolveCenteredFontAssets({
      cwd: tmpDir,
      resourcesPath: path.join(tmpDir, "resources"),
      settings: {
        centeredRegularFontPath: configuredRegular,
        centeredBoldFontPath: configuredBold,
      },
    });

    assert.equal(assets.paths.regular, configuredRegular);
    assert.equal(assets.paths.bold, configuredBold);
    assert.match(assets.sources.regular, /^file:/);
    assert.match(assets.sources.bold, /^file:/);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("uses packaged fonts before development build fonts", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-font-test-"));
  const packagedRegular = path.join(tmpDir, "resources", "fonts", REGULAR_FONT_FILE);
  const packagedBold = path.join(tmpDir, "resources", "fonts", BOLD_FONT_FILE);
  const builtRegular = path.join(tmpDir, "build", "fonts", REGULAR_FONT_FILE);
  const builtBold = path.join(tmpDir, "build", "fonts", BOLD_FONT_FILE);

  await touch(packagedRegular);
  await touch(packagedBold);
  await touch(builtRegular);
  await touch(builtBold);

  try {
    const assets = await resolveCenteredFontAssets({
      cwd: tmpDir,
      resourcesPath: path.join(tmpDir, "resources"),
      settings: {},
    });

    assert.equal(assets.paths.regular, packagedRegular);
    assert.equal(assets.paths.bold, packagedBold);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("uses development build fonts before macOS user fonts", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-font-test-"));
  const builtRegular = path.join(tmpDir, "build", "fonts", REGULAR_FONT_FILE);
  const builtBold = path.join(tmpDir, "build", "fonts", BOLD_FONT_FILE);
  const userRegular = path.join(tmpDir, "home", "Library", "Fonts", REGULAR_FONT_FILE);
  const userBold = path.join(tmpDir, "home", "Library", "Fonts", BOLD_FONT_FILE);

  await touch(builtRegular);
  await touch(builtBold);
  await touch(userRegular);
  await touch(userBold);

  try {
    const assets = await resolveCenteredFontAssets({
      cwd: tmpDir,
      homeDir: path.join(tmpDir, "home"),
      resourcesPath: null,
      settings: {},
    });

    assert.equal(assets.paths.regular, builtRegular);
    assert.equal(assets.paths.bold, builtBold);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("fails when no complete centered font pair is readable", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-font-test-"));

  try {
    await assert.rejects(
      () => resolveCenteredFontAssets({
        cwd: tmpDir,
        homeDir: path.join(tmpDir, "home"),
        resourcesPath: null,
        settings: {},
      }),
      /Missing centered PDF fonts/
    );
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

async function touch(filePath) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, "");
}
