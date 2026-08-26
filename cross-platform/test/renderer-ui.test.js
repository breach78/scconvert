const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const test = require("node:test");

const rendererDir = path.join(__dirname, "..", "src", "renderer");

test("renderer exposes the Swift app editor, comparison, preview, and settings surfaces", async () => {
  const [html, script, styles] = await Promise.all([
    fs.readFile(path.join(rendererDir, "index.html"), "utf8"),
    fs.readFile(path.join(rendererDir, "app.js"), "utf8"),
    fs.readFile(path.join(rendererDir, "styles.css"), "utf8"),
  ]);

  assert.match(html, /편집/);
  assert.match(html, /설정/);
  assert.doesNotMatch(html, />Editor</);
  assert.doesNotMatch(html, />Settings</);
  assert.match(html, /파운틴 편집기/);
  assert.doesNotMatch(html, /마크다운 편집기/);
  assert.match(html, /단일/);
  assert.match(html, /비교/);
  assert.match(html, /수정 씬만/);
  assert.match(html, /구버전/);
  assert.match(html, /신버전/);
  assert.match(html, /시나리오 포맷/);
  assert.match(html, /중앙정렬식/);
  assert.match(html, /한국식/);
  assert.equal(html.match(/표지 제목 볼드/g)?.length, 2);
  assert.match(html, /data-setting="centeredIsTitleBold"/);
  assert.match(html, /data-setting="koreanIsTitleBold"/);
  assert.match(html, /트랜지션 볼드/);
  assert.match(html, /캐릭터 이름 정렬/);
  assert.match(html, /Obsidian 플러그인/);
  assert.match(html, /obsidian-vault-path/);
  assert.match(html, /choose-obsidian-vault/);
  assert.match(html, /install-obsidian-plugin/);
  assert.match(html, /플러그인 설치/);
  assert.match(html, /PDF 저장/);
  assert.match(html, /data-stepper-setting="centeredFontSize"/);
  assert.match(html, /data-stepper-setting="koreanFontSize"/);
  assert.doesNotMatch(html, /type="number"/);
  assert.doesNotMatch(html, />열기</);
  assert.match(html, /preview-frame/);
  assert.match(html, /settings-divider/);
  assert.match(html, /status-bar visually-hidden/);

  assert.match(script, /이 영역은 노트 영역입니다/);
  assert.match(script, /씬번호는 에디터에서는 쓰지 않습니다/);
  assert.match(script, /가운데 문구를 쓰고 싶으면/);
  assert.match(script, /파운틴 편집기/);
  assert.doesNotMatch(script, /마크다운 편집기/);
  assert.match(script, /centeredShowRightSceneNumber/);
  assert.match(script, /centeredIsTitleBold:\s*true/);
  assert.match(script, /koreanIsTitleBold:\s*true/);
  assert.match(script, /koreanCharacterAlignment/);
  assert.match(script, /oldSource:\s*state\.oldMarkdownText/);
  assert.match(script, /chooseObsidianVault/);
  assert.match(script, /installObsidianPlugin/);
  assert.match(script, /obsidianPluginInstalled/);
  assert.match(script, /scconvert\.obsidianPluginInstalled/);
  assert.match(script, /플러그인 재설치/);
  assert.match(script, /function stepFontSetting/);
  assert.match(script, /function clampFontSize/);
  assert.match(script, /window\.setTimeout\(renderPreview,\s*300\)/);
  assert.ok(
    script.indexOf("let previewTimer = null;") < script.indexOf("schedulePreview();"),
    "preview timer must be initialized before startup preview rendering"
  );
  assert.match(styles, /grid-template-columns:\s*minmax\(400px,\s*0\.95fr\)\s*minmax\(500px,\s*1\.1fr\)/);
  assert.match(styles, /\.editor-card\s*\{[\s\S]*flex:\s*1;/);
  assert.match(styles, /\.stepper-control\s*\{/);
  assert.match(styles, /\.obsidian-controls\s*\{/);
  assert.match(styles, /\.visually-hidden\s*\{/);
});

test("preload exposes save and preview PDF actions to the renderer", async () => {
  const preload = await fs.readFile(path.join(__dirname, "..", "src", "preload.js"), "utf8");

  assert.match(preload, /previewPdf/);
  assert.match(preload, /scconvert:preview-pdf/);
  assert.match(preload, /savePdf/);
  assert.match(preload, /scconvert:save-pdf/);
  assert.match(preload, /chooseObsidianVault/);
  assert.match(preload, /scconvert:choose-obsidian-vault/);
  assert.match(preload, /installObsidianPlugin/);
  assert.match(preload, /scconvert:install-obsidian-plugin/);
});
