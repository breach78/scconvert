# Scenario Converter Obsidian Plugin

This is the Obsidian plugin workspace for Scenario Converter.

The existing macOS app remains in the repository root. This plugin is separate because Obsidian plugins are TypeScript-based and use a different runtime.

## Development

```bash
npm install
npm run build:helper
npm run build
```

For local Obsidian testing, copy or symlink this folder into:

```text
<vault>/.obsidian/plugins/scenario-converter
```

Then enable "Scenario Converter" in Obsidian's Community plugins settings.

## Current Scope

- Use the local Swift PDF helper for high-fidelity output.
- Reuse the macOS app's parser and PDF generator code.
- Add commands:
  - `컨버팅 - 구형식`
  - `컨버팅 - 중앙 정렬식`
- Export the active note directly to PDF.
- Configure the same editable style options as the macOS app.

This is a local-only workflow. The Swift helper is required, so this is not suitable for mobile or ordinary community-plugin distribution.
