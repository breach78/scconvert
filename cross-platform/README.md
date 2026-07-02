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
3. Build the Electron renderer until candidate PDFs match the references with `scripts/verify-pdf-fidelity.js`.
4. Only after the renderer matches, add editor UI and packaging.

Do not tune visible output by eye. Use the fidelity script.

## Fixture

- `fixtures/gildong-10.1.5-final.md` is the current long-form sample from the user.
- To verify an external pasted sample against the committed fixture, run:

```bash
npm run verify:goal-sample -- --sample /path/to/pasted-text-1.txt
```

This compares the parsed screenplay elements for both output formats, so
parser-ignored raw differences such as trailing line spaces do not invalidate
the fixture.

## Fidelity Check

```bash
npm --prefix cross-platform run verify:pdf -- reference.pdf candidate.pdf
```

The script rasterizes both PDFs and compares every rendered page. It exits non-zero on any pixel difference.

## Cross-Platform CI Gate

The GitHub Actions workflow in `.github/workflows/pdf-fidelity.yml` builds a macOS packaged reference PDF, builds the Windows packaged app, exports the same fixture from the Windows executable, and compares the two PDFs pixel-by-pixel plus normalized extracted text.

After generating or downloading a macOS packaged reference PDF, the same Windows check can be run manually on Windows:

```powershell
npm run dist:win
npm run verify:windows-fidelity -- --reference build/mac-reference/candidate.pdf
```

On macOS, prepare a portable Windows verification directory with:

```bash
npm run dist:win
npm run prepare:windows-fidelity-kit
```

Then copy `build/windows-fidelity-kit` to Windows and run `.\verify-kit.ps1` in PowerShell.
The kit includes `manifest.json`; the PowerShell script checks SHA-256 and byte
size for the sample, reference PDF, Windows zip, and verifier before exporting.
It needs Poppler on Windows; Node.js is optional because the script falls back to
a PowerShell-native raster and normalized text comparison when Node.js is not installed.
Users can also run `verify-kit.cmd`, which launches the PowerShell verifier with
execution policy bypass and writes `windows-fidelity-console.log`.
The script also writes `windows-fidelity-result.json` so the PASS/FAIL result can
be sent back with the generated `candidate.pdf` and `report/report.txt`.
After receiving a returned Windows kit directory, verify the result on macOS with:

```bash
npm run verify:windows-result -- --result-dir /path/to/returned/windows-fidelity-kit
```

This check does not only trust the Windows report. It re-compares the returned
`candidate.pdf` against `reference.pdf` on macOS with pixel and normalized text
fidelity checks.

The workflow expects private URL secrets for the exact centered PDF fonts:

- `SCONVERT_REGULAR_FONT_URL`
- `SCONVERT_BOLD_FONT_URL`

For stronger verification, also set:

- `SCONVERT_REGULAR_FONT_SHA256`
- `SCONVERT_BOLD_FONT_SHA256`
