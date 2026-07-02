const assert = require("node:assert/strict");
const test = require("node:test");
const { compareWords, parseBboxWords } = require("../scripts/pdf-bbox-diff");

test("parses pdftotext bbox word coordinates", () => {
  const words = parseBboxWords(`
    <word xMin="108.000000" yMin="72.080000" xMax="132.000000" yMax="89.840000">EXT.</word>
    <word xMin="138.000000" yMin="72.080000" xMax="160.080000" yMax="89.840000">조창</word>
  `);

  assert.deepEqual(words, [
    { text: "EXT.", xMin: 108, yMin: 72.08, xMax: 132, yMax: 89.84 },
    { text: "조창", xMin: 138, yMin: 72.08, xMax: 160.08, yMax: 89.84 },
  ]);
});

test("compares paired word coordinate deltas", () => {
  const result = compareWords(
    [{ text: "EXT.", xMin: 108, yMin: 72.08, xMax: 132, yMax: 89.84 }],
    [{ text: "EXT.", xMin: 107.9, yMin: 72.21, xMax: 131.9, yMax: 89.97 }]
  );

  assert.equal(result.textMismatches.length, 0);
  assert.equal(result.pairs[0].dx, -0.09999999999999432);
  assert.equal(result.pairs[0].dy, 0.12999999999999545);
});
