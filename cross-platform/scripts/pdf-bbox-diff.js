#!/usr/bin/env node
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

function main(argv) {
  const [referencePdf, candidatePdf, pageArg = "2"] = argv;
  if (!referencePdf || !candidatePdf) {
    console.error("Usage: pdf-bbox-diff.js <reference.pdf> <candidate.pdf> [page]");
    return 2;
  }

  const page = Number(pageArg);
  const referenceWords = extractWords(referencePdf, page);
  const candidateWords = extractWords(candidatePdf, page);
  const result = compareWords(referenceWords, candidateWords);

  printSummary(result, page);
  return result.textMismatches.length > 0 ? 1 : 0;
}

function extractWords(pdfPath, page) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "scconvert-bbox-"));
  const outputPath = path.join(tmpDir, "bbox.html");
  const executable = process.env.PDFTOTEXT || "pdftotext";
  const result = spawnSync(executable, [
    "-bbox",
    "-f",
    String(page),
    "-l",
    String(page),
    pdfPath,
    outputPath,
  ], { encoding: "utf8" });

  if (result.status !== 0) {
    throw new Error(result.stderr || `pdftotext failed for ${pdfPath}`);
  }

  const html = fs.readFileSync(outputPath, "utf8");
  fs.rmSync(tmpDir, { recursive: true, force: true });
  return parseBboxWords(html);
}

function parseBboxWords(html) {
  const words = [];
  const wordPattern = /<word\b([^>]*)>([\s\S]*?)<\/word>/g;
  let match;

  while ((match = wordPattern.exec(html)) !== null) {
    const attrs = parseAttributes(match[1]);
    words.push({
      text: decodeEntities(match[2]),
      xMin: Number(attrs.xMin),
      yMin: Number(attrs.yMin),
      xMax: Number(attrs.xMax),
      yMax: Number(attrs.yMax),
    });
  }

  return words;
}

function parseAttributes(source) {
  const attrs = {};
  const pattern = /([A-Za-z]+)="([^"]*)"/g;
  let match;

  while ((match = pattern.exec(source)) !== null) {
    attrs[match[1]] = match[2];
  }

  return attrs;
}

function compareWords(referenceWords, candidateWords) {
  const count = Math.min(referenceWords.length, candidateWords.length);
  const pairs = [];
  const textMismatches = [];

  for (let index = 0; index < count; index += 1) {
    const reference = referenceWords[index];
    const candidate = candidateWords[index];
    const pair = {
      index,
      text: reference.text,
      reference,
      candidate,
      dx: candidate.xMin - reference.xMin,
      dy: candidate.yMin - reference.yMin,
      dWidth: (candidate.xMax - candidate.xMin) - (reference.xMax - reference.xMin),
      dHeight: (candidate.yMax - candidate.yMin) - (reference.yMax - reference.yMin),
    };
    pairs.push(pair);

    if (reference.text !== candidate.text) {
      textMismatches.push({
        index,
        reference: reference.text,
        candidate: candidate.text,
      });
    }
  }

  return {
    candidateCount: candidateWords.length,
    count,
    pairs,
    referenceCount: referenceWords.length,
    textMismatches,
  };
}

function printSummary(result, page) {
  const matchingTextPairs = result.pairs.filter((pair) => pair.reference.text === pair.candidate.text);
  console.log(`page=${page}`);
  console.log(`reference_words=${result.referenceCount}`);
  console.log(`candidate_words=${result.candidateCount}`);
  console.log(`paired_words=${result.count}`);
  console.log(`text_mismatches=${result.textMismatches.length}`);
  printStats("dx", matchingTextPairs.map((pair) => pair.dx));
  printStats("dy", matchingTextPairs.map((pair) => pair.dy));
  printStats("dWidth", matchingTextPairs.map((pair) => pair.dWidth));
  printStats("dHeight", matchingTextPairs.map((pair) => pair.dHeight));

  const largest = [...matchingTextPairs]
    .sort((left, right) => Math.abs(right.dy) - Math.abs(left.dy))
    .slice(0, 10);

  console.log("largest_abs_dy:");
  for (const pair of largest) {
    console.log([
      `  #${pair.index}`,
      JSON.stringify(pair.text),
      `ref=(${fixed(pair.reference.xMin)},${fixed(pair.reference.yMin)})`,
      `cand=(${fixed(pair.candidate.xMin)},${fixed(pair.candidate.yMin)})`,
      `dx=${fixed(pair.dx)}`,
      `dy=${fixed(pair.dy)}`,
    ].join(" "));
  }

  if (result.textMismatches.length > 0) {
    console.log("first_text_mismatches:");
    for (const mismatch of result.textMismatches.slice(0, 10)) {
      console.log(`  #${mismatch.index} ${JSON.stringify(mismatch.reference)} != ${JSON.stringify(mismatch.candidate)}`);
    }
  }
}

function printStats(name, values) {
  if (values.length === 0) {
    console.log(`${name}=no-data`);
    return;
  }

  const sorted = [...values].sort((left, right) => left - right);
  const sum = values.reduce((total, value) => total + value, 0);
  console.log([
    `${name}_min=${fixed(sorted[0])}`,
    `${name}_avg=${fixed(sum / values.length)}`,
    `${name}_median=${fixed(sorted[Math.floor(sorted.length / 2)])}`,
    `${name}_max=${fixed(sorted[sorted.length - 1])}`,
  ].join(" "));
}

function decodeEntities(value) {
  return value
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", "\"")
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");
}

function fixed(value) {
  return Number(value).toFixed(4);
}

if (require.main === module) {
  process.exitCode = main(process.argv.slice(2));
}

module.exports = {
  compareWords,
  parseBboxWords,
};
