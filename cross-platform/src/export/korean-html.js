const { KoreanLayout, PAGE, createDefaultConfig } = require("../core/layout-config");
const { topicParticleFor } = require("../core/korean-particle");

const REGULAR_FONT = "SansMonoCJKFinalDraft";
const BOLD_FONT = "SansMonoCJKFinalDraft-Bold";

function renderKoreanHtml({ coverItems = [], layout, config = {}, fontSources = {} }) {
  const resolvedConfig = createDefaultConfig({ formatType: "korean", ...config });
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
  const body = [];
  const titleText = items.find((item) => item.type === "coverTitle")?.text || "제목 미정";
  const companyText = items.find((item) => item.type === "coverProduction")?.text || "제작사 미정";
  let topCursor = PAGE.height * 0.3;

  for (const type of ["coverTitle", "coverVersion", "coverDate"]) {
    const item = items.find((value) => value.type === type);
    if (!item) {
      continue;
    }
    const height = 17.0;
    body.push(renderCoverItem(item, {
      top: topCursor,
      height,
      fontSize: 11.0,
      isBold: type === "coverTitle" && config.koreanIsTitleBold,
      lineHeight: 17.0,
    }));
    topCursor += height + 25.0;
  }

  let bottomGroupTop = PAGE.height * 0.7;
  for (const type of ["coverAuthor", "coverProduction", "coverContact"]) {
    const item = items.find((value) => value.type === type);
    if (!item) {
      continue;
    }
    const height = 17.0;
    body.push(renderCoverItem(item, {
      top: bottomGroupTop,
      height,
      fontSize: 11.0,
      isBold: false,
      lineHeight: 17.0,
    }));
    bottomGroupTop += height + 25.0;
  }

  body.push(renderLegalNotice(titleText, companyText));

  return tag("section", {
    class: "page korean-cover-page",
    "data-page-role": "cover",
  }, body.join("\n"));
}

function renderCoverItem(item, { top, height, fontSize, isBold, lineHeight }) {
  return tag("div", {
    class: "korean-cover-item",
    "data-element-type": item.type,
    style: style({
      left: "50pt",
      top: `${roundPt(top)}pt`,
      width: `${roundPt(PAGE.width - 100.0)}pt`,
      height: `${roundPt(height)}pt`,
      "font-size": `${roundPt(fontSize)}pt`,
      "font-weight": isBold ? "700" : "400",
      "line-height": `${roundPt(lineHeight)}pt`,
      "text-align": "center",
    }),
  }, escapeHtml(item.text));
}

function renderLegalNotice(titleText, companyText) {
  const titleParticle = topicParticleFor(titleText);
  const legalText = [
    `본 시나리오 <${titleText}>${titleParticle} ${companyText}의 자산이며, 복제, 재생산, 배포 및 공개는 그 전부 또는 일부를 불문하고 엄격히 금지됩니다.`,
    `This screenplay, titled ${titleText}, is the exclusive property of ${companyText}.`,
    "Any unauthorized duplication, reproduction, distribution, or disclosure of this material, in whole or in part, is strictly prohibited.",
  ].join(" ");

  return tag("div", {
    class: "korean-legal",
    style: style({
      left: "50pt",
      bottom: `${roundPt(KoreanLayout.marginBottom)}pt`,
      width: `${roundPt(PAGE.width - 100.0)}pt`,
      "font-size": "9pt",
      "line-height": "12pt",
      "text-align": "center",
    }),
  }, escapeHtml(legalText));
}

function renderBodyPage(page, config, isLastPage) {
  const body = [];

  if (page.number > 1) {
    body.push(tag("div", {
      class: "page-number korean-page-number",
      style: style({
        left: `${roundPt(PAGE.width - KoreanLayout.pageNumberRight - 20.0)}pt`,
        top: `${roundPt(KoreanLayout.pageNumberTop)}pt`,
        width: "20pt",
        height: `${roundPt(config.koreanFontSize + 4)}pt`,
        "font-size": `${roundPt(config.koreanFontSize)}pt`,
      }),
    }, `${page.number}.`));
  }

  for (const item of page.items) {
    body.push(renderLayoutItem(item, config));
  }

  return tag("section", {
    class: `page korean-body-page${isLastPage ? " last-page" : ""}`,
    "data-page-number": String(page.number),
  }, body.flat().join("\n"));
}

