const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const {
  parseVerifyPdfArgs,
  verifyPdfFidelity,
} = require("../scripts/verify-pdf-fidelity");

test("parses PDF fidelity verification arguments", () => {
  assert.deepEqual(
    parseVerifyPdfArgs(["node", "verify-pdf-fidelity.js", "reference.pdf", "candidate.pdf", "report"]),
    {
      candidatePdf: "candidate.pdf",
      outputDir: "report",
      referencePdf: "reference.pdf",
    }
  );
  assert.equal(parseVerifyPdfArgs(["node", "verify-pdf-fidelity.js"]), null);
});

test("compares rasterized PDF pages without Unix shell tools", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-pdf-fidelity-"));
  const paths = await makeFixturePaths(tmpDir);

  try {
    await verifyPdfFidelity({
      candidatePdf: paths.candidatePdf,
      compareText: false,
      env: toolEnv(paths),
      execFileAsync: fakePoppler({ changedCandidate: false }),
      outputDir: paths.outputDir,
      referencePdf: paths.referencePdf,
    });

    const report = await fs.readFile(path.join(paths.outputDir, "report.txt"), "utf8");
    assert.match(report, /PASS page-01\.ppm/);
    assert.match(report, /PASS pdf fidelity check/);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("fails when a rasterized page differs", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-pdf-fidelity-"));
  const paths = await makeFixturePaths(tmpDir);

  try {
    await assert.rejects(
      () => verifyPdfFidelity({
        candidatePdf: paths.candidatePdf,
        compareText: false,
        env: toolEnv(paths),
        execFileAsync: fakePoppler({ changedCandidate: true }),
        outputDir: paths.outputDir,
        referencePdf: paths.referencePdf,
      }),
      /PDF fidelity check failed/
    );

    const report = await fs.readFile(path.join(paths.outputDir, "report.txt"), "utf8");
    assert.match(report, /FAIL pixel mismatch: page-01\.ppm/);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("requires pdftotext when extracted text comparison is enabled", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-pdf-fidelity-"));
  const paths = await makeFixturePaths(tmpDir);

  try {
    await assert.rejects(
      () => verifyPdfFidelity({
        candidatePdf: paths.candidatePdf,
        compareText: true,
        env: toolEnv(paths),
        execFileAsync: fakePoppler({ changedCandidate: false }),
        outputDir: paths.outputDir,
        referencePdf: paths.referencePdf,
      }),
      /Missing required tool: pdftotext/
    );
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("normalizes extracted text before comparing visually equivalent CJK characters", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-pdf-fidelity-"));
  const paths = await makeFixturePaths(tmpDir);

  await writeFile(paths.pdftotext, "");
  await fs.chmod(paths.pdftotext, 0o755);

  try {
    await verifyPdfFidelity({
      candidatePdf: paths.candidatePdf,
      compareText: true,
      env: {
        ...toolEnv(paths),
        PDFTOTEXT: paths.pdftotext,
      },
      execFileAsync: fakePoppler({
        changedCandidate: false,
        candidateText: "天下之所可畏者 唯民而已\n",
        referenceText: "天下之所可畏者 唯⺠⽽已\n",
      }),
      outputDir: paths.outputDir,
      referencePdf: paths.referencePdf,
    });

    const report = await fs.readFile(path.join(paths.outputDir, "report.txt"), "utf8");
    assert.match(report, /PASS extracted text/);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

async function makeFixturePaths(tmpDir) {
  const binDir = path.join(tmpDir, "bin");
  const referencePdf = path.join(tmpDir, "reference.pdf");
  const candidatePdf = path.join(tmpDir, "candidate.pdf");
  const paths = {
    candidatePdf,
    outputDir: path.join(tmpDir, "report"),
    pdfinfo: path.join(binDir, "pdfinfo"),
    pdftotext: path.join(binDir, "pdftotext"),
    pdftoppm: path.join(binDir, "pdftoppm"),
    referencePdf,
  };

  await writeFile(paths.pdfinfo, "");
  await writeFile(paths.pdftoppm, "");
  await fs.chmod(paths.pdfinfo, 0o755);
  await fs.chmod(paths.pdftoppm, 0o755);
  await writeFile(referencePdf, "reference");
  await writeFile(candidatePdf, "candidate");
  return paths;
}

function toolEnv(paths) {
  return {
    PATH: path.dirname(paths.pdfinfo),
    PDFINFO: paths.pdfinfo,
    PDFTOPPM: paths.pdftoppm,
    SCONVERT_COMPARE_TEXT: "0",
  };
}

function fakePoppler({
  candidateText = "same text\n",
  changedCandidate,
  referenceText = "same text\n",
}) {
  return async (command, args) => {
    const toolName = path.basename(command);

    if (toolName === "pdfinfo") {
      return { stdout: "Pages: 1\n" };
    }

    if (toolName === "pdftoppm") {
      const pdfPath = args[2];
      const outputPrefix = args[3];
      const isCandidate = path.basename(pdfPath) === "candidate.pdf";
      await writeFile(
        `${outputPrefix}-01.ppm`,
        changedCandidate && isCandidate ? "changed" : "same"
      );
      return { stdout: "" };
    }

    if (toolName === "pdftotext") {
      const pdfPath = args[1];
      const outputPath = args[2];
      const isCandidate = path.basename(pdfPath) === "candidate.pdf";
      await writeFile(outputPath, isCandidate ? candidateText : referenceText);
      return { stdout: "" };
    }

    throw new Error(`Unexpected tool: ${command}`);
  };
}

async function writeFile(filePath, content) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, content);
}
