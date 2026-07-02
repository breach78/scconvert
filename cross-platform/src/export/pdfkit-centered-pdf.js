const fs = require("node:fs");
const path = require("node:path");
const PDFDocument = require("pdfkit");
const { PAGE } = require("../core/layout-config");

const BODY_TEXT_TOP_OFFSET = 0.08;
const DISCLAIMER_LINE_HEIGHT = 10;
const DISCLAIMER_TOP_ADJUSTMENT = -0.63;
const KOREAN_BODY_TEXT_TOP_OFFSET = 0.24;
const KOREAN_LEGAL_LINE_HEIGHT = 16;
const KOREAN_LEGAL_TOP_ADJUSTMENT = 2.56;
const KOREAN_PAGE_NUMBER_TOP_OFFSET = -16.76;
const PAGE_NUMBER_TOP_OFFSET = -17.92;
const SCENE_NUMBER_TOP_OFFSET = -1.855;
const SWIFT_NAME_EXPANSION_EFFECT_LEFT = 0.896789;
const SWIFT_NAME_EXPANSION_EFFECT_LEFT_MILD = 0.937;
const SWIFT_NAME_EXPANSION_EFFECT_LEFT_WIDE = 0.826816;
const SWIFT_CHARACTER_DESCRIPTION_NAME_EXPANSION_EFFECT_LEFT = 0.781872;
const SWIFT_NAME_EXPANSION_EFFECT_RIGHT = 0.925186;
const SWIFT_NAME_EXPANSION_EFFECT_RIGHT_WIDE = 0.917064;
const SWIFT_CHARACTER_DESCRIPTION_NAME_EXPANSION_EFFECT_RIGHT = 0.84775;
const SWIFT_LEFT_PARENTHETICAL_INTERCEPT = 0.9586;
const SWIFT_LEFT_PARENTHETICAL_SLOPE = 0.00397;
const SWIFT_LEFT_MID_PARENTHETICAL_INTERCEPT = 0.95446;
const SWIFT_LEFT_MID_PARENTHETICAL_SLOPE = 0.00379;
const SWIFT_LEFT_SHORT_OS_CUE_INTERCEPT = 0.99027;
const SWIFT_LEFT_SHORT_OS_CUE_SLOPE = 0.0063;
const SWIFT_LEFT_SHORT_KOREAN_PARENTHETICAL_INTERCEPT = 0.9958;
const SWIFT_LEFT_SHORT_KOREAN_PARENTHETICAL_SLOPE = 0.00668;
const SWIFT_LEFT_WIDE_PARENTHETICAL_INTERCEPT = 0.9157125;
const SWIFT_LEFT_WIDE_PARENTHETICAL_SLOPE = 0.00246;
const SWIFT_LEFT_WIDE_OS_CUE_ADJUSTMENT = 0.000595;
const SWIFT_LEFT_WIDE_VO_CUE_ADJUSTMENT = 0.000365;
const SWIFT_RIGHT_PARENTHETICAL_INTERCEPT = 0.9792;
const SWIFT_RIGHT_PARENTHETICAL_SLOPE = 0.00385;
const SWIFT_RIGHT_OS_CUE_EFFECT = 0.929;
const SWIFT_SMALL_LEFT_EXCESS_SLOPE = 0.0087;
const SWIFT_SMALL_RIGHT_EXCESS_SLOPE = 0.00625;

async function writeCenteredPdfFromHtml({
  html,
  outputPath,
  regularFontPath,
  boldFontPath,
}) {
  const pages = parseRenderedCenteredHtml(html);
  const document = new PDFDocument({
    autoFirstPage: false,
    compress: true,
    margin: 0,
    size: [PAGE.width, PAGE.height],
  });

  document.registerFont("regular", regularFontPath);
  document.registerFont("bold", boldFontPath);

  await fs.promises.mkdir(path.dirname(outputPath), { recursive: true });
  const stream = fs.createWriteStream(outputPath);
  document.pipe(stream);

  for (const page of pages) {
    document.addPage({ margin: 0, size: [PAGE.width, PAGE.height] });
    for (const instruction of drawingInstructionsForPage(page.items)) {
      drawItem(document, instruction.item, instruction.invisibleText);
    }
  }

  document.end();
  await new Promise((resolve, reject) => {
    stream.on("finish", resolve);
    stream.on("error", reject);
  });
}

