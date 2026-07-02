#!/usr/bin/env node
const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const { verifyPackagedExport } = require("./verify-packaged-export");

const PRODUCT_NAME = "Scenario Converter";

async function createWindowsFidelityKit(options = {}) {
  const cwd = options.cwd ?? path.resolve(__dirname, "..");
  const version = options.version ?? (await readPackageVersion(cwd));
  const outputDir = path.resolve(cwd, options.outputDir ?? "build/windows-fidelity-kit");
  const sample = path.resolve(cwd, options.sample ?? "fixtures/gildong-10.1.5-final.md");
  const windowsZip = path.resolve(cwd, options.windowsZip ?? path.join("dist", windowsZipName(version)));
  const referencePdf = options.referencePdf
    ? path.resolve(cwd, options.referencePdf)
    : await createMacReferencePdf({ cwd, sample });
  const paths = kitPaths({ outputDir, version });

  await requireFile(sample, "Sample Markdown does not exist");
  await requireFile(windowsZip, "Windows app zip does not exist");
  await requireFile(referencePdf, "Reference PDF does not exist");

  await fs.rm(outputDir, { recursive: true, force: true });
  await fs.mkdir(outputDir, { recursive: true });
  await fs.copyFile(sample, paths.sample);
  await fs.copyFile(referencePdf, paths.referencePdf);
  await fs.copyFile(windowsZip, paths.windowsZip);
  await fs.copyFile(path.join(cwd, "scripts", "verify-pdf-fidelity.js"), paths.verifyPdfScript);
  await fs.writeFile(paths.manifest, await kitManifest({ paths, version }), "utf8");
  await fs.writeFile(paths.verifyKitScript, verifyKitScriptContent(), "utf8");
  await fs.writeFile(paths.readme, kitReadme({ version }), "utf8");

  return paths;
}

function kitPaths({ outputDir, version }) {
  return {
    outputDir,
    manifest: path.join(outputDir, "manifest.json"),
    readme: path.join(outputDir, "README.txt"),
    referencePdf: path.join(outputDir, "reference.pdf"),
    sample: path.join(outputDir, "sample.md"),
    verifyKitScript: path.join(outputDir, "verify-kit.ps1"),
    verifyPdfScript: path.join(outputDir, "verify-pdf-fidelity.js"),
    windowsZip: path.join(outputDir, windowsZipName(version)),
  };
}

async function kitManifest({ paths, version }) {
  const files = [
    ["sample.md", paths.sample],
    ["reference.pdf", paths.referencePdf],
    [path.basename(paths.windowsZip), paths.windowsZip],
    ["verify-pdf-fidelity.js", paths.verifyPdfScript],
  ];

  return `${JSON.stringify(
    {
      productName: PRODUCT_NAME,
      version,
      format: "centered",
      files: await Promise.all(files.map(([relativePath, filePath]) => fileManifest(relativePath, filePath))),
    },
    null,
    2
  )}\n`;
}

async function fileManifest(relativePath, filePath) {
  const [stats, content] = await Promise.all([fs.stat(filePath), fs.readFile(filePath)]);
  return {
    path: relativePath,
    bytes: stats.size,
    sha256: crypto.createHash("sha256").update(content).digest("hex"),
  };
}

function windowsZipName(version) {
  return `${PRODUCT_NAME}-${version}-win.zip`;
}

async function createMacReferencePdf({ cwd, sample }) {
  const result = await verifyPackagedExport({
    cwd,
    outputDir: "build/windows-fidelity-kit-reference",
    sample,
  });
  return result.candidate;
}

