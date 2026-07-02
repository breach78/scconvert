const {
  PAGE,
  CenteredLayout,
  centeredParagraphSpacing,
  centeredWidth,
  centeredXPosition,
  createDefaultConfig,
} = require("./layout-config");

const RENDER_SAFETY_SLACK = 2.0;

function planCenteredLayout(elements, options = {}) {
  const config = createDefaultConfig(options.config);
  const measurer = options.measurer ?? createApproximateTextMeasurer(config);
  const bodyElements = elements.filter((element) => !isCenteredCoverElement(element.type));
  const state = {
    pages: [],
    cursorY: CenteredLayout.marginTop,
    pageNumber: 1,
    sceneCounter: 0,
    isFirstPage: true,
  };

  beginNewPage(state);

  bodyElements.forEach((element, index) => {
    processElement(element, index, bodyElements, state, config, measurer);
  });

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
  state.cursorY = CenteredLayout.marginTop;
  state.isFirstPage = false;
}

function processElement(element, index, elements, state, config, measurer) {
  const width = centeredWidth(element.type);
  const x = centeredXPosition(element.type);
  const spacing = isTopOfPage(state.cursorY)
    ? 0.0
    : centeredParagraphSpacing(config);
  const actualSpacing = element.type === "dialogue" || element.type === "parenthetical"
    ? 0.0
    : spacing;

  let sceneNumber = null;
  if (element.type === "sceneHeading") {
    if (element.sceneNumberOverride != null) {
      sceneNumber = element.sceneNumberOverride;
      state.sceneCounter = Math.max(state.sceneCounter, element.sceneNumberOverride);
    } else if (isDeletedSceneHeadingRevision(index, elements)) {
      sceneNumber = state.sceneCounter + 1;
    } else if (element.changeType !== "deleted") {
      state.sceneCounter += 1;
      sceneNumber = state.sceneCounter;
    }
  }

  if (element.type === "character") {
    const blockHeight = centeredDialogueBlockHeight(index, elements, measurer);
    const availableHeight = PAGE.height - CenteredLayout.marginBottom - state.cursorY;
    const maxPageContentHeight = PAGE.height - CenteredLayout.marginTop - CenteredLayout.marginBottom;

    if (blockHeight <= maxPageContentHeight && actualSpacing + blockHeight > availableHeight) {
      beginNewPage(state);
    } else {
      state.cursorY += actualSpacing;
    }

    drawUnsplittableElement(element, state, measurer, x, width, null);
    return;
  }

  if (element.type === "sceneHeading") {
    const headingHeight = elementHeight(element, measurer);
    const nextProtectedHeight = protectedHeightAfterSceneHeading(index, elements, config, measurer);

    if (
      state.cursorY + actualSpacing + headingHeight + nextProtectedHeight >
      PAGE.height - CenteredLayout.marginBottom
    ) {
      beginNewPage(state);
    } else {
      state.cursorY += actualSpacing;
    }

    drawUnsplittableElement(element, state, measurer, x, width, sceneNumber);
    return;
  }

  state.cursorY += actualSpacing;
  drawSplittableElement(element, state, measurer, x, width);
}

function drawUnsplittableElement(element, state, measurer, x, width, sceneNumber) {
  const height = elementHeight(element, measurer);
  const pdfY = PAGE.height - state.cursorY - height - RENDER_SAFETY_SLACK;
  currentPage(state).items.push({
    kind: "block",
    element,
    x,
    top: state.cursorY,
    pdfY,
    width,
    height,
    drawHeight: height + RENDER_SAFETY_SLACK,
    sceneNumber,
  });
  state.cursorY += height;
}

function drawSplittableElement(element, state, measurer, x, width) {
  const lines = measurer.wrapLines(element, width);

  for (const line of lines) {
    const lineHeight = Math.ceil(line.height + CenteredLayout.lineSpacing);
    const availableHeight = PAGE.height - CenteredLayout.marginBottom - state.cursorY;

    if (availableHeight < lineHeight + RENDER_SAFETY_SLACK) {
      beginNewPage(state);
    }

    const pdfY = PAGE.height - state.cursorY - lineHeight - RENDER_SAFETY_SLACK;
    currentPage(state).items.push({
      kind: "line",
      element,
      text: line.text,
      x,
      top: state.cursorY,
      pdfY,
      width,
      height: lineHeight,
      drawHeight: lineHeight + RENDER_SAFETY_SLACK,
    });
    state.cursorY += lineHeight;
  }
}

function protectedHeightAfterSceneHeading(index, elements, config, measurer) {
  const nextIndex = index + 1;
  if (nextIndex >= elements.length) {
    return 0;
  }

  const nextElement = elements[nextIndex];
  const nextSpacing = nextElement.type === "dialogue" || nextElement.type === "parenthetical"
    ? 0.0
    : centeredParagraphSpacing(config);
  const maxContentHeight = PAGE.height - CenteredLayout.marginTop - CenteredLayout.marginBottom;
  const blockHeight = nextElement.type === "character"
    ? centeredDialogueBlockHeight(nextIndex, elements, measurer)
    : elementHeight(nextElement, measurer);
  const protectedContentHeight = blockHeight <= maxContentHeight
    ? blockHeight
    : Math.min(blockHeight, (config.centeredFontSize ?? 12.0) * 2.4);

  return nextSpacing + protectedContentHeight;
}

function centeredDialogueBlockHeight(startIndex, elements, measurer) {
  let height = elementHeight(elements[startIndex], measurer);
  let nextIndex = startIndex + 1;

  while (nextIndex < elements.length) {
    const nextElement = elements[nextIndex];
    if (nextElement.type === "dialogue" || nextElement.type === "parenthetical") {
      height += elementHeight(nextElement, measurer);
      nextIndex += 1;
    } else {
      break;
    }
  }

  return height;
}

function elementHeight(element, measurer) {
  return measurer.measureBlock(element, centeredWidth(element.type));
}

function createApproximateTextMeasurer(config = createDefaultConfig()) {
  const fontSize = config.centeredFontSize ?? 12.0;
  const lineHeight = Math.ceil(fontSize * 1.2);
  const characterWidth = fontSize * 0.62;

  return {
    measureBlock(element, width) {
      return this.wrapLines(element, width).reduce((sum, line) => sum + Math.ceil(line.height), 0);
    },
    wrapLines(element, width) {
      const text = transformText(element, config);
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

function transformText(element, config) {
  if (element.type === "sceneHeading" || element.type === "transition") {
    return element.text.toUpperCase();
  }
  return element.text;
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

function isTopOfPage(cursorY) {
  return Math.abs(cursorY - CenteredLayout.marginTop) < 1.0;
}

function currentPage(state) {
  return state.pages[state.pages.length - 1];
}

function isCenteredCoverElement(type) {
  return ["title", "revision", "date", "author", "company", "contact"].includes(type);
}

module.exports = {
  createApproximateTextMeasurer,
  planCenteredLayout,
};
