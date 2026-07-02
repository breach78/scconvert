const assert = require("node:assert/strict");
const test = require("node:test");
const {
  drawPointForItem,
  drawingInstructionsForPage,
  effectiveAlign,
  parseRenderedCenteredHtml,
  pdfTextForItem,
  swiftNameExpansionEffect,
  wrapTextLines,
} = require("../src/export/pdfkit-centered-pdf");

test("parses rendered centered HTML into positioned PDF items", () => {
  const pages = parseRenderedCenteredHtml(`
    <section class="page body-page" data-page-number="1">
      <div class="script-item element-sceneHeading" data-element-type="sceneHeading" style="left: 108pt; top: 72pt; width: 433.2pt; height: 17pt; font-size: 12pt; font-weight: 700; text-align: left">INT. 방 - 낮</div>
      <div class="scene-number left" style="left: 14.825pt; top: 73.935pt; width: 50pt; height: 15pt; font-size: 12pt; font-weight: 700">1</div>
    </section>
  `);

  assert.equal(pages.length, 1);
  assert.equal(pages[0].number, 1);
  assert.equal(pages[0].items[0].text, "INT. 방 - 낮");
  assert.equal(pages[0].items[0].x, 108);
  assert.equal(pages[0].items[0].top, 72);
  assert.equal(pages[0].items[0].fontWeight, "700");
  assert.equal(pages[0].items[1].className, "scene-number left");
  assert.equal(pages[0].items[1].fontWeight, "700");
});

test("right-aligns scene numbers using measured text width", () => {
  const item = {
    align: null,
    className: "scene-number left",
    height: 15,
    text: "1",
    top: 73.935,
    width: 50,
    x: 14.825,
  };

  assert.equal(effectiveAlign(item), "right");
  assert.deepEqual(
    drawPointForItem(item, { align: "right", textWidth: 6, textHeight: 15 }),
    { x: 58.825, y: 72.08 }
  );
});

test("parses change runs from rendered HTML spans", () => {
  const pages = parseRenderedCenteredHtml(`
    <section class="page body-page" data-page-number="1">
      <div class="script-item element-dialogue change-added" data-change-type="added" data-element-type="dialogue" style="left: 180pt; top: 72pt; width: 252.2pt; height: 17pt; font-size: 12pt; font-weight: 400; text-align: left">난 <span class="change-run change-added" data-change-type="added">지금은</span> 안 간다.</div>
    </section>
  `);

  assert.equal(pages[0].items[0].text, "난 지금은 안 간다.");
  assert.equal(pages[0].items[0].changeType, "added");
  assert.deepEqual(pages[0].items[0].textRuns, [
    { text: "난 ", changeType: "unchanged" },
    { text: "지금은", changeType: "added" },
    { text: " 안 간다.", changeType: "unchanged" },
  ]);
});

test("parses inline bold runs from rendered HTML spans", () => {
  const pages = parseRenderedCenteredHtml(`
    <section class="page body-page" data-page-number="1">
      <div class="script-item element-action" data-element-type="action" style="left: 108pt; top: 72pt; width: 433.2pt; height: 17pt; font-size: 12pt; font-weight: 400; text-align: left">이렇게 <span class="text-bold" data-bold="true">강조를 하면</span> 됩니다.</div>
    </section>
  `);

  assert.equal(pages[0].items[0].text, "이렇게 강조를 하면 됩니다.");
  assert.deepEqual(pages[0].items[0].textRuns, [
    { text: "이렇게 ", changeType: "unchanged" },
    { text: "강조를 하면", changeType: "unchanged", isBold: true },
    { text: " 됩니다.", changeType: "unchanged" },
  ]);
});

test("centers cover items using measured text width", () => {
  const item = {
    align: null,
    className: "cover-item",
    height: 18,
    text: "길동",
    top: 294.63,
    width: 487.2,
    x: 54,
  };

  assert.equal(effectiveAlign(item), "center");
  assert.deepEqual(
    drawPointForItem(item, { align: "center", textWidth: 24, textHeight: 18 }),
    { x: 285.6, y: 294.71 }
  );
});

