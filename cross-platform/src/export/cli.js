function parseExportArgs(argv) {
  const exportIndex = argv.indexOf("--export-pdf");

  if (exportIndex === -1) {
    return { mode: "app" };
  }

  const inputPath = argv[exportIndex + 1];
  const outputPath = argv[exportIndex + 2];

  if (!inputPath || !outputPath || inputPath.startsWith("--") || outputPath.startsWith("--")) {
    throw new Error("--export-pdf requires input and output paths");
  }

  return {
    mode: "exportPdf",
    inputPath,
    outputPath,
    comparisonMode: readFlag(argv, "--comparison"),
    format: readOption(argv, "--format", "centered"),
    oldInputPath: readOption(argv, "--old-input", null),
    settingsPath: readOption(argv, "--settings", null),
    showChangedScenesOnly: readFlag(argv, "--changed-scenes-only"),
  };
}

function readOption(argv, name, fallback) {
  const index = argv.indexOf(name);
  if (index === -1) {
    return fallback;
  }
  return argv[index + 1] ?? fallback;
}

function readFlag(argv, name) {
  return argv.includes(name);
}

module.exports = {
  parseExportArgs,
};