function renderLayoutItem(item, config) {
  if (item.kind === "dialogueBlock") {
    return renderDialogueBlock(item, config);
  }

  if (item.kind !== "line" && Array.isArray(item.lines)) {
    let top = item.top;
    return item.lines.map((line) => {
      const rendered = renderSingleLayoutItem({
        ...item,
        drawHeight: line.height,
        height: line.height,
        text: line.text,
        top,
      }, config);
      top += line.height;
      return rendered;
    });
  }

  return renderSingleLayoutItem(item, config);
}

function renderSingleLayoutItem(item, config) {
  const element = item.element;
  const font = fontForElement(element, config);
  const text = item.text ?? textForElement(element);
  const content = shouldRenderRuns(element, text)
    ? renderTextRuns(element, runTransformForElement(element))
    : escapeHtml(text);

  return tag("div", {
    class: `script-item korean-element element-${element.type} ${changeClass(element.changeType)}`,
    "data-change-type": element.changeType || "unchanged",
    "data-element-type": element.type,
    style: style({
      left: `${roundPt(item.x)}pt`,
      top: `${roundPt(item.top)}pt`,
      width: `${roundPt(item.width)}pt`,
      height: `${roundPt(item.drawHeight ?? item.height)}pt`,
      "font-family": font.family,
      "font-size": `${roundPt(config.koreanFontSize)}pt`,
      "font-weight": font.weight,
      "text-align": alignmentForElement(element),
    }),
  }, content);
}

function renderDialogueBlock(item, config) {
  const nameWeight = config.koreanIsCharacterBold ? "700" : "400";
  const changeType = item.element.changeType || "unchanged";
  const nameLines = item.nameLines ?? [{ text: item.nameText, height: item.height }];
  const dialogueLines = item.dialogueLines ?? [{ text: item.dialogueText, height: item.height }];
  const nameHeight = nameLines.reduce((sum, line) => sum + line.height, 0);
  let dialogueTop = item.top + (item.dialogueTopOffset ?? 0);

  return [
    tag("div", {
      class: `script-item dialogue-name ${changeClass(changeType)}`,
      "data-change-type": changeType,
      "data-element-type": "character",
      style: style({
        left: `${roundPt(item.nameX)}pt`,
        top: `${roundPt(item.top)}pt`,
        width: `${roundPt(item.nameWidth)}pt`,
        height: `${roundPt(nameHeight)}pt`,
        "font-family": nameWeight === "700"
          ? `"${BOLD_FONT}", "${REGULAR_FONT}", "Courier New", monospace`
          : `"${REGULAR_FONT}", "Courier New", monospace`,
        "font-size": `${roundPt(config.koreanFontSize)}pt`,
        "font-weight": nameWeight,
        "text-align": item.nameAlign,
      }),
    }, escapeHtml(nameLines.map((line) => line.text).join("\n"))),
    dialogueLines.map((line) => {
      const rendered = tag("div", {
        class: `script-item dialogue-text ${changeClass(changeType)}`,
        "data-change-type": changeType,
        "data-element-type": "dialogue",
        style: style({
          left: `${roundPt(item.textX)}pt`,
          top: `${roundPt(dialogueTop)}pt`,
          width: `${roundPt(item.textWidth)}pt`,
          height: `${roundPt(line.height)}pt`,
          "font-family": `"${REGULAR_FONT}", "Courier New", monospace`,
          "font-size": `${roundPt(config.koreanFontSize)}pt`,
          "font-weight": "400",
          "text-align": "left",
        }),
      }, escapeHtml(line.text));
      dialogueTop += line.height;
      return rendered;
    }),
  ].flat();
}

function fontForElement(element, config) {
  const isBold =
    element.type === "centered" ||
    (element.type === "sceneHeading" && config.koreanIsSceneBold) ||
    (element.type === "transition" && config.koreanIsTransitionBold);

  return {
    family: isBold
      ? `"${BOLD_FONT}", "${REGULAR_FONT}", "Courier New", monospace`
      : `"${REGULAR_FONT}", "Courier New", monospace`,
    weight: isBold ? "700" : "400",
  };
}

function textForElement(element) {
  return element.type === "sceneHeading" || element.type === "transition"
    ? element.text.toUpperCase()
    : element.text;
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
  if (element.type === "transition") {
    return "right";
  }
  if (element.type === "centered") {
    return "center";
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
.korean-cover-item,
.korean-legal,
.page-number {
  position: absolute;
  box-sizing: border-box;
  white-space: pre-wrap;
  line-height: normal;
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
  renderKoreanHtml,
};
