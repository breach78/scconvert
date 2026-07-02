#!/usr/bin/env node
const fs = require("node:fs/promises");
const path = require("node:path");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { verifyPdfFidelity } = require("./verify-pdf-fidelity");

const execFileAsync = promisify(execFile);
const PRODUCT_NAME = "Scenario Converter";
const DEFAULT_EXPORT_TIMEOUT_MS = 300000;

async function verifyPackagedExport(options = {}) {
  const cwd = options.cwd ?? path.resolve(__dirname, "..");
  const sample = path.resolve(cwd, options.sample ?? "fixtures/gildong-10.1.5-final.md");
  const outputDir = path.resolve(cwd, options.outputDir ?? "build/packaged-fidelity");
  const reference = path.resolve(outputDir, options.reference ?? "reference.pdf");
  const candidate = path.resolve(outputDir, options.candidate ?? "candidate.pdf");
  const reportDir = path.resolve(outputDir, options.reportDir ?? "report");
  const app = path.resolve(
    cwd,
    options.app ?? defaultPackagedAppExecutable({ cwd, platform: process.platform, arch: process.arch })
  );
  const format = options.format ?? "centered";
  const timeoutMs = readExportTimeoutMs(options.timeoutMs, process.env);

  await fs.access(app);
  await fs.mkdir(outputDir, { recursive: true });

  if (!options.reference) {
    await exportWithDevelopmentApp({ cwd, format, outputPath: reference, sample, timeoutMs });
  }

  await exportWithPackagedApp({ app, cwd, format, outputPath: candidate, sample, timeoutMs });
  await comparePdfs({
    candidate,
    cwd,
    reference,
    reportDir,
    compareText: options.compareText ?? false,
  });

  return {
    app,
    candidate,
    reference,
    reportDir,
  };
}

function parseVerifyArgs(argv) {
  return {
    app: readOption(argv, "--app", null),
    candidate: readOption(argv, "--candidate", null),
    compareText: argv.includes("--compare-text"),
    format: readOption(argv, "--format", "centered"),
    outputDir: readOption(argv, "--output-dir", null),
    reference: readOption(argv, "--reference", null),
    reportDir: readOption(argv, "--report-dir", null),
    sample: readOption(argv, "--sample", null),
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

function readPositiveIntegerOption(argv, name, fallback) {
  const value = readOption(argv, name, fallback);
  if (value === null || value === undefined) {
    return fallback;
  }
  return parsePositiveInteger(value, name);
}

function readExportTimeoutMs(value, env) {
  if (value !== null && value !== undefined) {
    return parsePositiveInteger(value, "timeoutMs");
  }
  return parsePositiveInteger(
    env.SCONVERT_EXPORT_TIMEOUT_MS ?? DEFAULT_EXPORT_TIMEOUT_MS,
    "SCONVERT_EXPORT_TIMEOUT_MS"
  );
}

function parsePositiveInteger(value, name) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
  return parsed;
}

function defaultPackagedAppExecutable({
  arch = process.arch,
  cwd = process.cwd(),
  platform = process.platform,
  productName = PRODUCT_NAME,
} = {}) {
  if (platform === "darwin") {
    const dirName = arch === "arm64" ? "mac-arm64" : "mac";
    return path.join(cwd, "dist", dirName, `${productName}.app`, "Contents", "MacOS", productName);
  }
  if (platform === "win32") {
    const dirName = arch === "arm64" ? "win-arm64-unpacked" : "win-unpacked";
    return path.join(cwd, "dist", dirName, `${productName}.exe`);
  }
  return path.join(cwd, "dist", "linux-unpacked", productName);
}

async function exportWithDevelopmentApp({ cwd, format, outputPath, sample, timeoutMs }) {
  const electronBin = process.platform === "win32"
    ? path.join(cwd, "node_modules", ".bin", "electron.cmd")
    : path.join(cwd, "node_modules", ".bin", "electron");
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await execFileAsync(electronBin, [
    ".",
    "--export-pdf",
    sample,
    outputPath,
    "--format",
    format,
  ], { cwd, timeout: timeoutMs });
}

async function exportWithPackagedApp({ app, cwd, format, outputPath, sample, timeoutMs }) {
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await execFileAsync(app, [
    "--export-pdf",
    sample,
    outputPath,
    "--format",
    format,
  ], {
    cwd,
    env: {
      ...process.env,
      SCONVERT_DISABLE_NATIVE_HELPER: "1",
    },
    timeout: timeoutMs,
  });
}

async function comparePdfs({ candidate, compareText, cwd, reference, reportDir }) {
  await verifyPdfFidelity({
    candidatePdf: candidate,
    compareText,
    env: {
      ...process.env,
      SCONVERT_COMPARE_TEXT: compareText ? "1" : "0",
    },
    outputDir: reportDir,
    referencePdf: reference,
  });
}

async function main() {
  const result = await verifyPackagedExport(parseVerifyArgs(process.argv));
  process.stdout.write(`Verified packaged PDF export:\n${result.candidate}\n${result.reportDir}\n`);
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`${error.stack || error.message}\n`);
    process.exit(1);
  });
}

module.exports = {
  DEFAULT_EXPORT_TIMEOUT_MS,
  defaultPackagedAppExecutable,
  parseVerifyArgs,
  readPositiveIntegerOption,
  verifyPackagedExport,
};
