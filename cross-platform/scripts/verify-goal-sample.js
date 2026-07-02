#!/usr/bin/env node
const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const { parseMarkdown } = require("../src/core/parser");

const DEFAULT_FIXTURE = "fixtures/gildong-10.1.5-final.md";
const FORMATS = ["centered", "korean"];

async function verifyGoalSample(options = {}) {
  const cwd = options.cwd ?? path.resolve(__dirname, "..");
  const fixture = resolvePath(cwd, options.fixture ?? DEFAULT_FIXTURE);
  const sample = resolvePath(cwd, requiredOption(options.sample, "Missing sample path"));
  const [fixtureSource, sampleSource] = await Promise.all([
    fs.readFile(fixture, "utf8"),
    fs.readFile(sample, "utf8"),
  ]);

  const formats = FORMATS.map((format) => compareFormat(format, fixtureSource, sampleSource));
  return {
    fixture,
    sample,
    rawMatches: fixtureSource === sampleSource,
    fixtureSha256: sha256(fixtureSource),
    sampleSha256: sha256(sampleSource),
    formats,
  };
}

function compareFormat(format, fixtureSource, sampleSource) {
  const fixtureElements = parseMarkdown(fixtureSource, { format });
  const sampleElements = parseMarkdown(sampleSource, { format });
  const firstDifference = findFirstDifference(fixtureElements, sampleElements);

  if (firstDifference) {
    throw new Error(`Goal sample parsed output differs for ${format}: ${firstDifference}`);
  }

  return {
    name: format,
    elementCount: fixtureElements.length,
  };
}

function findFirstDifference(left, right) {
  if (left.length !== right.length) {
    return `element count ${left.length} !== ${right.length}`;
  }

  for (let index = 0; index < left.length; index += 1) {
    const leftJson = JSON.stringify(left[index]);
    const rightJson = JSON.stringify(right[index]);
    if (leftJson !== rightJson) {
      return `element ${index} ${leftJson} !== ${rightJson}`;
    }
  }

  return null;
}

function parseArgs(argv) {
  return {
    fixture: readOption(argv, "--fixture", null),
    sample: readOption(argv, "--sample", argv[2] && !argv[2].startsWith("--") ? argv[2] : null),
  };
}

function readOption(argv, name, fallback) {
  const index = argv.indexOf(name);
  if (index === -1) {
    return fallback;
  }
  return argv[index + 1] ?? fallback;
}

function requiredOption(value, message) {
  if (!value) {
    throw new Error(`${message}. Usage: npm run verify:goal-sample -- --sample /path/to/pasted-text-1.txt`);
  }
  return value;
}

function resolvePath(cwd, target) {
  return path.isAbsolute(target) ? target : path.resolve(cwd, target);
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

async function main() {
  const result = await verifyGoalSample(parseArgs(process.argv));
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  if (!result.rawMatches) {
    process.stdout.write("PASS parsed output matches; raw source differs only in parser-ignored text.\n");
    return;
  }
  process.stdout.write("PASS raw source and parsed output match.\n");
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`${error.stack || error.message}\n`);
    process.exit(1);
  });
}

module.exports = {
  verifyGoalSample,
  findFirstDifference,
};
