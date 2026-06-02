export type ScenarioElementType =
  | "sceneHeading"
  | "action"
  | "character"
  | "dialogue"
  | "parenthetical"
  | "transition"
  | "centered"
  | "title"
  | "revision"
  | "date"
  | "author"
  | "company"
  | "contact";

export interface ScenarioElement {
  type: ScenarioElementType;
  text: string;
}

const coverPrefixes: Array<[string, ScenarioElementType]> = [
  ["######", "contact"],
  ["#####", "company"],
  ["####", "author"],
  ["###", "date"],
  ["##", "revision"],
  ["#", "title"]
];

export function parseScenario(text: string): ScenarioElement[] {
  const elements: ScenarioElement[] = [];
  const content = stripFrontmatter(text);
  let isSkippingExcludedSection = false;
  let hasClosedExcludedSection = false;

  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();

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

    const coverElement = parseCoverElement(trimmed);
    if (coverElement) {
      elements.push(coverElement);
      continue;
    }

    if (trimmed.startsWith(">") && trimmed.endsWith("<")) {
      elements.push({
        type: "centered",
        text: trimmed.slice(1, -1).replace(/\*\*/g, "")
      });
      continue;
    }

    if (trimmed.startsWith(".")) {
      const text = trimmed.slice(1).trim();
      if (text.length > 0) {
        elements.push({ type: "sceneHeading", text });
      }
      continue;
    }

    const uppercased = trimmed.toUpperCase();
    if (uppercased.startsWith("EXT.") || uppercased.startsWith("INT.")) {
      elements.push({ type: "sceneHeading", text: trimmed });
      continue;
    }

    if (trimmed.startsWith("@")) {
      elements.push({ type: "character", text: trimmed.slice(1) });
      continue;
    }

    if (trimmed.startsWith("(") && trimmed.endsWith(")")) {
      elements.push({ type: "parenthetical", text: trimmed });
      continue;
    }

    if (trimmed.endsWith(":")) {
      elements.push({ type: "transition", text: trimmed });
      continue;
    }

    const previous = elements.at(-1);
    if (previous?.type === "character" || previous?.type === "parenthetical") {
      elements.push({ type: "dialogue", text: trimmed });
      continue;
    }

    elements.push({ type: "action", text: trimmed });
  }

  return elements;
}

function stripFrontmatter(text: string): string {
  const normalized = text.replace(/^\uFEFF/, "");
  const lines = normalized.split(/\r?\n/);

  if (lines[0]?.trim() !== "---") {
    return text;
  }

  const closingIndex = lines.findIndex((line, index) => index > 0 && line.trim() === "---");
  if (closingIndex === -1) {
    return text;
  }

  return lines.slice(closingIndex + 1).join("\n");
}

function parseCoverElement(line: string): ScenarioElement | null {
  for (const [prefix, type] of coverPrefixes) {
    if (line.startsWith(prefix)) {
      const text = line.slice(prefix.length).trim();
      return text.length > 0 ? { type, text } : null;
    }
  }

  return null;
}
