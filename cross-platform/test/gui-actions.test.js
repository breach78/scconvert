const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const {
  defaultPdfName,
  ensurePdfExtension,
  chooseObsidianVault,
  installObsidianPlugin: installObsidianPluginAction,
  openMarkdownFile,
  renderPreviewPdfFromSource,
  savePdfFromSource,
} = require("../src/gui-actions");
const { installObsidianPlugin: installPluginFiles } = require("../src/obsidian-plugin-installer");

test("builds a default PDF name from the title and draft headings", () => {
  const name = defaultPdfName(
    "# 길동\n## 10.1.5 (final)\n### 2026.6.21~\n",
    new Date("2026-07-02T03:04:00")
  );

  assert.equal(name, "길동 10.1.5 (final)_20260702_0304.pdf");
});

test("sanitizes invalid filename characters in default PDF names", () => {
  const name = defaultPdfName("# a/b:c\n## d*e?f\n", new Date("2026-07-02T03:04:00"));

  assert.equal(name, "a b c d e f_20260702_0304.pdf");
});

test("appends a PDF extension when needed", () => {
  assert.equal(ensurePdfExtension("/tmp/scenario"), "/tmp/scenario.pdf");
  assert.equal(ensurePdfExtension("/tmp/scenario.PDF"), "/tmp/scenario.PDF");
});

