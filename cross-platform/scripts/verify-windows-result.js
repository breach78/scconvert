#!/usr/bin/env node
const fs = require("node:fs/promises");
const path = require("node:path");
const { verifyPdfFidelity } = require("./verify-pdf-fidelity");

async function verifyWindowsResult(options = {}) {
  const resultDir = path.resolve(options.cwd ?? process.cwd(), requireResultDir(options.resultDir));
  const resultPath = path.join(resultDir, "windows-fidelity-result.json");
  const reportPath = path.join(resultDir, "report", "report.txt");
  const referencePath = path.join(resultDir, "reference.pdf");
  const candidatePath = path.join(resultDir, "candidate.pdf");
  const localReportDir = path.join(resultDir, "returned-verification-report");
  const runPdfFidelity = options.verifyPdfFidelity ?? verifyPdfFidelity;

  const [result, report] = await Promise.all([
    readJson(resultPath),
    fs.readFile(reportPath, "utf8"),
  ]);

  if (result.status !== "PASS") {
    throw new Error(`Windows fidelity result is ${result.status || "missing"}: ${result.message || ""}`);
  }

  if (!report.includes("PASS pdf fidelity check")) {
    throw new Error("Windows fidelity report does not include PASS pdf fidelity check");
  }

  if (!report.includes("PASS extracted text")) {
    throw new Error("Windows fidelity report does not include PASS extracted text");
  }

  await Promise.all([
    requireFile(referencePath, "Returned Windows reference PDF is missing"),
    requireFile(candidatePath, "Returned Windows candidate PDF is missing"),
  ]);

  await runPdfFidelity({
    referencePdf: referencePath,
    candidatePdf: candidatePath,
    outputDir: localReportDir,
    compareText: true,
  });

  return {
    resultDir,
    resultPath,
    reportPath,
    referencePath,
    candidatePath,
    localReportDir,
    status: result.status,
    message: result.message,
    report,
  };
}

function parseWindowsResultArgs(argv) {
  return {
    resultDir: readOption(argv, "--result-dir", argv[2] && !argv[2].startsWith("--") ? argv[2] : null),
  };
}

function readOption(argv, name, fallback) {
  const index = argv.indexOf(name);
  if (index === -1) {
    return fallback;
  }
  return argv[index + 1] ?? fallback;
}

function requireResultDir(resultDir) {
  if (!resultDir) {
    throw new Error("Missing --result-dir. Usage: npm run verify:windows-result -- --result-dir /path/to/returned-kit");
  }
  return resultDir;
}

async function readJson(filePath) {
  return JSON.parse(await fs.readFile(filePath, "utf8"));
}

async function requireFile(filePath, message) {
  const stats = await fs.stat(filePath);
  if (!stats.isFile()) {
    throw new Error(`${message}: ${filePath}`);
  }
}

async function main() {
  const result = await verifyWindowsResult(parseWindowsResultArgs(process.argv));
  process.stdout.write(`PASS returned Windows fidelity result\n`);
  process.stdout.write(`${result.resultPath}\n`);
  process.stdout.write(`${result.reportPath}\n`);
  process.stdout.write(`${result.candidatePath}\n`);
  process.stdout.write(`${result.localReportDir}\n`);
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`${error.stack || error.message}\n`);
    process.exit(1);
  });
}

module.exports = {
  parseWindowsResultArgs,
  verifyWindowsResult,
};
