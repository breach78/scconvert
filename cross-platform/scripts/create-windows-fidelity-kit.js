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
  await fs.writeFile(paths.verifyKitBatch, verifyKitBatchContent(), "utf8");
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
    verifyKitBatch: path.join(outputDir, "verify-kit.cmd"),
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

function verifyKitBatchContent() {
  return `@echo off
setlocal
cd /d "%~dp0"
set "LOG=%~dp0windows-fidelity-console.log"

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0verify-kit.ps1" %* > "%LOG%" 2>&1
set "EXITCODE=%ERRORLEVEL%"
type "%LOG%"
exit /b %EXITCODE%
`;
}

function verifyKitScriptContent() {
  return String.raw`param(
  [string]$AppPath = "",
  [string]$PopplerBin = "",
  [int]$ExportTimeoutSeconds = 300
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$ResultPath = Join-Path $Root "windows-fidelity-result.json"

if ($ExportTimeoutSeconds -le 0) {
  throw "ExportTimeoutSeconds must be greater than 0."
}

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

function Find-RequiredCommand {
  param(
    [string]$Name,
    [string]$InstallHint
  )

  $Command = Get-Command $Name -ErrorAction SilentlyContinue
  if (-not $Command) {
    throw $InstallHint
  }

  return $Command.Source
}

function Get-PdfPageCount {
  param(
    [string]$PdfInfo,
    [string]$PdfPath
  )

  $Output = & $PdfInfo $PdfPath
  if ($LASTEXITCODE -ne 0) {
    throw "pdfinfo failed for $PdfPath with exit code $LASTEXITCODE."
  }

  foreach ($Line in $Output) {
    if ($Line -match "^Pages:\s+(\d+)") {
      return [int]$Matches[1]
    }
  }

  throw "Could not read page count: $PdfPath"
}

function Invoke-RasterizePdf {
  param(
    [string]$PdfToPpm,
    [string]$PdfPath,
    [string]$OutputPrefix
  )

  & $PdfToPpm "-r" "144" $PdfPath $OutputPrefix
  if ($LASTEXITCODE -ne 0) {
    throw "pdftoppm failed for $PdfPath with exit code $LASTEXITCODE."
  }
}

function Invoke-ExtractPdfText {
  param(
    [string]$PdfToText,
    [string]$PdfPath,
    [string]$OutputPath
  )

  & $PdfToText "-layout" $PdfPath $OutputPath
  if ($LASTEXITCODE -ne 0) {
    throw "pdftotext failed for $PdfPath with exit code $LASTEXITCODE."
  }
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

function Write-Report {
  param(
    [string]$Report,
    [System.Collections.Generic.List[string]]$Lines
  )

  New-Item -ItemType Directory -Path $Report -Force | Out-Null
  $Lines | Set-Content -Path (Join-Path $Report "report.txt") -Encoding UTF8
}

function Normalize-ExtractedText {
  param(
    [string]$Value
  )

  return $Value.Normalize([Text.NormalizationForm]::FormKC).Replace("⺠", "民")
}

function Test-ExtractedTextFidelity {
  param(
    [string]$Reference,
    [string]$Candidate
  )

  $ReferenceText = Normalize-ExtractedText (Get-Content $Reference -Raw)
  $CandidateText = Normalize-ExtractedText (Get-Content $Candidate -Raw)
  return $ReferenceText -eq $CandidateText
}

function Test-PdfFidelity {
  param(
    [string]$Reference,
    [string]$Candidate,
    [string]$Report,
    [string]$PdfInfo,
    [string]$PdfToPpm,
    [string]$PdfToText
  )

  Remove-Item -Path $Report -Recurse -Force -ErrorAction SilentlyContinue
  $ReferenceDir = Join-Path $Report "reference"
  $CandidateDir = Join-Path $Report "candidate"
  New-Item -ItemType Directory -Path $ReferenceDir -Force | Out-Null
  New-Item -ItemType Directory -Path $CandidateDir -Force | Out-Null

  $ReferencePages = Get-PdfPageCount $PdfInfo $Reference
  $CandidatePages = Get-PdfPageCount $PdfInfo $Candidate
  $Lines = [System.Collections.Generic.List[string]]::new()
  $Lines.Add("reference=$Reference")
  $Lines.Add("candidate=$Candidate")
  $Lines.Add("dpi=144")
  $Lines.Add("reference_pages=$ReferencePages")
  $Lines.Add("candidate_pages=$CandidatePages")

  if ($ReferencePages -ne $CandidatePages) {
    $Lines.Add("FAIL page count differs: reference=$ReferencePages candidate=$CandidatePages")
    Write-Report $Report $Lines
    throw "PDF page count differs"
  }

  Invoke-RasterizePdf $PdfToPpm $Reference (Join-Path $ReferenceDir "page")
  Invoke-RasterizePdf $PdfToPpm $Candidate (Join-Path $CandidateDir "page")

  $ReferenceRasterPages = @(Get-ChildItem -Path $ReferenceDir -Filter "page-*.ppm" | Sort-Object Name)
  if ($ReferenceRasterPages.Count -ne $ReferencePages) {
    $Lines.Add("FAIL rasterized page count differs from pdfinfo: pdfinfo=$ReferencePages rendered=$($ReferenceRasterPages.Count)")
    Write-Report $Report $Lines
    throw "Rasterized page count differs from pdfinfo"
  }

  $Ok = $true
  foreach ($ReferencePage in $ReferenceRasterPages) {
    $CandidatePage = Join-Path $CandidateDir $ReferencePage.Name
    if (-not (Test-Path $CandidatePage)) {
      $Lines.Add("FAIL missing candidate raster page: $($ReferencePage.Name)")
      $Ok = $false
      continue
    }

    $ReferenceHash = (Get-FileHash -Algorithm SHA256 -Path $ReferencePage.FullName).Hash
    $CandidateHash = (Get-FileHash -Algorithm SHA256 -Path $CandidatePage).Hash
    if ($ReferenceHash -eq $CandidateHash) {
      $Lines.Add("PASS $($ReferencePage.Name)")
    } else {
      $Lines.Add("FAIL pixel mismatch: $($ReferencePage.Name)")
      $Ok = $false
    }
  }

  $ReferenceText = Join-Path $Report "reference.txt"
  $CandidateText = Join-Path $Report "candidate.txt"
  Invoke-ExtractPdfText $PdfToText $Reference $ReferenceText
  Invoke-ExtractPdfText $PdfToText $Candidate $CandidateText
  if (Test-ExtractedTextFidelity $ReferenceText $CandidateText) {
    $Lines.Add("PASS extracted text")
  } else {
    $Lines.Add("FAIL extracted text mismatch")
    $Ok = $false
  }

  $Lines.Add($(if ($Ok) { "PASS pdf fidelity check" } else { "FAIL pdf fidelity check" }))
  Write-Report $Report $Lines
  if (-not $Ok) {
    throw "PDF fidelity check failed. See $(Join-Path $Report "report.txt")"
  }
}

function Invoke-NodePdfVerifier {
  param(
    [string]$Reference,
    [string]$Candidate,
    [string]$Report,
    [string]$Verifier
  )

  $env:SCONVERT_COMPARE_TEXT = "1"
  node $Verifier $Reference $Candidate $Report
  if ($LASTEXITCODE -ne 0) {
    throw "PDF fidelity verification failed with exit code $LASTEXITCODE."
  }
}

function Invoke-PowerShellPdfVerifier {
  param(
    [string]$Reference,
    [string]$Candidate,
    [string]$Report,
    [string]$PdfInfo,
    [string]$PdfToPpm,
    [string]$PdfToText
  )

  Test-PdfFidelity $Reference $Candidate $Report $PdfInfo $PdfToPpm $PdfToText
}

function Invoke-PdfExport {
  param(
    [string]$AppPath,
    [string]$Sample,
    [string]$Candidate,
    [int]$ExportTimeoutSeconds
  )

  $Quote = [char]34
  $Arguments = @(
    "--export-pdf",
    "$Quote$Sample$Quote",
    "$Quote$Candidate$Quote",
    "--format",
    "centered"
  )
  $Process = Start-Process -FilePath $AppPath -ArgumentList $Arguments -PassThru -WindowStyle Hidden
  if (-not $Process.WaitForExit($ExportTimeoutSeconds * 1000)) {
    $Process.Kill()
    $Process.WaitForExit()
    throw "Scenario Converter export timed out after $ExportTimeoutSeconds seconds."
  }

  if ($Process.ExitCode -ne 0) {
    throw "Scenario Converter export failed with exit code $($Process.ExitCode)."
  }
}

try {
  if ($PopplerBin) {
    $env:PATH = "$PopplerBin;$env:PATH"
  }

  $PdfToPpm = Find-RequiredCommand "pdftoppm" "Poppler is required. Install it with: choco install poppler -y"
  $PdfInfo = Find-RequiredCommand "pdfinfo" "Poppler pdfinfo is required. Install it with: choco install poppler -y"
  $PdfToText = Find-RequiredCommand "pdftotext" "Poppler pdftotext is required. Install it with: choco install poppler -y"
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

  Invoke-PdfExport $AppPath $Sample $Candidate $ExportTimeoutSeconds

  if (Get-Command node -ErrorAction SilentlyContinue) {
    Invoke-NodePdfVerifier $Reference $Candidate $Report $Verifier
  } else {
    Invoke-PowerShellPdfVerifier $Reference $Candidate $Report $PdfInfo $PdfToPpm $PdfToText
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
- Poppler command-line tools: choco install poppler -y
- Node.js is optional. If it is unavailable, verify-kit.ps1 uses a PowerShell
  raster comparison fallback.

Run in PowerShell from this directory:

  .\\verify-kit.ps1

The PDF export step has a 300 second timeout by default. Override it with:

  .\\verify-kit.ps1 -ExportTimeoutSeconds 600

Or double-click verify-kit.cmd. It runs the PowerShell verifier with execution
policy bypass and writes windows-fidelity-console.log.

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
  verifyKitBatchContent,
  verifyKitScriptContent,
  windowsZipName,
};
