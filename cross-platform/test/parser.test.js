const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { ElementType, parseMarkdown, stripFrontmatter } = require("../src/core/parser");

const fixturePath = path.join(__dirname, "..", "fixtures", "gildong-10.1.5-final.md");
const fixture = fs.readFileSync(fixturePath, "utf8");

test("parses the long sample with Swift-compatible element counts", () => {
  const elements = parseMarkdown(fixture, { format: "centered" });
  const counts = countByType(elements);

  assert.equal(elements.length, 261);
  assert.deepEqual(counts, {
    action: 63,
    author: 1,
    centered: 2,
    character: 79,
    company: 1,
    contact: 1,
    date: 1,
    dialogue: 82,
    parenthetical: 16,
    revision: 1,
    sceneHeading: 11,
    title: 1,
    transition: 2,
  });
});

test("excludes note blocks and synopsis headings after the note block", () => {
  const elements = parseMarkdown(fixture, { format: "centered" });
  const texts = elements.map((element) => element.text);

  assert.ok(!texts.some((text) => text.includes("[[길동 10고 노트]]")));
  assert.ok(!texts.some((text) => text.includes("완전히 스트레이트로")));
  assert.equal(elements[0].type, ElementType.TITLE);
  assert.equal(elements[0].text, "길동");
  assert.equal(elements[6].type, ElementType.SCENE_HEADING);
  assert.equal(elements[6].text, "EXT. 조창 옆 넓은 길 - 낮");
});

test("recognizes centered text, transitions, characters, parentheticals, and dialogue", () => {
  const elements = parseMarkdown(
    [
      "# 제목",
      "",
      ">**가운데**<",
      "CUT TO:",
      "@길",
      "(작게)",
      "간다.",
    ].join("\n"),
    { format: "centered" }
  );

  assert.deepEqual(elements, [
    { type: ElementType.TITLE, text: "제목" },
    { type: ElementType.CENTERED, text: "가운데" },
    { type: ElementType.TRANSITION, text: "CUT TO:" },
    { type: ElementType.CHARACTER, text: "길" },
    { type: ElementType.PARENTHETICAL, text: "(작게)" },
    { type: ElementType.DIALOGUE, text: "간다." },
  ]);
});

test("parses double-asterisk text as inline bold runs", () => {
  const elements = parseMarkdown(
    [
      "이렇게 **강조를 하면** 됩니다.",
      "@길",
      "대사도 **강조**합니다.",
    ].join("\n"),
    { format: "centered" }
  );

  assert.deepEqual(elements, [
    {
      type: ElementType.ACTION,
      text: "이렇게 강조를 하면 됩니다.",
      textRuns: [
        { text: "이렇게 ", changeType: "unchanged" },
        { text: "강조를 하면", changeType: "unchanged", isBold: true },
        { text: " 됩니다.", changeType: "unchanged" },
      ],
    },
    { type: ElementType.CHARACTER, text: "길" },
    {
      type: ElementType.DIALOGUE,
      text: "대사도 강조합니다.",
      textRuns: [
        { text: "대사도 ", changeType: "unchanged" },
        { text: "강조", changeType: "unchanged", isBold: true },
        { text: "합니다.", changeType: "unchanged" },
      ],
    },
  ]);
});

test("strips Obsidian frontmatter before parsing", () => {
  const stripped = stripFrontmatter(
    ["---", "cssclasses:", "  - fountain", "---", "# 제목", "INT. 방 - 낮"].join("\n")
  );
  const elements = parseMarkdown(stripped, { format: "centered", stripFrontmatter: false });

  assert.deepEqual(elements, [
    { type: ElementType.TITLE, text: "제목" },
    { type: ElementType.SCENE_HEADING, text: "INT. 방 - 낮" },
  ]);
});

test("drops non-printing control characters before rendering", () => {
  const elements = parseMarkdown("허균이 우습게 희롱\b한다.", { format: "centered" });

  assert.deepEqual(elements, [
    { type: ElementType.ACTION, text: "허균이 우습게 희롱한다." },
  ]);
});

function countByType(elements) {
  const counts = {};
  for (const element of elements) {
    counts[element.type] = (counts[element.type] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(counts).sort(([left], [right]) => left.localeCompare(right)));
}
