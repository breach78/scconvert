const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { parseWindowsResultArgs, verifyWindowsResult } = require("../scripts/verify-windows-result");

test("parses returned Windows result verifier options", () => {
  const options = parseWindowsResultArgs([
    "node",
    "verify-windows-result.js",
    "--result-dir",
    "returned-kit",
  ]);

  assert.equal(options.resultDir, "returned-kit");
});

test("accepts a returned Windows fidelity result with PASS report", async () => {
  const resultDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-win-result-"));
  let verificationOptions = null;

  await writeFile(
    path.join(resultDir, "windows-fidelity-result.json"),
    JSON.stringify({ status: "PASS", message: "matched" })
  );
  await writeFile(path.join(resultDir, "reference.pdf"), "pdf");
  await writeFile(path.join(resultDir, "candidate.pdf"), "pdf");
  await writeFile(path.join(resultDir, "report", "report.txt"), [
    "reference_pages=14",
    "candidate_pages=14",
    "PASS page-01.ppm",
    "PASS extracted text",
    "PASS pdf fidelity check",
  ].join("\n"));

  try {
    const result = await verifyWindowsResult({
      resultDir,
      verifyPdfFidelity: async (options) => {
        verificationOptions = options;
      },
    });

    assert.equal(result.status, "PASS");
    assert.equal(result.report.includes("PASS pdf fidelity check"), true);
    assert.equal(verificationOptions.referencePdf, path.join(resultDir, "reference.pdf"));
    assert.equal(verificationOptions.candidatePdf, path.join(resultDir, "candidate.pdf"));
    assert.equal(verificationOptions.outputDir, path.join(resultDir, "returned-verification-report"));
    assert.equal(verificationOptions.compareText, true);
  } finally {
    await fs.rm(resultDir, { recursive: true, force: true });
  }
});

test("rejects a returned Windows fidelity result without extracted text PASS", async () => {
  const resultDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-win-result-"));

  await writeFile(
    path.join(resultDir, "windows-fidelity-result.json"),
    JSON.stringify({ status: "PASS", message: "matched" })
  );
  await writeFile(path.join(resultDir, "candidate.pdf"), "pdf");
  await writeFile(path.join(resultDir, "report", "report.txt"), [
    "reference_pages=14",
    "candidate_pages=14",
    "PASS page-01.ppm",
    "PASS pdf fidelity check",
  ].join("\n"));

  try {
    await assert.rejects(
      () => verifyWindowsResult({ resultDir }),
      /Windows fidelity report does not include PASS extracted text/
    );
  } finally {
    await fs.rm(resultDir, { recursive: true, force: true });
  }
});

test("rejects a returned Windows fidelity result without PASS status", async () => {
  const resultDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-win-result-"));

  await writeFile(
    path.join(resultDir, "windows-fidelity-result.json"),
    JSON.stringify({ status: "FAIL", message: "pixel mismatch" })
  );
  await writeFile(path.join(resultDir, "report", "report.txt"), "FAIL page-01.ppm");

  try {
    await assert.rejects(
      () => verifyWindowsResult({ resultDir }),
      /Windows fidelity result is FAIL/
    );
  } finally {
    await fs.rm(resultDir, { recursive: true, force: true });
  }
});

async function writeFile(filePath, content) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, content);
}
