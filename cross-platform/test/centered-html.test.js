const assert = require("node:assert/strict");
const test = require("node:test");
const { renderCenteredHtml } = require("../src/export/centered-html");

test("renders fixed A4 pages with cover and body content", () => {
  const html = renderCenteredHtml({
    coverItems: [
      { type: "title", text: "길동" },
      { type: "revision", text: "10고" },
      { type: "author", text: "박이웅" },
    ],
    layout: {
      pageWidth: 595.2,
      pageHeight: 841.8,
      pages: [
        {
          number: 1,
          items: [
            item("sceneHeading", "INT. 방 - 낮", {
              kind: "block",
              sceneNumber: 1,
              x: 108,
              top: 72,
              width: 433.2,
              height: 15,
              drawHeight: 17,
            }),
          ],
        },
        {
          number: 2,
          items: [
            item("action", "길동이 앉아 있다.", {
              kind: "line",
              x: 108,
              top: 72,
              width: 433.2,
              height: 15,
              drawHeight: 17,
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
  assert.match(html, /class="page-number"/);
  assert.match(html, /class="scene-number left"/);
  assert.match(html, /class="scene-number left" style="[^"]*top: 73\.935pt/);
  assert.match(html, /class="scene-number left" style="[^"]*SansMonoCJKFinalDraft-Bold/);
  assert.match(html, /class="scene-number left" style="[^"]*font-weight: 700/);
  assert.match(html, /data-element-type="title" style="[^"]*SansMonoCJKFinalDraft-Bold/);
  assert.match(html, /data-element-type="title" style="[^"]*font-weight: 700/);
  assert.match(html, /data-element-type="revision" style="[^"]*top: 327\.63pt/);
  assert.match(html, /data-element-type="revision" style="[^"]*font-weight: 400/);
  assert.match(html, /class="cover-disclaimer" style="[^"]*bottom: 71\.49pt/);
  assert.match(html, /class="cover-disclaimer" style="[^"]*line-height: 10pt/);
  assert.match(html, /본 시나리오 '길동'은 작가\/제작사의 자산/);
  assert.match(html, />길동</);
  assert.match(html, />INT\. 방 - 낮</);
});

test("uses the scene heading bold option for scene numbers", () => {
  const html = renderCenteredHtml({
    config: {
      centeredIsSceneHeadingBold: false,
    },
    coverItems: [],
    layout: {
      pageWidth: 595.2,
      pageHeight: 841.8,
      pages: [
        {
          number: 1,
          items: [
            item("sceneHeading", "INT. 방 - 낮", {
              kind: "block",
              sceneNumber: 1,
              x: 108,
              top: 72,
              width: 433.2,
              height: 15,
              drawHeight: 17,
            }),
          ],
        },
      ],
    },
  });

  assert.match(html, /class="scene-number left" style="[^"]*SansMonoCJKFinalDraft&quot;/);
  assert.match(html, /class="scene-number left" style="[^"]*font-weight: 400/);
});

test("renders the centered cover title as regular when title bold is disabled", () => {
  const html = renderCenteredHtml({
    config: {
      centeredIsTitleBold: false,
    },
    coverItems: [
      { type: "title", text: "길동" },
    ],
    layout: {
      pageWidth: 595.2,
      pageHeight: 841.8,
      pages: [],
    },
  });

  assert.match(html, /data-element-type="title" style="[^"]*SansMonoCJKFinalDraft&quot;/);
  assert.match(html, /data-element-type="title" style="[^"]*font-weight: 400/);
});

test("uses the correct Korean topic particle in centered disclaimers", () => {
  const html = renderCenteredHtml({
    coverItems: [
      { type: "title", text: "나비" },
      { type: "company", text: "제작사" },
    ],
    layout: {
      pageWidth: 595.2,
      pageHeight: 841.8,
      pages: [],
    },
  });

  assert.match(html, /본 시나리오 '나비'는 제작사의 자산/);
});

test("renders centered inline bold runs from double asterisks", () => {
  const html = renderCenteredHtml({
    coverItems: [],
    layout: {
      pageWidth: 595.2,
      pageHeight: 841.8,
      pages: [
        {
          number: 1,
          items: [
            item("action", "이렇게 강조를 하면 됩니다.", {
              kind: "block",
              x: 108,
              top: 72,
              width: 433.2,
              height: 15,
              drawHeight: 17,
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

test("escapes screenplay text before injecting it into HTML", () => {
  const html = renderCenteredHtml({
    coverItems: [],
    layout: {
      pageWidth: 595.2,
      pageHeight: 841.8,
      pages: [
        {
          number: 1,
          items: [
            item("action", "<script>alert('&')</script>", {
              kind: "line",
              x: 108,
              top: 72,
              width: 433.2,
              height: 15,
              drawHeight: 17,
            }),
          ],
        },
      ],
    },
  });

  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;alert\('&amp;'\)&lt;\/script&gt;/);
});

test("pins explicit font files when sources are provided", () => {
  const html = renderCenteredHtml({
    coverItems: [],
    fontSources: {
      regular: "file:///Fonts/Sans%20Mono%20CJK%20Final%20Draft.otf",
      bold: "file:///Fonts/Sans%20Mono%20CJK%20Final%20Draft%20Bold.otf",
    },
    layout: {
      pageWidth: 595.2,
      pageHeight: 841.8,
      pages: [
        {
          number: 1,
          items: [
            item("character", "길", {
              kind: "block",
              x: 252,
              top: 72,
              width: 270.2,
              height: 15,
              drawHeight: 17,
            }),
          ],
        },
      ],
    },
  });

  assert.match(html, /@font-face/);
  assert.match(html, /Sans%20Mono%20CJK%20Final%20Draft\.otf/);
  assert.match(html, /Sans%20Mono%20CJK%20Final%20Draft%20Bold\.otf/);
});

function item(type, text, extras) {
  return {
    element: {
      type,
      text,
      textRuns: extras?.textRuns,
      changeType: "unchanged",
    },
    ...extras,
  };
}
