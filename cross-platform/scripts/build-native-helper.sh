#!/usr/bin/env bash
set -euo pipefail

script_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
app_dir=$(cd "$script_dir/.." && pwd)
repo_dir=$(cd "$app_dir/.." && pwd)
output_dir="$app_dir/build/bin"
output_path="$output_dir/scconvert-helper"

if ! command -v swiftc >/dev/null 2>&1; then
  printf 'Missing required tool: swiftc\n' >&2
  exit 1
fi

mkdir -p "$output_dir"

swiftc \
  "$repo_dir/convert scene/FormatType.swift" \
  "$repo_dir/convert scene/ScriptElement.swift" \
  "$repo_dir/convert scene/ScriptChangeStyle.swift" \
  "$repo_dir/convert scene/MarkdownParser.swift" \
  "$repo_dir/convert scene/LayoutConfig.swift" \
  "$repo_dir/convert scene/PDFGenerator.swift" \
  "$repo_dir/convert scene/CenteredPDFGenerator.swift" \
  "$repo_dir/convert scene/KoreanPDFGenerator.swift" \
  "$repo_dir/obsidian-plugin/helper/main.swift" \
  -o "$output_path"

printf 'Built native helper: %s\n' "$output_path"
