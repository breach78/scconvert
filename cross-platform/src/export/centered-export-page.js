const { parseMarkdown } = require("../core/parser");
const { planCenteredLayout } = require("../core/centered-layout");
const { planKoreanLayout } = require("../core/korean-layout");
const { createDefaultConfig } = require("../core/layout-config");
const { renderChangedScenesOnly, renderElements } = require("../core/scenario-diff");
const { balanceTrailingSingleWordLine } = require("../core/wrap-utils");
const { renderCenteredHtml } = require("./centered-html");
const { renderKoreanHtml } = require("./korean-html");

const PT_TO_PX = 96 / 72;
const REGULAR_FONT = "SansMonoCJKFinalDraft";
const BOLD_FONT = "SansMonoCJKFinalDraft-Bold";
const SWIFT_WRAP_WIDTH_ADJUSTMENT = 0.05;

window.scconvertExport = {
  async renderCenteredDocument({ comparisonMode, oldSource, showChangedScenesOnly, source, config, fontSources }) {
    const resolvedConfig = createDefaultConfig(config);
    await loadFontFaces(fontSources);
    await document.fonts.ready;

    const elements = renderDocumentElements({
      comparisonMode,
      format: "centered",
      oldSource,
      showChangedScenesOnly,
      source,
    });
    const layout = planCenteredLayout(elements, {
      config: resolvedConfig,
      measurer: createDomTextMeasurer(resolvedConfig),
    });
    const coverItems = elements.filter((element) => isCenteredCoverElement(element.type));
    const html = renderCenteredHtml({ coverItems, layout, config: resolvedConfig, fontSources });

    return {
      html,
      coverPages: coverItems.length > 0 ? 1 : 0,
      bodyPages: layout.pages.length,
      totalPages: layout.pages.length + (coverItems.length > 0 ? 1 : 0),
    };
  },

  async renderKoreanDocument({ comparisonMode, oldSource, showChangedScenesOnly, source, config, fontSources }) {
    const resolvedConfig = createDefaultConfig({ formatType: "korean", ...config });
    await loadFontFaces(fontSources);
    await document.fonts.ready;

    const elements = renderDocumentElements({
      comparisonMode,
      format: "korean",
      oldSource,
      showChangedScenesOnly,
      source,
    });
    const layout = planKoreanLayout(elements, {
      config: resolvedConfig,
      measurer: createDomKoreanTextMeasurer(resolvedConfig),
    });
    const coverItems = elements.filter((element) => isKoreanCoverElement(element.type));
    const html = renderKoreanHtml({ coverItems, layout, config: resolvedConfig, fontSources });

    return {
      html,
      coverPages: coverItems.length > 0 ? 1 : 0,
      bodyPages: layout.pages.length,
      totalPages: layout.pages.length + (coverItems.length > 0 ? 1 : 0),
    };
  },
};

function renderDocumentElements({ comparisonMode, format, oldSource = "", showChangedScenesOnly, source }) {
  const newElements = parseMarkdown(source, { format });
  if (!comparisonMode) {
    return newElements;
  }

  const oldElements = parseMarkdown(oldSource, { format });
  return showChangedScenesOnly
    ? renderChangedScenesOnly(oldElements, newElements)
    : renderElements(oldElements, newElements);
}

async function loadFontFaces(fontSources = {}) {
  const pending = [];

  if (fontSources.regular) {
    pending.push(loadFontFace(REGULAR_FONT, fontSources.regular, "400"));
  }

  if (fontSources.bold) {
    pending.push(loadFontFace(BOLD_FONT, fontSources.bold, "700"));
  }

  await Promise.all(pending);
}

async function loadFontFace(family, source, weight) {
  const font = new FontFace(family, `url("${source}")`, {
    style: "normal",
    weight,
  });
  document.fonts.add(font);
  await font.load();
}

function createDomTextMeasurer(config) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  const lineHeightCache = new Map();

  return {
    measureBlock(element, width) {
      return this.wrapLines(element, width).reduce((sum, line) => sum + Math.ceil(line.height), 0);
    },
    wrapLines(element, width) {
      const text = textForElement(element);
      const words = text.split(/\s+/).filter(Boolean);
      const wrapWidth = adjustedWrapWidth(width);
      const lines = [];
      let line = "";

      for (const word of words) {
        const candidate = line.length > 0 ? `${line} ${word}` : word;
        if (line.length === 0 || measureTextWidth(context, candidate, element, config) < wrapWidth) {
          line = candidate;
          continue;
        }

        lines.push(line);
        line = word;
      }

      if (line.length > 0) {
        lines.push(line);
      }

      const height = lineHeightForElement(element, config, lineHeightCache);
      return (lines.length > 0 ? lines : [""]).flatMap((value) =>
        splitLongLineIfNeeded(context, value, element, config, wrapWidth, height)
      );
    },
  };
}

