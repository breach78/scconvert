const assert = require("node:assert/strict");
const test = require("node:test");
const {
  KoreanLayout,
  koreanWidth,
  koreanXPosition,
  createDefaultConfig,
} = require("../src/core/layout-config");
const { planKoreanLayout } = require("../src/core/korean-layout");
const { balanceTrailingSingleWordLine } = require("../src/core/wrap-utils");

test("uses Swift Korean layout constants", () => {
  assert.equal(KoreanLayout.marginTop, 99.2);
  assert.equal(KoreanLayout.marginBottom, 85.0);
  assert.equal(KoreanLayout.actionLeft, 85.0);
  assert.equal(KoreanLayout.dialogueIndent, 168.8);
  assert.equal(KoreanLayout.characterLeftAligned, 105.0);
  assert.equal(KoreanLayout.pageNumberTop, 74.0);
  assert.equal(koreanXPosition("transition"), 300.0);
  assertAlmostEqual(koreanWidth("action"), 425.2);
  assertAlmostEqual(koreanWidth("dialogue"), 396.85);

  const config = createDefaultConfig({ formatType: "korean" });
  assert.equal(config.koreanFontSize, 11.0);
  assert.equal(config.koreanCharacterAlignment, "right");
});

test("prefixes Korean scene headings with scene numbers and ignores cover elements", () => {
  const layout = planKoreanLayout(
    [
      element("coverTitle", "길동"),
      element("coverVersion", "10고"),
      element("sceneHeading", "INT. 방 - 낮"),
      element("action", "길동이 앉아 있다."),
      element("sceneHeading", "EXT. 길 - 밤"),
    ],
    { measurer: fixedMeasurer(20) }
  );

  const items = layout.pages.flatMap((page) => page.items);
  assert.equal(items.length, 3);
  assert.equal(items[0].element.type, "sceneHeading");
  assert.equal(items[0].text, "1. INT. 방 - 낮");
  assert.equal(items[2].text, "2. EXT. 길 - 밤");
});

test("keeps a Korean scene heading with the following action", () => {
  const layout = planKoreanLayout(
    [
      element("action", "filler"),
      element("sceneHeading", "INT. 방 - 낮"),
      element("action", "다음 지문"),
    ],
    { measurer: fixedMeasurer(20, { filler: 620 }) }
  );

  assert.equal(layout.pages.length, 2);
  assert.deepEqual(
    layout.pages[1].items.map((item) => item.element.type),
    ["sceneHeading", "action"]
  );
  assert.equal(layout.pages[1].items[0].top, KoreanLayout.marginTop);
});

test("combines Korean character and dialogue into one dialogue block", () => {
  const layout = planKoreanLayout(
    [
      element("character", "길동"),
      element("dialogue", "대사 하나"),
      element("parenthetical", "(작게)"),
      element("dialogue", "대사 둘"),
    ],
    {
      config: createDefaultConfig({
        formatType: "korean",
        koreanCharacterAlignment: "left",
      }),
      measurer: fixedMeasurer(20),
    }
  );

  assert.equal(layout.pages.length, 1);
  assert.equal(layout.pages[0].items.length, 1);
  assert.equal(layout.pages[0].items[0].element.type, "dialogue");
  assert.equal(layout.pages[0].items[0].itemsConsumed, 4);
  assert.equal(layout.pages[0].items[0].nameAlign, "left");
  assert.equal(layout.pages[0].items[0].nameX, KoreanLayout.characterLeftAligned);
  assert.equal(layout.pages[0].items[0].textX, KoreanLayout.dialogueIndent);
  assert.equal(layout.pages[0].items[0].dialogueText, "대사 하나 (작게) 대사 둘");
});

test("passes Korean dialogue top offset through to rendered layout items", () => {
  const layout = planKoreanLayout(
    [
      element("character", "영상 이덕형 (60대, 남)"),
      element("dialogue", "황제께서 세자께 내린 벼슬은 무엇이오?"),
    ],
    {
      config: createDefaultConfig({
        formatType: "korean",
        koreanCharacterAlignment: "left",
      }),
      measurer: {
        measureBlock() {
          return 17;
        },
        wrapLines(item) {
          if (item.isDialogueName) {
            return [{
              dialogueTopOffset: 36,
              height: 17,
              text: item.text,
            }];
          }
          return [{ text: item.text, height: 17 }];
        },
      },
    }
  );

  assert.equal(layout.pages[0].items[0].dialogueTopOffset, 36);
});

test("does not add dialogue spacing after a Korean continuation cue", () => {
  const layout = planKoreanLayout(
    [
      element("character", "남자 1 (이어서)"),
      element("dialogue", "첫 대사"),
      element("character", "여자 1"),
      element("dialogue", "다음 대사"),
    ],
    { measurer: fixedMeasurer(17) }
  );

  assert.equal(layout.pages[0].items[1].top, KoreanLayout.marginTop + 17);
});

