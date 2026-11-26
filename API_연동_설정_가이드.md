# Myflix API 키 및 외부 서비스 설정 가이드

작성 기준: 2026년 11월 1일  
대상: Windows에서 실행하는 현재 Myflix 프로젝트

이 문서는 Supabase, TMDB, Notion, Gmail 연동에 필요한 값을 찾고 저장하는 방법을 설명합니다. **실제 비밀키와 비밀번호는 포함하지 않았습니다.** 각 서비스 화면의 메뉴 이름과 위치는 서비스 업데이트에 따라 달라질 수 있습니다.

## 1. 먼저 알아둘 내용

### 각 서비스의 역할

| 서비스 | Myflix에서 하는 일 | 설정 항목 |
| --- | --- | --- |
| Supabase | 작품, 좋아요, 댓글, 사용자 및 연동 로그 저장 | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` |
| TMDB | 작품 검색, 인기·최신 목록, 작품 상세 및 시청 정보 조회 | `TMDB_API_KEY` |
| Notion | 작품 목록과 연도·장르·감독·배우 동기화 | `NOTION_API_KEY`, `NOTION_DATABASE_ID` |
| Google Cloud / Gmail | 작품 등록 및 최신 목록 변경 알림 메일 발송 | `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `GMAIL_RECEIVER_EMAIL` |

### 값을 저장할 위치

백엔드 설정 파일은 다음과 같습니다.

```text
C:\Mywork\App\Myflix\backend\.env.local
```

1. VS Code에서 위 파일을 엽니다. 왼쪽 파일 목록에서 `backend` 폴더 안의 `.env.local`을 선택해도 됩니다.
2. 각 항목의 `=` **오른쪽**에 해당 값을 붙여 넣습니다. `=` 앞의 이름은 바꾸지 않습니다.
3. 예를 들어 프로젝트 주소는 다음 형태입니다. 아래 주소는 설명용 예시입니다.

   ```text
   SUPABASE_URL=https://your-project.supabase.co
   ```

4. 값을 넣은 뒤 **Ctrl+S**로 저장합니다.
5. 서버가 이미 실행 중이라면 백엔드를 재시작해야 새 설정이 적용됩니다.

> **주의:** `backend/.env.local.example`은 빈 예시 파일입니다. 값을 넣는 파일은 `backend/.env.local`입니다. 이미 작성한 `.env.local`이 있다면 예시 파일을 복사해 덮어쓰지 마세요.

파일이 없을 때만 `backend/.env.local.example`을 복사하고 새 파일 이름을 `.env.local`로 바꿉니다. 앞의 점을 포함해야 하며 `.env.local.txt`가 되지 않도록 주의합니다.

### 비밀값을 보호하는 방법

- 비밀키, Gmail 클라이언트 보안 비밀번호, 갱신 토큰을 채팅·이메일·공개 문서·스크린샷에 게시하지 않습니다.
- 이 값들은 **백엔드** `.env.local`에만 보관합니다. `NEXT_PUBLIC_`으로 시작하는 프론트엔드 변수에는 비밀값을 넣지 않습니다.
- 이 프로젝트의 `.gitignore`는 `.env.local`을 제외하지만, 파일을 별도로 공유하거나 백업할 때도 주의하세요.
- 키가 노출됐다면 해당 서비스에서 키를 폐기·교체하고 새 값을 저장한 뒤 서버를 재시작합니다.

## 2. Supabase 설정

### 필요한 값

```text
SUPABASE_URL=프로젝트_기본_URL
SUPABASE_SERVICE_ROLE_KEY=서버용_비밀키
```

`SUPABASE_SERVICE_ROLE_KEY`는 현재 코드가 사용하는 이름입니다. 이름에 `SERVICE_ROLE`이 들어가지만 새 형식의 `sb_secret_...` 키도 이 항목에 사용할 수 있습니다. 서버용 키는 프로젝트 데이터에 대한 높은 권한이 있으므로 백엔드에서만 사용합니다.

### 2-1. 프로젝트 URL 찾기