function drawingInstructionsForPage(items) {
  const annotatedItems = items.map((item, index) => ({
    ...item,
    nextItemTopGap: nextItemTopGap(items, index),
    nextItemType: items[index + 1]?.type ?? "",
  }));
  const groups = new Map();
  annotatedItems.forEach((item, index) => {
    if (!isOverlappingDialogueText(item)) {
      return;
    }
    const key = `${roundInstructionPoint(item.top)}:${roundInstructionPoint(item.x)}`;
    const group = groups.get(key) ?? [];
    group.push(index);
    groups.set(key, group);
  });

  const hiddenIndices = new Set();
  const hiddenAfter = new Map();
  for (const group of groups.values()) {
    if (group.length < 2) {
      continue;
    }
    const visibleIndex = group[group.length - 1];
    const hidden = group.slice(0, -1);
    hidden.forEach((index) => hiddenIndices.add(index));
    hiddenAfter.set(visibleIndex, hidden);
  }

  const instructions = [];
  annotatedItems.forEach((item, index) => {
    if (hiddenIndices.has(index)) {
      return;
    }
    instructions.push({ item, invisibleText: false });
    for (const hiddenIndex of hiddenAfter.get(index) ?? []) {
      instructions.push({ item: items[hiddenIndex], invisibleText: true });
    }
  });
  return instructions;
}

function nextItemTopGap(items, index) {
  const next = items[index + 1];
  if (items[index]?.top == null || next?.top == null) {
    return null;
  }
  return next.top - items[index].top;
}

function isOverlappingDialogueText(item) {
  return item.className.includes("dialogue-text");
}

function roundInstructionPoint(value) {
  return Math.round((value ?? 0) * 1000) / 1000;
}

function drawItem(document, item, invisibleText = false) {
  const fontName = isBold(item) ? "bold" : "regular";
  document.font(fontName).fontSize(item.fontSize).fillColor("black");
  const text = pdfTextForItem(item);

  if (item.className.includes("dialogue-name")) {
    drawDialogueName(document, item);
    return;
  }

  if (item.className.includes("cover-disclaimer") || item.className.includes("korean-legal")) {
    drawDisclaimer(document, item);
    return;
  }

  const align = effectiveAlign(item);
  const textWidth = item.textRuns.length > 0
    ? widthOfTextRuns(document, item)
    : document.widthOfString(text);
  const textHeight = measuredTextHeight(document, { ...item, text }, align);
  const point = drawPointForItem(item, {
    textWidth,
    textHeight,
    align,
  });

  if (item.textRuns.length > 0) {
    drawTextRuns(document, item, point);
    return;
  }

  if (invisibleText) {
    document.fillOpacity(0);
    document.text(text, point.x, point.y, textOptionsForItem(item, align));
    document.fillOpacity(1);
    return;
  }

  drawChangeBackground(document, item, point, textWidth);
  applyTextOpacity(document, item);
  if (shouldDrawInvisibleSwiftClippedKoreanLine(item)) {
    document.fillOpacity(0);
  }
  document.text(text, point.x, point.y, textOptionsForItem(item, align));
  document.fillOpacity(1);
}

function pdfTextForItem(item) {
  if (item.className.includes("korean-element")) {
    return item.text
      .replaceAll("唯民而已", "唯⺠⽽已")
      .replaceAll("學生 大逆罪人", "學⽣ ⼤逆罪⼈")
      .replaceAll("後金", "後⾦");
  }
  return item.text;
}

