const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");

const execFileAsync = promisify(execFile);

async function tryExportWithNativeHelper(command, options = {}) {
  const platform = options.platform ?? process.platform;
  if (platform !== "darwin") {
    return null;
  }

  const cwd = options.cwd ?? process.cwd();
  const helperPath = await findNativeHelper({
    cwd,
    env: options.env ?? process.env,
    resourcesPath: options.resourcesPath ?? process.resourcesPath,
    settings: options.settings ?? {},
  });

  if (!helperPath) {
    return null;
  }

  const inputPath = path.resolve(cwd, command.inputPath);
  const outputPath = path.resolve(cwd, command.outputPath);
  const settingsPath = command.settingsPath
    ? path.resolve(cwd, command.settingsPath)
    : null;
  const args = buildNativeHelperArgs({
    format: command.format,
    inputPath,
    outputPath,
    settingsPath,
  });

  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await execFileAsync(helperPath, args);

  return {
    backend: "native-helper",
    helperPath,
    outputPath,
  };
}

async function findNativeHelper({ cwd, env = {}, resourcesPath, settings = {} }) {
  if (env.SCONVERT_DISABLE_NATIVE_HELPER === "1") {
    return null;
  }

  const candidates = [
    settings.nativeHelperPath,
    env.SCONVERT_NATIVE_HELPER,
    resourcesPath && path.join(resourcesPath, "bin", "scconvert-helper"),
    path.resolve(cwd, "build", "bin", "scconvert-helper"),
    path.resolve(cwd, "..", "obsidian-plugin", "bin", "scconvert-helper"),
    path.resolve(cwd, "..", "convert scene", "ObsidianPlugin", "scconvert-helper"),
    path.join(os.homedir(), ".scconvert", "bin", "scconvert-helper"),
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (await isExecutable(candidate)) {
      return candidate;
    }
  }

  return null;
}

function buildNativeHelperArgs({ format, inputPath, outputPath, settingsPath }) {
  const args = [
    "--input",
    inputPath,
    "--output",
    outputPath,
    "--format",
    format,
  ];

  if (settingsPath) {
    args.push("--settings", settingsPath);
  }

  return args;
}

async function isExecutable(filePath) {
  try {
    await fs.access(filePath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  buildNativeHelperArgs,
  findNativeHelper,
  tryExportWithNativeHelper,
};
