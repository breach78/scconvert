const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const {
  MACHINE_X64,
  readPeMachine,
  verifyWindowsPackage,
  windowsPackagePaths,
} = require("../scripts/verify-win-package");

test("reads the machine type from a Windows PE executable", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-win-package-"));
  const exePath = path.join(tmpDir, "app.exe");

  try {
    await writePeFile(exePath, MACHINE_X64);
    assert.equal(await readPeMachine(exePath), MACHINE_X64);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("verifies required Windows package artifacts and bundled fonts", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-win-package-"));
  const paths = windowsPackagePaths({
    cwd: tmpDir,
    productName: "Scenario Converter",
    version: "0.1.0",
  });

  try {
    await writeText(path.join(tmpDir, "package.json"), JSON.stringify({ version: "0.1.0" }));
    await writeText(paths.installer, "installer");
    await writeText(paths.zip, "zip");
    await writePeFile(paths.appExe, MACHINE_X64);
    await writeText(paths.appAsar, "asar");
    await writeText(paths.buildRegularFont, "regular");
    await writeText(paths.buildBoldFont, "bold");
    await writeText(paths.regularFont, "regular");
    await writeText(paths.boldFont, "bold");

    const result = await verifyWindowsPackage({ cwd: tmpDir });
    assert.equal(result.appExe, paths.appExe);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("rejects a Windows package with a mismatched bundled font", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-win-package-"));
  const paths = windowsPackagePaths({
    cwd: tmpDir,
    productName: "Scenario Converter",
    version: "0.1.0",
  });

  try {
    await writeText(path.join(tmpDir, "package.json"), JSON.stringify({ version: "0.1.0" }));
    await writeText(paths.installer, "installer");
    await writeText(paths.zip, "zip");
    await writePeFile(paths.appExe, MACHINE_X64);
    await writeText(paths.appAsar, "asar");
    await writeText(paths.buildRegularFont, "regular");
    await writeText(paths.buildBoldFont, "bold");
    await writeText(paths.regularFont, "changed");
    await writeText(paths.boldFont, "bold");

    await assert.rejects(
      () => verifyWindowsPackage({ cwd: tmpDir }),
      /File does not match build asset/
    );
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

async function writeText(filePath, content) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, content);
}

async function writePeFile(filePath, machine) {
  const buffer = Buffer.alloc(160);
  buffer.write("MZ", 0, "ascii");
  buffer.writeUInt32LE(0x80, 0x3c);
  buffer.write("PE\0\0", 0x80, "ascii");
  buffer.writeUInt16LE(machine, 0x84);
  await writeText(filePath, buffer);
}
