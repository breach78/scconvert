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
        elements.push({ type: ElementType.SCENE_HEADING, text: content });
      }
      continue;
    }

    const uppercased = trimmed.toUpperCase();
    if (uppercased.startsWith("EXT.") || uppercased.startsWith("INT.")) {
      elements.push({ type: ElementType.SCENE_HEADING, text: trimmed });
      continue;
    }

    if (trimmed.startsWith("@")) {
      elements.push({ type: ElementType.CHARACTER, text: trimmed.slice(1) });
      continue;
    }

    if (trimmed.startsWith("(") && trimmed.endsWith(")")) {
      elements.push({ type: ElementType.PARENTHETICAL, text: trimmed });
      continue;
    }

    if (isTransition(trimmed)) {
      elements.push({ type: ElementType.TRANSITION, text: trimmed });
      continue;
    }

    const previous = elements[elements.length - 1];
    if (
      previous &&
      (previous.type === ElementType.CHARACTER || previous.type === ElementType.PARENTHETICAL)
    ) {
      elements.push({ type: ElementType.DIALOGUE, text: trimmed });
      continue;
    }

    elements.push({ type: ElementType.ACTION, text: trimmed });
  }

  return elements;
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
