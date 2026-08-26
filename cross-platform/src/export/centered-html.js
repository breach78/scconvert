const { CenteredLayout, PAGE, createDefaultConfig } = require("../core/layout-config");
const { topicParticleFor } = require("../core/korean-particle");

const REGULAR_FONT = "SansMonoCJKFinalDraft";
const BOLD_FONT = "SansMonoCJKFinalDraft-Bold";
const SCENE_NUMBER_TOP_OFFSET = 1.935;
const DISCLAIMER_BOTTOM = 71.49;

function renderCenteredHtml({ coverItems = [], layout, config = {}, fontSources = {} }) {
  const resolvedConfig = createDefaultConfig(config);
  const pages = [];

  if (coverItems.length > 0) {
    pages.push(renderCoverPage(coverItems, resolvedConfig));
  }

  layout.pages.forEach((page, index) => {
    pages.push(renderBodyPage(page, resolvedConfig, index === layout.pages.length - 1));
  });

  return [
    "<!doctype html>",
    "<html>",
    "<head>",
    '<meta charset="utf-8">',
    "<style>",
    baseCss(layout.pageWidth ?? PAGE.width, layout.pageHeight ?? PAGE.height, fontSources),
    "</style>",
    "</head>",
    "<body>",
    pages.join("\n"),
    "</body>",
    "</html>",
  ].join("\n");
}

function renderCoverPage(items, config) {
  let topCursor = PAGE.height * 0.35;
  let bottomCursor = PAGE.height * 0.65;
  const body = [];
  const titleText = items.find((item) => item.type === "title")?.text || "제목미정";
  const companyText = items.find((item) => item.type === "company")?.text || "작가/제작사";

  for (const item of items) {
    const isTopGroup = item.type === "title" || item.type === "revision" || item.type === "date";
    const font = fontForCoverItem(item, config);
    const height = config.centeredFontSize * 1.5;
    const top = isTopGroup ? topCursor : bottomCursor;

    if (isTopGroup) {
      topCursor += height + 15.0;
    } else {
      bottomCursor += height + 10.0;
    }

    body.push(
      tag("div", {
        class: "cover-item",
        "data-element-type": item.type,
        style: style({
          left: "54pt",
          top: `${roundPt(top)}pt`,
          width: `${roundPt(PAGE.width - 108.0)}pt`,
          height: `${roundPt(height)}pt`,
          "font-family": font.family,
          "font-size": `${roundPt(config.centeredFontSize)}pt`,
          "font-weight": font.weight,
        }),
      }, escapeHtml(item.text))
    );
  }

  body.push(renderDisclaimer(titleText, companyText));

  return tag("section", {
    class: "page cover-page",
    "data-page-role": "cover",
  }, body.join("\n"));
}

function fontForCoverItem(item, config) {
  const isBold = item.type === "title" && config.centeredIsTitleBold;

  return {
    family: isBold
      ? `"${BOLD_FONT}", "${REGULAR_FONT}", "Courier New", monospace`
      : `"${REGULAR_FONT}", "Courier New", monospace`,
    weight: isBold ? "700" : "400",
  };
}

function renderDisclaimer(titleText, companyText) {
  const titleParticle = topicParticleFor(titleText);
  const disclaimerText = [
    `본 시나리오 '${titleText}'${titleParticle} ${companyText}의 자산이며, 복제, 재생산, 배포 및 공개는 그 전부 또는 일부를 불문하고 엄격히 금지됩니다.`,
    `This screenplay, titled ${titleText}, is the exclusive property of ${companyText}.`,
    "Any unauthorized duplication, reproduction, distribution, or disclosure of this material, in whole or in part, is strictly prohibited.",
  ].join(" ");

  return tag("div", {
    class: "cover-disclaimer",
    style: style({
      left: "54pt",
      bottom: `${roundPt(DISCLAIMER_BOTTOM)}pt`,
      width: `${roundPt(PAGE.width - 108.0)}pt`,
      "font-size": "7pt",
      "line-height": "10pt",
      "text-align": "center",
    }),
  }, escapeHtml(disclaimerText));
}

