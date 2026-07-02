#!/usr/bin/env node
const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const { BOLD_FONT_FILE, REGULAR_FONT_FILE } = require("../src/export/font-paths");

const BOLD_FONT_BASE64_ENV = "SCONVERT_BOLD_FONT_BASE64";
const BOLD_FONT_SHA256_ENV = "SCONVERT_BOLD_FONT_SHA256";
const BOLD_FONT_URL_ENV = "SCONVERT_BOLD_FONT_URL";
const REGULAR_FONT_BASE64_ENV = "SCONVERT_REGULAR_FONT_BASE64";
const REGULAR_FONT_SHA256_ENV = "SCONVERT_REGULAR_FONT_SHA256";
const REGULAR_FONT_URL_ENV = "SCONVERT_REGULAR_FONT_URL";

async function restoreFontsFromEnv(options = {}) {
  const cwd = options.cwd ?? path.resolve(__dirname, "..");
  const env = options.env ?? process.env;
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const outputDir = path.resolve(cwd, options.outputDir ?? "build/ci-fonts");
  const paths = {
    bold: path.join(outputDir, BOLD_FONT_FILE),
    regular: path.join(outputDir, REGULAR_FONT_FILE),
  };

  await fs.mkdir(outputDir, { recursive: true });
  await fs.writeFile(
    paths.regular,
    await readFontFromEnv({
      base64Name: REGULAR_FONT_BASE64_ENV,
      env,
      fetchImpl,
      sha256Name: REGULAR_FONT_SHA256_ENV,
      urlName: REGULAR_FONT_URL_ENV,
    })
  );
  await fs.writeFile(
    paths.bold,
    await readFontFromEnv({
      base64Name: BOLD_FONT_BASE64_ENV,
      env,
      fetchImpl,
      sha256Name: BOLD_FONT_SHA256_ENV,
      urlName: BOLD_FONT_URL_ENV,
    })
  );

  return paths;
}

async function readFontFromEnv({ base64Name, env, fetchImpl, sha256Name, urlName }) {
  let content = null;

  if (env[base64Name]) {
    content = decodeBase64Env(env, base64Name);
  } else if (env[urlName]) {
    content = await downloadFont(env[urlName], urlName, fetchImpl);
  } else {
    throw new Error(`Missing ${base64Name} or ${urlName}. Provide a CI font source.`);
  }

  verifySha256(content, env[sha256Name], sha256Name);
  return content;
}

function decodeBase64Env(env, name) {
  const value = env[name];
  const compact = value.replace(/\s+/g, "");
  const decoded = Buffer.from(compact, "base64");
  if (decoded.length === 0 || decoded.toString("base64").replace(/=+$/, "") !== compact.replace(/=+$/, "")) {
    throw new Error(`Invalid base64 data in ${name}.`);
  }

  return decoded;
}

async function downloadFont(url, name, fetchImpl) {
  if (typeof fetchImpl !== "function") {
    throw new Error(`Cannot download ${name}; this Node runtime does not provide fetch.`);
  }

  const response = await fetchImpl(url);
  if (!response.ok) {
    throw new Error(`Unable to download ${name}: HTTP ${response.status}`);
  }

  return Buffer.from(await response.arrayBuffer());
}

function verifySha256(content, expected, name) {
  if (!expected) {
    return;
  }

  const actual = crypto.createHash("sha256").update(content).digest("hex");
  if (actual.toLowerCase() !== expected.toLowerCase()) {
    throw new Error(`SHA-256 mismatch for ${name}.`);
  }
}

async function main() {
  const paths = await restoreFontsFromEnv();
  process.stdout.write(`Restored CI fonts:\n${paths.regular}\n${paths.bold}\n`);
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  });
}

module.exports = {
  BOLD_FONT_BASE64_ENV,
  BOLD_FONT_SHA256_ENV,
  BOLD_FONT_URL_ENV,
  REGULAR_FONT_BASE64_ENV,
  REGULAR_FONT_SHA256_ENV,
  REGULAR_FONT_URL_ENV,
  restoreFontsFromEnv,
};
