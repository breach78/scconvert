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
    format: readOption(argv, "--format", "centered"),
    settingsPath: readOption(argv, "--settings", null),
  };
}

function readOption(argv, name, fallback) {
  const index = argv.indexOf(name);
  if (index === -1) {
    return fallback;
  }
  return argv[index + 1] ?? fallback;
}

module.exports = {
  parseExportArgs,
};