function drawDialogueName(document, item) {
  const align = effectiveAlign(item);
  const rawWidth = document.widthOfString(item.text);
  const expansionEffect = swiftNameExpansionEffect(align, rawWidth, item.width, item.text);
  const targetWidth = rawWidth > item.width
    ? rawWidth + ((item.width - rawWidth) * expansionEffect)
    : rawWidth;
  const scaleX = rawWidth > 0 ? targetWidth / rawWidth : 1;
  const x = align === "right" ? item.x + item.width - targetWidth : item.x;
  const point = drawPointForItem({ ...item, x }, { align: "left" });

  applyTextOpacity(document, item);
  if (isIdentityScale(scaleX)) {
    drawWordsAt(document, item.text, point.x, point.y);
    document.fillOpacity(1);
    return;
  }

  document.save();
  document.translate(point.x, point.y);
  document.scale(scaleX, 1);
  drawWords(document, item.text);
  document.restore();
  document.fillOpacity(1);
}

function isIdentityScale(scaleX) {
  return Math.abs(scaleX - 1) < 0.000001;
}

function swiftNameExpansionEffect(align, rawWidth, targetWidth, text = "") {
  const excessWidth = rawWidth - targetWidth;
  if (align === "right") {
    if (isKoreanCharacterDescriptionName(text)) {
      return SWIFT_CHARACTER_DESCRIPTION_NAME_EXPANSION_EFFECT_RIGHT;
    }
    if (excessWidth < 5.0) {
      return 1.0 - (excessWidth * SWIFT_SMALL_RIGHT_EXCESS_SLOPE);
    }
    if (isOsCue(text) && excessWidth < 15.0) {
      return SWIFT_RIGHT_OS_CUE_EFFECT;
    }
    if (hasParentheticalCue(text) && excessWidth >= 15.0) {
      return swiftRightParentheticalExpansionEffect(excessWidth);
    }
    return excessWidth >= 15.0
      ? SWIFT_NAME_EXPANSION_EFFECT_RIGHT_WIDE
      : SWIFT_NAME_EXPANSION_EFFECT_RIGHT;
  }
  if (isKoreanCharacterDescriptionName(text)) {
    return SWIFT_CHARACTER_DESCRIPTION_NAME_EXPANSION_EFFECT_LEFT;
  }
  if (excessWidth < 2.0) {
    return 1.0 - (excessWidth * SWIFT_SMALL_LEFT_EXCESS_SLOPE);
  }
  if (hasParentheticalCue(text)) {
    if (isOsCue(text) && excessWidth < 15.0) {
      return swiftShortOsCueExpansionEffect(excessWidth);
    }
    if (hasKoreanParentheticalCue(text) && excessWidth < 15.0) {
      return swiftShortKoreanParentheticalExpansionEffect(excessWidth);
    }
    if (excessWidth >= 30.0) {
      if (isOsCue(text)) {
        return swiftWideOsCueExpansionEffect(excessWidth);
      }
      if (isVoiceOverCue(text)) {
        return swiftWideVoiceOverExpansionEffect(excessWidth);
      }
      return swiftWideParentheticalExpansionEffect(excessWidth);
    }
    if (excessWidth >= 15.0) {
      if (isVoiceOverCue(text) || hasKoreanParentheticalCue(text)) {
        return swiftMidParentheticalExpansionEffect(excessWidth);
      }
      return swiftParentheticalExpansionEffect(excessWidth);
    }
  }
  if (excessWidth >= 30.0) {
    return SWIFT_NAME_EXPANSION_EFFECT_LEFT_WIDE;
  }
  return excessWidth < 15.0
    ? SWIFT_NAME_EXPANSION_EFFECT_LEFT_MILD
    : SWIFT_NAME_EXPANSION_EFFECT_LEFT;
}

function swiftParentheticalExpansionEffect(excessWidth) {
  return SWIFT_LEFT_PARENTHETICAL_INTERCEPT - (excessWidth * SWIFT_LEFT_PARENTHETICAL_SLOPE);
}

function swiftMidParentheticalExpansionEffect(excessWidth) {
  return SWIFT_LEFT_MID_PARENTHETICAL_INTERCEPT - (excessWidth * SWIFT_LEFT_MID_PARENTHETICAL_SLOPE);
}