function verifyKitScriptContent() {
  return String.raw`param(
  [string]$AppPath = "",
  [string]$PopplerBin = ""
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$ResultPath = Join-Path $Root "windows-fidelity-result.json"

function Write-ResultFile {
  param(
    [string]$Status,
    [string]$Message
  )

  $Result = [ordered]@{
    status = $Status
    message = $Message
    generatedAt = (Get-Date).ToUniversalTime().ToString("o")
    sample = "sample.md"
    reference = "reference.pdf"
    candidate = "candidate.pdf"
    report = "report/report.txt"
    appPath = $AppPath
  }

  $Result | ConvertTo-Json | Set-Content -Path $ResultPath -Encoding UTF8
}

try {
  if ($PopplerBin) {
    $env:PATH = "$PopplerBin;$env:PATH"
  }

  if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw "Node.js is required to run verify-pdf-fidelity.js."
  }

  if (-not (Get-Command pdftoppm -ErrorAction SilentlyContinue)) {
    throw "Poppler is required. Install it with: choco install poppler -y"
  }

  if (-not (Get-Command pdfinfo -ErrorAction SilentlyContinue)) {
    throw "Poppler pdfinfo is required. Install it with: choco install poppler -y"
  }

function Test-ManifestFiles {
  $ManifestPath = Join-Path $Root "manifest.json"
  if (-not (Test-Path $ManifestPath)) {
    throw "Missing manifest.json in the kit directory."
  }

  $Manifest = Get-Content $ManifestPath -Raw | ConvertFrom-Json
  foreach ($File in $Manifest.files) {
    $RelativePath = [string]$File.path
    $FilePath = Join-Path $Root $RelativePath
    if (-not (Test-Path $FilePath)) {
      throw "Manifest file missing: $RelativePath"
    }

    $ActualBytes = (Get-Item $FilePath).Length
    if ([int64]$File.bytes -ne $ActualBytes) {
      throw "Manifest byte mismatch for $($RelativePath): expected $($File.bytes), got $ActualBytes"
    }

    $ActualHash = (Get-FileHash -Algorithm SHA256 -Path $FilePath).Hash.ToLowerInvariant()
    $ExpectedHash = ([string]$File.sha256).ToLowerInvariant()
    if ($ActualHash -ne $ExpectedHash) {
      throw "Manifest SHA-256 mismatch for $($RelativePath): expected $ExpectedHash, got $ActualHash"
    }
  }
}

  Test-ManifestFiles

  if (-not $AppPath) {
    $AppDir = Join-Path $Root "app"
    $AppPath = Join-Path $AppDir "Scenario Converter.exe"
    if (-not (Test-Path $AppPath)) {
      $Zip = Get-ChildItem -Path $Root -Filter "Scenario Converter-*-win.zip" | Select-Object -First 1
      if (-not $Zip) {
        throw "Missing Windows app zip in the kit directory."
      }
      Expand-Archive -Path $Zip.FullName -DestinationPath $AppDir -Force
    }
  }

  if (-not (Test-Path $AppPath)) {
    throw "Windows app executable not found: $AppPath"
  }

  $Sample = Join-Path $Root "sample.md"
  $Reference = Join-Path $Root "reference.pdf"
  $Candidate = Join-Path $Root "candidate.pdf"
  $Report = Join-Path $Root "report"
  $Verifier = Join-Path $Root "verify-pdf-fidelity.js"

  & $AppPath "--export-pdf" $Sample $Candidate "--format" "centered"
  if ($LASTEXITCODE -ne 0) {
    throw "Scenario Converter export failed with exit code $LASTEXITCODE."
  }

  node $Verifier $Reference $Candidate $Report
  if ($LASTEXITCODE -ne 0) {
    throw "PDF fidelity verification failed with exit code $LASTEXITCODE."
  }

  Write-ResultFile "PASS" "Windows packaged PDF fidelity matched"
  Write-Host "PASS Windows packaged PDF fidelity"
  Write-Host $Report
  Write-Host $ResultPath
} catch {
  Write-ResultFile "FAIL" $_.Exception.Message
  throw
}
`;
}

function kitReadme({ version }) {
  return `Scenario Converter Windows PDF Fidelity Kit

Version: ${version}

This kit verifies that the Windows packaged app renders the sample screenplay
with the same pixels as the macOS packaged reference PDF.

Requirements on Windows:
- Node.js
- Poppler command-line tools: choco install poppler -y

Run in PowerShell from this directory:

  .\\verify-kit.ps1

The script expands ${windowsZipName(version)} into .\\app, exports sample.md to
candidate.pdf, then compares candidate.pdf against reference.pdf. It also checks
manifest.json before export so the sample, reference PDF, app zip, and verifier
are the exact files that were packaged together. It writes
windows-fidelity-result.json with PASS or FAIL details. Any hash or pixel
difference fails the check.
`;
}

async function readPackageVersion(cwd) {
  const packageJson = JSON.parse(await fs.readFile(path.join(cwd, "package.json"), "utf8"));
  return packageJson.version;
}

async function requireFile(filePath, message) {
  const stats = await fs.stat(filePath);
  if (!stats.isFile()) {
    throw new Error(`${message}: ${filePath}`);
  }
}

async function main() {
  const paths = await createWindowsFidelityKit(parseArgs(process.argv));
  process.stdout.write(`Prepared Windows fidelity kit:\n${paths.outputDir}\n`);
}

function parseArgs(argv) {
  return {
    outputDir: readOption(argv, "--output-dir", null),
    referencePdf: readOption(argv, "--reference", null),
    sample: readOption(argv, "--sample", null),
    windowsZip: readOption(argv, "--windows-zip", null),
  };
}

function readOption(argv, name, fallback) {
  const index = argv.indexOf(name);
  if (index === -1) {
    return fallback;
  }
  return argv[index + 1] ?? fallback;
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`${error.stack || error.message}\n`);
    process.exit(1);
  });
}

module.exports = {
  createWindowsFidelityKit,
  kitPaths,
  verifyKitScriptContent,
  windowsZipName,
};
