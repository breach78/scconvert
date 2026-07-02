const ElementType = Object.freeze({
  SCENE_HEADING: "sceneHeading",
  ACTION: "action",
  CHARACTER: "character",
  DIALOGUE: "dialogue",
  PARENTHETICAL: "parenthetical",
  TRANSITION: "transition",
  CENTERED: "centered",
  TITLE: "title",
  REVISION: "revision",
  DATE: "date",
  AUTHOR: "author",
  COMPANY: "company",
  CONTACT: "contact",
  COVER_TITLE: "coverTitle",
  COVER_VERSION: "coverVersion",
  COVER_DATE: "coverDate",
  COVER_AUTHOR: "coverAuthor",
  COVER_PRODUCTION: "coverProduction",
  COVER_CONTACT: "coverContact",
});

function parseMarkdown(source, options = {}) {
  const format = options.format ?? "centered";
  const sanitizedSource = stripNonPrintingControlCharacters(source);
  const text = options.stripFrontmatter === false ? sanitizedSource : stripFrontmatter(sanitizedSource);
  const lines = text.split(/\r\n|\n|\r/);
  const elements = [];
  let isSkippingExcludedSection = false;
  let hasClosedExcludedSection = false;

  for (const line of lines) {
    const trimmed = trimWhitespace(line);

    if (trimmed.length === 0) {
      continue;
    }

    if (trimmed.startsWith("^^^^")) {
      if (isSkippingExcludedSection) {
        hasClosedExcludedSection = true;
      }
      isSkippingExcludedSection = !isSkippingExcludedSection;
      continue;
    }

    if (isSkippingExcludedSection) {
      continue;
    }

    if (hasClosedExcludedSection && trimmed.startsWith("#")) {
      continue;
    }

    const coverElement = parseCoverElement(trimmed, format);
    if (coverElement) {
      if (format === "korean" || coverElement.text.length > 0) {
        elements.push(coverElement);
      }
      continue;
    }

    if (trimmed.startsWith(">") && trimmed.endsWith("<")) {
      elements.push({
        type: ElementType.CENTERED,
        text: trimmed.slice(1, -1).replaceAll("**", ""),
      });
      continue;
    }

    if (trimmed.startsWith(".")) {
      const content = trimWhitespace(trimmed.slice(1));
      if (content.length > 0) {
        elements.push(styledElement(ElementType.SCENE_HEADING, content));
      }
      continue;
    }

    const uppercased = trimmed.toUpperCase();
    if (uppercased.startsWith("EXT.") || uppercased.startsWith("INT.")) {
      elements.push(styledElement(ElementType.SCENE_HEADING, trimmed));
      continue;
    }

    if (trimmed.startsWith("@")) {
      elements.push(styledElement(ElementType.CHARACTER, trimmed.slice(1)));
      continue;
    }

    if (trimmed.startsWith("(") && trimmed.endsWith(")")) {
      elements.push(styledElement(ElementType.PARENTHETICAL, trimmed));
      continue;
    }

    if (isTransition(trimmed)) {
      elements.push(styledElement(ElementType.TRANSITION, trimmed));
      continue;
    }

    const previous = elements[elements.length - 1];
    if (
      previous &&
      (previous.type === ElementType.CHARACTER || previous.type === ElementType.PARENTHETICAL)
    ) {
      elements.push(styledElement(ElementType.DIALOGUE, trimmed));
      continue;
    }

    elements.push(styledElement(ElementType.ACTION, trimmed));
  }

  return elements;
}

function styledElement(type, sourceText) {
  const { text, textRuns } = parseInlineBold(sourceText);
  return textRuns.length > 0 ? { type, text, textRuns } : { type, text };
}

function parseInlineBold(sourceText) {
  const source = String(sourceText);
  const runs = [];
  const pattern = /\*\*([^*]+?)\*\*/g;
  let cursor = 0;
  let match;

  while ((match = pattern.exec(source)) !== null) {
    appendStyledRun(runs, source.slice(cursor, match.index), false);
    appendStyledRun(runs, match[1], true);
    cursor = match.index + match[0].length;
  }

  appendStyledRun(runs, source.slice(cursor), false);
  const text = runs.map((run) => run.text).join("");
  const hasBold = runs.some((run) => run.isBold);
  return { text, textRuns: hasBold ? runs : [] };
}

function appendStyledRun(runs, text, isBold) {
  if (!text) {
    return;
  }

  const last = runs[runs.length - 1];
  if (last?.isBold === isBold) {
    last.text += text;
    return;
  }

  runs.push({
    text,
    changeType: "unchanged",
    ...(isBold ? { isBold: true } : {}),
  });
}

function parseCoverElement(trimmed, format) {
  const mappings = [
    ["######", ElementType.CONTACT, ElementType.COVER_CONTACT],
    ["#####", ElementType.COMPANY, ElementType.COVER_PRODUCTION],
    ["####", ElementType.AUTHOR, ElementType.COVER_AUTHOR],
    ["###", ElementType.DATE, ElementType.COVER_DATE],
    ["##", ElementType.REVISION, ElementType.COVER_VERSION],
    ["#", ElementType.TITLE, ElementType.COVER_TITLE],
  ];

  for (const [prefix, centeredType, koreanType] of mappings) {
    if (trimmed.startsWith(prefix)) {
      return {
        type: format === "centered" ? centeredType : koreanType,
        text: trimWhitespace(trimmed.slice(prefix.length)),
      };
    }
  }

  return null;
}

function stripFrontmatter(source) {
  const normalized = source.replace(/^\uFEFF/, "");
  const lines = normalized.split(/\r\n|\n|\r/);

  if (lines[0]?.trim() !== "---") {
    return source;
  }

  const closingIndex = lines.slice(1).findIndex((line) => line.trim() === "---");
  if (closingIndex === -1) {
    return source;
  }

  return lines.slice(closingIndex + 2).join("\n");
}

function stripNonPrintingControlCharacters(source) {
  return String(source ?? "").replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
}

function isTransition(text) {
  if (text.endsWith(":")) {
    return true;
  }

  const uppercased = text.toUpperCase();
  return uppercased === "FADE IN" || uppercased === "FADE OUT";
}

function trimWhitespace(value) {
  return value.replace(/^[ \t\f\v]+|[ \t\f\v]+$/g, "");
}

module.exports = {
  ElementType,
  parseMarkdown,
  stripFrontmatter,
};
