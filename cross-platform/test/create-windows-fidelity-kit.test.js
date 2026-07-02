const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const {
  createWindowsFidelityKit,
  kitPaths,
  verifyKitBatchContent,
  verifyKitScriptContent,
  windowsZipName,
} = require("../scripts/create-windows-fidelity-kit");

test("builds a Windows fidelity kit from existing reference and zip files", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-win-kit-"));
  const sample = path.join(tmpDir, "fixtures", "sample.md");
  const reference = path.join(tmpDir, "reference.pdf");
  const windowsZip = path.join(tmpDir, "dist", windowsZipName("0.1.0"));
  const verifyPdfScript = path.join(tmpDir, "scripts", "verify-pdf-fidelity.js");

  await writeFile(path.join(tmpDir, "package.json"), JSON.stringify({ version: "0.1.0" }));
  await writeFile(sample, "sample");
  await writeFile(reference, "reference");
  await writeFile(windowsZip, "zip");
  await writeFile(verifyPdfScript, "verifier");

  try {
    const result = await createWindowsFidelityKit({
      cwd: tmpDir,
      referencePdf: reference,
      sample,
      windowsZip,
    });

    assert.equal(await fs.readFile(result.sample, "utf8"), "sample");
    assert.equal(await fs.readFile(result.referencePdf, "utf8"), "reference");
    assert.equal(await fs.readFile(result.windowsZip, "utf8"), "zip");
    assert.equal(await fs.readFile(result.verifyPdfScript, "utf8"), "verifier");
    assert.match(await fs.readFile(result.verifyKitBatch, "utf8"), /ExecutionPolicy Bypass/);
    const manifest = JSON.parse(await fs.readFile(result.manifest, "utf8"));
    assert.deepEqual(
      manifest.files.map((file) => file.path),
      [
        "sample.md",
        "reference.pdf",
        "Scenario Converter-0.1.0-win.zip",
        "verify-pdf-fidelity.js",
      ]
    );
    assert.equal(manifest.files[0].sha256, sha256("sample"));
    assert.equal(manifest.files[0].bytes, 6);
    assert.match(await fs.readFile(result.verifyKitScript, "utf8"), /Expand-Archive/);
    assert.match(await fs.readFile(result.readme, "utf8"), /Windows PDF Fidelity Kit/);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("uses stable kit paths and Windows zip name", () => {
  const paths = kitPaths({ outputDir: "/tmp/kit", version: "0.1.0" });

  assert.equal(windowsZipName("0.1.0"), "Scenario Converter-0.1.0-win.zip");
  assert.equal(paths.manifest, "/tmp/kit/manifest.json");
  assert.equal(paths.sample, "/tmp/kit/sample.md");
  assert.equal(paths.referencePdf, "/tmp/kit/reference.pdf");
  assert.equal(paths.verifyKitBatch, "/tmp/kit/verify-kit.cmd");
  assert.equal(paths.windowsZip, "/tmp/kit/Scenario Converter-0.1.0-win.zip");
});

test("Windows command launcher runs the PowerShell verifier with execution policy bypass", () => {
  const script = verifyKitBatchContent();

  assert.match(script, /powershell\.exe/);
  assert.match(script, /-ExecutionPolicy Bypass/);
  assert.match(script, /verify-kit\.ps1/);
  assert.match(script, /windows-fidelity-console\.log/);
});

test("PowerShell verifier exports the sample and compares the candidate", () => {
  const script = verifyKitScriptContent();

  assert.match(script, /--export-pdf/);
  assert.match(script, /candidate\.pdf/);
  assert.match(script, /manifest\.json/);
  assert.match(script, /Get-FileHash/);
  assert.match(script, /windows-fidelity-result\.json/);
  assert.match(script, /ConvertTo-Json/);
  assert.match(script, /Write-ResultFile "PASS"/);
  assert.match(script, /Write-ResultFile "FAIL"/);
  assert.match(script, /verify-pdf-fidelity\.js/);
  assert.match(script, /PASS Windows packaged PDF fidelity/);
});

test("PowerShell verifier times out a hung PDF export", () => {
  const script = verifyKitScriptContent();

  assert.match(script, /\[int\]\$ExportTimeoutSeconds = 300/);
  assert.match(script, /function Invoke-PdfExport/);
  assert.match(script, /Start-Process/);
  assert.match(script, /WaitForExit\(\$ExportTimeoutSeconds \* 1000\)/);
  assert.match(script, /Kill\(\)/);
  assert.match(script, /timed out after \$ExportTimeoutSeconds seconds/);
});

test("PowerShell verifier can compare PDFs without Node.js", () => {
  const script = verifyKitScriptContent();

  assert.doesNotMatch(script, /Node\.js is required/);
  assert.match(script, /function Test-PdfFidelity/);
  assert.match(script, /function Get-PdfPageCount/);
  assert.match(script, /function Invoke-NodePdfVerifier/);
  assert.match(script, /function Invoke-PowerShellPdfVerifier/);
  assert.match(script, /PASS pdf fidelity check/);
});

test("PowerShell verifier compares normalized extracted text in every verification path", () => {
  const script = verifyKitScriptContent();

  assert.match(script, /\$env:SCONVERT_COMPARE_TEXT = "1"/);
  assert.match(script, /Find-RequiredCommand "pdftotext"/);
  assert.match(script, /function Normalize-ExtractedText/);
  assert.match(script, /Replace\("⺠", "民"\)/);
  assert.match(script, /PASS extracted text/);
  assert.match(script, /FAIL extracted text mismatch/);
});

async function writeFile(filePath, content) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, content);
}

function sha256(content) {
  return crypto.createHash("sha256").update(content).digest("hex");
}
