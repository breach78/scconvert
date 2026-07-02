const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { buildNativeHelperArgs, findNativeHelper } = require("../src/export/native-helper");

test("builds the native helper argument list", () => {
  assert.deepEqual(
    buildNativeHelperArgs({
      format: "centered",
      inputPath: "/tmp/input.md",
      outputPath: "/tmp/output.pdf",
      settingsPath: "/tmp/settings.json",
    }),
    [
      "--input",
      "/tmp/input.md",
      "--output",
      "/tmp/output.pdf",
      "--format",
      "centered",
      "--settings",
      "/tmp/settings.json",
    ]
  );
});

test("finds an executable helper from settings before fallback candidates", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-helper-test-"));
  const helperPath = path.join(tmpDir, "scconvert-helper");

  await fs.writeFile(helperPath, "#!/bin/sh\nexit 0\n", "utf8");
  await fs.chmod(helperPath, 0o755);

  try {
    const found = await findNativeHelper({
      cwd: tmpDir,
      resourcesPath: null,
      settings: { nativeHelperPath: helperPath },
    });

    assert.equal(found, helperPath);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("prefers the app-built helper over legacy plugin helper paths", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-helper-test-"));
  const appDir = path.join(tmpDir, "cross-platform");
  const builtHelperPath = path.join(appDir, "build", "bin", "scconvert-helper");
  const legacyHelperPath = path.join(tmpDir, "obsidian-plugin", "bin", "scconvert-helper");

  await fs.mkdir(path.dirname(builtHelperPath), { recursive: true });
  await fs.mkdir(path.dirname(legacyHelperPath), { recursive: true });
  await fs.writeFile(builtHelperPath, "#!/bin/sh\nexit 0\n", "utf8");
  await fs.writeFile(legacyHelperPath, "#!/bin/sh\nexit 0\n", "utf8");
  await fs.chmod(builtHelperPath, 0o755);
  await fs.chmod(legacyHelperPath, 0o755);

  try {
    const found = await findNativeHelper({
      cwd: appDir,
      resourcesPath: null,
      settings: {},
    });

    assert.equal(found, builtHelperPath);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("can disable the native helper for Chromium fallback diagnostics", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-helper-test-"));
  const helperPath = path.join(tmpDir, "build", "bin", "scconvert-helper");

  await fs.mkdir(path.dirname(helperPath), { recursive: true });
  await fs.writeFile(helperPath, "#!/bin/sh\nexit 0\n", "utf8");
  await fs.chmod(helperPath, 0o755);

  try {
    const found = await findNativeHelper({
      cwd: tmpDir,
      env: { SCONVERT_DISABLE_NATIVE_HELPER: "1" },
      resourcesPath: null,
      settings: {},
    });

    assert.equal(found, null);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
