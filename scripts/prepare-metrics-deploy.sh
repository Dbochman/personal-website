#!/usr/bin/env bash
# Called only after validating the complete main push. Prepare a fixed set of
# public files, keeping the application revision and original build time.
set -euo pipefail

git fetch --no-tags --depth=1 https://github.com/Dbochman/dbochman.github.io.git refs/heads/main
tip=$(git rev-parse FETCH_HEAD)
out="${RUNNER_TEMP:?}/public-reports"
mkdir -p "$out/metrics"
git show "$tip:build-info.json" > "$out/build-info.json"
if ! node --input-type=module - "$out/build-info.json" <<'NODE'
import { readFileSync, writeFileSync } from 'node:fs';
const file = process.argv[2];
const build = JSON.parse(readFileSync(file, 'utf8'));
if (build.sha !== process.env.BASE_SHA) process.exit(1);
build.appSha ??= build.sha;
build.sha = process.env.GITHUB_SHA;
writeFileSync(file, JSON.stringify(build, null, 2) + '\n');
NODE
then
  # A skipped or failed earlier deployment may contain application changes.
  echo "::notice::Pages does not match the base. Rebuilding the complete site."
  exit 0
fi

if git diff --quiet "$BASE_SHA" "$GITHUB_SHA" -- docs/metrics/latest-multi-page.json; then
  node scripts/copy-metrics-to-public.js --reports-only
else
  node scripts/copy-metrics-to-public.js
  mkdir -p "$out/lighthouse-reports"
  cp public/lighthouse-reports/summary.json "$out/lighthouse-reports/"
fi
cp public/metrics/{ga4-blog-daily,ga4-history,github-billing-history,latest,search-console-history}.json "$out/metrics/"
echo "pages_tip=$tip" >> "$GITHUB_OUTPUT"
