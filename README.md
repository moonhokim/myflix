# Myflix

Netflix 스타일의 영화·드라마 추천 MVP입니다. `frontend/`와 `backend/`를 독립적으로 실행하며, Supabase와 TMDB 키가 없는 개발 환경에서도 샘플 콘텐츠로 화면을 확인할 수 있습니다.

## 프로젝트 구조

```text
frontend/  Next.js App Router UI
backend/   Express REST API 및 외부 서비스 연동
supabase/  SQL 스키마, RLS 정책, 샘플 데이터
```

## 실행

각 폴더에서 별도 터미널을 열어 실행합니다.

```bash
cd backend
npm install
copy .env.local.example .env.local
npm run dev

cd frontend
npm install
copy .env.local.example .env.local
npm run dev
```

웹 앱은 `http://localhost:3000`, API는 `http://localhost:4000`입니다.

### 한국·해외 시청 옵션

- 작품 상세의 **시청 가능한 곳**에서 시청 국가를 선택합니다. 한국이 기본이며, 해외 국가는 해당 작품에 대한 제공처 정보가 있을 때 목록에 표시됩니다.
- **무료**와 **광고 포함 무료**는 구독·대여·구매와 구분됩니다. **무료 시청 옵션 보기**는 선택한 국가의 TMDB 작품 시청 안내 페이지를 새 탭으로 엽니다.
- 시청 정보는 JustWatch가 제공하며, 실제 재생 가능 여부는 접속 국가와 제공처 조건에 따라 달라집니다.
+
기존 백엔드의 `TMDB_API_KEY`를 사용합니다. 백엔드와 프런트엔드가 이미 실행 중이면 두 프로세스를 새 코드로 다시 실행한 후 작품 상세 페이지에서 확인하세요.

## Supabase 설정

Supabase SQL Editor에서 [supabase/schema.sql](./supabase/schema.sql)을 순서대로 실행합니다. `SUPABASE_URL`과 `SUPABASE_SERVICE_ROLE_KEY`를 백엔드에 설정하면 콘텐츠·좋아요·댓글이 Supabase에 저장됩니다. 키가 없으면 서버는 안전한 샘플 데이터 저장소로 동작합니다.

## 환경변수

각 폴더의 `.env.local.example`을 복사해 사용합니다. Service Role Key, TMDB, Notion, Gmail 비밀값은 절대 `NEXT_PUBLIC_` 변수로 만들지 않습니다. Notion과 Gmail은 콘텐츠 DB 저장 성공 후 best-effort로 동기화·발송되며, 실패해도 등록 자체는 유지되고 `integration_logs`에 기록됩니다.

## API

- `GET /api/tmdb/search?type=movie&query=Parasite&language=ko-KR` — TMDB에 등록된 원제와 번역 제목을 검색합니다. `language`는 결과 표시 언어이며 기본값은 한국어입니다. 드라마는 `type=tv`를 사용합니다.

- `GET /api/free-watch?type=movie&page=1` — 한국 무료·광고 포함 무료 작품을 TMDB 인기순으로 페이지당 최대 20개 반환합니다. 드라마·시리즈는 `type=tv`를 사용하며, 각 목록의 **더보기**는 응답의 `nextPage`로 추가 작품을 불러옵니다.

- `GET /api/tmdb/:type/:id` — 작품 상세 및 국가별 시청 정보. `providers.regions`에 국가 코드별 제공처 그룹과 시청 안내 링크를 반환합니다.

- `GET /api/contents?type=movie&search=...&genre=...&sort=rating`
- `GET /api/contents/:id`
- `POST /api/contents/:id/likes` / `DELETE`
- `POST /api/contents/:id/comments`
- `DELETE /api/comments/:id`
- `POST /api/content-requests`
- `GET /api/health`

인증 토큰은 `Authorization: Bearer <supabase-access-token>`으로 전달합니다. 관리자용 변경 API는 서버에서 프로필의 `is_admin`을 확인합니다.


## 외부 서비스 연결 및 기존 작품 동기화

