const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { BOLD_FONT_FILE, REGULAR_FONT_FILE } = require("../src/export/font-paths");
const {
  BOLD_FONT_BASE64_ENV,
  BOLD_FONT_SHA256_ENV,
  BOLD_FONT_URL_ENV,
  REGULAR_FONT_BASE64_ENV,
  REGULAR_FONT_SHA256_ENV,
  REGULAR_FONT_URL_ENV,
  restoreFontsFromEnv,
} = require("../scripts/restore-fonts-from-env");

test("restores CI font files from base64 environment variables", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-ci-fonts-"));

  try {
    const result = await restoreFontsFromEnv({
      cwd: tmpDir,
      env: {
        [REGULAR_FONT_BASE64_ENV]: Buffer.from("regular").toString("base64"),
        [BOLD_FONT_BASE64_ENV]: Buffer.from("bold").toString("base64"),
      },
    });

    assert.equal(result.regular, path.join(tmpDir, "build", "ci-fonts", REGULAR_FONT_FILE));
    assert.equal(result.bold, path.join(tmpDir, "build", "ci-fonts", BOLD_FONT_FILE));
    assert.equal(await fs.readFile(result.regular, "utf8"), "regular");
    assert.equal(await fs.readFile(result.bold, "utf8"), "bold");
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("rejects missing CI font secrets", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-ci-fonts-"));

  try {
    await assert.rejects(
      () => restoreFontsFromEnv({ cwd: tmpDir, env: {} }),
      /Missing SCONVERT_REGULAR_FONT_BASE64 or SCONVERT_REGULAR_FONT_URL/
    );
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("rejects invalid base64 font data", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-ci-fonts-"));

  try {
    await assert.rejects(
      () => restoreFontsFromEnv({
        cwd: tmpDir,
        env: {
          [REGULAR_FONT_BASE64_ENV]: "not-base64",
          [BOLD_FONT_BASE64_ENV]: Buffer.from("bold").toString("base64"),
        },
      }),
      /Invalid base64 data/
    );
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("downloads CI font files from configured URLs", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-ci-fonts-"));

  try {
    const result = await restoreFontsFromEnv({
      cwd: tmpDir,
      env: {
        [REGULAR_FONT_URL_ENV]: "https://example.test/regular.otf",
        [BOLD_FONT_URL_ENV]: "https://example.test/bold.otf",
        [REGULAR_FONT_SHA256_ENV]: sha256("regular"),
        [BOLD_FONT_SHA256_ENV]: sha256("bold"),
      },
      fetch: async (url) => ({
        ok: true,
        status: 200,
        arrayBuffer: async () => Buffer.from(url.endsWith("regular.otf") ? "regular" : "bold"),
      }),
    });

    assert.equal(await fs.readFile(result.regular, "utf8"), "regular");
    assert.equal(await fs.readFile(result.bold, "utf8"), "bold");
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("rejects a downloaded CI font with the wrong checksum", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-ci-fonts-"));

  try {
    await assert.rejects(
      () => restoreFontsFromEnv({
        cwd: tmpDir,
        env: {
          [REGULAR_FONT_URL_ENV]: "https://example.test/regular.otf",
          [BOLD_FONT_URL_ENV]: "https://example.test/bold.otf",
          [REGULAR_FONT_SHA256_ENV]: sha256("different"),
        },
        fetch: async () => ({
          ok: true,
          status: 200,
          arrayBuffer: async () => Buffer.from("regular"),
        }),
      }),
      /SHA-256 mismatch/
    );
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

function sha256(content) {
  return require("node:crypto").createHash("sha256").update(content).digest("hex");
}
