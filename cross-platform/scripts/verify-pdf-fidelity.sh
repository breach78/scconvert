#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'USAGE'
Usage:
  verify-pdf-fidelity.sh <reference.pdf> <candidate.pdf> [output-dir]

Environment:
  SCONVERT_COMPARE_DPI=144    Rasterization DPI. Higher catches smaller shifts.
  PDFTOPPM=/path/to/pdftoppm  Optional Poppler pdftoppm override.
  PDFINFO=/path/to/pdfinfo    Optional Poppler pdfinfo override.
  PDFTOTEXT=/path/to/pdftotext Optional pdftotext override for text comparison.
  SCONVERT_COMPARE_TEXT=0     Disable optional text extraction comparison.
USAGE
}

if [[ $# -lt 2 || $# -gt 3 ]]; then
  usage >&2
  exit 2
fi

reference_pdf=$1
candidate_pdf=$2
output_dir=${3:-cross-platform/build/pdf-fidelity}
dpi=${SCONVERT_COMPARE_DPI:-144}

find_tool() {
  local override=$1
  local tool_name=$2

  if [[ -n "$override" ]]; then
    if [[ -x "$override" ]]; then
      printf '%s\n' "$override"
      return 0
    fi
    printf 'Configured %s is not executable: %s\n' "$tool_name" "$override" >&2
    return 1
  fi

  if command -v "$tool_name" >/dev/null 2>&1; then
    command -v "$tool_name"
    return 0
  fi

  printf 'Missing required tool: %s\n' "$tool_name" >&2
  return 1
}

pdftoppm=$(find_tool "${PDFTOPPM:-}" pdftoppm)
pdfinfo=$(find_tool "${PDFINFO:-}" pdfinfo)
pdftotext=${PDFTOTEXT:-}
if [[ -z "$pdftotext" ]] && command -v pdftotext >/dev/null 2>&1; then
  pdftotext=$(command -v pdftotext)
fi

if [[ ! -f "$reference_pdf" ]]; then
  printf 'Reference PDF does not exist: %s\n' "$reference_pdf" >&2
  exit 2
fi

if [[ ! -f "$candidate_pdf" ]]; then
  printf 'Candidate PDF does not exist: %s\n' "$candidate_pdf" >&2
  exit 2
fi

page_count() {
  "$pdfinfo" "$1" | awk '/^Pages:/ { print $2; exit }'
}

reference_pages=$(page_count "$reference_pdf")
candidate_pages=$(page_count "$candidate_pdf")

if [[ -z "$reference_pages" || -z "$candidate_pages" ]]; then
  printf 'Could not read page counts.\n' >&2
  exit 1
fi

rm -rf "$output_dir"
mkdir -p "$output_dir/reference" "$output_dir/candidate"

{
  printf 'reference=%s\n' "$reference_pdf"
  printf 'candidate=%s\n' "$candidate_pdf"
  printf 'dpi=%s\n' "$dpi"
  printf 'reference_pages=%s\n' "$reference_pages"
  printf 'candidate_pages=%s\n' "$candidate_pages"
} > "$output_dir/report.txt"

if [[ "$reference_pages" != "$candidate_pages" ]]; then
  printf 'FAIL page count differs: reference=%s candidate=%s\n' "$reference_pages" "$candidate_pages" | tee -a "$output_dir/report.txt" >&2
  exit 1
fi

"$pdftoppm" -r "$dpi" "$reference_pdf" "$output_dir/reference/page" >/dev/null
"$pdftoppm" -r "$dpi" "$candidate_pdf" "$output_dir/candidate/page" >/dev/null

find "$output_dir/reference" -name 'page-*.ppm' -type f | sort > "$output_dir/reference-pages.txt"
rendered_pages=$(wc -l < "$output_dir/reference-pages.txt" | tr -d ' ')

if [[ "$rendered_pages" != "$reference_pages" ]]; then
  printf 'FAIL rasterized page count differs from pdfinfo: pdfinfo=%s rendered=%s\n' "$reference_pages" "$rendered_pages" | tee -a "$output_dir/report.txt" >&2
  exit 1
fi

status=0
while IFS= read -r reference_page; do
  page_name=$(basename "$reference_page")
  candidate_page="$output_dir/candidate/$page_name"

  if [[ ! -f "$candidate_page" ]]; then
    printf 'FAIL missing candidate raster page: %s\n' "$page_name" | tee -a "$output_dir/report.txt" >&2
    status=1
    continue
  fi

  if cmp -s "$reference_page" "$candidate_page"; then
    printf 'PASS %s\n' "$page_name" >> "$output_dir/report.txt"
  else
    printf 'FAIL pixel mismatch: %s\n' "$page_name" | tee -a "$output_dir/report.txt" >&2
    status=1
  fi
done < "$output_dir/reference-pages.txt"

if [[ "${SCONVERT_COMPARE_TEXT:-1}" != "0" && -n "$pdftotext" && -x "$pdftotext" ]]; then
  "$pdftotext" -layout "$reference_pdf" "$output_dir/reference.txt"
  "$pdftotext" -layout "$candidate_pdf" "$output_dir/candidate.txt"

  if cmp -s "$output_dir/reference.txt" "$output_dir/candidate.txt"; then
    printf 'PASS extracted text\n' >> "$output_dir/report.txt"
  else
    printf 'FAIL extracted text mismatch\n' | tee -a "$output_dir/report.txt" >&2
    status=1
  fi
fi

if [[ "$status" -eq 0 ]]; then
  printf 'PASS pdf fidelity check\n' | tee -a "$output_dir/report.txt"
else
  printf 'FAIL pdf fidelity check. See %s\n' "$output_dir/report.txt" >&2
fi

exit "$status"
