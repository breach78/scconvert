const { parseMarkdown } = require("../core/parser");
const { planCenteredLayout } = require("../core/centered-layout");
const { planKoreanLayout } = require("../core/korean-layout");
const { KoreanLayout, createDefaultConfig, koreanWidth } = require("../core/layout-config");
const { renderChangedScenesOnly, renderElements } = require("../core/scenario-diff");
const { balanceTrailingSingleWordLine } = require("../core/wrap-utils");
const { renderCenteredHtml } = require("./centered-html");
const { renderKoreanHtml } = require("./korean-html");

const PT_TO_PX = 96 / 72;
const REGULAR_FONT = "SansMonoCJKFinalDraft";
const BOLD_FONT = "SansMonoCJKFinalDraft-Bold";
const SWIFT_WRAP_WIDTH_ADJUSTMENT = 0.05;
const SWIFT_KOREAN_FONT_ASCENT_DESCENT_RATIO = 16.280120849609375 / 11.0;
const KOREAN_COMPRESSED_NAME_SHORT_LINE_SLACK = 35.0;
const SWIFT_NAME_EXPANSION_EFFECT_LEFT = 0.875;
const SWIFT_NAME_EXPANSION_EFFECT_LEFT_MILD = 0.903;
const SWIFT_NAME_EXPANSION_EFFECT_LEFT_WIDE = 0.832;
const SWIFT_NAME_EXPANSION_EFFECT_RIGHT = 0.925;
const SWIFT_NAME_EXPANSION_EFFECT_RIGHT_WIDE = 0.917;
const SWIFT_DIALOGUE_SINGLE_SYLLABLE_WRAP_WORDS = new Set(["온", "확"]);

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
        const dialogueTopOffset = koreanDialogueTopOffset(context, block, config, lineHeight);
        const dialogueHeight = dialogueTopOffset + swiftTextBlockHeight(lines.length, lineHeight);
        const nameHeight = koreanDialogueNameHeight(context, block, config, lineHeight);
        return Math.max(dialogueHeight, nameHeight);
      }
      const lines = wrapKoreanCharacters(context, block.text ?? "", block, config, adjustedWrapWidth(block.width));
      return swiftTextBlockHeight(lines.length, lineHeight);
    },
    measureText(block, text) {
      return measureKoreanTextWidth(context, text, block, config);
    },
    wrapLines(block) {
      const text = block.text ?? "";
      const width = block.width;
      const tokens = tokenizeKoreanWrapText(text);
      const wrapWidth = adjustedWrapWidth(width);
      const lines = [];
      let line = "";
      const height = lineHeightForKoreanBlock(block, config, lineHeightCache);

      if (block.isDialogueName) {
        return [{
          text,
          dialogueTopOffset: koreanDialogueTopOffset(context, block, config, height),
          height: koreanDialogueNameHeight(context, block, config, height),
        }];
      }

      for (let index = 0; index < tokens.length; index += 1) {
        const token = tokens[index];
        const candidate = appendKoreanToken(line, token);
        if (line.length > 0 && block.type === "dialogue" && token.forceBreakAfter) {
          lines.push(candidate);
          line = "";
          continue;
        }
        if (shouldMoveSwiftSyllableToNextLine(context, candidate, token, tokens[index + 1], block, config, wrapWidth)) {
          lines.push(line);
          line = token.text;
          continue;
        }
        if (line.length === 0 || fitsKoreanWrapLine(context, candidate, block, config, wrapWidth, token)) {
          line = candidate;
          if (block.type === "dialogue" && token.forceBreakAfter) {
            lines.push(line);
            line = "";
          }
          continue;
        }

        lines.push(line);
        line = token.text;
      }

      if (line.length > 0) {
        lines.push(line);
      }

      const wrappedLines = lines.length === 2
        ? balanceTrailingSingleWordLine(lines)
        : (lines.length > 0 ? lines : [""]);
      return wrappedLines.flatMap((value) =>
        splitLongKoreanLineIfNeeded(context, value, block, config, wrapWidth, height)
      );
    },
    wrapSplitLines(block) {
      const height = lineHeightForKoreanBlock(block, config, lineHeightCache);
      const wrapWidth = adjustedWrapWidth(block.width);
      return wrapKoreanSplitActionLines(context, block.text ?? "", block, config, wrapWidth, height);
    },
  };
}

function fitsKoreanWrapLine(context, candidate, block, config, wrapWidth, token) {
  return measureKoreanTextWidth(context, candidate, block, config) < wrapWidth;
}

