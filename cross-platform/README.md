# Scenario Converter Cross-Platform Port

This directory is for the Windows/macOS local app port.

The target runtime is Electron, not Tauri. The output contract is stricter than normal UI compatibility: a rendered PDF must match the current macOS app output page-by-page. A single changed line break, page break, glyph position, or pixel is a failure.

## Why Electron

- Electron bundles Chromium/Skia, so Windows and macOS use the same browser PDF engine.
- Tauri uses the platform webview: WebKit on macOS and WebView2 on Windows. That makes exact PDF output harder to control.
- The app remains local. Source files are opened from disk and converted on the user's machine; no script text is uploaded to a server.

## Porting Order

1. Keep the current Swift app as the oracle renderer.
2. Generate reference PDFs from fixed fixtures.
3. Build the Electron renderer until candidate PDFs match the references with `scripts/verify-pdf-fidelity.sh`.
4. Only after the renderer matches, add editor UI and packaging.

Do not tune visible output by eye. Use the fidelity script.

## Fixture

- `fixtures/gildong-10.1.5-final.md` is the current long-form sample from the user.

## Fidelity Check

```bash
bash cross-platform/scripts/verify-pdf-fidelity.sh reference.pdf candidate.pdf
```

The script rasterizes both PDFs and compares every rendered page. It exits non-zero on any pixel difference.
