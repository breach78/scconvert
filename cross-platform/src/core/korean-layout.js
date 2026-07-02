const {
  KoreanLayout,
  PAGE,
  createDefaultConfig,
  koreanWidth,
  koreanXPosition,
} = require("./layout-config");

const RENDER_SAFETY_SLACK = 2.0;
const DIALOGUE_SAFETY_MARGIN = 20.0;
const CHARACTER_DIALOGUE_GAP = 8.0;
const PAGE_BREAK_REBALANCE_WIDTH_TOLERANCE = 0.0;
const KOREAN_QUANTITY_REBALANCE_WIDTH_TOLERANCE = 8.0;

function planKoreanLayout(elements, options = {}) {
  const config = createDefaultConfig(options.config);
  const measurer = options.measurer ?? createApproximateKoreanTextMeasurer(config);
  const bodyElements = elements.filter((element) => !isKoreanCoverElement(element.type));
  const state = {
    pages: [],
    cursorY: KoreanLayout.marginTop,
    pageNumber: 1,
    previousDialogueOverflow: 0,
    suppressNextDialogueSpacing: false,
    characterAlignment: config.koreanCharacterAlignment,
    sceneCounter: 0,
    isFirstPage: true,
  };
  let previousElementType = null;
  let index = 0;

  beginNewPage(state);

  while (index < bodyElements.length) {
    const sceneNumber = sceneNumberForElement(index, bodyElements, state);
    const block = processKoreanElement(index, bodyElements, sceneNumber, config);
    const spacing = spacingBefore(block.type, previousElementType, state.cursorY, state) +
      extraSpacingAfterOverflowingDialogue(block.type, previousElementType, state);
    const nextElementMinHeight = block.type === "sceneHeading"
      ? minimumProtectedHeightAfterScene(index + block.itemsConsumed, bodyElements, config, measurer)
      : 0;
    const measurement = measureKoreanBlock(block, measurer, config);
    const height = measurement.height;
    const availableHeight = PAGE.height - KoreanLayout.marginBottom - state.cursorY - spacing;

    if (block.type === "action" && height > availableHeight && availableHeight > 0) {
      state.cursorY += spacing;
      const splitLines = typeof measurer.wrapSplitLines === "function"
        ? applyKoreanLineAdvances(measurer.wrapSplitLines(block))
        : measurement.lines;
      drawSplittableKoreanElement(block, state, splitLines, measurer);
    } else {
      if (state.cursorY + spacing + height + nextElementMinHeight > PAGE.height - KoreanLayout.marginBottom) {
        beginNewPage(state);
      } else {
        state.cursorY += spacing;
      }

      drawKoreanBlock(block, state, measurement);
    }

    previousElementType = block.type;
    state.suppressNextDialogueSpacing = shouldSuppressNextDialogueSpacing(block);
    index += block.itemsConsumed;
  }

  return {
    pageWidth: PAGE.width,
    pageHeight: PAGE.height,
    pages: state.pages,
  };
}

function beginNewPage(state) {
  if (!state.isFirstPage) {
    state.pageNumber += 1;
  }

  state.pages.push({
    number: state.pageNumber,
    items: [],
  });
  state.cursorY = KoreanLayout.marginTop;
  state.isFirstPage = false;
}

function sceneNumberForElement(index, elements, state) {
  const element = elements[index];
  if (element.type !== "sceneHeading") {
    return null;
  }

  if (element.sceneNumberOverride != null) {
    state.sceneCounter = Math.max(state.sceneCounter, element.sceneNumberOverride);
    return element.sceneNumberOverride;
  }

  if (isDeletedSceneHeadingRevision(index, elements)) {
    return state.sceneCounter + 1;
  }

  if (element.changeType !== "deleted") {
    state.sceneCounter += 1;
    return state.sceneCounter;
  }

  return null;
}

function processKoreanElement(index, elements, sceneNumber, config) {
  const element = elements[index];

  if (element.type === "character") {
    return createKoreanDialogueBlock(index, elements, config);
  }

  const text = textForKoreanElement(element, sceneNumber);
  return {
    element,
    itemsConsumed: 1,
    text,
    type: element.type,
    width: koreanWidth(element.type),
    x: koreanXPosition(element.type),
  };
}

