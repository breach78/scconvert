const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const test = require("node:test");

const rootDir = path.join(__dirname, "..");

test("package config declares bundled app icons", async () => {
  const packageJson = JSON.parse(await fs.readFile(path.join(rootDir, "package.json"), "utf8"));

  assert.equal(packageJson.build.mac.icon, "assets/icon.icns");
  assert.equal(packageJson.build.win.icon, "assets/icon.ico");

  for (const iconPath of ["assets/icon.png", "assets/icon.icns", "assets/icon.ico"]) {
    const stats = await fs.stat(path.join(rootDir, iconPath));
    assert.ok(stats.size > 0, `${iconPath} should be present`);
  }
});
