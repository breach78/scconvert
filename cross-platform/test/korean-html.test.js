const assert = require("node:assert/strict");
const test = require("node:test");
const { renderKoreanHtml } = require("../src/export/korean-html");

test("renders Korean cover and body pages as positioned PDF HTML", () => {
  const html = renderKoreanHtml({
    coverItems: [
      { type: "coverTitle", text: "길동" },
      { type: "coverVersion", text: "10고" },
      { type: "coverAuthor", text: "작가" },
      { type: "coverProduction", text: "제작사" },
    ],
    layout: {
      pageWidth: 595.2,
      pageHeight: 841.8,
      pages: [
        {
          number: 1,
          items: [
            item("sceneHeading", "1. INT. 방 - 낮", {
              x: 85,
              top: 99.2,
              width: 425.2,
              height: 14,
              drawHeight: 16,
            }),
            dialogueItem(),
          ],
        },
        {
          number: 2,
          items: [
            item("action", "길동이 앉아 있다.", {
              kind: "line",
              x: 85,
              top: 99.2,
              width: 425.2,
              height: 14,
              drawHeight: 16,
            }),
          ],
        },
      ],
    },
  });

  assert.match(html, /@page \{ size: 595\.2pt 841\.8pt; margin: 0; \}/);
  assert.match(html, /data-page-role="cover"/);
  assert.match(html, /data-page-number="1"/);
  assert.match(html, /data-page-number="2"/);
  assert.match(html, /class="page-number korean-page-number"/);
  assert.match(html, /data-element-type="coverTitle" style="[^"]*top: 252\.54pt/);
  assert.match(html, /class="korean-legal" style="[^"]*bottom: 85pt/);
  assert.match(html, />1\. INT\. 방 - 낮</);
  assert.match(html, /class="script-item dialogue-name [^"]*"/);
  assert.match(html, /class="script-item dialogue-text [^"]*"/);
});

test("renders the Korean cover title as regular when title bold is disabled", () => {
  const html = renderKoreanHtml({
    config: {
      koreanIsTitleBold: false,
    },
    coverItems: [
      { type: "coverTitle", text: "길동" },
    ],
    layout: {
      pageWidth: 595.2,
      pageHeight: 841.8,
      pages: [],
    },
  });

  assert.match(html, /data-element-type="coverTitle" style="[^"]*font-weight: 400/);
});

test("escapes Korean screenplay text before injecting it into HTML", () => {
  const html = renderKoreanHtml({
    coverItems: [],
    layout: {
      pageWidth: 595.2,
      pageHeight: 841.8,
      pages: [
        {
          number: 1,
          items: [
            item("action", "<script>alert('&')</script>", {
              x: 85,
              top: 99.2,
              width: 425.2,
              height: 14,
              drawHeight: 16,
            }),
          ],
        },
      ],
    },
  });

  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;alert\('&amp;'\)&lt;\/script&gt;/);
});

test("uses the correct Korean topic particle in Korean legal notices", () => {
  const html = renderKoreanHtml({
    coverItems: [
      { type: "coverTitle", text: "나비" },
      { type: "coverProduction", text: "제작사" },
    ],
    layout: {
      pageWidth: 595.2,
      pageHeight: 841.8,
      pages: [],
    },
  });

  assert.match(html, /본 시나리오 &lt;나비&gt;는 제작사의 자산/);
});

test("renders Korean inline bold runs from double asterisks", () => {
  const html = renderKoreanHtml({
    coverItems: [],
    layout: {
      pageWidth: 595.2,
      pageHeight: 841.8,
      pages: [
        {
          number: 1,
          items: [
            item("action", "이렇게 강조를 하면 됩니다.", {
              x: 85,
              top: 99.2,
              width: 425.2,
              height: 14,
              drawHeight: 16,
              textRuns: [
                { text: "이렇게 ", changeType: "unchanged" },
                { text: "강조를 하면", changeType: "unchanged", isBold: true },
                { text: " 됩니다.", changeType: "unchanged" },
              ],
            }),
          ],
        },
      ],
    },
  });

  assert.match(html, /data-bold="true">강조를 하면<\/span>/);
  assert.doesNotMatch(html, /\*\*강조를 하면\*\*/);
});

function item(type, text, extras) {
  return {
    element: {
      type,
      text,
      textRuns: extras?.textRuns,
      changeType: "unchanged",
    },
    text,
    kind: "block",
    ...extras,
  };
}

function dialogueItem() {
  return {
    element: {
      type: "dialogue",
      text: "길동",
      changeType: "unchanged",
    },
    kind: "dialogueBlock",
    nameText: "길동",
    dialogueText: "대사 하나",
    nameAlign: "right",
    nameX: 85,
    nameWidth: 75.8,
    textX: 168.8,
    textWidth: 313.05,
    top: 132,
    height: 14,
    drawHeight: 16,
  };
}
