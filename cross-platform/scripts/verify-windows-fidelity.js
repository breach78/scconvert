#!/usr/bin/env node
const path = require("node:path");
const {
  readPositiveIntegerOption,
  verifyPackagedExport,
} = require("./verify-packaged-export");

const DEFAULT_WINDOWS_APP = path.join("dist", "win-unpacked", "Scenario Converter.exe");

async function verifyWindowsFidelity(options = {}) {
  if (!options.reference) {
    throw new Error("Missing --reference. Provide the macOS packaged reference PDF.");
  }

  const cwd = options.cwd ?? path.resolve(__dirname, "..");
  return verifyPackagedExport({
    app: options.app ?? DEFAULT_WINDOWS_APP,
    compareText: options.compareText ?? false,
    cwd,
    format: options.format ?? "centered",
    outputDir: options.outputDir ?? "build/windows-fidelity",
    reference: options.reference,
    sample: options.sample ?? "fixtures/gildong-10.1.5-final.md",
    timeoutMs: options.timeoutMs,
  });
}

function parseWindowsFidelityArgs(argv) {
  return {
    app: readOption(argv, "--app", null),
    compareText: argv.includes("--compare-text"),
    format: readOption(argv, "--format", "centered"),
    outputDir: readOption(argv, "--output-dir", "build/windows-fidelity"),
    reference: readOption(argv, "--reference", null),
    sample: readOption(argv, "--sample", "fixtures/gildong-10.1.5-final.md"),
    timeoutMs: readPositiveIntegerOption(argv, "--timeout-ms", null),
  };
}

function readOption(argv, name, fallback) {
  const index = argv.indexOf(name);
  if (index === -1) {
    return fallback;
  }
  return argv[index + 1] ?? fallback;
}

async function main() {
  const result = await verifyWindowsFidelity(parseWindowsFidelityArgs(process.argv));
  process.stdout.write(`Verified Windows packaged PDF fidelity:\n${result.candidate}\n${result.reportDir}\n`);
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`${error.stack || error.message}\n`);
    process.exit(1);
  });
}

module.exports = {
  DEFAULT_WINDOWS_APP,
  parseWindowsFidelityArgs,
  verifyWindowsFidelity,
};