function renderBodyPage(page, config, isLastPage) {
  const body = [];

  if (page.number > 1) {
    body.push(tag("div", {
      class: "page-number",
      style: style({
        left: `${roundPt(PAGE.width - CenteredLayout.pageNumberRight - 30.0)}pt`,
        top: `${roundPt(CenteredLayout.pageNumberTop + 28.35)}pt`,
        "font-size": `${roundPt(config.centeredFontSize)}pt`,
      }),
    }, `${page.number}.`));
  }

  for (const item of page.items) {
    body.push(renderLayoutItem(item, config));

    if (item.sceneNumber != null) {
      body.push(renderLeftSceneNumber(item, config));

      if (config.centeredShowRightSceneNumber) {
        body.push(renderRightSceneNumber(item, config));
      }
    }
  }

  return tag("section", {
    class: `page body-page${isLastPage ? " last-page" : ""}`,
    "data-page-number": String(page.number),
  }, body.join("\n"));
}

function renderLayoutItem(item, config) {
  const element = item.element;
  const font = fontForElement(element, config);
  const text = item.kind === "line" && item.text != null ? item.text : textForElement(element);
  const classes = ["script-item", `element-${element.type}`, changeClass(element.changeType)];
  const content = shouldRenderRuns(element, text)
    ? renderTextRuns(element, runTransformForElement(element))
    : escapeHtml(text);

  return tag("div", {
    class: classes.join(" "),
    "data-change-type": element.changeType || "unchanged",
    "data-element-type": element.type,
    style: style({
      left: `${roundPt(item.x)}pt`,
      top: `${roundPt(item.top)}pt`,
      width: `${roundPt(item.width)}pt`,
      height: `${roundPt(item.drawHeight ?? item.height)}pt`,
      "font-family": font.family,
      "font-size": `${roundPt(config.centeredFontSize)}pt`,
      "font-weight": font.weight,
      "text-align": alignmentForElement(element),
    }),
  }, content);
}

function renderLeftSceneNumber(item, config) {
  const width = 50.0;
  const centerX = CenteredLayout.sceneLeft / 2.0;
  const x = centerX - (width / 2.0) - 14.175;
  const font = fontForSceneNumber(config);

  return tag("div", {
    class: "scene-number left",
    style: style({
      left: `${roundPt(x)}pt`,
      top: `${roundPt(item.top + SCENE_NUMBER_TOP_OFFSET)}pt`,
      width: `${roundPt(width)}pt`,
      height: `${roundPt(item.height)}pt`,
      "font-family": font.family,
      "font-size": `${roundPt(config.centeredFontSize)}pt`,
      "font-weight": font.weight,
    }),
  }, String(item.sceneNumber));
}

function renderRightSceneNumber(item, config) {
  const width = 50.0;
  const x = PAGE.width - CenteredLayout.marginRight - width;
  const font = fontForSceneNumber(config);

  return tag("div", {
    class: "scene-number right",
    style: style({
      left: `${roundPt(x)}pt`,
      top: `${roundPt(item.top + SCENE_NUMBER_TOP_OFFSET)}pt`,
      width: `${roundPt(width)}pt`,
      height: `${roundPt(item.height)}pt`,
      "font-family": font.family,
      "font-size": `${roundPt(config.centeredFontSize)}pt`,
      "font-weight": font.weight,
    }),
  }, String(item.sceneNumber));
}

function fontForSceneNumber(config) {
  const isBold = config.centeredIsSceneHeadingBold;

  return {
    family: isBold
      ? `"${BOLD_FONT}", "${REGULAR_FONT}", "Courier New", monospace`
      : `"${REGULAR_FONT}", "Courier New", monospace`,
    weight: isBold ? "700" : "400",
  };
}

function fontForElement(element, config) {
  const isBold =
    element.type === "centered" ||
    (element.type === "sceneHeading" && config.centeredIsSceneHeadingBold) ||
    (element.type === "character" && config.centeredIsCharacterBold) ||
    (element.type === "transition" && config.centeredIsTransitionBold);

  return {
    family: isBold
      ? `"${BOLD_FONT}", "${REGULAR_FONT}", "Courier New", monospace`
      : `"${REGULAR_FONT}", "Courier New", monospace`,
    weight: isBold ? "700" : "400",
  };
}

