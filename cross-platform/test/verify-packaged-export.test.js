const assert = require("node:assert/strict");
const test = require("node:test");
const {
  defaultPackagedAppExecutable,
  parseVerifyArgs,
} = require("../scripts/verify-packaged-export");

test("parses packaged export verification options", () => {
  const options = parseVerifyArgs([
    "node",
    "verify-packaged-export.js",
    "--sample",
    "sample.md",
    "--reference",
    "reference.pdf",
    "--candidate",
    "candidate.pdf",
    "--report-dir",
    "report",
    "--app",
    "Scenario Converter",
    "--compare-text",
  ]);

  assert.equal(options.sample, "sample.md");
  assert.equal(options.reference, "reference.pdf");
  assert.equal(options.candidate, "candidate.pdf");
  assert.equal(options.reportDir, "report");
  assert.equal(options.app, "Scenario Converter");
  assert.equal(options.compareText, true);
});

test("defaults to the macOS arm64 packaged app executable", () => {
  const executable = defaultPackagedAppExecutable({
    arch: "arm64",
    cwd: "/repo/cross-platform",
    platform: "darwin",
    productName: "Scenario Converter",
  });

  assert.equal(
    executable,
    "/repo/cross-platform/dist/mac-arm64/Scenario Converter.app/Contents/MacOS/Scenario Converter"
  );
});

test("defaults to the Windows x64 packaged app executable", () => {
  const executable = defaultPackagedAppExecutable({
    arch: "x64",
    cwd: "C:\\repo\\cross-platform",
    platform: "win32",
    productName: "Scenario Converter",
  });

  assert.equal(executable, "C:\\repo\\cross-platform/dist/win-unpacked/Scenario Converter.exe");
});
