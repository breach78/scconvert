const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const test = require("node:test");

const repositoryDir = path.join(__dirname, "..", "..");

test("Obsidian exposes and forwards cover title bold settings for both formats", async () => {
  const [settings, plugin, helper, layoutConfig, centeredGenerator, koreanGenerator] = await Promise.all([
    read("obsidian-plugin/src/settings.ts"),
    read("obsidian-plugin/src/main.ts"),
    read("obsidian-plugin/helper/main.swift"),
    read("convert scene/LayoutConfig.swift"),
    read("convert scene/CenteredPDFGenerator.swift"),
    read("convert scene/KoreanPDFGenerator.swift"),
  ]);

  assert.match(settings, /centeredIsTitleBold:\s*boolean/);
  assert.match(settings, /koreanIsTitleBold:\s*boolean/);
  assert.match(settings, /centeredIsTitleBold:\s*true/);
  assert.match(settings, /koreanIsTitleBold:\s*true/);
  assert.equal(plugin.match(/"표지 제목 볼드"/g)?.length, 2);

  for (const key of ["centeredIsTitleBold", "koreanIsTitleBold"]) {
    assert.match(helper, new RegExp(`var ${key}: Bool\\?`));
    assert.match(helper, new RegExp(`config\\.${key} = value`));
    assert.match(layoutConfig, new RegExp(`@Published var ${key}: Bool = true`));
  }

  assert.match(centeredGenerator, /config\.centeredIsTitleBold/);
  assert.match(koreanGenerator, /config\.koreanIsTitleBold/);
});

function read(relativePath) {
  return fs.readFile(path.join(repositoryDir, relativePath), "utf8");
}