function textForElement(element) {
  if (element.type === "sceneHeading" || element.type === "transition") {
    return element.text.toUpperCase();
  }
  return element.text;
}

function shouldRenderRuns(element, renderedText) {
  return Array.isArray(element.textRuns) &&
    element.textRuns.length > 0 &&
    renderedText === textForElement(element);
}

function renderTextRuns(element, transform) {
  return element.textRuns.map((run) => tag("span", {
    class: `change-run ${changeClass(run.changeType)}${run.isBold ? " text-bold" : ""}`,
    "data-change-type": run.changeType || "unchanged",
    ...(run.isBold ? { "data-bold": "true" } : {}),
  }, escapeHtml(transform(run.text)))).join("");
}

function runTransformForElement(element) {
  return element.type === "sceneHeading" || element.type === "transition"
    ? (value) => value.toUpperCase()
    : (value) => value;
}

function changeClass(changeType = "unchanged") {
  return `change-${changeType}`;
}

function alignmentForElement(element) {
  if (element.type === "centered") {
    return "center";
  }
  if (element.type === "transition") {
    return "right";
  }
  return "left";
}

function baseCss(pageWidth, pageHeight, fontSources) {
  return `
${fontFaceCss(fontSources)}
@page { size: ${roundPt(pageWidth)}pt ${roundPt(pageHeight)}pt; margin: 0; }
html, body {
  margin: 0;
  padding: 0;
  background: #fff;
}
body {
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
.page {
  position: relative;
  width: ${roundPt(pageWidth)}pt;
  height: ${roundPt(pageHeight)}pt;
  overflow: hidden;
  break-after: page;
  page-break-after: always;
  background: #fff;
  color: #000;
  font-family: "${REGULAR_FONT}", "Courier New", monospace;
}
.page.last-page {
  break-after: auto;
  page-break-after: auto;
}
.script-item,
.cover-item,
.page-number,
.scene-number {
  position: absolute;
  box-sizing: border-box;
  white-space: pre-wrap;
  line-height: normal;
}
.cover-item {
  text-align: center;
}
.cover-disclaimer {
  position: absolute;
  box-sizing: border-box;
  font-family: "${REGULAR_FONT}", "Courier New", monospace;
  line-height: normal;
}
.page-number {
  font-family: "${REGULAR_FONT}", "Courier New", monospace;
}
.scene-number {
  font-family: "${REGULAR_FONT}", "Courier New", monospace;
  text-align: right;
}
.change-added {
  background: rgb(255 235 51 / 55%);
}
.change-deleted {
  color: rgb(0 0 0 / 35%);
  background: rgb(255 140 140 / 35%);
}
.change-sceneChanged {
  background: rgb(255 245 115 / 28%);
}
.change-run {
  display: inline;
}
.text-bold {
  font-family: "${BOLD_FONT}", "${REGULAR_FONT}", "Courier New", monospace;
  font-weight: 700;
}
`.trim();
}

function fontFaceCss(fontSources = {}) {
  const declarations = [];

  if (fontSources.regular) {
    declarations.push(`
@font-face {
  font-family: "${REGULAR_FONT}";
  src: url("${cssUrl(fontSources.regular)}") format("opentype");
  font-weight: 400;
  font-style: normal;
}`);
  }

  if (fontSources.bold) {
    declarations.push(`
@font-face {
  font-family: "${BOLD_FONT}";
  src: url("${cssUrl(fontSources.bold)}") format("opentype");
  font-weight: 700;
  font-style: normal;
}`);
  }

  return declarations.join("\n");
}

function cssUrl(value) {
  return String(value).replaceAll("\\", "\\\\").replaceAll('"', '\\"');
}

function tag(name, attributes, content) {
  const renderedAttributes = Object.entries(attributes)
    .map(([key, value]) => ` ${key}="${escapeHtml(value)}"`)
    .join("");
  return `<${name}${renderedAttributes}>${content}</${name}>`;
}

function style(values) {
  return Object.entries(values)
    .map(([key, value]) => `${key}: ${value}`)
    .join("; ");
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function roundPt(value) {
  return Number.parseFloat(Number(value).toFixed(4));
}

module.exports = {
  renderCenteredHtml,
};
