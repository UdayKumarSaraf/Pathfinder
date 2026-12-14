#!/usr/bin/env bash
set -euo pipefail

# PathFinder Studio — Safe Production GitHub Push Script
# Target GitHub Account: https://github.com/udaykumarsaraf
# Usage:
#   bash deploy-github.sh
#   bash deploy-github.sh https://github.com/udaykumarsaraf/<custom-repo>.git main

REPO_URL="${1:-https://github.com/UdayKumarSaraf/Pathfinder.git}"
BRANCH="${2:-main}"

echo "==> [1/5] Verifying TypeScript lint & production build..."
npm run lint
npm run build

echo "==> [2/5] Initializing git repository if needed..."
if [ ! -d ".git" ]; then
  git init -b "$BRANCH"
else
  git checkout -B "$BRANCH"
fi

echo "==> [3/5] Staging files and checking secret & source safety..."
git add -A

if git diff --cached --name-only | grep -E '^\.env($|\.)' | grep -v '\.env\.example' >/dev/null 2>&1; then
  echo "ERROR: A secret .env file was staged! Removing from index and aborting push."
  git reset -- .env .env.local .env.production 2>/dev/null || true
  exit 1
fi

for required_file in src/data/sampleProfile.ts src/data/coursesCatalog.ts src/data/projectTemplates.ts src/data/qaReportData.ts; do
  if ! git ls-files --error-unmatch "$required_file" >/dev/null 2>&1; then
    echo "ERROR: Required source module '$required_file' is NOT tracked by git (check .gitignore)."
    exit 1
  fi
done

echo "==> [4/5] Creating release commit..."
if ! git diff --cached --quiet; then
  git commit -m "chore: deploy PathFinder Studio production release"
else
  echo "    Working tree already committed."
fi

echo "==> [5/5] Pushing '$BRANCH' to $REPO_URL..."
if git remote get-url origin >/dev/null 2>&1; then
  git remote set-url origin "$REPO_URL"
else
  git remote add origin "$REPO_URL"
fi

git push -u origin "$BRANCH"
echo "==> Success! PathFinder Studio pushed to $REPO_URL ($BRANCH)"
