const assert = require("node:assert/strict");
const test = require("node:test");
const { parseExportArgs } = require("../src/export/cli");

test("parses the hidden-window PDF export command", () => {
  const command = parseExportArgs([
    "/electron",
    ".",
    "--export-pdf",
    "input.md",
    "output.pdf",
    "--format",
    "centered",
    "--settings",
    "settings.json",
  ]);

  assert.deepEqual(command, {
    mode: "exportPdf",
    inputPath: "input.md",
    outputPath: "output.pdf",
    comparisonMode: false,
    format: "centered",
    oldInputPath: null,
    settingsPath: "settings.json",
    showChangedScenesOnly: false,
  });
});

test("parses comparison PDF export options", () => {
  const command = parseExportArgs([
    "/electron",
    ".",
    "--export-pdf",
    "new.md",
    "output.pdf",
    "--comparison",
    "--old-input",
    "old.md",
    "--changed-scenes-only",
  ]);

  assert.deepEqual(command, {
    mode: "exportPdf",
    inputPath: "new.md",
    outputPath: "output.pdf",
    comparisonMode: true,
    format: "centered",
    oldInputPath: "old.md",
    settingsPath: null,
    showChangedScenesOnly: true,
  });
});

test("defaults to app mode when no export flag is present", () => {
  assert.deepEqual(parseExportArgs(["/electron", "."]), { mode: "app" });
});

test("rejects missing export paths", () => {
  assert.throws(
    () => parseExportArgs(["/electron", ".", "--export-pdf", "input.md"]),
    /--export-pdf requires input and output paths/
  );
});
