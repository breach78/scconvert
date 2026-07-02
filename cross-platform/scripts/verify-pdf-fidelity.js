#!/usr/bin/env node
const fs = require("node:fs/promises");
const path = require("node:path");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");

const execFileAsync = promisify(execFile);
const EXTRACTED_TEXT_EQUIVALENTS = new Map([
  ["⺠", "民"],
]);

async function verifyPdfFidelity(options = {}) {
  const referencePdf = path.resolve(options.referencePdf);
  const candidatePdf = path.resolve(options.candidatePdf);
  const outputDir = path.resolve(options.outputDir ?? "build/pdf-fidelity");
  const env = options.env ?? process.env;
  const dpi = String(options.dpi ?? env.SCONVERT_COMPARE_DPI ?? 144);
  const run = options.execFileAsync ?? execFileAsync;
  const compareText = options.compareText ?? env.SCONVERT_COMPARE_TEXT === "1";
  const pdftoppm = await findTool({
    name: "pdftoppm",
    override: env.PDFTOPPM,
    required: true,
    env,
  });
  const pdfinfo = await findTool({
    name: "pdfinfo",
    override: env.PDFINFO,
    required: true,
    env,
  });
  const pdftotext = await findTool({
    name: "pdftotext",
    override: env.PDFTOTEXT,
    required: compareText,
    env,
  });

  await requireReadableFile(referencePdf, "Reference PDF does not exist");
  await requireReadableFile(candidatePdf, "Candidate PDF does not exist");
  await fs.rm(outputDir, { recursive: true, force: true });
  await fs.mkdir(path.join(outputDir, "reference"), { recursive: true });
  await fs.mkdir(path.join(outputDir, "candidate"), { recursive: true });

  const referencePages = await readPageCount({ filePath: referencePdf, pdfinfo, run });
  const candidatePages = await readPageCount({ filePath: candidatePdf, pdfinfo, run });
  const report = [
    `reference=${referencePdf}`,
    `candidate=${candidatePdf}`,
    `dpi=${dpi}`,
    `reference_pages=${referencePages}`,
    `candidate_pages=${candidatePages}`,
  ];

  if (referencePages !== candidatePages) {
    report.push(`FAIL page count differs: reference=${referencePages} candidate=${candidatePages}`);
    await writeReport(outputDir, report);
    throw new Error("PDF page count differs");
  }

  await rasterizePdf({
    outputPrefix: path.join(outputDir, "reference", "page"),
    pdfPath: referencePdf,
    pdftoppm,
    dpi,
    run,
  });
  await rasterizePdf({
    outputPrefix: path.join(outputDir, "candidate", "page"),
    pdfPath: candidatePdf,
    pdftoppm,
    dpi,
    run,
  });

  const referencePagesRendered = await listRasterPages(path.join(outputDir, "reference"));
  if (referencePagesRendered.length !== referencePages) {
    report.push(
      `FAIL rasterized page count differs from pdfinfo: pdfinfo=${referencePages} rendered=${referencePagesRendered.length}`
    );
    await writeReport(outputDir, report);
    throw new Error("Rasterized page count differs from pdfinfo");
  }

  let ok = true;
  for (const pageName of referencePagesRendered) {
    const referencePage = path.join(outputDir, "reference", pageName);
    const candidatePage = path.join(outputDir, "candidate", pageName);

    if (!(await isReadable(candidatePage))) {
      report.push(`FAIL missing candidate raster page: ${pageName}`);
      ok = false;
      continue;
    }

    if (await sameFile(referencePage, candidatePage)) {
      report.push(`PASS ${pageName}`);
    } else {
      report.push(`FAIL pixel mismatch: ${pageName}`);
      ok = false;
    }
  }

  if (compareText && pdftotext) {
    const referenceText = path.join(outputDir, "reference.txt");
    const candidateText = path.join(outputDir, "candidate.txt");
    await run(pdftotext, ["-layout", referencePdf, referenceText]);
    await run(pdftotext, ["-layout", candidatePdf, candidateText]);
    if (await sameNormalizedText(referenceText, candidateText)) {
      report.push("PASS extracted text");
    } else {
      report.push("FAIL extracted text mismatch");
      ok = false;
    }
  }

  report.push(ok ? "PASS pdf fidelity check" : "FAIL pdf fidelity check");
  await writeReport(outputDir, report);

  if (!ok) {
    throw new Error(`PDF fidelity check failed. See ${path.join(outputDir, "report.txt")}`);
  }

  return {
    candidatePdf,
    outputDir,
    referencePdf,
  };
}

