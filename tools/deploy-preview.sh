#!/usr/bin/env bash
# 미리보기 배포. 빌드와 검사를 통과한 결과만 올립니다. 항상 noindex로 만듭니다.
#   tools/deploy-preview.sh
set -euo pipefail
cd "$(dirname "$0")/.."

PROJECT=wethru-v5-preview
BRANCH=preview-v5-20261225

ALLOW_INDEX=0 node tools/build-site.mjs
node tools/check-site.mjs
npx wrangler pages deploy dist --project-name "$PROJECT" --branch "$BRANCH"
echo "확인: https://$PROJECT.pages.dev"
