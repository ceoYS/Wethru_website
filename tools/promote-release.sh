#!/usr/bin/env bash
# 실배포용 결과물을 release 브랜치 작업 폴더에 옮깁니다. 커밋과 푸시는 하지 않습니다.
#   tools/promote-release.sh [작업 폴더]     기본값: ../wethru-release
#
# wethru.com은 GitHub Pages가 release 브랜치의 맨 위 폴더를 그대로 보여 줍니다.
# 이 브랜치를 그냥 머지하면 새 사이트는 wethru.com/v4/ 에만 생기고 첫 화면은 바뀌지 않습니다.
set -euo pipefail
cd "$(dirname "$0")/.."

BRANCH=release/wethru-v2-20261206
TARGET=${1:-../wethru-release}
stop() { printf '멈췄습니다: %s\n' "$1" >&2; exit 1; }

[ -e "$TARGET" ] && stop "작업 폴더가 이미 있습니다($TARGET). 지난번 작업이면 확인한 뒤 git worktree remove로 치우세요."
# 어느 커밋의 사이트가 올라갔는지 남도록, 커밋한 내용만 올립니다.
[ -z "$(git status --porcelain)" ] || stop "커밋하지 않은 변경이 있습니다. 커밋한 뒤 다시 실행하세요."
SOURCE=$(git rev-parse --short HEAD)

ALLOW_INDEX=1 node tools/build-site.mjs
node tools/check-site.mjs

git fetch origin "$BRANCH" || stop "release 브랜치를 가져오지 못했습니다. 네트워크와 GitHub 로그인을 확인하세요."
git worktree add -B "$BRANCH" "$TARGET" "origin/$BRANCH"

# 도메인 연결(CNAME)과 .nojekyll만 남기고 옛 사이트를 걷어 냅니다. 옛 파일은 git 기록에 남습니다.
git -C "$TARGET" rm -rq -- . ':!CNAME' ':!.nojekyll'
cp -R dist/. "$TARGET"/
rm "$TARGET/_redirects" # Cloudflare Pages 전용
git -C "$TARGET" add -A
# dist/를 미리보기용(noindex)으로 되돌려 둡니다. 실배포용 dist/가 미리보기에 올라가지 않게 합니다.
node tools/build-site.mjs >/dev/null || echo "dist/를 미리보기용으로 되돌리지 못했습니다. node tools/build-site.mjs를 직접 실행하세요." >&2

git -C "$TARGET" status --short | cut -c1 | sort | uniq -c
cat <<EOF

아직 공개되지 않았습니다. 확인한 뒤 아래 두 줄을 실행하면 wethru.com이 바뀝니다.
  git -C $TARGET commit -m "WeThru v5 실배포 ($SOURCE)"
  git -C $TARGET push origin $BRANCH

되돌리기: git -C $TARGET revert --no-edit HEAD && git -C $TARGET push origin $BRANCH
EOF