function createDomKoreanTextMeasurer(config) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  const lineHeightCache = new Map();

  return {
    measureBlock(block) {
      const lineHeight = lineHeightForKoreanBlock(block, config, lineHeightCache);
      if (block.type === "dialogue") {
        const lines = wrapKoreanCharacters(context, block.dialogueText, block, config, adjustedWrapWidth(block.textWidth));
        return swiftTextBlockHeight(lines.length, lineHeight);
      }
      const lines = wrapKoreanCharacters(context, block.text ?? "", block, config, adjustedWrapWidth(block.width));
      return swiftTextBlockHeight(lines.length, lineHeight);
    },
    wrapLines(block) {
      const text = block.text ?? "";
      const width = block.width;
      const words = text.split(/\s+/).filter(Boolean);
      const wrapWidth = adjustedWrapWidth(width);
      const lines = [];
      let line = "";

      for (let index = 0; index < words.length; index += 1) {
        const word = words[index];
        const candidate = line.length > 0 ? `${line} ${word}` : word;
        if (line.length === 0 || measureKoreanTextWidth(context, candidate, block, config) < wrapWidth) {
          line = candidate;
          continue;
        }

        const splitWord = config.koreanCharacterAlignment === "right" && shouldSplitKoreanWordAfterLine(line)
          ? splitKoreanWordForRemainingWidth(context, line, word, words.slice(index + 1), block, config, wrapWidth)
          : null;
        if (splitWord) {
          lines.push(`${line} ${splitWord.head}`);
          line = splitWord.tail;
          continue;
        }

        lines.push(line);
        line = word;
      }

      if (line.length > 0) {
        lines.push(line);
      }

      const height = lineHeightForKoreanBlock(block, config, lineHeightCache);
      const wrappedLines = lines.length === 2
        ? balanceTrailingSingleWordLine(lines)
        : (lines.length > 0 ? lines : [""]);
      return wrappedLines.flatMap((value) =>
        splitLongKoreanLineIfNeeded(context, value, block, config, wrapWidth, height)
      );
    },
  };
}

function shouldSplitKoreanWordAfterLine(line) {
  return !/[.!?]$/.test(String(line).trim());
}

function splitKoreanWordForRemainingWidth(context, line, word, remainingWords, block, config, width) {
  if (!/^[가-힣]+$/.test(word) || [...word].length < 3) {
    return null;
  }

  const characters = [...word];
  let bestLength = 0;

  for (let length = 2; length < characters.length; length += 1) {
    const head = characters.slice(0, length).join("");
    const candidate = `${line} ${head}`;
    if (measureKoreanTextWidth(context, candidate, block, config) >= width) {
      break;
    }
    bestLength = length;
  }

  if (bestLength < 2) {
    return null;
  }

  if (characters.length - bestLength !== 1) {
    return null;
  }

  const split = {
    head: characters.slice(0, bestLength).join(""),
    tail: characters.slice(bestLength).join(""),
  };

  const noSplitLineCount = countKoreanWrappedWordLines(context, [word, ...remainingWords], block, config, width);
  const splitLineCount = countKoreanWrappedWordLines(context, [split.tail, ...remainingWords], block, config, width);
  if (splitLineCount >= noSplitLineCount) {
    return null;
  }

  return split;
}

function countKoreanWrappedWordLines(context, words, block, config, width) {
  let count = 0;
  let line = "";

  for (const word of words.filter(Boolean)) {
    const candidate = line.length > 0 ? `${line} ${word}` : word;
    if (line.length === 0 || measureKoreanTextWidth(context, candidate, block, config) < width) {
      line = candidate;
      continue;
    }

    count += 1;
    line = word;
  }

  return count + (line.length > 0 ? 1 : 0);
}

function wrapKoreanCharacters(context, text, block, config, width) {
  const value = text || "";
  const lines = [];
  let line = "";

  for (const character of value) {
    const candidate = `${line}${character}`;
    if (line.length === 0 || measureKoreanTextWidth(context, candidate, block, config) < width) {
      line = candidate;
      continue;
    }

    lines.push(line);
    line = character;
  }

  if (line.length > 0) {
    lines.push(line);
  }

  return lines.length > 0 ? lines : [""];
}

function swiftTextBlockHeight(lineCount, lineHeight) {
  return lineCount * lineHeight + Math.max(0, lineCount - 1) * 1.0;
}

