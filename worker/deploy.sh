#!/usr/bin/env bash
# 동기화 서버를 Cloudflare에 배포하고, GitHub 저장소 변수 VITE_SYNC_URL을 설정한다.
# 사용법: 저장소 루트에서  bash worker/deploy.sh
# 필요: Cloudflare 로그인(npx wrangler login), GitHub CLI 로그인(gh auth login)
set -euo pipefail
cd "$(dirname "$0")"
REPO="${GITHUB_REPO:-mklee2/gagyebu}"

npm install --no-audit --no-fund

# 1) D1 데이터베이스 (이미 있으면 건너뜀)
if grep -q 'database_id = "local-dev"' wrangler.toml; then
  echo "== D1 생성"
  OUT="$(npx wrangler d1 create gagyebu-sync 2>&1 || true)"
  ID="$(printf '%s' "$OUT" | grep -oE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' | head -1 || true)"
  if [ -z "$ID" ]; then
    echo "D1 ID를 찾지 못했어요. 아래 출력을 확인해 wrangler.toml의 database_id를 직접 넣어 주세요:"
    printf '%s\n' "$OUT"
    exit 1
  fi
  sed -i.bak "s/database_id = \"local-dev\"/database_id = \"$ID\"/" wrangler.toml && rm -f wrangler.toml.bak
  echo "database_id = $ID"
fi

# 2) 스키마 적용 (IF NOT EXISTS라 여러 번 실행해도 안전)
echo "== 스키마 적용"
npx wrangler d1 execute gagyebu-sync --remote --file schema.sql

# 3) Worker 배포
echo "== Worker 배포"
DEPLOY_OUT="$(npx wrangler deploy 2>&1 | tee /dev/stderr)"
URL="$(printf '%s' "$DEPLOY_OUT" | grep -oE 'https://[a-zA-Z0-9.-]+\.workers\.dev' | head -1)"
if [ -z "$URL" ]; then
  echo "배포 주소를 찾지 못했어요. 위 출력의 주소를 확인해 주세요."
  exit 1
fi
echo "== 배포 주소: $URL"

# 4) 배포 확인
CODE="$(curl -s -o /dev/null -w '%{http_code}' "$URL/api/prelogin?username=none")"
echo "prelogin 확인 응답: $CODE (404가 정상)"

# 5) GitHub 저장소 변수 설정 후 Pages 재배포
if command -v gh >/dev/null 2>&1; then
  gh variable set VITE_SYNC_URL -R "$REPO" --body "$URL"
  gh workflow run deploy.yml -R "$REPO" --ref main
  echo "== Pages 재배포를 요청했어요 (gh run list -R $REPO 로 확인)"
else
  echo "gh가 없어요. 저장소 Settings → Variables에 VITE_SYNC_URL=$URL 을 직접 추가하고 Pages를 다시 배포해 주세요."
fi
echo "완료. 변경된 wrangler.toml을 커밋해 주세요."