function createKoreanDialogueBlock(startIndex, elements, config) {
  const characterElement = elements[startIndex];
  const nameGeometry = characterNameGeometry(config);
  const dialogueParts = [];
  let currentIndex = startIndex + 1;

  while (currentIndex < elements.length) {
    const nextElement = elements[currentIndex];
    if (nextElement.type !== "dialogue" && nextElement.type !== "parenthetical") {
      break;
    }
    dialogueParts.push(nextElement.text);
    currentIndex += 1;
  }

  return {
    element: { ...characterElement, type: "dialogue" },
    itemsConsumed: currentIndex - startIndex,
    type: "dialogue",
    nameAlign: config.koreanCharacterAlignment === "left" ? "left" : "right",
    nameText: characterElement.text,
    dialogueText: dialogueParts.join(" "),
    nameX: nameGeometry.x,
    nameWidth: nameGeometry.width,
    textX: KoreanLayout.dialogueIndent,
    textWidth: PAGE.width - KoreanLayout.dialogueIndent - KoreanLayout.dialogueRight,
    width: PAGE.width - DIALOGUE_SAFETY_MARGIN - KoreanLayout.dialogueRight,
    x: DIALOGUE_SAFETY_MARGIN,
  };
}

function characterNameGeometry(config) {
  const anchor = KoreanLayout.dialogueIndent - CHARACTER_DIALOGUE_GAP;

  if (config.koreanCharacterAlignment === "left") {
    return {
      x: KoreanLayout.characterLeftAligned,
      width: anchor - KoreanLayout.characterLeftAligned,
    };
  }

  return {
    x: KoreanLayout.actionLeft,
    width: anchor - KoreanLayout.actionLeft,
  };
}

function spacingBefore(currentType, previousElementType, cursorY, state) {
  if (isFirstLineOfPage(cursorY)) {
    return 0;
  }
  if (currentType === "sceneHeading") {
    return KoreanLayout.paragraphSpacing * 2.5;
  }
  if (previousElementType === "dialogue" && currentType === "dialogue") {
    return state.suppressNextDialogueSpacing ? 0 : KoreanLayout.lineSpacing;
  }
  return KoreanLayout.paragraphSpacing;
}

function shouldSuppressNextDialogueSpacing(block) {
  return block.type === "dialogue" && /\(이어서\)/.test(block.nameText ?? "");
}

function minimumProtectedHeightAfterScene(index, elements, config, measurer) {
  if (index >= elements.length) {
    return 0;
  }

  const nextBlock = processKoreanElement(index, elements, null, config);
  const nextHeight = measureKoreanBlock(nextBlock, measurer, config).height;
  const maxContentHeight = PAGE.height - KoreanLayout.marginTop - KoreanLayout.marginBottom;
  const minimumHeight = nextBlock.type === "action" && nextHeight > maxContentHeight
    ? (config.koreanFontSize ?? 11.0) * 2.4
    : nextHeight;

  return KoreanLayout.paragraphSpacing + minimumHeight;
}

function drawKoreanBlock(block, state, measurement) {
  const height = measurement.height;
  const drawHeight = height + RENDER_SAFETY_SLACK;
  const visualHeight = visualKoreanBlockHeight(block, measurement);
  currentPage(state).items.push({
    ...block,
    kind: block.type === "dialogue" ? "dialogueBlock" : "block",
    lines: measurement.lines,
    nameLines: measurement.nameLines,
    dialogueLines: measurement.dialogueLines,
    dialogueTopOffset: measurement.dialogueTopOffset,
    top: state.cursorY,
    height,
    drawHeight,
  });
  state.cursorY += height;
  state.previousDialogueOverflow = block.type === "dialogue"
    ? Math.max(0, visualHeight - height)
    : 0;
}

function extraSpacingAfterOverflowingDialogue(currentType, previousElementType, state) {
  return state.characterAlignment === "left" && previousElementType === "dialogue" && currentType === "transition"
    ? state.previousDialogueOverflow
    : 0;
}

function visualKoreanBlockHeight(block, measurement) {
  if (block.type !== "dialogue") {
    return measurement.height;
  }

  return Math.max(
    sumLineHeights(measurement.nameLines ?? []),
    (measurement.dialogueTopOffset ?? 0) + sumLineHeights(measurement.dialogueLines ?? [])
  );
}

function drawSplittableKoreanElement(block, state, lines, measurer) {
  for (let line of lines) {
    const lineHeight = line.splitHeight ?? line.height;

    if (state.cursorY + lineHeight > PAGE.height - KoreanLayout.marginBottom) {
      line = rebalanceKoreanPageBreakLine(block, state, line, measurer);
      beginNewPage(state);
    }

    currentPage(state).items.push({
      ...block,
      kind: "line",
      text: line.text,
      top: state.cursorY,
      height: lineHeight,
      drawHeight: lineHeight + RENDER_SAFETY_SLACK,
    });
    state.cursorY += lineHeight;
  }
}

