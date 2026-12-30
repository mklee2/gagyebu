# 동기화 서버 (Cloudflare Worker + D1)

PC와 휴대폰이 같은 계정의 기록을 주고받기 위한 서버입니다. 서버에는 **암호화된 기록과 암호화된 마스터 키**만 저장되고, 비밀번호는 기기 밖으로 나가지 않습니다. 항목 ID도 해시해서 저장합니다.

## 1. 배포 (한 번만)

```bash
cd worker
npm install
npx wrangler login                       # Cloudflare 계정으로 로그인
npx wrangler d1 create gagyebu-sync      # 출력된 database_id를 wrangler.toml에 넣기
npx wrangler d1 execute gagyebu-sync --remote --file schema.sql
npx wrangler deploy
```

배포하면 `https://gagyebu-sync.<계정>.workers.dev` 같은 주소가 나옵니다.

## 2. 웹앱과 연결

GitHub 저장소 Settings → Secrets and variables → Actions → Variables 에서 `VITE_SYNC_URL` 을 위 주소로 추가하고 배포를 다시 실행합니다. 값이 없으면 동기화 기능만 꺼진 상태로 기존처럼 동작합니다.

## 3. 로컬에서 시험하기

```bash
cd worker
npx wrangler d1 execute gagyebu-sync --local --file schema.sql
npx wrangler dev --local --port 8787
```

웹앱은 `VITE_SYNC_URL=http://127.0.0.1:8787 npm run build` 로 빌드하면 이 서버에 연결됩니다.

## API 요약

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| GET | `/api/prelogin?username=` | 로그인 전 salt와 반복 횟수 조회 |
| POST | `/api/register` | 계정 등록 (검증값, 마스터 키 묶음) |
| POST | `/api/login` | 검증값으로 로그인, 토큰 발급 (5회 실패 시 잠금) |
| POST | `/api/credentials` | 비밀번호 변경 후 검증값과 마스터 키 묶음 갱신 |
| POST | `/api/push` | 변경된 기록 올리기 (최대 200개씩) |
| GET | `/api/pull?since=` | 마지막 위치 이후의 변경 내려받기 |

## 알아 둘 점

- 서버가 볼 수 있는 것: 아이디, 표시 이름, 기록 덩어리의 크기와 종류(지출·예산 등), 동기화 시각.
- 서버가 볼 수 없는 것: 비밀번호, 마스터 키, 금액·내용·항목 이름.
- 같은 항목을 두 기기에서 동시에 고치면 나중에 올라간 쪽이 이깁니다.
- 로그인 토큰은 90일 동안 유효하며, 만료되면 앱이 기기의 검증값으로 자동으로 다시 받습니다.