test("uses the Korean text top offset for Korean cover items", () => {
  const item = {
    align: null,
    className: "korean-cover-item",
    height: 17,
    text: "길동",
    top: 252.54,
    width: 495.2,
    x: 50,
  };

  assert.deepEqual(
    drawPointForItem(item, { align: "center", textWidth: 24, textHeight: 17 }),
    { x: 285.6, y: 252.78 }
  );
});

test("maps Korean PDF CJK compatibility text without changing centered output", () => {
  assert.equal(
    pdfTextForItem({
      className: "script-item korean-element element-centered",
      text: "天下之所可畏者 唯民而已 / 學生 大逆罪人 徐良甲 / 後金",
    }),
    "天下之所可畏者 唯⺠⽽已 / 學⽣ ⼤逆罪⼈ 徐良甲 / 後⾦"
  );
  assert.equal(
    pdfTextForItem({
      className: "script-item element-centered",
      text: "天下之所可畏者 唯民而已",
    }),
    "天下之所可畏者 唯民而已"
  );
});

test("uses the Swift compression effect for Korean character description names", () => {
  assert.equal(
    swiftNameExpansionEffect("left", 114.84, 55.8, "영상 이덕형 (60대, 남)"),
    0.781872
  );
  assert.equal(
    swiftNameExpansionEffect("right", 114.84, 75.8, "영상 이덕형 (60대, 남)"),
    0.84775
  );
  assert.ok(
    Math.abs(swiftNameExpansionEffect("left", 64.24, 55.8, "파발 2 (O.S)") - 0.937098) < 0.0000001
  );
  assert.ok(
    Math.abs(swiftNameExpansionEffect("left", 67.1, 55.8, "창감 (책임자)") - 0.920316) < 0.0000001
  );
  assert.ok(
    Math.abs(swiftNameExpansionEffect("right", 92.84, 75.8, "허균 (길이 목소리)") - 0.913596) < 0.0000001
  );
  assert.ok(
    Math.abs(swiftNameExpansionEffect("left", 78.98, 55.8, "짚신 상인 (V.O)") - 0.8666078) < 0.0000001
  );
  assert.ok(
    Math.abs(swiftNameExpansionEffect("left", 56.98, 55.8, "짚신 상인 1") - 0.989734) < 0.0000001
  );
  assert.ok(
    Math.abs(swiftNameExpansionEffect("right", 78.98, 75.8, "짚신 상인 (V.O)") - 0.980125) < 0.0000001
  );
});

test("moves overlapping dialogue text behind the visible Swift-compatible line", () => {
  const previous = {
    className: "script-item dialogue-text",
    text: "previous",
    top: 100,
    x: 168.8,
  };
  const name = {
    className: "script-item dialogue-name",
    text: "name",
    top: 100,
    x: 85,
  };
  const current = {
    className: "script-item dialogue-text",
    text: "current",
    top: 100,
    x: 168.8,
  };

  assert.deepEqual(
    drawingInstructionsForPage([previous, name, current]).map((instruction) => [
      instruction.item.text,
      instruction.invisibleText,
    ]),
    [
      ["name", false],
      ["current", false],
      ["previous", true],
    ]
  );
});

test("places page numbers at the Quartz text top", () => {
  const item = {
    align: null,
    className: "page-number",
    height: 15,
    text: "2.",
    top: 64.35,
    width: 30,
    x: 511.2,
  };

  const point = drawPointForItem(item, { textWidth: 12, textHeight: 15 });
  assert.equal(point.x, 511.2);
  assert.ok(Math.abs(point.y - 46.43) < 0.000001, `${point.y} != 46.43`);
});

test("wraps disclaimer text with measured word widths", () => {
  const widths = new Map([
    ["A", 40],
    ["A B", 90],
    ["A B C", 140],
    ["C", 40],
  ]);
  const document = {
    widthOfString(value) {
      return widths.get(value) ?? 40;
    },
  };

  assert.deepEqual(wrapTextLines(document, "A B C", 100), ["A B", "C"]);
});