function swiftWideParentheticalExpansionEffect(excessWidth) {
  return SWIFT_LEFT_WIDE_PARENTHETICAL_INTERCEPT - (excessWidth * SWIFT_LEFT_WIDE_PARENTHETICAL_SLOPE);
}

function swiftWideVoiceOverExpansionEffect(excessWidth) {
  return swiftWideParentheticalExpansionEffect(excessWidth) + SWIFT_LEFT_WIDE_VO_CUE_ADJUSTMENT;
}

function swiftWideOsCueExpansionEffect(excessWidth) {
  return swiftWideParentheticalExpansionEffect(excessWidth) + SWIFT_LEFT_WIDE_OS_CUE_ADJUSTMENT;
}

function swiftShortOsCueExpansionEffect(excessWidth) {
  return SWIFT_LEFT_SHORT_OS_CUE_INTERCEPT - (excessWidth * SWIFT_LEFT_SHORT_OS_CUE_SLOPE);
}

function swiftShortKoreanParentheticalExpansionEffect(excessWidth) {
  return SWIFT_LEFT_SHORT_KOREAN_PARENTHETICAL_INTERCEPT -
    (excessWidth * SWIFT_LEFT_SHORT_KOREAN_PARENTHETICAL_SLOPE);
}

function swiftRightParentheticalExpansionEffect(excessWidth) {
  return SWIFT_RIGHT_PARENTHETICAL_INTERCEPT - (excessWidth * SWIFT_RIGHT_PARENTHETICAL_SLOPE);
}

function isKoreanCharacterDescriptionName(text) {
  return /\([0-9]+대,\s*[남녀]\)$/.test(String(text).trim());
}

function hasParentheticalCue(text) {
  return /\([^)]+\)$/.test(String(text).trim());
}

function hasKoreanParentheticalCue(text) {
  return /\([^)]*[가-힣][^)]*\)$/.test(String(text).trim());
}

function isOsCue(text) {
  return /\(O\.S\)$/i.test(String(text).trim());
}

function isVoiceOverCue(text) {
  return /\(V\.O\)$/i.test(String(text).trim());
}

function drawWords(document, text) {
  drawWordsAt(document, text, 0, 0);
}

function drawWordsAt(document, text, x, y) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const spaceWidth = document.widthOfString(" ");
  let cursorX = x;

  for (const word of words) {
    document.text(word, cursorX, y, { lineBreak: false });
    cursorX += document.widthOfString(word) + spaceWidth;
  }
}

function drawDisclaimer(document, item) {
  const lines = wrapTextLines(document, item.text, item.width);
  const lineHeight = item.className.includes("korean-legal")
    ? KOREAN_LEGAL_LINE_HEIGHT
    : DISCLAIMER_LINE_HEIGHT;
  const topAdjustment = item.className.includes("korean-legal")
    ? KOREAN_LEGAL_TOP_ADJUSTMENT
    : DISCLAIMER_TOP_ADJUSTMENT;
  const startY = PAGE.height
    - item.bottom
    - (lines.length * lineHeight)
    + topAdjustment;

  lines.forEach((line, index) => {
    const lineWidth = document.widthOfString(line);
    const x = item.x + Math.max(0, (item.width - lineWidth) / 2);
    document.text(line, x, startY + (index * lineHeight), {
      lineBreak: false,
    });
  });
}

function drawPointForItem(item, { textWidth = 0, textHeight = 0, align = effectiveAlign(item) } = {}) {
  let x = item.x;
  if (align === "right") {
    x = item.x + item.width - textWidth;
  } else if (align === "center") {
    x = item.x + Math.max(0, (item.width - textWidth) / 2);
  }

  const baseY = item.top != null
    ? item.top
    : PAGE.height - item.bottom - (item.height || textHeight);
  const y = baseY + textTopOffset(item);

  return { x, y };
}

function measuredTextHeight(document, item, align) {
  if (item.height > 0) {
    return item.height;
  }
  return document.heightOfString(item.text, {
    align,
    width: item.width || PAGE.width,
  });
}