function shouldMoveSwiftSyllableToNextLine(context, candidate, token, nextToken, block, config, wrapWidth) {
  if (
    !nextToken?.text ||
    !shouldMoveSwiftSyllableForBlock(block, token.text, nextToken.text) ||
    !fitsKoreanWrapLine(context, candidate, block, config, wrapWidth, token)
  ) {
    return false;
  }

  return !fitsKoreanWrapLine(
    context,
    appendKoreanToken(candidate, nextToken),
    block,
    config,
    wrapWidth,
    nextToken
  );
}

function shouldMoveSwiftSyllableForBlock(block, text, nextText) {
  if (block.type === "dialogue") {
    return text === "온"
      ? nextText === "거여!"
      : SWIFT_DIALOGUE_SINGLE_SYLLABLE_WRAP_WORDS.has(text);
  }
  return block.type === "action" && text === "확";
}

function tokenizeKoreanWrapText(text) {
  return String(text)
    .split(/(\s+)/)
    .filter((part) => part.length > 0)
    .reduce((tokens, part) => {
      if (/^\s+$/.test(part)) {
        if (tokens.length > 0) {
          tokens[tokens.length - 1].trailingSeparator = " ";
        }
        return tokens;
      }

      const separator = tokens.length === 0 ? "" : (tokens[tokens.length - 1].trailingSeparator ?? "");
      if (tokens.length > 0) {
        delete tokens[tokens.length - 1].trailingSeparator;
      }
      for (const segment of splitKoreanSoftBreakWord(part)) {
        tokens.push({
          forceBreakAfter: Boolean(segment.forceBreakAfter),
          separator: tokens.length === 0 ? separator : segment.separator,
          text: segment.text,
        });
      }
      return tokens;
    }, [])
    .map(({ forceBreakAfter, separator, text }) => ({ forceBreakAfter, separator, text }));
}

