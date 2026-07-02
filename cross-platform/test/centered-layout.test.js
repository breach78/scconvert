const assert = require("node:assert/strict");
const test = require("node:test");
const {
  PAGE,
  CenteredLayout,
  centeredParagraphSpacing,
  centeredWidth,
  centeredXPosition,
  createDefaultConfig,
} = require("../src/core/layout-config");
const { planCenteredLayout } = require("../src/core/centered-layout");

test("uses Swift centered layout constants", () => {
  const config = createDefaultConfig();

  assert.equal(PAGE.width, 595.2);
  assert.equal(PAGE.height, 841.8);
  assert.equal(CenteredLayout.marginTop, 72.0);
  assert.equal(CenteredLayout.marginBottom, 72.0);
  assert.equal(centeredXPosition("action"), 108.0);
  assert.equal(centeredXPosition("dialogue"), 180.0);
  assertAlmostEqual(centeredWidth("action"), 433.2);
  assertAlmostEqual(centeredWidth("dialogue"), 252.2);
  assert.equal(centeredParagraphSpacing(config), 18.5);
  assert.equal(centeredParagraphSpacing(createDefaultConfig({ centeredFontSize: 11 })), 18.5 * Math.pow(11 / 12, 6));
});

test("numbers scene headings and ignores cover elements in body layout", () => {
  const layout = planCenteredLayout(
    [
      element("title", "길동"),
      element("revision", "10고"),
      element("sceneHeading", "INT. 방 - 낮"),
      element("action", "길동이 앉아 있다."),
      element("sceneHeading", "EXT. 길 - 밤"),
    ],
    { measurer: fixedMeasurer(20) }
  );

  const items = layout.pages.flatMap((page) => page.items);
  assert.equal(items.length, 3);
  assert.equal(items[0].sceneNumber, 1);
  assert.equal(items[0].element.text, "INT. 방 - 낮");
  assert.equal(items[2].sceneNumber, 2);
  assert.equal(items[2].element.text, "EXT. 길 - 밤");
});

test("keeps a scene heading with the following action when it would orphan at the page bottom", () => {
  const elements = [
    element("action", "filler"),
    element("sceneHeading", "INT. 방 - 낮"),
    element("action", "다음 지문"),
  ];
  const measurer = fixedMeasurer(20, { filler: 660 });
  const layout = planCenteredLayout(elements, { measurer });

  assert.equal(layout.pages.length, 2);
  assert.deepEqual(
    layout.pages[1].items.map((item) => item.element.type),
    ["sceneHeading", "action"]
  );
  assert.equal(layout.pages[1].items[0].top, CenteredLayout.marginTop);
  assert.equal(layout.pages[1].items[0].sceneNumber, 1);
});

test("moves a character/dialogue block together when it fits only on the next page", () => {
  const elements = [
    element("action", "filler"),
    element("character", "길"),
    element("dialogue", "대사 하나"),
    element("parenthetical", "(작게)"),
    element("dialogue", "대사 둘"),
  ];
  const measurer = fixedMeasurer(20, { filler: 670 });
  const layout = planCenteredLayout(elements, { measurer });

  assert.equal(layout.pages.length, 2);
  assert.deepEqual(
    layout.pages[1].items.map((item) => item.element.type),
    ["character", "dialogue", "parenthetical", "dialogue"]
  );
});

test("splits long action lines across pages line by line", () => {
  const elements = [
    element("action", "filler"),
    element("action", "long action"),
  ];
  const measurer = {
    measureBlock(item) {
      return item.text === "filler" ? 640 : 60;
    },
    wrapLines(item) {
      if (item.text === "filler") {
        return [{ text: "filler", height: 640 }];
      }
      return [
        { text: "line 1", height: 20 },
        { text: "line 2", height: 20 },
        { text: "line 3", height: 20 },
      ];
    },
  };
  const layout = planCenteredLayout(elements, { measurer });

  assert.equal(layout.pages.length, 2);
  assert.deepEqual(layout.pages[0].items.map((item) => item.text), ["filler", "line 1"]);
  assert.deepEqual(layout.pages[1].items.map((item) => item.text), ["line 2", "line 3"]);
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
