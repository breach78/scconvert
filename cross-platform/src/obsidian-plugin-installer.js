const fs = require("node:fs/promises");
const path = require("node:path");

const PLUGIN_ID = "scenario-converter";
const PLUGIN_FILES = ["main.js", "manifest.json"];

async function installObsidianPlugin({
  appPath = process.execPath,
  pluginSourceDir = defaultPluginSourceDir(),
  vaultPath,
} = {}) {
  if (!vaultPath) {
    throw new Error("Obsidian 볼트를 먼저 선택하세요.");
  }

  const resolvedVaultPath = path.resolve(vaultPath);
  await requireDirectory(resolvedVaultPath, "Obsidian 볼트 폴더를 찾을 수 없습니다.");
  await requirePluginFiles(pluginSourceDir);

  const pluginDir = path.join(resolvedVaultPath, ".obsidian", "plugins", PLUGIN_ID);
  await fs.mkdir(pluginDir, { recursive: true });

  for (const fileName of PLUGIN_FILES) {
    await copyPluginFile(path.join(pluginSourceDir, fileName), path.join(pluginDir, fileName));
  }

  const dataPath = path.join(pluginDir, "data.json");
  const existingData = await readJsonIfExists(dataPath);
  await fs.writeFile(dataPath, `${JSON.stringify({ ...existingData, appPath }, null, 2)}\n`, "utf8");

  return {
    appPath,
    pluginDir,
    vaultPath: resolvedVaultPath,
  };
}

function defaultPluginSourceDir() {
  return [
    process.resourcesPath && path.join(process.resourcesPath, "obsidian-plugin"),
    path.resolve(__dirname, "..", "..", "obsidian-plugin"),
  ].find(Boolean);
}

async function requirePluginFiles(pluginSourceDir) {
  for (const fileName of PLUGIN_FILES) {
    await requireFile(path.join(pluginSourceDir, fileName), `Obsidian 플러그인 파일이 없습니다: ${fileName}`);
  }
}

async function copyPluginFile(sourcePath, destinationPath) {
  if (await isSameFile(sourcePath, destinationPath)) {
    return;
  }
  await fs.copyFile(sourcePath, destinationPath);
}

async function isSameFile(sourcePath, destinationPath) {
  try {
    const [sourceRealPath, destinationRealPath] = await Promise.all([
      fs.realpath(sourcePath),
      fs.realpath(destinationPath),
    ]);
    return sourceRealPath === destinationRealPath;
  } catch (error) {
    if (error.code === "ENOENT") {
      return false;
    }
    throw error;
  }
}

async function requireDirectory(dirPath, message) {
  try {
    const stats = await fs.stat(dirPath);
    if (!stats.isDirectory()) {
      throw new Error(message);
    }
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error(message);
    }
    throw error;
  }
}

async function requireFile(filePath, message) {
  try {
    const stats = await fs.stat(filePath);
    if (!stats.isFile()) {
      throw new Error(message);
    }
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error(message);
    }
    throw error;
  }
}

async function readJsonIfExists(filePath) {
  try {
    return JSON.parse(await fs.readFile(filePath, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") {
      return {};
    }
    throw error;
  }
}

module.exports = {
  installObsidianPlugin,
};