function splitLongLineIfNeeded(context, text, element, config, width, height) {
  if (measureTextWidth(context, text, element, config) < width) {
    return [{ text, height }];
  }

  const lines = [];
  let start = 0;

  while (start < text.length) {
    let end = start + 1;
    while (end <= text.length && measureTextWidth(context, text.slice(start, end), element, config) < width) {
      end += 1;
    }

    const length = Math.max(1, end - start - 1);
    lines.push({ text: text.slice(start, start + length), height });
    start += length;
  }

  return lines;
}

function splitLongKoreanLineIfNeeded(context, text, block, config, width, height) {
  if (measureKoreanTextWidth(context, text, block, config) < width) {
    return [{ text, height }];
  }

  const lines = [];
  let start = 0;

  while (start < text.length) {
    let end = start + 1;
    while (end <= text.length && measureKoreanTextWidth(context, text.slice(start, end), block, config) < width) {
      end += 1;
    }

    const length = Math.max(1, end - start - 1);
    lines.push({ text: text.slice(start, start + length), height });
    start += length;
  }

  return lines;
}

function measureTextWidth(context, text, element, config) {
  context.font = canvasFontForElement(element, config);
  return context.measureText(text).width / PT_TO_PX;
}

function measureKoreanTextWidth(context, text, block, config) {
  context.font = canvasFontForKoreanBlock(block, config);
  return context.measureText(text).width / PT_TO_PX;
}

function adjustedWrapWidth(width) {
  return Math.max(0, width - SWIFT_WRAP_WIDTH_ADJUSTMENT);
}

function lineHeightForElement(element, config, cache) {
  const key = canvasFontForElement(element, config);
  if (cache.has(key)) {
    return cache.get(key);
  }

  const probe = document.createElement("div");
  probe.textContent = "Hg가";
  probe.style.position = "absolute";
  probe.style.visibility = "hidden";
  probe.style.left = "-9999px";
  probe.style.top = "-9999px";
  probe.style.whiteSpace = "nowrap";
  probe.style.font = key;
  probe.style.lineHeight = "normal";
  document.body.appendChild(probe);
  const height = Math.ceil(probe.getBoundingClientRect().height / PT_TO_PX);
  probe.remove();
  cache.set(key, height);
  return height;
}

function lineHeightForKoreanBlock(block, config, cache) {
  const key = canvasFontForKoreanBlock(block, config);
  if (cache.has(key)) {
    return cache.get(key);
  }

  const probe = document.createElement("div");
  probe.textContent = "Hg가";
  probe.style.position = "absolute";
  probe.style.visibility = "hidden";
  probe.style.left = "-9999px";
  probe.style.top = "-9999px";
  probe.style.whiteSpace = "nowrap";
  probe.style.font = key;
  probe.style.lineHeight = "normal";
  document.body.appendChild(probe);
  const height = Math.ceil(probe.getBoundingClientRect().height / PT_TO_PX);
  probe.remove();
  cache.set(key, height);
  return height;
}

function canvasFontForElement(element, config) {
  const isBold =
    element.type === "centered" ||
    (element.type === "sceneHeading" && config.centeredIsSceneHeadingBold) ||
    (element.type === "character" && config.centeredIsCharacterBold) ||
    (element.type === "transition" && config.centeredIsTransitionBold);
  const fontSizePx = config.centeredFontSize * PT_TO_PX;
  const fontFamily = isBold
    ? `"${BOLD_FONT}", "${REGULAR_FONT}", "Courier New", monospace`
    : `"${REGULAR_FONT}", "Courier New", monospace`;

  return `${isBold ? "700" : "400"} ${fontSizePx}px ${fontFamily}`;
}

function canvasFontForKoreanBlock(block, config) {
  const isBold =
    block.type === "centered" ||
    (block.type === "sceneHeading" && config.koreanIsSceneBold) ||
    (block.type === "character" && config.koreanIsCharacterBold) ||
    (block.type === "transition" && config.koreanIsTransitionBold);
  const fontSizePx = config.koreanFontSize * PT_TO_PX;
  const fontFamily = isBold
    ? `"${BOLD_FONT}", "${REGULAR_FONT}", "Courier New", monospace`
    : `"${REGULAR_FONT}", "Courier New", monospace`;

  return `${isBold ? "700" : "400"} ${fontSizePx}px ${fontFamily}`;
}

function textForElement(element) {
  if (element.type === "sceneHeading" || element.type === "transition") {
    return element.text.toUpperCase();
  }
  return element.text;
}

function isCenteredCoverElement(type) {
  return ["title", "revision", "date", "author", "company", "contact"].includes(type);
}

function isKoreanCoverElement(type) {
  return ["coverTitle", "coverVersion", "coverDate", "coverAuthor", "coverProduction", "coverContact"].includes(type);
}
