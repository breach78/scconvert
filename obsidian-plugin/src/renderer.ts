import type { ScenarioElement } from "./parser";
import type { ScenarioConverterSettings, ScenarioFormat } from "./settings";

const coverTypes = new Set([
  "title",
  "revision",
  "date",
  "author",
  "company",
  "contact"
]);

export interface RenderOptions {
  format: ScenarioFormat;
  settings: ScenarioConverterSettings;
}

export function renderScenarioHtml(elements: ScenarioElement[], options: RenderOptions): string {
  const cover = elements.filter((element) => coverTypes.has(element.type));
  const script = elements.filter((element) => !coverTypes.has(element.type));

  const parts = [
    `<article class="scenario-converter-preview sc-format-${options.format}" style="${renderInlineVariables(options)}">`,
    renderCover(cover),
    renderScript(script, options),
    "</article>"
  ];

  return parts.join("");
}

function renderCover(elements: ScenarioElement[]): string {
  if (elements.length === 0) {
    return "";
  }

  const rows = elements
    .map((element) => `<div class="sc-cover sc-${element.type}">${escapeHtml(element.text)}</div>`)
    .join("");

  return `<section class="sc-page sc-cover-page">${rows}</section>`;
}

export function renderFullDocumentHtml(elements: ScenarioElement[], options: RenderOptions): string {
  return [
    "<!doctype html>",
    "<html>",
    "<head>",
    "<meta charset=\"utf-8\">",
    "<title>Scenario Converter PDF</title>",
    "<style>",
    renderDocumentCss(options),
    "</style>",
    "</head>",
    "<body>",
    renderScenarioHtml(elements, options),
    "</body>",
    "</html>"
  ].join("");
}

function renderInlineVariables(options: RenderOptions): string {
  const fontSize = options.format === "centered"
    ? options.settings.centeredFontSize
    : options.settings.koreanFontSize;
  const characterWeight = options.format === "centered"
    ? options.settings.centeredIsCharacterBold
    : options.settings.koreanIsCharacterBold;
  const sceneWeight = options.format === "centered"
    ? options.settings.centeredIsSceneHeadingBold
    : options.settings.koreanIsSceneBold;
  const koreanCharacterAlign = options.settings.koreanCharacterAlignment === "left" ? "left" : "right";
  const koreanCharacterMargin = koreanCharacterAlign === "left" ? "4%" : "0";

  return [
    `--sc-font-size:${fontSize}pt`,
    `--sc-character-weight:${characterWeight ? 700 : 400}`,
    `--sc-scene-weight:${sceneWeight ? 700 : 400}`,
    `--sc-korean-character-align:${koreanCharacterAlign}`,
    `--sc-korean-character-margin:${koreanCharacterMargin}`
  ].join(";");
}

function renderScript(elements: ScenarioElement[], options: RenderOptions): string {
  const rows = elements.map((element, index) => renderElement(element, index, options)).join("");
  return `<section class="sc-page sc-script-page">${rows}</section>`;
}

function renderElement(element: ScenarioElement, index: number, options: RenderOptions): string {
  const text = escapeHtml(element.text);

  switch (element.type) {
    case "sceneHeading":
      return renderSceneHeading(text, index, options);
    case "character":
      return `<p class="sc-line sc-character">${text}</p>`;
    case "dialogue":
      return `<p class="sc-line sc-dialogue">${text}</p>`;
    case "parenthetical":
      return `<p class="sc-line sc-parenthetical">${text}</p>`;
    case "transition":
      return `<p class="sc-line sc-transition">${text}</p>`;
    case "centered":
      return `<p class="sc-line sc-centered">${text}</p>`;
    default:
      return `<p class="sc-line sc-action">${text}</p>`;
  }
}

function renderSceneHeading(text: string, index: number, options: RenderOptions): string {
  if (options.format !== "centered" || !options.settings.centeredShowRightSceneNumber) {
    return `<p class="sc-line sc-scene-heading">${text}</p>`;
  }

  return [
    "<p class=\"sc-line sc-scene-heading sc-numbered-scene\">",
    `<span class="sc-scene-number sc-left-number">${index + 1}</span>`,
    `<span>${text}</span>`,
    `<span class="sc-scene-number sc-right-number">${index + 1}</span>`,
    "</p>"
  ].join("");
}

export function renderDocumentCss(options: RenderOptions): string {
  const characterWeight = options.format === "centered"
    ? options.settings.centeredIsCharacterBold
    : options.settings.koreanIsCharacterBold;
  const sceneWeight = options.format === "centered"
    ? options.settings.centeredIsSceneHeadingBold
    : options.settings.koreanIsSceneBold;
  const koreanCharacterAlign = options.settings.koreanCharacterAlignment === "left" ? "left" : "right";

  return `
@page {
  size: A4;
  margin: 0;
}

body {
  margin: 0;
  color: #000;
  background: #fff;
  font-family: "Courier New", monospace;
}

.scenario-converter-preview {
  --sc-font-size: ${options.format === "centered" ? options.settings.centeredFontSize : options.settings.koreanFontSize}pt;
  font-size: var(--sc-font-size);
  line-height: 1.45;
}

.sc-page {
  box-sizing: border-box;
  width: 210mm;
  min-height: 297mm;
  margin: 0 auto;
  padding: 25mm 25mm;
  page-break-after: always;
  background: #fff;
}

.sc-cover-page {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 12px;
  text-align: center;
}

.sc-line {
  margin: 0 0 10px;
  white-space: pre-wrap;
}

.sc-scene-heading {
  font-weight: ${sceneWeight ? 700 : 400};
  text-transform: uppercase;
}

.sc-character {
  margin-left: ${options.format === "centered" ? "42%" : koreanCharacterAlign === "left" ? "4%" : "0"};
  text-align: ${options.format === "korean" ? koreanCharacterAlign : "left"};
  font-weight: ${characterWeight ? 700 : 400};
}

.sc-dialogue {
  margin-left: ${options.format === "centered" ? "25%" : "0"};
  max-width: ${options.format === "centered" ? "50%" : "72%"};
}

.sc-parenthetical {
  margin-left: ${options.format === "centered" ? "32%" : "8%"};
  max-width: ${options.format === "centered" ? "42%" : "68%"};
}

.sc-transition {
  text-align: right;
}

.sc-centered {
  text-align: center;
}

.sc-numbered-scene {
  display: grid;
  grid-template-columns: 32px 1fr 32px;
  gap: 8px;
}

.sc-scene-number {
  font-weight: 400;
}
`;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\"", "&quot;");
}