function parseVerifyPdfArgs(argv) {
  if (argv.length < 4 || argv.length > 5) {
    return null;
  }

  return {
    candidatePdf: argv[3],
    outputDir: argv[4],
    referencePdf: argv[2],
  };
}

async function readPageCount({ filePath, pdfinfo, run }) {
  const { stdout } = await run(pdfinfo, [filePath]);
  const match = stdout.match(/^Pages:\s+(\d+)/m);
  if (!match) {
    throw new Error(`Could not read page count: ${filePath}`);
  }
  return Number(match[1]);
}

async function rasterizePdf({ outputPrefix, pdfPath, pdftoppm, dpi, run }) {
  await run(pdftoppm, ["-r", dpi, pdfPath, outputPrefix]);
}

async function listRasterPages(dirPath) {
  const entries = await fs.readdir(dirPath);
  return entries.filter((entry) => /^page-\d+\.ppm$/.test(entry)).sort();
}

async function requireReadableFile(filePath, message) {
  if (!(await isReadable(filePath))) {
    throw new Error(`${message}: ${filePath}`);
  }
}

async function isReadable(filePath) {
  try {
    const stats = await fs.stat(filePath);
    return stats.isFile();
  } catch {
    return false;
  }
}

async function sameFile(left, right) {
  const [leftContent, rightContent] = await Promise.all([
    fs.readFile(left),
    fs.readFile(right),
  ]);
  return leftContent.equals(rightContent);
}

async function sameNormalizedText(left, right) {
  const [leftContent, rightContent] = await Promise.all([
    fs.readFile(left, "utf8"),
    fs.readFile(right, "utf8"),
  ]);
  return normalizeExtractedText(leftContent) === normalizeExtractedText(rightContent);
}

function normalizeExtractedText(value) {
  let normalized = value.normalize("NFKC");
  for (const [from, to] of EXTRACTED_TEXT_EQUIVALENTS) {
    normalized = normalized.replaceAll(from, to);
  }
  return normalized;
}

async function writeReport(outputDir, lines) {
  await fs.writeFile(path.join(outputDir, "report.txt"), `${lines.join("\n")}\n`, "utf8");
}

async function findTool({ name, override, required, env }) {
  if (override) {
    if (await isRunnable(override)) {
      return override;
    }
    if (required) {
      throw new Error(`Configured ${name} is not executable: ${override}`);
    }
    return null;
  }

  for (const candidate of toolCandidates(name, env)) {
    if (await isRunnable(candidate)) {
      return candidate;
    }
  }

  if (required) {
    throw new Error(`Missing required tool: ${name}`);
  }
  return null;
}

async function isRunnable(filePath) {
  try {
    await fs.access(filePath, process.platform === "win32" ? fs.constants.F_OK : fs.constants.X_OK);
    const stats = await fs.stat(filePath);
    return stats.isFile();
  } catch {
    return false;
  }
}

function toolCandidates(name, env) {
  const pathValue = env.PATH ?? "";
  const extensions = process.platform === "win32"
    ? (env.PATHEXT ?? ".EXE;.CMD;.BAT;.COM").split(";")
    : [""];
  const candidates = [];

  for (const dir of pathValue.split(path.delimiter).filter(Boolean)) {
    candidates.push(path.join(dir, name));
    for (const extension of extensions) {
      if (extension) {
        candidates.push(path.join(dir, `${name}${extension.toLowerCase()}`));
        candidates.push(path.join(dir, `${name}${extension.toUpperCase()}`));
      }
    }
  }

  return candidates;
}

async function main() {
  const options = parseVerifyPdfArgs(process.argv);
  if (!options) {
    process.stderr.write(
      "Usage: verify-pdf-fidelity.js <reference.pdf> <candidate.pdf> [output-dir]\n" +
      "Set SCONVERT_COMPARE_TEXT=1 to enable optional text extraction comparison.\n"
    );
    process.exit(2);
  }

  const result = await verifyPdfFidelity(options);
  process.stdout.write(`PASS pdf fidelity check\n${path.join(result.outputDir, "report.txt")}\n`);
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`${error.stack || error.message}\n`);
    process.exit(1);
  });
}

module.exports = {
  parseVerifyPdfArgs,
  verifyPdfFidelity,
};