1. [Supabase 대시보드](https://supabase.com/dashboard)에 로그인합니다.
2. Myflix에 연결할 **프로젝트**를 선택합니다. 조직 목록이 보이면 먼저 프로젝트를 클릭합니다.
3. 프로젝트 화면의 **Connect** 또는 프로젝트 설정의 **Data API**에서 Project URL을 찾습니다.
4. `https://프로젝트식별자.supabase.co` 형태의 **기본 주소**를 복사합니다.
5. `backend/.env.local`의 `SUPABASE_URL=` 뒤에 붙여 넣습니다.

**중요:** 주소 끝에 `/rest/v1`을 붙이지 않습니다. 데이터 API 화면에서 `https://...supabase.co/rest/v1/`이 보이면 `/rest/v1/`을 제외한 기본 주소만 사용합니다. 이전 설정에서도 이 차이 때문에 연결 오류가 발생했습니다. [Supabase Data API 안내](https://supabase.com/docs/guides/api)

### 2-2. 서버용 비밀키 찾기

1. 해당 프로젝트에서 **Settings → API Keys**로 이동합니다.
2. **Secret keys**에서 서버용 키를 찾아 복사합니다. 새 키는 보통 `sb_secret_`으로 시작합니다.
3. 프로젝트에 아직 유효한 기존 **`service_role`** 키가 있다면 사용할 수 있지만, Supabase는 새 Secret key 사용을 권장합니다.
4. `backend/.env.local`의 `SUPABASE_SERVICE_ROLE_KEY=` 뒤에 붙여 넣습니다.
5. **Publishable** 또는 **anon** 키를 이 항목에 넣지 않습니다.

[Supabase API 키 공식 안내](https://supabase.com/docs/guides/getting-started/api-keys)

### 2-3. 테이블과 관리자 계정

새 Supabase 프로젝트라면 키만 입력해도 테이블이 자동 생성되지는 않습니다.

1. 프로젝트에서 **SQL Editor**를 엽니다.
2. 프로젝트의 `supabase/schema.sql` 내용을 실행해 필요한 테이블과 보안 정책을 만듭니다. 이미 사용 중인 데이터베이스라면 실행 전 SQL과 기존 정책을 확인하세요.
3. 관리자 계정이 필요하면 **Authentication → Users → Add user**에서 계정을 만듭니다.
4. 생성된 사용자의 UUID에 대응하는 `profiles` 행에서 `is_admin`을 `true`로 설정합니다. 이미 관리자 계정이 설정된 현재 프로젝트에서는 중복 생성할 필요가 없습니다.
5. 관리자 비밀번호는 API 키와 별개입니다. 사이트의 **작품 검색** 메뉴에서 관리자로 로그인할 때 사용합니다.

### 2-4. 연결 확인

백엔드가 실행 중일 때 브라우저에서 다음 주소를 엽니다.

```text
http://localhost:4000/api/health
```

`supabase: true`는 **설정값이 존재한다는 뜻**이며 키가 유효하고 테이블이 존재한다는 보장은 아닙니다. 실제 확인은 사이트에서 작품 목록을 조회하거나 Supabase의 Table Editor에서 `contents`, `profiles`, `integration_logs` 테이블을 확인합니다.

## 3. TMDB 설정

### 필요한 값

```text
TMDB_API_KEY=TMDB_API_Key
```

### 3-1. API 키 찾기

1. [TMDB](https://www.themoviedb.org/)에 로그인합니다.
2. 오른쪽 위 프로필 메뉴에서 **Settings / 설정**을 엽니다.
3. 설정 화면의 **API** 메뉴를 클릭합니다.
4. 발급받은 **API Key** 또는 **API Key (v3 auth)**를 복사합니다.
5. `backend/.env.local`의 `TMDB_API_KEY=` 뒤에 붙여 넣고 저장합니다.

현재 코드는 `api_key` 방식이므로 긴 **API Read Access Token**이 아니라 **API Key**를 입력합니다. 아직 키가 없다면 동일한 API 설정 메뉴에서 신청해야 합니다. [TMDB 공식 시작 안내](https://developer.themoviedb.org/docs/getting-started)

### 3-2. 연결 확인

백엔드를 재시작한 뒤 사이트에서 **작품 검색 → 제목 검색**을 사용하거나 메인 화면의 인기 목록이 나오는지 확인합니다. `/api/health`의 `tmdb: true`는 키가 입력됐는지만 나타냅니다.

TMDB 데이터·이미지의 사용 조건은 용도에 따라 확인해야 합니다. TMDB는 비상업적 이용과 상업적 이용에 대해 별도 안내를 제공합니다. [TMDB FAQ](https://developer.themoviedb.org/docs/faq)

### 한국·해외 시청 옵션

- 작품 상세의 **시청 가능한 곳**에서 시청 국가를 선택합니다. 한국이 기본이며, 해외 국가는 해당 작품에 대한 제공처 정보가 있을 때 목록에 표시됩니다.
- **무료**와 **광고 포함 무료**는 구독·대여·구매와 구분됩니다. **무료 시청 옵션 보기**는 선택한 국가의 TMDB 작품 시청 안내 페이지를 새 탭으로 엽니다.
- 시청 정보는 JustWatch가 제공하며, 실제 재생 가능 여부는 접속 국가와 제공처 조건에 따라 달라집니다.
+
국가별 옵션은 기존 `TMDB_API_KEY`로 조회합니다. 별도의 해외 제공처 API 키는 필요하지 않습니다. 앱 재시작 후 작품 상세에서 국가를 바꿔 제공처와 링크가 바뀌는지 확인하세요. **시청 정보를 불러오지 못했습니다**가 표시되면 백엔드의 TMDB 연결과 로그를 확인하세요.

## 4. Notion 설정

### 필요한 값

```text
NOTION_API_KEY=노션_연동_시크릿
NOTION_DATABASE_ID=작품_데이터베이스_ID
```

`NOTION_PARENT_PAGE_ID`는 예시 파일에 남아 있지만 **현재 코드에서 사용하지 않으므로 비워둡니다.**

### 4-1. Notion 연동 시크릿 찾기

1. [Notion 연동 관리](https://www.notion.so/profile/integrations)에 로그인합니다.
2. Myflix용으로 만든 연동을 선택합니다.
3. **Internal Integration Secret**, **연동 시크릿** 또는 비슷한 이름의 항목에서 표시·복사 버튼을 사용합니다.
4. 복사한 값을 `NOTION_API_KEY=` 뒤에 붙여 넣습니다.

새 연동을 만들어야 한다면 워크스페이스를 선택하고 연동을 만든 후, 작품 목록을 읽고 추가·수정할 수 있는 권한이 필요합니다.

### 4-2. 데이터베이스 만들고 연결하기

1. Notion에서 Myflix 프로젝트 페이지를 엽니다.
2. 영화 목록이 없다면 빈 줄에 `/데이터베이스`를 입력해 **데이터베이스 - 인라인**을 선택합니다.
3. 프로젝트 페이지 또는 데이터베이스 오른쪽 위의 `⋯` 메뉴에서 **연결 추가 / Add connections**를 찾아 위 연동을 연결합니다.
4. 다음 속성이 정확한 이름과 유형으로 있는지 확인합니다.

| 속성 이름 | Notion 유형 | 내용 |
| --- | --- | --- |
| `Name` | 제목 | 작품명 |
| `TMDB ID` | 숫자 | TMDB 작품 식별자 |
| `Type` | 텍스트 | `movie` 또는 `tv` |
| `연도` | 숫자 | 개봉 또는 첫 방송 연도 |
| `장르` | 텍스트 | 작품 장르 |
| `감독` | 텍스트 | 감독 또는 드라마 제작자 정보 |
| `배우` | 텍스트 | 주요 출연진 |

이름은 대소문자와 띄어쓰기까지 일치해야 합니다. TMDB에 정보가 없으면 일부 칸이 비어 있을 수 있습니다.

### 4-3. 데이터베이스 ID 찾기

1. **작품 데이터베이스 자체**를 전체 페이지로 엽니다. 프로젝트의 상위 페이지 주소와 혼동하지 마세요.
2. 데이터베이스의 메뉴에서 링크를 복사하거나 브라우저 주소를 확인합니다.
3. 데이터베이스 주소에 포함된 32자리 영문·숫자 ID를 복사합니다. `?v=` 뒤의 값은 보통 보기(view) ID이므로 데이터베이스 ID와 구분해야 합니다. 하이픈이 포함된 UUID 형태도 사용할 수 있습니다.
4. 값을 `NOTION_DATABASE_ID=` 뒤에 붙여 넣습니다.
5. 페이지 주소를 넣어 `is a page, not a database` 오류가 나면 상위 페이지 ID를 넣은 것입니다. 데이터베이스 자체의 ID를 다시 확인하세요.

현재 프로젝트는 Notion API 버전 `2022-06-28`을 사용합니다. Notion의 새 데이터베이스·데이터 소스 화면이 다르게 보이면 데이터베이스 링크인지 확인하세요.

### 4-4. 연결 확인과 기존 목록 반영

- 서버를 재시작하고 최신 작품 목록이 Notion에 추가되는지 확인합니다.
- 기존 Supabase 작품 전체를 수동으로 반영하려면 **백엔드 폴더에서** 다음을 실행합니다.

  ```powershell
  node src/seed.js notion
  ```

- 데이터베이스가 보이지 않으면 Notion 페이지에 연동이 연결돼 있는지, 연동 권한과 ID가 맞는지 확인합니다.
- `TMDB ID`가 같은 행이 Notion에 여러 개 있으면 자동 갱신이 중단되므로 중복 행을 먼저 확인해야 합니다.
- Notion 화면에서 새 열이 안 보이면 데이터베이스의 **속성 표시 설정**을 확인하거나 페이지를 새로고침합니다.

## 5. Google Cloud와 Gmail 설정

### 필요한 값

```text
GMAIL_CLIENT_ID=OAuth_클라이언트_ID
GMAIL_CLIENT_SECRET=OAuth_클라이언트_보안_비밀번호
GMAIL_REFRESH_TOKEN=승인_후_자동_저장되는_갱신_토큰
GMAIL_RECEIVER_EMAIL=알림을_받을_이메일_주소
```

예시 파일의 `GMAIL_SENDER_EMAIL`은 **현재 발송 코드에서 사용하지 않습니다.** 실제 발신 계정은 Gmail 권한을 승인한 Google 계정입니다. 수신 주소는 발신 계정과 같아도 됩니다.

### 5-1. Gmail API 사용 설정

1. [Google Cloud Console](https://console.cloud.google.com/)에 로그인합니다.
2. 화면 위쪽에서 Gmail 연동에 사용할 **프로젝트**를 선택합니다. 여러 프로젝트가 있다면 클라이언트가 있는 프로젝트를 선택하세요.
3. **API 및 서비스 → 라이브러리**에서 **Gmail API**를 검색합니다.
4. Gmail API가 사용 설정되어 있지 않다면 **사용**을 누릅니다.

[Google Gmail API 시작 안내](https://developers.google.com/workspace/gmail/api/quickstart/python)

### 5-2. OAuth 클라이언트 ID와 보안 비밀번호

1. Google Cloud에서 **Google 인증 플랫폼 → 클라이언트** 또는 **API 및 서비스 → 사용자 인증 정보**로 이동합니다.
2. 이미 만든 OAuth 클라이언트를 선택합니다. 이 프로젝트의 제공된 승인 도구는 **데스크톱 앱** 유형을 기준으로 합니다.
3. **클라이언트 ID**와 **클라이언트 보안 비밀번호**를 각각 복사합니다.
4. 백엔드 설정 파일의 `GMAIL_CLIENT_ID=`, `GMAIL_CLIENT_SECRET=` 뒤에 각각 붙여 넣습니다.
5. 알림을 받을 주소를 `GMAIL_RECEIVER_EMAIL=` 뒤에 넣고 저장합니다.

일반 Google API 키는 Gmail 사용자 계정으로 메일을 보내는 데 필요한 OAuth 인증을 대신하지 못합니다. [Google Gmail OAuth 안내](https://developers.google.com/workspace/gmail/api/auth/web-server)

### 5-3. 갱신 토큰 발급 및 자동 저장

1. 위의 클라이언트 ID, 보안 비밀번호, 수신 주소를 `backend/.env.local`에 저장합니다.
2. 터미널에서 백엔드 폴더로 이동합니다.

   ```powershell
   cd C:\Mywork\App\Myflix\backend
   ```

3. 아래 명령을 실행합니다.

   ```powershell
   node src/gmail-auth.js
   ```

4. 터미널에 출력된 Google 승인 주소를 브라우저에서 엽니다. 이 주소와 승인 후 나타나는 주소에는 인증 관련 정보가 들어갈 수 있으므로 공유하지 않습니다.
5. **메일을 발송할 Google 계정**으로 로그인하고 Gmail 발송 권한을 직접 승인합니다.
6. `Gmail authorization complete` 화면이 보이면 승인 완료입니다. 도구가 `GMAIL_REFRESH_TOKEN`을 백엔드 `.env.local`에 자동 저장합니다.
7. 터미널에 `Gmail refresh token saved successfully.`가 표시되는지 확인합니다. 승인 화면은 약 10분 동안 유효합니다.
8. 백엔드 서버를 재시작합니다. 토큰 값을 복사하거나 채팅에 보낼 필요는 없습니다.

승인 화면에서 `access_denied`가 나오면 Google 인증 플랫폼의 **대상 / Audience**에서 테스트 사용자 설정과 선택한 계정을 확인합니다. `invalid_grant`가 나오면 토큰이 만료·폐기됐을 수 있으므로 위 승인 절차를 다시 진행합니다.

**테스트 모드 주의:** Google의 외부 사용자용 OAuth 앱이 `Testing` 상태이고 Gmail 같은 추가 권한을 사용한다면 테스트 사용자의 갱신 토큰이 승인 후 7일에 만료될 수 있습니다. 이 경우 위 과정을 다시 진행해야 합니다. 실제 배포 시 앱 게시 상태와 Google의 검증 요건을 확인하세요. [Google OAuth 테스트 사용자 안내](https://support.google.com/cloud/answer/15549945)

### 5-4. 메일 동작 확인

- 관리자 화면에서 실제 작품을 새로 등록하면 등록 알림을 발송합니다. 이미 등록된 작품은 중복 등록되지 않습니다.
- 최신 작품 알림은 TMDB 최신 영화·드라마 각 10편을 15분마다 비교합니다. 처음의 20편은 메일 없이 기준으로만 저장하고, 이후 목록에 새로 들어온 작품을 한 통으로 묶어 보냅니다.
- 기존 작품 등록 알림과 최신 목록 알림은 별개입니다. 백엔드가 꺼져 있으면 확인과 발송도 중지됩니다.
- 발송 실패는 Supabase `integration_logs` 및 백엔드 로그를 확인하세요. 수신 메일이 보이지 않으면 스팸함과 `GMAIL_RECEIVER_EMAIL`도 확인합니다.

## 6. 설정 완료 후 실행 순서

터미널 두 개를 열고 각각 실행합니다.

**터미널 1 — 백엔드**

```powershell
cd C:\Mywork\App\Myflix\backend
npm install
npm run dev
```

**터미널 2 — 프론트엔드**

```powershell
cd C:\Mywork\App\Myflix\frontend
npm install
npm run dev
```

브라우저에서 `http://localhost:3000`을 엽니다. 백엔드 주소는 기본적으로 `http://localhost:4000`입니다. 이미 실행 중이라면 새 서버를 중복 실행하지 말고 기존 서버를 재시작하세요.

### 최종 확인 순서

1. 메인 화면에서 TMDB의 인기·최신 목록이 표시되는지 확인합니다.
2. Supabase Table Editor의 `contents`에 작품이 저장되어 있는지 확인합니다.
3. Notion 데이터베이스에서 작품과 `연도`, `장르`, `감독`, `배우` 열을 확인합니다.
4. 작품 등록 메뉴에서 관리자 계정으로 로그인할 수 있는지 확인합니다.
5. 실제 새 작품을 등록한 경우 저장·Notion 반영·메일 수신을 확인합니다. 테스트로 등록한 작품도 실제 데이터로 남습니다.

## 7. 자주 발생하는 오류

| 증상 | 확인할 사항 |
| --- | --- |
| Supabase `401` | `SUPABASE_SERVICE_ROLE_KEY`에 서버용 Secret 또는 유효한 기존 service_role 키를 입력했는지 확인합니다. |
| Supabase `Invalid path` | `SUPABASE_URL`이 `/rest/v1` 없이 프로젝트 기본 주소만 포함하는지 확인합니다. |
| Supabase 테이블을 찾을 수 없음 | 올바른 프로젝트에 `supabase/schema.sql`이 적용됐는지 확인합니다. |
| Notion `is a page, not a database` | 상위 프로젝트 페이지 ID가 아니라 작품 데이터베이스 ID인지 확인합니다. |
| Notion `404` 또는 접근 실패 | 연동이 해당 페이지·데이터베이스에 연결돼 있는지, ID와 권한이 맞는지 확인합니다. |
| Notion 속성 오류 | `Name`, `TMDB ID`, `Type`, `연도`, `장르`, `감독`, `배우`의 이름과 유형을 확인합니다. |
| Gmail `invalid_grant` | OAuth 클라이언트·발신 Google 계정·갱신 토큰이 일치하는지 확인하고 필요하면 승인 도구를 다시 실행합니다. |
| 설정 후 값이 적용되지 않음 | `backend/.env.local`을 저장했는지 확인하고 백엔드를 재시작합니다. |
| 자동 최신 동기화가 멈춤 | 백엔드 실행 상태, TMDB·Supabase·Notion 설정과 `integration_logs`의 `latest_sync` 기록을 확인합니다. |

## 8. 자동 동기화의 범위

- 백엔드는 실행 중일 때 시작 직후와 15분마다 TMDB 최신 목록의 영화 10편과 드라마 10편을 Supabase와 Notion에 반영합니다.
- 기존 작품을 삭제하지 않으며, 오래 서버를 끈 사이 최신 10편 밖으로 벗어난 작품은 자동으로 소급 저장하지 않습니다.
- Gmail 최신 목록 알림은 기준 저장 후 새로 목록에 들어온 항목을 대상으로 합니다. 실행 중인 서버가 여러 개이거나 발송 직후 상태 저장이 실패하면 중복 메일이 생길 수 있습니다. 현재 구현은 단일 서버 운영을 전제로 합니다.
- 연동 실패 시 작품 저장 자체가 되돌아가지는 않을 수 있으므로 로그를 확인하고 재시도해야 합니다.
