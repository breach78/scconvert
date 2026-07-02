const assert = require("node:assert/strict");
const test = require("node:test");
const { normalizeChromiumA4MediaBox } = require("../src/export/pdf-mediabox");

test("normalizes Chromium A4 media boxes to the Swift page box without changing buffer length", () => {
  const original = Buffer.from(
    "1 0 obj\n<< /MediaBox [0 0 594.95996 841.91998] >>\nendobj\n"
  );

  const normalized = normalizeChromiumA4MediaBox(original);

  assert.equal(normalized.length, original.length);
  assert.match(normalized.toString("utf8"), /\/MediaBox \[0 0 595\.20000 841\.80000\]/);
});

test("leaves PDFs without Chromium A4 media boxes unchanged", () => {
  const original = Buffer.from("<< /MediaBox [0 0 595.2 841.8] >>");
  const normalized = normalizeChromiumA4MediaBox(original);

  assert.equal(normalized, original);
});