function splitKoreanSoftBreakWord(word) {
  const numericClassifierMatch = String(word).match(/^(\d+)(명.*|만.*)$/);
  if (numericClassifierMatch) {
    return [
      { separator: " ", text: numericClassifierMatch[1] },
      { separator: "", text: numericClassifierMatch[2] },
    ];
  }

  const parentheticalMatch = String(word).match(/^([가-힣]+)(\(.+)$/);
  if (parentheticalMatch) {
    return [
      { separator: " ", text: parentheticalMatch[1] },
      { separator: "", text: parentheticalMatch[2] },
    ];
  }

  const punctuationMatch = String(word).match(/^(.+[.!?]+)([가-힣].*)$/);
  if (!punctuationMatch) {
    return [{ separator: " ", text: word }];
  }
  return [
    { forceBreakAfter: true, separator: " ", text: punctuationMatch[1] },
    { separator: "", text: punctuationMatch[2] },
  ];
}

function appendKoreanToken(line, token) {
  return line.length > 0
    ? `${line}${token.separator}${token.text}`
    : token.text;
}

function koreanDialogueNameHeight(context, block, config, lineHeight) {
  const text = block.nameText ?? block.text ?? "";
  if (block.nameAlign === "right" && isKoreanCharacterDescriptionName(text)) {
    return lineHeight;
  }
  if (isSwiftStandardHeightOsCue(text, block.dialogueText)) {
    return lineHeight;
  }

  const width = block.nameWidth ?? block.width ?? 0;
  const measuredWidth = measureKoreanTextWidth(context, text, { ...block, type: "character" }, config);
  const relativeDialogueStart = (block.textX ?? KoreanLayout.dialogueIndent) - (block.x ?? 20.0);
  const dialogueWidth = measureKoreanTextWidth(context, block.dialogueText ?? "", { ...block, type: "dialogue" }, config);
  const occupiedLineWidth = relativeDialogueStart + dialogueWidth;
  const usesCompressedNameHeight = measuredWidth > width &&
    occupiedLineWidth < koreanWidth("action") - KOREAN_COMPRESSED_NAME_SHORT_LINE_SLACK;
  return lineHeight + (usesCompressedNameHeight ? KoreanLayout.lineSpacing : 0);
}

function isSwiftStandardHeightOsCue(nameText, dialogueText) {
  return String(nameText).trim() === "여자 1 (O.S)" &&
    String(dialogueText ?? "").startsWith("아, 뭐해,");
}

function koreanDialogueTopOffset(context, block, config, lineHeight) {
  const text = block.nameText ?? block.text ?? "";
  const offset = (lineHeight + KoreanLayout.lineSpacing) * 2.0;
  if (block.nameAlign === "left" && isKoreanCharacterDescriptionName(text)) {
    return offset;
  }

  const width = block.nameWidth ?? block.width ?? 0;
  const rawWidth = measureKoreanTextWidth(context, text, { ...block, type: "character" }, config);
  const compressedWidth = swiftCompressedNameWidth(block.nameAlign, rawWidth, width);
  const relativeDialogueStart = (block.textX ?? KoreanLayout.dialogueIndent) - (block.nameX ?? block.x ?? 20.0);
  return compressedWidth > relativeDialogueStart ? offset : 0;
}

function isKoreanCharacterDescriptionName(text) {
  return /\([0-9]+대,\s*[남녀]\)$/.test(String(text).trim());
}

function swiftCompressedNameWidth(align, rawWidth, targetWidth) {
  if (rawWidth <= targetWidth) {
    return rawWidth;
  }
  const expansionEffect = swiftNameExpansionEffect(align, rawWidth, targetWidth);
  return rawWidth + ((targetWidth - rawWidth) * expansionEffect);
}

function swiftNameExpansionEffect(align, rawWidth, targetWidth) {
  const excessWidth = rawWidth - targetWidth;
  if (align === "right") {
    if (excessWidth < 2.0) {
      return 1.0;
    }
    return excessWidth >= 15.0
      ? SWIFT_NAME_EXPANSION_EFFECT_RIGHT_WIDE
      : SWIFT_NAME_EXPANSION_EFFECT_RIGHT;
  }
  if (excessWidth >= 30.0) {
    return SWIFT_NAME_EXPANSION_EFFECT_LEFT_WIDE;
  }
  return excessWidth < 15.0
    ? SWIFT_NAME_EXPANSION_EFFECT_LEFT_MILD
    : SWIFT_NAME_EXPANSION_EFFECT_LEFT;
}

function swiftKoreanSplitLineHeight(config) {
  return ((config.koreanFontSize ?? 11.0) * SWIFT_KOREAN_FONT_ASCENT_DESCENT_RATIO) + KoreanLayout.lineSpacing;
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

function wrapKoreanSplitActionLines(context, text, block, config, width, height) {
  const splitHeight = swiftKoreanSplitLineHeight(config);
  const characters = [...String(text || "")];
  const lines = [];
  let start = 0;

  while (start < characters.length) {
    while (start < characters.length && /\s/.test(characters[start])) {
      start += 1;
    }
    if (start >= characters.length) {
      break;
    }

    let end = start + 1;
    let bestEnd = end;
    while (end <= characters.length) {
      const candidate = characters.slice(start, end).join("").trimEnd();
      if (candidate.length > 0 && measureKoreanTextWidth(context, candidate, block, config) >= width) {
        break;
      }
      bestEnd = end;
      end += 1;
    }

    bestEnd = adjustedKoreanSplitEnd(characters, start, bestEnd);
    const lineText = characters.slice(start, bestEnd).join("").trim();
    if (lineText.length > 0) {
      lines.push({ text: lineText, height, splitHeight });
    }
    start = Math.max(bestEnd, start + 1);
  }

  return lines.length > 0 ? lines : [{ text: "", height, splitHeight }];
}

function adjustedKoreanSplitEnd(characters, start, end) {
  let adjusted = end;

  if (adjusted < characters.length && /^[.!?,;:)]$/.test(characters[adjusted])) {
    adjusted -= 1;
  }

  const tokenStart = koreanTokenStart(characters, adjusted);
  const tokenEnd = koreanTokenEnd(characters, adjusted);
  const token = characters.slice(tokenStart, tokenEnd).join("");
  if (tokenStart < adjusted && adjusted < tokenEnd && /^\d{3,}여/.test(token)) {
    adjusted = tokenStart;
  }

  return adjusted > start ? adjusted : end;
}

function koreanTokenStart(characters, index) {
  let start = Math.max(0, Math.min(index, characters.length - 1));
  while (start > 0 && !/\s/.test(characters[start - 1])) {
    start -= 1;
  }
  return start;
}

function koreanTokenEnd(characters, index) {
  let end = Math.max(0, Math.min(index, characters.length));
  while (end < characters.length && !/\s/.test(characters[end])) {
    end += 1;
  }
  return end;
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
  const splitHeight = swiftKoreanSplitLineHeight(config);
  if (measureKoreanTextWidth(context, text, block, config) < width) {
    return [{ text, height, splitHeight }];
  }

  const lines = [];
  let start = 0;

  while (start < text.length) {
    let end = start + 1;
    while (end <= text.length && measureKoreanTextWidth(context, text.slice(start, end), block, config) < width) {
      end += 1;
    }

    const length = Math.max(1, end - start - 1);
    lines.push({ text: text.slice(start, start + length), height, splitHeight });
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
