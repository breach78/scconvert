const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { exportPdfWithElectron } = require("../src/export/electron-pdf");

test("uses the JS/PDFKit renderer even when a native helper exists", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-electron-pdf-test-"));
  const inputPath = path.join(tmpDir, "source.md");
  const outputPath = path.join(tmpDir, "output.pdf");
  const helperPath = path.join(tmpDir, "build", "bin", "scconvert-helper");
  const calls = [];

  await fs.mkdir(path.dirname(helperPath), { recursive: true });
  await fs.writeFile(inputPath, "# 길동\n\nINT. 방 - 낮\n", "utf8");
  await fs.writeFile(
    helperPath,
    `#!/bin/sh\nprintf native-helper > "${path.join(tmpDir, "helper-used")}"\nexit 0\n`,
    "utf8"
  );
  await fs.chmod(helperPath, 0o755);

  class BrowserWindowStub {
    constructor(options) {
      this.options = options;
      this.webContents = {
        executeJavaScript(script) {
          calls.push({ type: "executeJavaScript", script });
          return {
            html: [
              '<section class="page body-page" data-page-number="1">',
              '<div class="script-item element-sceneHeading" data-element-type="sceneHeading" style="left: 108pt; top: 72pt; width: 433.2pt; height: 17pt; font-size: 12pt; font-weight: 700; text-align: left">INT. 방 - 낮</div>',
              "</section>",
            ].join(""),
          };
        },
      };
    }

    async loadFile(filePath) {
      calls.push({ type: "loadFile", filePath });
    }

    destroy() {
      calls.push({ type: "destroy" });
    }
  }

  try {
    const result = await exportPdfWithElectron(
      BrowserWindowStub,
      {
        mode: "exportPdf",
        inputPath,
        outputPath,
        format: "centered",
      },
      {
        cwd: tmpDir,
        async resolveFontAssets() {
          return {
            paths: { regular: "/tmp/regular.otf", bold: "/tmp/bold.otf" },
            sources: { regular: "file:///tmp/regular.otf", bold: "file:///tmp/bold.otf" },
          };
        },
        async writePdfFromHtml({ html, outputPath: pdfPath }) {
          calls.push({ type: "writePdfFromHtml", html, outputPath: pdfPath });
          await fs.writeFile(pdfPath, "pdfkit");
        },
      }
    );

    assert.equal(result.backend, "pdfkit");
    assert.equal(result.outputPath, outputPath);
    assert.equal(await fs.readFile(outputPath, "utf8"), "pdfkit");
    assert.equal(await fileExists(path.join(tmpDir, "helper-used")), false);
    assert.ok(calls.some((call) => call.type === "loadFile"));
    assert.ok(calls.some((call) => call.type === "executeJavaScript"));
    assert.ok(calls.some((call) => call.type === "writePdfFromHtml"));
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

async function fileExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}