function rebalanceKoreanPageBreakLine(block, state, line, measurer) {
  if (block.type !== "action" || typeof measurer.measureText !== "function") {
    return line;
  }

  const page = currentPage(state);
  const previous = page.items[page.items.length - 1];
  if (!previous || previous.kind !== "line" || previous.type !== "action" || !line.text) {
    return line;
  }

  const source = String(line.text).trimStart();
  if (!/^[가-힣]/.test(source)) {
    return line;
  }

  const separator = previous.text.endsWith(" ") ? "" : " ";
  let best = null;
  for (let length = 1; length < source.length; length += 1) {
    const head = source.slice(0, length);
    const tail = source.slice(length).trimStart();
    if (!/^[가-힣]/.test(tail)) {
      continue;
    }
    const candidate = `${previous.text}${separator}${head}`;
    const tolerance = pageBreakRebalanceWidthTolerance(head, tail);
    if (measurer.measureText(block, candidate) >= block.width + tolerance) {
      break;
    }
    best = {
      head,
      text: tail,
    };
  }

  if (!best || best.text.length === 0) {
    return line;
  }

  previous.text = `${previous.text}${separator}${best.head}`;
  return {
    ...line,
    text: best.text,
  };
}

function pageBreakRebalanceWidthTolerance(head, tail) {
  return /^(수백|수천|수만)$/.test(head) && /^[의이가은는을를]/.test(tail)
    ? KOREAN_QUANTITY_REBALANCE_WIDTH_TOLERANCE
    : PAGE_BREAK_REBALANCE_WIDTH_TOLERANCE;
}

function measureKoreanBlock(block, measurer, config = createDefaultConfig({ formatType: "korean" })) {
  if (block.type === "dialogue") {
    const nameLines = applyKoreanLineAdvances(measurer.wrapLines({
      ...block,
      isDialogueName: true,
      text: block.nameText,
      type: "character",
      width: block.nameWidth,
    }));
    const dialogueLines = applyKoreanLineAdvances(measurer.wrapLines({
      ...block,
      text: block.dialogueText,
      width: block.textWidth,
    }));
    return {
      dialogueLines,
      dialogueTopOffset: nameLines[0]?.dialogueTopOffset ?? 0,
      height: measurer.measureBlock(block),
      nameLines,
    };
  }

  const lines = applyKoreanLineAdvances(measurer.wrapLines(block));
  return {
    height: measurer.measureBlock(block),
    lines,
  };
}

function applyKoreanLineAdvances(lines) {
  return lines.map((line, index) => ({
    ...line,
    height: line.height + (index < lines.length - 1 ? KoreanLayout.lineSpacing : 0),
  }));
}

function sumLineHeights(lines) {
  return lines.reduce((sum, line) => sum + line.height, 0);
}

function createApproximateKoreanTextMeasurer(config = createDefaultConfig({ formatType: "korean" })) {
  const fontSize = config.koreanFontSize ?? 11.0;
  const lineHeight = Math.ceil(fontSize * 1.18);
  const characterWidth = fontSize * 0.62;

  return {
    measureBlock(block) {
      if (block.type === "dialogue") {
        return Math.max(
          lineHeight,
          this.wrapLines({ ...block, text: block.dialogueText, width: block.textWidth }).length * lineHeight
        );
      }
      return this.wrapLines(block).length * lineHeight;
    },
    measureText(block, text) {
      return String(text).length * characterWidth;
    },
    wrapLines(block) {
      const width = block.width ?? koreanWidth(block.type);
      const text = block.text ?? "";
      const words = text.split(/\s+/).filter(Boolean);
      const lines = [];
      let line = "";

      for (const word of words) {
        const candidate = line.length > 0 ? `${line} ${word}` : word;
        if (line.length === 0 || candidate.length * characterWidth <= width) {
          line = candidate;
        } else {
          lines.push({ text: line, height: lineHeight });
          line = word;
        }
      }

      if (line.length > 0) {
        lines.push({ text: line, height: lineHeight });
      }

      return lines.length > 0 ? lines : [{ text: "", height: lineHeight }];
    },
  };
}

function textForKoreanElement(element, sceneNumber) {
  if (element.type === "sceneHeading") {
    const prefix = sceneNumber != null ? `${sceneNumber}. ` : "";
    return `${prefix}${element.text.toUpperCase()}`;
  }
  return element.type === "transition"
    ? element.text.toUpperCase()
    : element.text;
}

function isDeletedSceneHeadingRevision(index, elements) {
  const element = elements[index];
  const nextElement = elements[index + 1];
  return (
    element?.type === "sceneHeading" &&
    element.changeType === "deleted" &&
    nextElement?.type === "sceneHeading" &&
    nextElement.changeType === "added"
  );
}

function isFirstLineOfPage(cursorY) {
  return Math.abs(cursorY - KoreanLayout.marginTop) < 0.5;
}

function currentPage(state) {
  return state.pages[state.pages.length - 1];
}

function isKoreanCoverElement(type) {
  return [
    "coverTitle",
    "coverVersion",
    "coverDate",
    "coverAuthor",
    "coverProduction",
    "coverContact",
  ].includes(type);
}

module.exports = {
  createApproximateKoreanTextMeasurer,
  planKoreanLayout,
};
