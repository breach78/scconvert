const fs = require("node:fs");
const path = require("node:path");
const PDFDocument = require("pdfkit");
const { PAGE } = require("../core/layout-config");

const BODY_TEXT_TOP_OFFSET = 0.08;
const DISCLAIMER_LINE_HEIGHT = 10;
const DISCLAIMER_TOP_ADJUSTMENT = -0.63;
const PAGE_NUMBER_TOP_OFFSET = -17.92;
const SCENE_NUMBER_TOP_OFFSET = 0.145;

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
    for (const item of page.items) {
      drawItem(document, item);
    }
  }

  document.end();
  await new Promise((resolve, reject) => {
    stream.on("finish", resolve);
    stream.on("error", reject);
  });
}

function drawItem(document, item) {
  const fontName = isBold(item) ? "bold" : "regular";
  document.font(fontName).fontSize(item.fontSize).fillColor("black");

  if (item.className.includes("cover-disclaimer") || item.className.includes("korean-legal")) {
    drawDisclaimer(document, item);
    return;
  }

  const align = effectiveAlign(item);
  const textWidth = document.widthOfString(item.text);
  const textHeight = measuredTextHeight(document, item, align);
  const point = drawPointForItem(item, {
    textWidth,
    textHeight,
    align,
  });

  if (item.textRuns.length > 0) {
    drawTextRuns(document, item, point);
    return;
  }

  drawChangeBackground(document, item, point, textWidth);
  applyTextOpacity(document, item);
  document.text(item.text, point.x, point.y, textOptionsForItem(item, align));
  document.fillOpacity(1);
}

function drawDisclaimer(document, item) {
  const lines = wrapTextLines(document, item.text, item.width);
  const startY = PAGE.height
    - item.bottom
    - (lines.length * DISCLAIMER_LINE_HEIGHT)
    + DISCLAIMER_TOP_ADJUSTMENT;

  lines.forEach((line, index) => {
    const lineWidth = document.widthOfString(line);
    const x = item.x + Math.max(0, (item.width - lineWidth) / 2);
    document.text(line, x, startY + (index * DISCLAIMER_LINE_HEIGHT), {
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
    const width = document.widthOfString(run.text);
    drawRunBackground(document, run.changeType, cursorX, point.y, width, item.fontSize);
    document.fillOpacity(textOpacityForChange(run.changeType, item.changeType));
    document.fillColor("black");
    document.text(run.text, cursorX, point.y, { lineBreak: false });
    cursorX += width;
  }

  document.fillOpacity(1);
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
  if (item.className.includes("page-number")) {
    return PAGE_NUMBER_TOP_OFFSET;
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
  return item.className.includes("korean-element") || item.className.includes("dialogue-text");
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
    appendRun(runs, html.slice(cursor, match.index), "unchanged");
    const attrs = parseAttributes(match[1]);
    appendRun(runs, match[2], attrs["data-change-type"] || "unchanged");
    cursor = match.index + match[0].length;
  }

  appendRun(runs, html.slice(cursor), "unchanged");
  return runs;
}

function appendRun(runs, html, changeType) {
  const text = textContent(html);
  if (!text) {
    return;
  }

  const last = runs[runs.length - 1];
  if (last?.changeType === changeType) {
    last.text += text;
  } else {
    runs.push({ text, changeType });
  }
}

function pt(value) {
  return Number(String(value || "0").replace("pt", ""));
}

module.exports = {
  drawPointForItem,
  effectiveAlign,
  parseRenderedCenteredHtml,
  wrapTextLines,
  writeCenteredPdfFromHtml,
};