test("adds Korean line spacing only between wrapped lines", () => {
  const layout = planKoreanLayout(
    [
      element("action", "wrapped action"),
      element("action", "single action"),
    ],
    {
      measurer: {
        measureBlock(item) {
          return item.text === "wrapped action" ? 35 : 17;
        },
        wrapLines(item) {
          if (item.text === "wrapped action") {
            return [
              { text: "line 1", height: 17 },
              { text: "line 2", height: 17 },
              { text: "line 3", height: 17 },
            ];
          }
          return [{ text: item.text, height: 17 }];
        },
      },
    }
  );

  const [wrapped, single] = layout.pages[0].items;
  assert.deepEqual(wrapped.lines.map((line) => line.height), [18, 18, 17]);
  assert.equal(wrapped.height, 35);
  assert.equal(single.top, KoreanLayout.marginTop + 35 + KoreanLayout.paragraphSpacing);
  assert.equal(single.height, 17);
});

test("balances Korean wrapped lines when only one trailing word remains", () => {
  assert.deepEqual(
    balanceTrailingSingleWordLine([
      "세 무리 모두 관군에",
      "막혔다.",
    ]),
    [
      "세 무리 모두",
      "관군에 막혔다.",
    ]
  );
  assert.deepEqual(
    balanceTrailingSingleWordLine([
      "그래 활빈당이란 걸",
      "만들어.",
    ]),
    [
      "그래 활빈당이란 걸",
      "만들어.",
    ]
  );
  assert.deepEqual(
    balanceTrailingSingleWordLine(
      [
        "젊은 농부들이 옳거니 듯 하나둘 남쪽으로",
        "뛴다.",
      ],
      { shouldBalance: () => false }
    ),
    [
      "젊은 농부들이 옳거니 듯 하나둘 남쪽으로",
      "뛴다.",
    ]
  );
});

test("splits long Korean action lines across pages", () => {
  const layout = planKoreanLayout(
    [
      element("action", "filler"),
      element("action", "long action"),
    ],
    {
      measurer: {
        measureBlock(item) {
          return item.text === "filler" ? 620 : 60;
        },
        wrapLines(item) {
          if (item.text === "filler") {
            return [{ text: "filler", height: 620 }];
          }
          return [
            { text: "line 1", height: 20, splitHeight: 20.5 },
            { text: "line 2", height: 20, splitHeight: 20.5 },
            { text: "line 3", height: 20, splitHeight: 20.5 },
          ];
        },
      },
    }
  );

  assert.equal(layout.pages.length, 2);
  assert.deepEqual(layout.pages[0].items.map((item) => item.text), ["filler", "line 1"]);
  assert.deepEqual(layout.pages[1].items.map((item) => item.text), ["line 2", "line 3"]);
  assert.equal(layout.pages[0].items[1].height, 20.5);
  assert.equal(layout.pages[1].items[1].top, KoreanLayout.marginTop + 20.5);
});

test("uses split-specific Korean action lines when an action crosses a page", () => {
  const layout = planKoreanLayout(
    [
      element("action", "filler"),
      element("action", "long action"),
    ],
    {
      measurer: {
        measureBlock(item) {
          return item.text === "filler" ? 620 : 60;
        },
        wrapLines(item) {
          if (item.text === "filler") {
            return [{ text: "filler", height: 620 }];
          }
          return [
            { text: "word line 1", height: 20, splitHeight: 20.5 },
            { text: "word line 2", height: 20, splitHeight: 20.5 },
            { text: "word line 3", height: 20, splitHeight: 20.5 },
          ];
        },
        wrapSplitLines() {
          return [
            { text: "split line 1", height: 20, splitHeight: 20.5 },
            { text: "split line 2", height: 20, splitHeight: 20.5 },
            { text: "split line 3", height: 20, splitHeight: 20.5 },
          ];
        },
      },
    }
  );

  assert.deepEqual(layout.pages[0].items.map((item) => item.text), ["filler", "split line 1"]);
  assert.deepEqual(layout.pages[1].items.map((item) => item.text), ["split line 2", "split line 3"]);
});

test("rebalances Korean action text at page breaks", () => {
  const layout = planKoreanLayout(
    [
      element("action", "filler"),
      element("action", "long action"),
    ],
    {
      measurer: {
        measureBlock(item) {
          return item.text === "filler" ? 620 : 40;
        },
        measureText(item, text) {
          return text === "prefix 한" ? item.width - 1 : item.width + 1;
        },
        wrapLines(item) {
          if (item.text === "filler") {
            return [{ text: "filler", height: 620 }];
          }
          return [
            { text: "prefix", height: 20, splitHeight: 20.5 },
            { text: "한글이다", height: 20, splitHeight: 20.5 },
          ];
        },
      },
    }
  );

  assert.deepEqual(layout.pages[0].items.map((item) => item.text), ["filler", "prefix 한"]);
  assert.deepEqual(layout.pages[1].items.map((item) => item.text), ["글이다"]);
});

function element(type, text, extras = {}) {
  return {
    type,
    text,
    changeType: "unchanged",
    ...extras,
  };
}

function fixedMeasurer(defaultHeight, overrides = {}) {
  return {
    measureBlock(item) {
      return overrides[item.text] ?? defaultHeight;
    },
    wrapLines(item) {
      return [{ text: item.text, height: overrides[item.text] ?? defaultHeight }];
    },
  };
}

function assertAlmostEqual(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 0.000001, `${actual} != ${expected}`);
}
