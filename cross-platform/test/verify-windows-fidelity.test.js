const assert = require("node:assert/strict");
const test = require("node:test");
const {
  DEFAULT_WINDOWS_APP,
  parseWindowsFidelityArgs,
  verifyWindowsFidelity,
} = require("../scripts/verify-windows-fidelity");

test("parses Windows fidelity verification options", () => {
  const options = parseWindowsFidelityArgs([
    "node",
    "verify-windows-fidelity.js",
    "--reference",
    "reference.pdf",
    "--sample",
    "sample.md",
    "--app",
    "dist/win-unpacked/App.exe",
    "--output-dir",
    "report",
    "--compare-text",
    "--timeout-ms",
    "120000",
  ]);

  assert.equal(options.reference, "reference.pdf");
  assert.equal(options.sample, "sample.md");
  assert.equal(options.app, "dist/win-unpacked/App.exe");
  assert.equal(options.outputDir, "report");
  assert.equal(options.compareText, true);
  assert.equal(options.timeoutMs, 120000);
});

test("defaults to the Windows packaged executable", () => {
  const options = parseWindowsFidelityArgs(["node", "verify-windows-fidelity.js"]);

  assert.equal(options.app, null);
  assert.equal(options.sample, "fixtures/gildong-10.1.5-final.md");
  assert.equal(options.outputDir, "build/windows-fidelity");
  assert.equal(DEFAULT_WINDOWS_APP, "dist/win-unpacked/Scenario Converter.exe");
});

test("requires a macOS reference PDF", async () => {
  await assert.rejects(
    () => verifyWindowsFidelity({}),
    /Missing --reference/
  );
});