function wrapTextLines(document, text, width) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";

  for (const word of words) {
    const candidate = line.length > 0 ? `${line} ${word}` : word;
    if (line.length === 0 || document.widthOfString(candidate) <= width) {
      line = candidate;
      continue;
    }
    lines.push(line);
    line = word;
  }

  if (line.length > 0) {
    lines.push(line);
  }

  return lines;
}

function drawTextRuns(document, item, point) {
  let cursorX = point.x;

  for (const run of item.textRuns) {
    document.font(fontNameForRun(item, run));
    const width = document.widthOfString(run.text);
    drawRunBackground(document, run.changeType, cursorX, point.y, width, item.fontSize);
    document.fillOpacity(textOpacityForChange(run.changeType, item.changeType));
    document.fillColor("black");
    document.text(run.text, cursorX, point.y, { lineBreak: false });
    cursorX += width;
  }

  document.fillOpacity(1);
}

function widthOfTextRuns(document, item) {
  let width = 0;
  for (const run of item.textRuns) {
    document.font(fontNameForRun(item, run));
    width += document.widthOfString(run.text);
  }
  document.font(isBold(item) ? "bold" : "regular");
  return width;
}

function fontNameForRun(item, run) {
  return run.isBold || isBold(item) ? "bold" : "regular";
}

function drawChangeBackground(document, item, point, textWidth) {
  drawRunBackground(document, item.changeType, point.x, point.y, textWidth, item.fontSize);
}

function drawRunBackground(document, changeType, x, y, width, fontSize) {
  const color = backgroundColorForChange(changeType);

  if (!color || width <= 0) {
    return;
  }

  document.save();
  document.fillOpacity(color.opacity);
  document.rect(x, y, width, fontSize * 1.28).fill(color.value);
  document.restore();
}

function applyTextOpacity(document, item) {
  document.fillOpacity(textOpacityForChange(item.changeType, item.changeType));
  document.fillColor("black");
}

function textOpacityForChange(changeType, itemChangeType) {
  return changeType === "deleted" || itemChangeType === "deleted" ? 0.35 : 1;
}

function shouldDrawInvisibleSwiftClippedKoreanLine(item) {
  if (
    !isKoreanBodyTextLine(item) ||
    !/^\S+[.!?]$/.test(String(item.text ?? ""))
  ) {
    return false;
  }

  if (item.nextItemTopGap != null && item.nextItemTopGap < item.height) {
    return true;
  }

  return item.type === "action" &&
    item.nextItemType === "sceneHeading" &&
    item.nextItemTopGap != null &&
    item.nextItemTopGap < 35.0;
}

function isKoreanBodyTextLine(item) {
  return (item.type === "action" && item.className.includes("korean-element")) ||
    item.className.includes("dialogue-text");
}

function backgroundColorForChange(changeType) {
  if (changeType === "added") {
    return { value: "#ffeb33", opacity: 0.55 };
  }
  if (changeType === "deleted") {
    return { value: "#ff8c8c", opacity: 0.35 };
  }
  if (changeType === "sceneChanged") {
    return { value: "#fff573", opacity: 0.28 };
  }
  return null;
}

function textTopOffset(item) {
  if (item.className.includes("korean-page-number")) {
    return KOREAN_PAGE_NUMBER_TOP_OFFSET;
  }
  if (item.className.includes("page-number")) {
    return PAGE_NUMBER_TOP_OFFSET;
  }
  if (
    item.className.includes("korean-cover-item") ||
    item.className.includes("korean-element") ||
    item.className.includes("dialogue-name") ||
    item.className.includes("dialogue-text")
  ) {
    return KOREAN_BODY_TEXT_TOP_OFFSET;
  }
  return item.className.includes("scene-number")
    ? SCENE_NUMBER_TOP_OFFSET
    : BODY_TEXT_TOP_OFFSET;
}

function isBold(item) {
  return item.fontWeight === "700";
}

function effectiveAlign(item) {
  if (item.align) {
    return item.align;
  }
  if (item.className.includes("scene-number")) {
    return "right";
  }
  if (item.className.includes("cover-item")) {
    return "center";
  }
  return "left";
}

