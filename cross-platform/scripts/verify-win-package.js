#!/usr/bin/env node
const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const { BOLD_FONT_FILE, REGULAR_FONT_FILE } = require("../src/export/font-paths");

const MACHINE_X64 = 0x8664;
const PRODUCT_NAME = "Scenario Converter";

async function verifyWindowsPackage(options = {}) {
  const cwd = options.cwd ?? path.resolve(__dirname, "..");
  const productName = options.productName ?? PRODUCT_NAME;
  const version = options.version ?? (await readPackageVersion(cwd));
  const paths = windowsPackagePaths({ cwd, productName, version });

  await requireReadableFile(paths.installer);
  await requireReadableFile(paths.zip);
  await requirePeMachine(paths.appExe, MACHINE_X64);
  await requireReadableFile(paths.appAsar);
  await requireMatchingFile(paths.regularFont, paths.buildRegularFont);
  await requireMatchingFile(paths.boldFont, paths.buildBoldFont);

  return paths;
}

function windowsPackagePaths({ cwd, productName, version }) {
  const unpackedDir = path.join(cwd, "dist", "win-unpacked");
  return {
    appAsar: path.join(unpackedDir, "resources", "app.asar"),
    appExe: path.join(unpackedDir, `${productName}.exe`),
    boldFont: path.join(unpackedDir, "resources", "fonts", BOLD_FONT_FILE),
    buildBoldFont: path.join(cwd, "build", "fonts", BOLD_FONT_FILE),
    buildRegularFont: path.join(cwd, "build", "fonts", REGULAR_FONT_FILE),
    installer: path.join(cwd, "dist", `${productName} Setup ${version}.exe`),
    regularFont: path.join(unpackedDir, "resources", "fonts", REGULAR_FONT_FILE),
    zip: path.join(cwd, "dist", `${productName}-${version}-win.zip`),
  };
}

async function readPackageVersion(cwd) {
  const packageJson = JSON.parse(await fs.readFile(path.join(cwd, "package.json"), "utf8"));
  return packageJson.version;
}

async function requireReadableFile(filePath) {
  const stats = await fs.stat(filePath);
  if (!stats.isFile() || stats.size <= 0) {
    throw new Error(`Expected non-empty file: ${filePath}`);
  }
}

async function requireMatchingFile(actualPath, expectedPath) {
  await requireReadableFile(actualPath);
  await requireReadableFile(expectedPath);

  const [actual, expected] = await Promise.all([
    sha256(actualPath),
    sha256(expectedPath),
  ]);
  if (actual !== expected) {
    throw new Error(`File does not match build asset: ${actualPath}`);
  }
}

async function requirePeMachine(filePath, expectedMachine) {
  const machine = await readPeMachine(filePath);
  if (machine !== expectedMachine) {
    throw new Error(`Expected x64 Windows executable: ${filePath}`);
  }
}

async function readPeMachine(filePath) {
  const file = await fs.open(filePath, "r");
  try {
    const dosHeader = Buffer.alloc(64);
    await file.read(dosHeader, 0, dosHeader.length, 0);
    if (dosHeader.toString("ascii", 0, 2) !== "MZ") {
      throw new Error(`Missing MZ header: ${filePath}`);
    }

    const peOffset = dosHeader.readUInt32LE(0x3c);
    const peHeader = Buffer.alloc(6);
    await file.read(peHeader, 0, peHeader.length, peOffset);
    if (peHeader.toString("ascii", 0, 4) !== "PE\0\0") {
      throw new Error(`Missing PE header: ${filePath}`);
    }

    return peHeader.readUInt16LE(4);
  } finally {
    await file.close();
  }
}

async function sha256(filePath) {
  const content = await fs.readFile(filePath);
  return crypto.createHash("sha256").update(content).digest("hex");
}

async function main() {
  const paths = await verifyWindowsPackage();
  process.stdout.write(`Verified Windows package:\n${paths.appExe}\n${paths.installer}\n${paths.zip}\n`);
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`${error.stack || error.message}\n`);
    process.exit(1);
  });
}

module.exports = {
  MACHINE_X64,
  readPeMachine,
  verifyWindowsPackage,
  windowsPackagePaths,
};
