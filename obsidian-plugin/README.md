# Scenario Converter Obsidian Plugin

This is the Obsidian plugin workspace for Scenario Converter.

The existing macOS app remains in the repository root. This plugin is separate because Obsidian plugins are TypeScript-based and use a different runtime.

## Development

```bash
npm install
npm run build
```

For local Obsidian testing, copy or symlink this folder into:

```text
<vault>/.obsidian/plugins/scenario-converter
```

Then enable "Scenario Converter" in Obsidian's Community plugins settings.

## Current Scope

- Parse the same basic scenario markup as the macOS app.
- Ignore leading Obsidian YAML frontmatter.
- Exclude `^^^^ ... ^^^^` note blocks.
- Ignore `#` through `######` synopsis headings after the first excluded note block closes.
- Add commands:
  - `컨버팅 - 구형식`
  - `컨버팅 - 중앙 정렬식`
- Preview the active note as screenplay HTML.
- Export the preview to PDF from the preview modal.
- Configure the same editable style options as the macOS app.

Precise Hollywood/Korean PDF layout is intentionally not implemented here yet.