1. Supabase 프로젝트의 SQL Editor에서 `supabase/schema.sql`을 실행합니다. 백엔드 `.env.local`에 프로젝트 URL과 서버 전용 Service Role Key를 입력합니다. 기존 DB에도 이 SQL을 다시 실행해 로그 테이블의 RLS를 적용하세요. 관리자 등록은 Supabase Auth 사용자와 `profiles`의 해당 사용자 행에 `is_admin = true`가 필요합니다.
2. 백엔드 폴더에서 `node src/seed.js seed`를 실행하면 `src/data.js`의 샘플 12개를 기존 작품을 덮어쓰지 않고 적재합니다.
3. 노션 프로젝트 페이지 안에 데이터베이스를 만들고 통합 연결을 허용합니다. 데이터베이스 속성은 `Name`(제목), `TMDB ID`(숫자), `Type`(텍스트), `연도`(숫자), `장르`·`감독`·`배우`(텍스트)로 생성하고 `NOTION_API_KEY`, `NOTION_DATABASE_ID`를 설정합니다. `node src/seed.js notion`으로 기존 Supabase 목록을 반영합니다. 같은 TMDB ID는 갱신하며 중복된 노션 행은 수동 정리가 필요합니다.
4. Gmail API가 활성화된 Google Cloud OAuth 클라이언트와 Gmail 발송 권한(`https://www.googleapis.com/auth/gmail.send`)의 refresh token을 발급해 `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `GMAIL_RECEIVER_EMAIL`에 설정합니다. 인증된 Gmail 계정에서 수신 주소로 발송합니다. 토큰과 Service Role Key는 서버에서만 보관하세요.
5. 백엔드를 재시작하고 관리자 토큰으로 `POST /api/admin/contents`에 `{"tmdb_id":550,"type":"movie"}`처럼 요청해 등록합니다. 응답의 `integrations`와 Supabase `integration_logs`에서 각 연동의 성공·실패·설정 누락을 확인합니다. 등록 요청(`/api/content-requests`)은 검토 대기이며 실제 등록이 아니므로 알림을 보내지 않습니다.

연동 실패는 작품 저장을 되돌리지 않습니다. 자동 재시도는 제공하지 않으며, 노션은 위 일괄 명령으로 다시 동기화할 수 있습니다. Gmail 실패는 로그를 확인한 뒤 별도로 처리해야 합니다. `.env.local`은 백엔드 폴더에서 서버를 실행할 때 읽힙니다.

## 최신 작품과 알림

메인의 최신 영화·드라마는 TMDB의 전 세계 공개일·첫 방송일 내림차순 상위 10편이며, 드라마는 TMDB 드라마 장르를 기준으로 합니다. 향후 공개작은 제외합니다. 서버는 15분마다 목록을 확인하며, 처음 시작할 때의 20편은 알림 없이 기준으로 저장합니다. 이후 목록에 처음 등장한 작품은 한 통의 이메일로 묶어 보냅니다. 순위에 들어오지 않은 작품 전체를 감시하는 기능은 아닙니다. 서버가 꺼져 있을 때는 확인하지 못하며 재시작 시 최신 상위 10편만 비교합니다. 단일 서버 실행을 전제로 하며 발송 직후 상태 기록에 실패하면 다음 확인에서 중복 메일이 생길 수 있습니다. 알림 기준은 Supabase `integration_logs`에 저장하며 기존 작품 등록 알림과 별개입니다.

## 최신 목록 데이터 동기화

서버가 실행 중일 때 시작 직후와 15분마다 TMDB 최신 영화·드라마 각 10편의 상세 정보를 Supabase `contents`에 반영하고 노션 데이터베이스에 동일한 TMDB ID로 추가 또는 갱신합니다. 기존 작품은 삭제하지 않습니다. TV 작품에서 감독 정보가 없는 경우 TMDB 제작자 정보를 표시합니다. TMDB에 정보가 없는 항목은 비어 있을 수 있습니다. 동기화 실패는 `integration_logs`의 `latest_sync` 기록과 서버 로그에서 확인할 수 있으며 다음 주기에 재시도합니다. 단일 서버 실행을 전제로 하며, 서버가 중지된 동안에는 동기화되지 않습니다. 목록은 항상 최신 10편씩만 확인하므로 오랜 중단 중 목록에서 빠진 작품은 자동으로 소급 저장되지 않습니다.