function textOptionsForItem(item, align) {
  if (shouldWrapItem(item)) {
    return {
      align,
      lineBreak: true,
      width: item.width,
    };
  }

  return { lineBreak: false };
}

function shouldWrapItem(item) {
  return false;
}

function parseRenderedCenteredHtml(html) {
  const pages = [];
  const sectionPattern = /<section\b([^>]*)>([\s\S]*?)<\/section>/g;
  let sectionMatch;

  while ((sectionMatch = sectionPattern.exec(html)) !== null) {
    const sectionAttrs = parseAttributes(sectionMatch[1]);
    pages.push({
      role: sectionAttrs["data-page-role"] || "body",
      number: Number(sectionAttrs["data-page-number"] || 0),
      items: parseDivItems(sectionMatch[2]),
    });
  }

  return pages;
}

function parseDivItems(html) {
  const items = [];
  const divPattern = /<div\b([^>]*)>([\s\S]*?)<\/div>/g;
  let divMatch;

  while ((divMatch = divPattern.exec(html)) !== null) {
    const attrs = parseAttributes(divMatch[1]);
    const styles = parseStyle(attrs.style || "");
    items.push({
      align: styles["text-align"] || null,
      bottom: styles.bottom ? pt(styles.bottom) : null,
      className: attrs.class || "",
      fontSize: pt(styles["font-size"]) || 12,
      fontWeight: styles["font-weight"] || "400",
      height: pt(styles.height),
      changeType: attrs["data-change-type"] || "unchanged",
      text: textContent(divMatch[2]),
      textRuns: parseTextRuns(divMatch[2]),
      top: styles.top ? pt(styles.top) : null,
      type: attrs["data-element-type"] || "",
      width: pt(styles.width),
      x: pt(styles.left),
    });
  }

  return items;
}

function parseAttributes(source) {
  const attrs = {};
  const pattern = /([\w-]+)="([^"]*)"/g;
  let match;

  while ((match = pattern.exec(source)) !== null) {
    attrs[match[1]] = decodeHtml(match[2]);
  }

  return attrs;
}

function parseStyle(source) {
  const styles = {};
  for (const part of source.split(";")) {
    const index = part.indexOf(":");
    if (index === -1) {
      continue;
    }
    styles[part.slice(0, index).trim()] = part.slice(index + 1).trim();
  }
  return styles;
}

function decodeHtml(value) {
  return String(value)
    .replaceAll("&quot;", "\"")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

function textContent(value) {
  return decodeHtml(String(value).replace(/<[^>]*>/g, ""));
}

function parseTextRuns(value) {
  const html = String(value);
  if (!html.includes("<span")) {
    return [];
  }

  const runs = [];
  const spanPattern = /<span\b([^>]*)>([\s\S]*?)<\/span>/g;
  let cursor = 0;
  let match;

  while ((match = spanPattern.exec(html)) !== null) {
    appendRun(runs, html.slice(cursor, match.index), "unchanged", false);
    const attrs = parseAttributes(match[1]);
    appendRun(runs, match[2], attrs["data-change-type"] || "unchanged", attrs["data-bold"] === "true");
    cursor = match.index + match[0].length;
  }

  appendRun(runs, html.slice(cursor), "unchanged", false);
  return runs;
}

function appendRun(runs, html, changeType, isBold) {
  const text = textContent(html);
  if (!text) {
    return;
  }

  const last = runs[runs.length - 1];
  if (last?.changeType === changeType && Boolean(last.isBold) === isBold) {
    last.text += text;
  } else {
    runs.push({ text, changeType, ...(isBold ? { isBold: true } : {}) });
  }
}

function pt(value) {
  return Number(String(value || "0").replace("pt", ""));
}

module.exports = {
  drawPointForItem,
  drawingInstructionsForPage,
  effectiveAlign,
  parseRenderedCenteredHtml,
  pdfTextForItem,
  swiftNameExpansionEffect,
  wrapTextLines,
  writeCenteredPdfFromHtml,
};