test("opens a selected markdown file", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-gui-test-"));
  const filePath = path.join(tmpDir, "source.md");

  await fs.writeFile(filePath, "# 길동\n", "utf8");

  try {
    const result = await openMarkdownFile({
      dialog: {
        async showOpenDialog() {
          return { canceled: false, filePaths: [filePath] };
        },
      },
      ownerWindow: {},
    });

    assert.deepEqual(result, {
      canceled: false,
      filePath,
      source: "# 길동\n",
    });
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("chooses an Obsidian vault folder", async () => {
  const result = await chooseObsidianVault({
    dialog: {
      async showOpenDialog(ownerWindow, options) {
        assert.deepEqual(options.properties, ["openDirectory"]);
        assert.equal(options.title, "Obsidian 볼트 선택");
        return { canceled: false, filePaths: ["/tmp/vault"] };
      },
    },
    ownerWindow: {},
  });

  assert.deepEqual(result, {
    canceled: false,
    vaultPath: "/tmp/vault",
  });
});

test("installs the bundled Obsidian plugin with the current app executable path", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-obsidian-plugin-test-"));
  const vaultPath = path.join(tmpDir, "vault");
  const sourceDir = path.join(tmpDir, "plugin-source");
  const appPath = "/Applications/Wango.app/Contents/MacOS/Wango";

  await fs.mkdir(vaultPath, { recursive: true });
  await fs.mkdir(sourceDir, { recursive: true });
  await fs.writeFile(path.join(sourceDir, "main.js"), "plugin main", "utf8");
  await fs.writeFile(path.join(sourceDir, "manifest.json"), "{\"id\":\"scenario-converter\"}\n", "utf8");

  try {
    const result = await installPluginFiles({
      appPath,
      pluginSourceDir: sourceDir,
      vaultPath,
    });

    const pluginDir = path.join(vaultPath, ".obsidian", "plugins", "scenario-converter");
    assert.equal(result.pluginDir, pluginDir);
    assert.equal(await fs.readFile(path.join(pluginDir, "main.js"), "utf8"), "plugin main");
    assert.equal(await fs.readFile(path.join(pluginDir, "manifest.json"), "utf8"), "{\"id\":\"scenario-converter\"}\n");
    assert.deepEqual(JSON.parse(await fs.readFile(path.join(pluginDir, "data.json"), "utf8")), {
      appPath,
    });
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("installs through an existing symlinked Obsidian plugin folder", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-obsidian-plugin-link-test-"));
  const vaultPath = path.join(tmpDir, "vault");
  const sourceDir = path.join(tmpDir, "plugin-source");
  const pluginParentDir = path.join(vaultPath, ".obsidian", "plugins");
  const appPath = "/Applications/Wango.app/Contents/MacOS/Wango";

  await fs.mkdir(sourceDir, { recursive: true });
  await fs.mkdir(pluginParentDir, { recursive: true });
  await fs.writeFile(path.join(sourceDir, "main.js"), "plugin main", "utf8");
  await fs.writeFile(path.join(sourceDir, "manifest.json"), "{\"id\":\"scenario-converter\"}\n", "utf8");
  await fs.symlink(sourceDir, path.join(pluginParentDir, "scenario-converter"));

  try {
    const result = await installPluginFiles({
      appPath,
      pluginSourceDir: sourceDir,
      vaultPath,
    });

    assert.equal(result.pluginDir, path.join(vaultPath, ".obsidian", "plugins", "scenario-converter"));
    assert.deepEqual(JSON.parse(await fs.readFile(path.join(sourceDir, "data.json"), "utf8")), {
      appPath,
    });
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("shows a completion dialog after installing the Obsidian plugin from the app", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-obsidian-plugin-dialog-test-"));
  const vaultPath = path.join(tmpDir, "vault");
  const sourceDir = path.join(tmpDir, "plugin-source");
  const appPath = "/Applications/Wango.app/Contents/MacOS/Wango";
  const ownerWindow = {};
  const messages = [];

  await fs.mkdir(vaultPath, { recursive: true });
  await fs.mkdir(sourceDir, { recursive: true });
  await fs.writeFile(path.join(sourceDir, "main.js"), "plugin main", "utf8");
  await fs.writeFile(path.join(sourceDir, "manifest.json"), "{\"id\":\"scenario-converter\"}\n", "utf8");

  try {
    const result = await installObsidianPluginAction({
      appPath,
      dialog: {
        async showMessageBox(window, options) {
          messages.push({ options, window });
          return { response: 0 };
        },
      },
      ownerWindow,
      pluginSourceDir: sourceDir,
      vaultPath,
    });

    assert.equal(result.pluginDir, path.join(vaultPath, ".obsidian", "plugins", "scenario-converter"));
    assert.equal(messages.length, 1);
    assert.equal(messages[0].window, ownerWindow);
    assert.equal(messages[0].options.type, "info");
    assert.equal(messages[0].options.title, "설치 완료");
    assert.match(messages[0].options.message, /Obsidian 플러그인이 설치되었습니다/);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("saves editor source through the PDF exporter", async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "scconvert-gui-test-"));
  const outputPath = path.join(tmpDir, "output");
  const calls = [];
  let writtenSettings = null;

  try {
    const result = await savePdfFromSource({
      BrowserWindow: function BrowserWindowStub() {},
      dialog: {
        async showSaveDialog() {
          return { canceled: false, filePath: outputPath };
        },
      },
      async exporter(BrowserWindow, command) {
        calls.push({ BrowserWindow, command });
        assert.equal(await fs.readFile(command.inputPath, "utf8"), "# 길동\n");
        writtenSettings = JSON.parse(await fs.readFile(command.settingsPath, "utf8"));
        await fs.writeFile(command.outputPath, "pdf");
        return { backend: "test", outputPath: command.outputPath };
      },
      now: new Date("2026-07-02T03:04:00"),
      ownerWindow: {},
      source: "# 길동\n",
      format: "korean",
      settings: {
        formatType: "korean",
        koreanFontSize: 11.5,
        koreanCharacterAlignment: "left",
      },
    });

    assert.equal(result.canceled, false);
    assert.equal(result.backend, "test");
    assert.equal(result.outputPath, `${outputPath}.pdf`);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].command.format, "korean");
    assert.ok(calls[0].command.settingsPath);
    assert.deepEqual(writtenSettings, {
      formatType: "korean",
      koreanFontSize: 11.5,
      koreanCharacterAlignment: "left",
    });
    assert.equal(await fs.readFile(`${outputPath}.pdf`, "utf8"), "pdf");
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test("renders a preview PDF with selected format and settings", async () => {
  const calls = [];

  const result = await renderPreviewPdfFromSource({
    BrowserWindow: function BrowserWindowStub() {},
    async exporter(BrowserWindow, command) {
      calls.push({ BrowserWindow, command });
      assert.equal(await fs.readFile(command.inputPath, "utf8"), "# 길동\n");
      await fs.writeFile(command.outputPath, "pdf");
      return { backend: "test", outputPath: command.outputPath };
    },
    source: "# 길동\n",
    format: "centered",
    settings: {
      centeredFontSize: 12.5,
      centeredShowRightSceneNumber: true,
    },
  });

  try {
    assert.equal(result.backend, "test");
    assert.match(result.fileUrl, /^file:\/\//);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].command.format, "centered");
    assert.ok(calls[0].command.settingsPath);
    assert.deepEqual(JSON.parse(await fs.readFile(calls[0].command.settingsPath, "utf8")), {
      centeredFontSize: 12.5,
      centeredShowRightSceneNumber: true,
    });
  } finally {
    await fs.rm(result.previewDir, { recursive: true, force: true });
  }
});

test("renders a comparison preview with old and new source paths", async () => {
  const calls = [];

  const result = await renderPreviewPdfFromSource({
    BrowserWindow: function BrowserWindowStub() {},
    async exporter(BrowserWindow, command) {
      calls.push({ BrowserWindow, command });
      assert.equal(await fs.readFile(command.inputPath, "utf8"), "# 새 원고\n");
      assert.equal(await fs.readFile(command.oldInputPath, "utf8"), "# 이전 원고\n");
      await fs.writeFile(command.outputPath, "pdf");
      return { backend: "test", outputPath: command.outputPath };
    },
    comparisonMode: true,
    oldSource: "# 이전 원고\n",
    showChangedScenesOnly: true,
    source: "# 새 원고\n",
    format: "centered",
  });

  try {
    assert.equal(result.backend, "test");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].command.comparisonMode, true);
    assert.equal(calls[0].command.showChangedScenesOnly, true);
    assert.ok(calls[0].command.oldInputPath);
  } finally {
    await fs.rm(result.previewDir, { recursive: true, force: true });
  }
});

test("does not export when the save dialog is canceled", async () => {
  const result = await savePdfFromSource({
    BrowserWindow: function BrowserWindowStub() {},
    dialog: {
      async showSaveDialog() {
        return { canceled: true };
      },
    },
    async exporter() {
      throw new Error("Exporter should not be called.");
    },
    ownerWindow: {},
    source: "# 길동\n",
  });

  assert.deepEqual(result, { canceled: true });
});
