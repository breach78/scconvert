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
