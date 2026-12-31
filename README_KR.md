# 뮤직포털 v5.1 (리자 최종 완성판) — `music-portal-cf`

Cloudflare **Workers + D1 무료 플랜** 기준. v5.0 공유 11종·소셜 로그인 4종·회원가입 봇 방지 위에 **① `/shop` 음악 장비 제휴샵 8종 정식 오픈**, **② 관리자 5종 풀업그레이드**, **③ 로딩 성능 최적화**를 더한 버전입니다.

## v5.1 /shop 음악 장비 제휴샵 8종 + 관리자 5종 풀업그레이드 + 로딩 성능 최적화
### Part A — `/shop` 음악 장비 제휴샵 8종 공식 오픈
1. **상품 8종** — `shop_items` D1 테이블에 시드(무손실, `migrate_v51.sql`). 무선 헤드폰/이어폰 2 · 블루투스 스피커 2 · 턴테이블/CD 2 · USB 마이크 2. 전부 **쿠팡 파트너스 `lptag=AF5728702` 단축 링크**(302 검증 완료, 2026-12-29).
2. **로컬 이미지** — 8장을 `public/shop/01~08_*` 로 저장소에 포함(외부 이미지 403/깨짐 0, CSP `img-src 'self'` 유지).
3. **페이지 `/shop`** — 상단 내비게이션은 기본 7개 유지(장비샵 메뉴는 관리자에서 노출 전환 가능), **푸터 `🎧 장비샵` · 홈 하단 배너 · 사이트맵**으로 진입. 카테고리 필터 칩 `전체(8) · 🎧 헤드폰/이어폰(2) · 🔊 블루투스 스피커(2) · 💿 턴테이블/CD(2) · 🎙️ USB 마이크(2)` → 클릭 시 즉시 필터 + URL `?cat=`. 카드에 원본 이미지 · 상품명 · 가격(`가격·재고는 확인 시점 기준 변동될 수 있음`) · 평점/리뷰 · 한줄 추천 · **`쿠팡에서 보기 ↗`**(`target=_blank`, `rel="noopener noreferrer sponsored"`). 상·하단에 공정위 고지 `이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.` 필수 노출.
4. **관리자 `/admin?tab=shop`** — 장비샵 상품 **추가/수정/숨김·노출/노출 순서 변경/삭제**. API: `GET /api/shop`, `GET/POST /api/admin/shop`, `PATCH/DELETE /api/admin/shop/:id`.

### Part B — 관리자 5종 풀업그레이드 (기존 8탭 기능 100% 보존 + 신규 3탭)
1. **게시판 · 메뉴 관리 (`/admin?tab=boards`)** — 게시판 목록(`GET /api/admin/boards`) · 생성/삭제 · **숨김/노출 토글**(`bo_hidden`) · 이름/설명(`bo_desc`) · 읽기/쓰기 최소 레벨 · 스킨 · 승인제 · **정렬 순서(`bo_order`)**. 숨김 게시판은 공개 `/api/boards`·`/api/posts` 목록에서 제외. **상단 내비게이션 메뉴** 노출/숨김/이름/링크/순서를 `site_settings.nav_menu`(JSON)로 편집 → 저장 즉시 상단 메뉴 반영.
2. **외부 키 · 광고 상태/설정 (`/admin?tab=integrations`)** — 카카오·네이버·구글·페이스북 OAuth / Cloudflare Turnstile / Resend / YouTube Data API / 카카오 JS SDK / 에이전트 입고 API 의 **연결됨/미설정 배지 + Redirect URI 복사 버튼 + 설정 방법 안내**(`GET /api/admin/integrations`). **실제 시크릿 평문은 API/화면에 절대 반환하지 않고 Boolean 상태만 표시.** 애드센스 클라이언트 ID·상단/하단 슬롯 / 쿠팡 파트너스 ID·배너 ID / GA4 ID 의 ON/OFF 및 편집(`site_settings`).
3. **방문자 · 인기곡 통계 대시보드 (`/admin?tab=analytics`)** — 신규 경량 일별 카운터 `page_views`(KST) + `visitor_days`(방문자 중복 제거, `mp_vid` 쿠키 1년) + `search_logs` 기반(`GET /api/admin/analytics`). 최근 14일 **SVG 막대(페이지뷰)+라인(방문자) 차트**(외부 라이브러리 0) · **인기 곡 TOP 10**(`wr_hit + play_count×2`) · **인기 검색어 TOP 10**(최근 30일) · 신규 가입(7/30일) · 게시글(7일/전체) · 댓글 · 장르별 비중 · 게시판별 글 수 요약 카드. 페이지뷰 기록은 `POST /api/pageview` → **`ctx.waitUntil()` 비동기 D1 기록**(응답 블로킹 0).
4. **배너 · 팝업 · 공지 관리 (`/admin?tab=banners`)** — **홈 히어로 고정 곡** 지정/해제(`site_settings.hero_fixed_wr_id`; 없으면 기존 KST 5곡 자동 롤링) · **공지 팝업 CRUD**(제목·내용·링크·노출 기간·활성·순서, 방문자 **「오늘 하루 보지 않기」 localStorage** 지원) · **상단 공지 띠 배너** ON/OFF·문구·링크(`banners`, type=`strip`). 공개 `GET /api/banners`.
5. **보안 · 금칙어 · 원클릭 백업 (`/admin?tab=security`)** — **IP 차단 목록 CRUD**(`blocked_ips`; 차단 IP는 글쓰기/댓글/쪽지/채팅/회원가입 **403**, 감사 로그 `ip_blocked`) · **금칙어 CRUD**(`banned_words`; 글/댓글/쪽지/채팅 자동 차단 + 감사 로그 `banned_word_blocked`) · **원클릭 백업**(`GET /api/admin/backup` → `omp-backup-YYYYMMDDHHmmss.json` attachment, `boards·posts·artists·site_settings·shop_items·banners·blocked_ips·banned_words` 8개 테이블, **비밀번호 해시·세션·OAuth 시크릿·회원 테이블 절대 제외**).

### Part C — 로딩 성능 최적화 (「OMP를 불러오는 중...」 지연 해결)
1. **ensureSchema 콜드 스타트 병목 제거** — `site_settings.schema_version` 경량 SELECT 1회로 최신(≥51)이면 즉시 종료. 첫 적용 시에는 DDL을 **`db.batch()` 한 번**으로, PRAGMA는 병렬 조회, ALTER도 batch. (기존: isolate 재시작마다 CREATE/ALTER 수십 개 직렬 실행)
2. **부팅 병렬화 + SWR 캐시** — `/api/settings` 는 **localStorage SWR 캐시**(즉시 적용 후 백그라운드 갱신). `/api/auth/me` 와 `/api/settings` 동시 호출, 공개 페이지(홈·차트·컬렉션·장르·아티스트·발견·검색·장비샵)는 본문 API 도 `me` 와 **병렬 시작**.
3. **응답 페이로드 경량화** — 목록·카드 쿼리용 `SONG_COLS_LITE` 도입(긴 `wr_content` 본문 제외, `story_text` 는 400자 발췌). 상세(`/api/posts/:id`)는 전체 본문 유지.
4. **에지 캐시** — 익명 GET 공개 API(`/api/home · /api/genres · /api/eras · /api/collections · /api/artists · /api/shop · /api/boards`)에 Cache API + `Cache-Control: public, s-maxage=30, stale-while-revalidate=120`. **로그인 쿠키가 있거나 `/api/admin/*`·`/api/auth/*` 응답은 `no-store` 유지(캐시 금지)**.
5. **방문 카운터 비동기** — `page_views` 기록은 `ctx.waitUntil()` 로 응답 후 실행.

### DB (무손실)
- `migrate_v51.sql` — 신규 테이블 `shop_items` · `page_views` · `visitor_days` · `banners` · `blocked_ips` (+ `boards.bo_order`, `boards.bo_hidden` 컬럼 추가, 장비샵 8종 시드, `schema_version=51`). `ensureSchema()` 가 첫 API 요청 시 자동·멱등 적용.
- ⚠️ 이 Worker(v5.1+)는 첫 API 요청 시 자동 적용하므로 **별도 수동 마이그레이션 없이 배포만 하면 됩니다.**

---

# 뮤직포털 v4.0 (리자 최종 완성판) — `music-portal-cf`

Cloudflare **Workers + D1 무료 플랜** 기준. 제미나이 v3.1(2단 포털 홈 디자인·동라디오·게시판 스킨·승인제)을 기반으로 그누보드7 스타일의 모듈(회원·게시판·관리자·댓글·좋아요·쪽지)을 완성한 버전입니다.

## v5.0 공유 11종 · 소셜 로그인 4종 · 회원가입 봇 방지
1. **공유 버튼 11종** — 곡 상세·게시판 글 상세(`/song/:id`) 하단에 oob.kr 과 같은 11종: **카카오톡 · 네이버밴드 · 네이버 · 페이스북 · X(트위터) · 텀블러 · 핀터레스트 · 스레드 · 텔레그램 · 라인 · 링크 복사**. 각 버튼은 플랫폼 실제 아이콘 인라인 SVG(외부 이미지 0) + 실제 공유 주소(팝업 창). 카카오톡은 `KAKAO_JS_KEY`(JS SDK 키) 설정 시 JS SDK 공유, 미설정 시 모바일 공유 시트/링크 복사 폴백 + 안내 토스트. `링크 복사` 클릭 → "주소가 복사되었습니다." 토스트.
2. **소셜 로그인 / 회원가입 4종** — `/login`(로그인·회원가입 패널 양쪽 하단)과 `/register` 에 **카카오 · 네이버 · 구글 · 페이스북** 공식 컬러 아이콘 버튼. OAuth 백엔드: `GET /api/auth/oauth/:provider/start`, `GET /api/auth/oauth/:provider/callback`(state 쿠키 CSRF 방지, 토큰 교환 → 프로필 → 기존 이메일 계정 자동 연결 또는 자동 회원가입 → 세션 쿠키 → 출석 +10P). 환경변수 키가 없는 provider는 클릭 시 "관리자 소셜 로그인 키 연동 전 — 곧 열려요" 안내(에러·500 없음).
3. **회원가입 봇 방지(무료)** — ① 허니팟 숨김 필드(`hp_field`, 채우면 즉시 거절) ② 제출 속도 제한(폼 렌더 후 2초 미만·2시간 초과 거절 + IP당 시간당 가입 3명/시도 15회 제한, `signup_attempts`) ③ Cloudflare Turnstile(`TURNSTILE_SITE_KEY`/`TURNSTILE_SECRET_KEY` 설정 시 자동 활성, 미설정 시에도 ①·②로 기본 방어). 차단 사유는 `audit_logs`(`signup_blocked`)에 기록.
4. **무손실 스키마** — `migrate_v50.sql`(member_oauth · signup_attempts, 기존 테이블 무변경). Worker 첫 API 요청 시 `ensureSchema()` 가 자동·멱등 적용.
5. **실제 로그인 설정 방법 (Redirect URI)** — 아래 「소셜 로그인 환경변수 · Redirect URI 설정 가이드」 참고.

### 소셜 로그인 환경변수 · Redirect URI 설정 가이드 (4개 플랫폼)
공통 Redirect URI 형식: `https://omp.kr/api/auth/oauth/{provider}/callback` (로컬/프리뷰는 그 도메인의 `origin` 사용)

| 플랫폼 | 환경변수 (Cloudflare Workers → Settings → Variables and Secrets) | 콘솔 설정 |
|---|---|---|
| 카카오 | `KAKAO_CLIENT_ID`(REST API 키), `KAKAO_CLIENT_SECRET`(선택 — 보안→Client Secret 사용 시), `KAKAO_JS_KEY`(JavaScript 키 32자 hex — 카카오톡 공유 SDK) | developers.kakao.com → 내 애플리케이션 → 앱 설정 → 카카오 로그인 활성화 → Redirect URI `https://omp.kr/api/auth/oauth/kakao/callback` 등록, 동의항목 닉네임(필수)·카카오계정 이메일(선택: 없으면 `kakao_<id>@social.omp.kr` 로 가입) |
| 네이버 | `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET` | developers.naver.com → Application → 애플리케이션 등록 → 사용 API 「네이버 로그인」(회원이름·이메일·별명) → 서비스 URL `https://omp.kr`, Callback URL `https://omp.kr/api/auth/oauth/naver/callback` |
| 구글 | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | console.cloud.google.com → API 및 서비스 → OAuth 동의 화면 → 사용자 인증 정보 → OAuth 클라이언트 ID(웹 애플리케이션) → 승인된 리디렉션 URI `https://omp.kr/api/auth/oauth/google/callback` (scope: `openid email profile`) |
| 페이스북 | `FACEBOOK_CLIENT_ID`(앱 ID), `FACEBOOK_CLIENT_SECRET`(앱 시크릿) | developers.facebook.com → 내 앱 → Facebook 로그인 → 설정 → 유효한 OAuth 리디렉션 URI `https://omp.kr/api/auth/oauth/facebook/callback` (scope: `email,public_profile`) |

- **Turnstile**: Cloudflare Dashboard → Turnstile → 사이트 추가 → 환경변수 `TURNSTILE_SITE_KEY`(사이트 키) · `TURNSTILE_SECRET_KEY`(비밀 키). 두 키가 모두 있을 때 로그인/회원가입 화면에 위젯이 뜨고 서버가 `siteverify` 로 검증합니다.
- 위 키는 언제든 환경변수만 추가하면 즉시 적용됩니다(재배포 후). 키가 없으면 소셜 버튼은 "관리자 소셜 로그인 키 연동 전 — 곧 열려요" 안내만 띄우고, 회원가입은 허니팟+속도제한으로 계속 방어됩니다.
- `GET /api/settings` 의 `auth` 필드: `oauth: {kakao, naver, google, facebook}` 사용 가능 여부, `turnstile_site_key`, `kakao_js_key`(공개 키).

## v4.9 회원관리 풀세트 업그레이드
1. **아이디 찾기 · 비밀번호 재설정** — `/login` 아래 `아이디 찾기`/`비밀번호 찾기`, `/reset-password?token=` 페이지. API: `POST /api/auth/find-id`(마스킹된 아이디만), `POST /api/auth/request-reset`(30분 1회용 토큰, `RESEND_API_KEY` 설정 시 Resend 발송 / 미설정 시 안내 문구만, 원문 토큰 미노출), `POST /api/auth/reset-password`(새 비밀번호 + 잠금 카운터 초기화 + 기존 세션 제거).
2. **회원 팝업 메뉴** — 닉네임/아이콘을 누르면 흰색 둥근 카드 메뉴(게시글보기 · 1:1 채팅 · 쪽지보내기 · 프로필 신고하기 · 차단하기). `GET /api/members/:id/posts`, `POST /api/members/:id/report`, `POST /api/members/:id/block`, `GET /api/me/blocks`. 차단한 회원의 글·댓글은 목록/상세에서 숨김·접힘 처리. 프로필 페이지 `/member/:mb_id/posts`.
3. **1:1 채팅** — `/messages?tab=chat[&to=:mb_id]`, D1 `direct_chats`/`chat_messages`. 대화 화면이 열려 있을 때만 3초 폴링, 안 읽은 채팅 배지. API: `GET /api/chats`, `GET/POST /api/chats/:peer/messages`.
4. **포인트 & 등급** — `point_logs` 에 `ref_type`/`ref_id` 추가(멱등 유니크 인덱스). 출석 +10P(하루 1회 KST) · 글 +20P · 댓글 +5P · 좋아요 받기 +2P. My Page(`/account`)에 포인트 내역·적립 안내. 레벨 배지: 운영진(`mb_level>=10`) `S`(빨강), 일반 `1~9`(파랑).
5. **회원 아이콘 16종** — `members.mb_icon`, `/account` 아이콘 선택기(`POST /api/me/icon`), 헤더·게시글·댓글·채팅·팝업에 표시.
6. **관리자 회원 관리** — `/admin?tab=members`: 검색 · 아이콘/배지/글·댓글 수 · 잠금 상태/최근 로그인, 포인트 증감+사유(`point_delta`/`point_reason`), 레벨/상태/메모 저장, 잠금 해제(`POST /api/admin/members/:id/unlock`), 1회용 재설정 링크 발급(`POST /api/admin/members/:id/reset-link`), 회원 신고 내역(`GET/PATCH /api/admin/member-reports`).
7. **무손실 스키마** — Worker 첫 API 요청 시 `ensureSchema()` 가 `CREATE TABLE IF NOT EXISTS`/누락 컬럼 `ALTER TABLE ADD COLUMN` 만 멱등 적용. `migrate_v49.sql` 참고. `POST /api/admin/migrate` 로 관리자 확인 가능.


## v4.0에서 새로 들어간 것
1. **쪽지(내부 메시지)** — 받은/보낸 쪽지함, 쪽지 쓰기(아이디·닉네임 자동완성), 읽음 처리, 답장, 삭제(보낸이·받은이 각각), 헤더 안 읽은 쪽지 배지. API: `GET/POST /api/messages`, `GET/DELETE /api/messages/:id`, `GET /api/messages/unread`, `GET /api/members/search?q=`
2. **그누보드형 기능 확장** — 스크랩(`POST /api/scraps/:id`, 내 음악 탭), 신고(글·댓글, 중복 방지), 문의하기 폼(`POST /api/contact`), 인기 검색어(최근 7일, `POST /api/search/log`, `GET /api/search/popular`), 포인트 내역.
3. **관리자 센터 8탭** — `대시보드 · 환경설정 · 회원 관리 · 게시판·매거진 관리 · 음악 콘텐츠 관리 · 도구·자동화 · 신고·문의·보안 · 쇼핑몰 관리(예약)`.
   - 신고·문의·보안: 신고 처리(처리완료/기각), 문의 답변, 금칙어 관리(댓글·글·쪽지 차단), 로그인 시도 기록, 관리자 감사 로그(`audit_logs`).
   - 회원 관리: 레벨 1~10 · 포인트 조정 · 정상/차단/탈퇴 · **관리자 메모**(`members.admin_memo`).
4. **새 허브 4개** — `/genres`(장르관: 장르 카드 + 대표곡), `/collections`(테마 컬렉션 12종 + 태그), `/search`(통합 검색 + 인기 검색어), `/messages`(쪽지함). 헤더 메뉴 8개(홈·아티스트·장르관·시대관·컬렉션·차트관·매거진·발견).
5. **콘텐츠 보강** — 연도별 스토리 7편 추가(총 11편), 아티스트 20명 추가(노래 11~30번 연결), 장르 이름을 표준 13개 장르로 정규화, 금칙어 기본 시드.
6. **정적 페이지 보강** — 사이트 소개·개인정보처리방침·이용약관 내용 확장, 문의하기 폼.
7. **SEO** — `/genres`·`/collections`·`/search`·비공개 경로 메타, sitemap에 새 허브 추가, robots에 `/messages` 차단.

## DB 적용 (무손실)
```bash
# 1) 기존 v3.1 DB 업그레이드 (백업 후)
wrangler d1 export music-portal-db --remote --output backup-v3_1.sql
wrangler d1 execute music-portal-db --remote --file=./migrate_v4.sql

# 2) 신규 설치
wrangler d1 execute music-portal-db --remote --file=./schema.sql
wrangler d1 execute music-portal-db --remote --file=./migrate.sql
wrangler d1 execute music-portal-db --remote --file=./migrate_v3.sql
wrangler d1 execute music-portal-db --remote --file=./migrate_v3_1.sql
wrangler d1 execute music-portal-db --remote --file=./migrate_v4.sql
wrangler deploy
```
> `migrate_v4.sql`은 `CREATE TABLE IF NOT EXISTS` / `ALTER TABLE ADD COLUMN` / `INSERT OR IGNORE` / `UPDATE`만 사용하며 기존 데이터를 삭제하지 않습니다.
> **코드보다 DB 마이그레이션을 먼저** 적용하세요(새 코드가 새 테이블을 조회함).

## v4.0 API 요약 (신규)
| 구분 | 경로 |
|---|---|
| 쪽지 | `GET /api/messages?box=inbox|sent&page=`, `POST /api/messages`, `GET/DELETE /api/messages/:id`, `GET /api/messages/unread`, `GET /api/members/search?q=` |
| 내 음악 | `GET /api/my/music`(+`scraps`), `GET /api/my/points`, `POST /api/scraps/:id` |
| 신고·문의 | `POST /api/reports`, `POST /api/contact` |
| 검색 | `POST /api/search/log`, `GET /api/search/popular`, `GET /api/posts?bo_table=all&q=` |
| 허브 | `GET /api/genres`, `GET /api/collections` |
| 관리자 | `GET /api/admin/reports`, `PATCH /api/admin/reports/:id`, `GET /api/admin/inquiries`, `PATCH /api/admin/inquiries/:id`, `GET /api/admin/logs`, `GET/POST /api/admin/banned-words`, `DELETE /api/admin/banned-words/:id` |

## 보안·운영
- `PBKDF2-SHA256 10만 회 + HttpOnly 쿠키`, 로그인 시도 제한(5회/15분), 금칙어 차단, 신고 중복 방지, 관리자 권한(레벨 10) 검증 유지.
- 애드센스: `site_settings.adsense_enabled`(기본 0) · `adsense_client` 자리 유지.
- 쇼핑몰: `shop_enabled=0` 예약 상태, 관리자 8번째 탭은 잠금 안내만.
- 가사 전문·악보 게재 없음(네이버·구글·Genius 검색 링크만).

## 폴더 구조
```text
music-portal-cf/
├── wrangler.toml         # Worker / D1 / Assets 바인딩
├── schema.sql            # v2 기본 스키마+시드
├── migrate.sql / migrate_v3.sql / migrate_v3_1.sql / migrate_v4.sql
├── src/index.js          # Zero-dependency Worker API
└── public/ (index.html · app.js · styles.css)  # SPA 포털 UI
```

## v5.2 마켓플레이스 (중고 직거래 · 자작곡/BGM 마켓 · 신곡 홍보 슬롯)

- **공통 마켓 탭 바** — `/shop` · `/market` · `/audio-market` · `/promote` 상단에 4개 마켓 왕복 탭(상단 글로벌 내비게이션 7개는 그대로 유지, 푸터·홈 배너에서 진입).
- **🎸 중고 악기·장비 직거래 `/market`** — 카테고리(기타/베이스·건반/피아노·드럼/타악·마이크/오디오·스피커/헤드폰·기타)·지역·상태(판매중/예약중/거래완료) 필터 + 검색. 매물 등록/수정/삭제(`/market/new`, `/market/:id`), 이미지 업로드(5MB 이하 원본 → 브라우저에서 최대 1280px JPEG 자동 압축, DataURL 저장 · 서버 MIME·용량·매직바이트 검증). **`판매자와 1:1 채팅`(`/messages?tab=chat&to=:mb_id`) · `쪽지 보내기` 즉시 연동**. `[예시]` 시드 6건은 `is_example=1` 로 구분되며 관리자에서 원클릭 일괄 삭제.
- **🎵 자작곡 · BGM 디지털 마켓 `/audio-market`** — 등록 폼에 **필수 저작권 확인 체크박스**(“본인이 100% 저작권을 보유한 자작곡/직접 제작 음원임을 확인합니다 (타인 음원·유튜브 추출 무단 판매 금지)”) + 상세 **신고하기**(`reports.target_type='audio'` → 관리자 신고 관리). 커버·장르·BPM·용도·가격·라이선스(개인용/상업용)·미리듣기(YouTube 임베드 또는 오디오 URL) · 다운로드 파일 URL(입금 확인 후에만 구매자에게 노출).
- **장바구니 → 주문 → 입금 확인 → 다운로드** — `장바구니 담기` → `/cart`(수량/삭제/합계) → `주문하기`(`market_orders` + `market_order_items` 스냅샷). `TOSS_CLIENT_KEY` 미연동 시 **무통장 입금 안내**(계좌는 `/admin?tab=orders` 에서 설정, 미설정 시 “관리자 계좌 설정 예정”). 관리자 **`입금 확인 완료`** 클릭 → 구매자 **`/my-purchases`** 에서 다운로드 링크 즉시 오픈.
- **📣 신곡 홍보 슬롯 `/promote`** — ① 메인 롤링 배너 ② 매거진 추천 소개 글 ③ 상단 공지 띠 배너(기본 50,000 / 30,000 / 30,000원 · 가격·기간은 관리자에서 수정). 신청서(희망 시작일·곡/채널 URL·홍보 문구·연락처) → `promote_requests`. 관리자 승인 시 슬롯에 따라 **`banners`(strip/main) 자동 등록** 또는 **매거진(news) 추천 글 자동 발행**, 반려·승인 취소 시 배너 OFF·글 숨김.
- **관리자 14탭** — 기존 11탭 + `중고 매물 관리`(숨김/삭제/예시 정리 + 자작곡 상품·신고) · `주문 · 입금 확인`(계좌 설정·입금 확인) · `홍보 신청 관리`(승인/반려/가격 설정). 대시보드에 중고 매물·자작곡·입금 대기·홍보 대기 카운트 추가.
- **DB (무손실·멱등)** — `market_items`, `audio_products`, `cart_items`, `market_orders`, `market_order_items`, `promote_requests` 신규 테이블 + `site_settings`(`bank_name`,`bank_account`,`bank_holder`,`promote_slots`). `ensureSchema()` 버전 52, `migrate_v52.sql` 첨부.
- **신규 API** — `GET/POST /api/market/items`, `GET/PUT/DELETE /api/market/items/:id`, `GET /api/market/items/:id/image`, `GET/POST /api/audio/items`, `GET/PUT/DELETE /api/audio/items/:id`, `GET /api/audio/items/:id/image`, `GET/POST /api/cart`, `PATCH/DELETE /api/cart/:id`, `POST /api/orders`, `GET /api/orders/mine`(=`/api/my-purchases`), `GET /api/promote/slots`, `POST /api/promote/requests`, `GET /api/promote/mine`, `GET /api/admin/market`, `PATCH/DELETE /api/admin/market/:id`, `POST /api/admin/market/purge-examples`, `PATCH/DELETE /api/admin/audio/:id`, `GET /api/admin/orders`, `PATCH /api/admin/orders/:id`, `GET /api/admin/promote`, `PATCH /api/admin/promote/:id`.

## v5.3 결제수단 7종 · OMP 포인트 결제 풀세트

- **결제수단 7종 (공식 컬러 라디오 카드)** — `/cart` 주문서와 `/promote` 홍보 신청서에서 선택:
  1. `card` 💳 신용·체크카드  2. `kakaopay` 🟡 카카오페이  3. `naverpay` 🟢 네이버페이  4. `tosspay` 🔵 토스페이  5. `bank` 🏦 무통장 입금  6. `vbank` 🏧 실시간 계좌이체 · 가상계좌  7. `point` ⭐ OMP 포인트.
- **PG 연동 구조 (`TOSS_CLIENT_KEY` · `PORTONE_STORE_ID`)** — 카드·카카오페이·네이버페이·토스페이·가상계좌는 PG 환경변수가 있을 때 연동 완료(결제 대기 주문 생성)로 동작합니다. **미연동이면 결제창을 열지 않고 400 `PG_NOT_CONFIGURED` + “PG 키 연동 전 — 무통장 입금 또는 포인트 결제를 이용해 주세요.” 안내 + `무통장 입금으로 전환` / `OMP 포인트로 전환` 폴백 버튼**이 뜹니다. 시크릿 키 값은 어떤 응답에도 노출하지 않고 연동 여부(불리언)만 표시합니다.
- **🏦 무통장 입금 (즉시 실사용)** — 관리자 계좌(`bank_name`·`bank_account`·`bank_holder`) 안내 + **현금영수증 신청**(`미신청` / `personal` 개인 소득공제 / `business` 사업자 지출증빙 + 번호 선택 입력). 입금 확인 완료 시 다운로드 즉시 오픈.
- **⭐ OMP 포인트 결제 (즉시 100% 실사용, 1P = 1원)** — 로그인 회원의 보유 포인트(`members.mb_point`) 실시간 조회, **전액 결제**(`payment_method='point'`)와 **부분 사용**(`use_points`, 다른 결제수단과 조합) 모두 지원. 전액 결제는 **즉시 `paid` 확정 + 구매자 `/my-purchases` 다운로드 즉시 오픈**, 부분 사용은 `mo_points` / `mo_pay_amount` 로 저장됩니다.
  - 서버 검증: 결제수단 ON/OFF(`PAYMENT_DISABLED`) · 포인트 비활성(`POINT_DISABLED`) · 최소 사용 포인트(`POINT_MIN`) · 최대 할인 비율(`POINT_RATIO_LIMIT`) · 잔액 부족(`POINT_INSUFFICIENT`, 조건부 `UPDATE members ... WHERE mb_point >= ?` 로 동시 주문 안전) · 전액은 포인트 수단으로(`POINT_FULL_REQUIRES_METHOD`).
  - 주문 취소 시 **사용 포인트 자동 환급 + `point_logs` 기록**(`ref_type='order_use'` / `'order_refund'`), 환급은 유니크 인덱스로 **1회만** (중복 환급 방지).
- **관리자 `/admin?tab=orders`** — 결제수단 7종 **ON/OFF 토글**(`site_settings.payment_methods`) · **PG 연동 상태 배지**(토스페이먼츠 `TOSS_CLIENT_KEY`, 포트원 `PORTONE_STORE_ID` — 연동 여부만) · **포인트 설정**(ON/OFF는 ⭐ OMP 포인트 토글, `point_min` 최소 사용 포인트, `point_max_ratio` 최대 할인 비율 %). 주문 테이블에 **결제수단 배지 · 주문금액 · 사용 포인트 · 실결제 금액 · 현금영수증** 컬럼 추가, 포인트 주문은 `취소 · 포인트 환급` 버튼.
- **DB (무손실·멱등)** — `market_orders` 에 `payment_method`(기본 `'bank'` — 기존 주문 보존) · `mo_points` · `mo_pay_amount` · `cash_receipt_type` · `cash_receipt_no`, `promote_requests` 에 `pr_payment_method` 추가. `site_settings` 에 `payment_methods`(JSON 7키) · `point_min`(기본 100) · `point_max_ratio`(기본 100). `ensureSchema()` 버전 53, `migrate_v53.sql` 첨부.
- **API 확장** — `GET /api/cart` 응답에 `payments { methods[7] · point{enabled,balance,min,max_ratio,unit_label} · pg{toss_configured,portone_configured} }` 추가, `POST /api/orders` 가 `payment_method` · `use_points` · `cash_receipt` · `cash_receipt_no` 를 받습니다. `GET /api/promote/slots` 에 `payments` 포함, `POST /api/promote/requests` 가 `payment_method` 를 저장. `GET /api/admin/orders` 에 `payment_settings` 포함, `PUT /api/admin/settings` 가 `payment_methods` · `point_min` · `point_max_ratio` 를 검증·저장.

## v5.4 유입 경로·봇 통계와 관리자 좌측 메뉴 5그룹

- **방문자·통계 고도화 (`/admin?tab=analytics`, `/admin?tab=stats` 별칭)** — 봇 제외 보기 토글(기본 ON)로 KPI(`오늘 페이지뷰`·`오늘 방문자`·`14일 합계`)와 14일 차트가 즉시 갱신됩니다. 유입 경로 요약(구글 검색 · 네이버 검색 · 다음/기타 검색 · SNS · 직접 접속 · 기타 외부)을 건수·비율 막대로 보여주고, 외부 유입 리퍼러 도메인 TOP 10과 유입 인기 랜딩 페이지 TOP 10을 표시합니다.
- **리퍼러 분류** — `Referer` 헤더와 SPA 첫 진입의 `document.referrer`를 사용합니다. 자체 도메인(`omp.kr`·`www.omp.kr`·`music-portal-cf.037979.workers.dev`)과 내부 이동은 `direct`로 처리하고, Google 계열은 `google`, 네이버는 `naver`, 다음·빙 등 검색엔진은 `daum`(다음/기타 검색 버킷), 인스타그램·틱톡·유튜브·페이스북·X·카카오·밴드 등은 `social`, 그 외 외부 사이트는 `other`로 분류합니다.
- **봇 판별** — User-Agent의 `googlebot`·`bingbot`·`yeti`·`daumoa`·`slurp`·`duckduckbot`·`facebookexternalhit`·`kakaotalk-scrap`·`headlesschrome`·`playwright`·`curl/`·`python-requests`·`bot`·`crawler`·`spider`·`epochal-search` 등을 `pv_is_bot=1`로 마킹합니다.
- **DB (무손실·멱등)** — `page_views`에 `pv_referrer_host`·`pv_referrer_type`·`pv_is_bot` 컬럼 추가(기존 일별 행 보존), 개별 페이지뷰 분석용 `page_view_events` 테이블 신규. `ensureSchema()` 버전 54, `migrate_v54.sql` 첨부. 기존 데이터는 삭제하지 않습니다.
- **관리자 좌측 메뉴 5그룹** — 기존 14개 탭의 키·URL·권한·기능을 그대로 유지하며 `기본 현황`(대시보드·방문자·통계) / `회원·콘텐츠`(회원 관리·게시판·메뉴 관리·음악 콘텐츠 관리·배너·팝업·공지) / `쇼핑몰·마켓`(장비샵 관리·중고 매물 관리·주문·입금 확인·홍보 신청 관리) / `연동·설정`(환경설정·외부 키·광고 설정) / `도구·보안`(도구·자동화·보안·금칙어·백업)으로 묶어 섹션 라벨·구분선을 표시합니다. 모바일 390px에서도 가로 넘침 없이 그룹별로 표시됩니다.
- **API** — `GET /api/admin/analytics`는 기본 봇 제외(`exclude_bots=1`). 전체 포함은 `?exclude_bots=0` 또는 `?include_bots=1`. 응답에 `bot_filter`·`traffic{total, items[6], top_referrers, top_landing}`이 추가되며 기존 `daily`·`totals_14d`·`today_stats` 키는 그대로 유지됩니다. `POST /api/pageview`는 `{ path, referrer? }`를 받고, 유입 경로·봇 구분은 2026-12-29 v5.4 배포 이후 접속부터 정확히 쌓입니다(검색 노출·클릭 수는 구글 서치콘솔에서 별도 확인).

## v5.4.1 VideoObject `uploadDate` ISO-8601(시간대 포함) 수정

- 구글 서치콘솔 알림(2026-12-29 16:03 KST) — `omp.kr` 동영상 구조화된 데이터: `'uploadDate'`의 datetime 값이 잘못됨 / datetime 속성(`'uploadDate'`)에 시간대가 누락됨.
- 원인: `/song/:id` JSON-LD의 `VideoObject.uploadDate`(그리고 `MusicRecording.datePublished`)가 `created_at.slice(0, 10)` 즉 날짜만(`2026-12-29`) 들어가 있었음.
- 수정: `toIsoDateTime(value, fallbackYear)` 헬퍼 추가 — D1 `posts.created_at`(UTC `datetime('now')`, `YYYY-MM-DD HH:MM:SS`)을 시간대가 있는 ISO-8601(`2026-12-29T06:22:16.000Z`)로 변환. `YYYY-MM-DD`만 있으면 `T00:00:00.000Z`, 이미 시간대가 있으면 정규화만. 파싱 불가·빈 값·미래(+1일 초과) 값은 `release_year` → `YYYY-01-01T00:00:00.000Z`, 그것도 없으면 개장일 `2026-12-26T00:00:00.000Z`로 대체.
- DB·라우트 변경 없음(읽기 전용 변환), 기존 데이터 무손상.

## v5.5 아티스트 페이지 '수집 예정 (앨범별)' · 중복 곡 정리

- **아티스트 페이지 `수집 예정 (앨범별)` 섹션** — 기존 아티스트 페이지(`/artist/:slug`)에서 이미 등록된 곡(재생 가능)은 맨 위 `대표곡` 그대로 두고, 그 아래에 `수집 예정 (앨범별)` 카드를 추가합니다. `수집 예정` 배지 · `영상·해설 순차 등록 예정 — 앨범별 수록곡 제목만 먼저 안내합니다.` 안내 1줄 · 앨범(발매연도 · 정규/싱글 등)별 카드에 수록곡 제목만 순번 목록으로 보여주며, `접기/펼치기` 버튼으로 접을 수 있습니다. 수집 예정 곡은 게시글이 아니므로 **빈 `/song/*` 페이지는 만들지 않습니다**(SEO 보호). 모바일 390px에서 가로 넘침 0.
- **DB (무손실·멱등)** — `artist_upcoming_tracks` 테이블 신설(수집 예정 630곡 · 419 아티스트 그룹). `aut_no`(마스터 표 번호 371~1000, UNIQUE) · `artist_id`(=`artists.artist_slug`) · 앨범명/순번/유형/발매연도 · `sort_order` · 곡 제목 · `track_genre` · `release_year` · `era_decade` · `verified` · `batch` · `confidence`. `ensureSchema()` 버전 55, `migrate_v55.sql`에 DDL + 630곡 `INSERT OR IGNORE` + `schema_version=55` 수록(재실행해도 중복 없음).
- **API** — `GET /api/artists/:slug` 응답에 `upcoming`(앨범별 그룹 배열 `{album, album_seq, album_type, album_year, tracks[{no, title, release_year, era_decade, verified}]}`)과 `upcoming_count`가 추가됩니다. 기존 `artist`·`songs` 키와 값은 그대로입니다. 테이블이 없는 DB에서도 오류 없이 `upcoming: []`을 반환합니다.
- **노출 범위** — 라이브 `artists` 30명 전원의 `artist_slug`가 `artist_display.json`의 `artist_id`와 매칭되어 **30명 / 159곡**이 아티스트 페이지에 노출됩니다. 나머지 아티스트 그룹(389개 · 471곡, 아직 `artists` 행이 없는 가수 포함)은 같은 테이블에 그대로 보존되어 향후 아티스트 행을 만들면 자동으로 표시됩니다.
- **중복 정리** — 라이브에 중복 등록돼 있던 `Clair de Lune`(Claude Debussy) 2건 중 메타데이터가 완성된 `wr_id #330`(연대 1900s · `title_ko` 달빛 · 태그 6종 · 해설 222자)을 유지하고, `wr_id #398`(연대 공란 · 태그 3종 · 해설 201자)을 삭제했습니다. 백업은 `work/omp-v55/clair_de_lune_backup.json`. 정리 후 전체 게시글 **429 → 428건**, 음악 단곡 **370 → 369건**.

## v5.6 아티스트 「음악사전」 — 프로필 표 · 본문 섹션 · 디스코그래피 · 자동 링크 매칭

- **`/artist/:slug` 개편 (나무위키형 음악사전)** — ① 히어로의 가수명 옆에 금색 **`♪ 작품 · 앨범`** 버튼을 두고, 누르면 아래 탭의 **작품 · 앨범(디스코그래피)** 이 열리며 부드럽게 스크롤합니다(URL `#albums`). ② 한 줄 소개 아래 **`음악사전 프로필`** 카드: 2열 기본 정보 표(label/value, 공식 링크는 새 창) + **목차(1. 개요 · 2. 생애와 활동 …)** + **접기/펼치기 섹션(`<details>`)** + `전체 접기/펼치기` + 출처 메모. ③ **`대표곡 (영상)` ↔ `작품 · 앨범` 탭**: 앨범 카드(앨범명 · 발매연도 · 정규/미니/싱글 · 레이블 · 설명)마다 번호·제목·메모·`▶ 감상`(등록 영상 `/song/:id` 링크) 또는 `영상 준비 중` 표시. ④ 상세 정보가 아직 없는 아티스트는 v5.5 `artist_upcoming_tracks` 를 **`대표 앨범 · 수록곡`** 으로 자연스럽게 보여주며(‘수집 예정’ 문구 제거), 백과가 채워지면 자동으로 풀 사전 뷰로 바뀝니다. 다크 `#23154E`+`#F5C518` / 라이트 모두 대응, 모바일 390px 넘침 0. 빈 `/song/*` 페이지는 만들지 않습니다.
- **DB (무손실·멱등, schema_version 56)** — `artist_encyclopedia` 테이블 신설(`artist_slug UNIQUE` · `profile_table` · `bio_sections` · `discography_json` · `source_note` · `updated_at`). 기존 `artists`(30) · `posts`(428) · 회원·마켓·결제 테이블 무변경. `ensureSchema()` 56, `migrate_v56.sql` = DDL + 마이클 잭슨 샘플 1명 + `schema_version=56`.
- **API** — `GET /api/artists/:slug` 에 `encyclopedia`(표·섹션·출처·갱신일)와 `discography`(`{has_encyclopedia, albums[{album, release_year, type, label, description, album_seq, tracks[{track_no, title, note, wr_id, wr_subject, youtube_id, linked}]}], album_count, track_count, linked_count}`) 추가. 기존 `artist` · `songs` · `upcoming` · `upcoming_count` 는 그대로(테이블 없는 DB에서도 안전).
- **자동 링크 매칭** — 트랙에 `song_wr_id` 가 없어도 이 아티스트의 등록 곡(`artist_slug` 일치 또는 `wr_artist` 아티스트명 일치)과 제목을 정규화 비교해(소문자·NFKC, `(Remastered)` `(feat. …)` `[Official Video]` 괄호 부제 제거, `Official Video`/`Lyrics`/`Topic` 꼬리말 제거, `아티스트명 - 제목` 접두어 제거) 자동으로 `/song/:id` · `▶ 감상` · 썸네일을 붙입니다. 수동 `song_wr_id` 는 이 아티스트 곡이면서 제목이 일치할 때만 최우선 사용(다른 곡으로 바뀐 id 방어). **나중에 새 영상이 `posts` 에 추가되면 재작업 없이 즉시 링크가 켜집니다.** 매칭은 해당 아티스트 곡 범위로만 제한해 다른 가수 동명 곡에 오연결되지 않습니다.
- **관리자 API · 일괄 등록 스크립트** — `GET/POST /api/admin/artist-encyclopedia`(1~60명 `{items:[…]}`), `DELETE /api/admin/artist-encyclopedia/:slug`(관리자 `mb_level>=10`). `discography` / `discography_json` 키 둘 다 허용, `tracks` 가 문자열 배열이면 `{track_no, title}` 로 자동 정규화. `scripts/import_artist_encyclopedia.py` = JSON 검증 → `--sql` 생성 / `--api` / `--d1` 반영. 샘플 `scripts/samples/michael-jackson.json`.
- **마이클 잭슨 샘플** — 위키백과 공개 팩트 기반으로 새로 정리(나무위키 문장 미사용): 기본 정보 표 11행 · 본문 5섹션(개요/생애와 활동/음악적 특징/영향과 평가/대표 앨범 해설) · 정규 앨범 6장(Off the Wall 1979 · Thriller 1982 · Bad 1987 · Dangerous 1991 · HIStory 1995 · Invincible 2001) 75트랙. 라이브 등록 영상 4곡(Billie Jean #20 · Rock With You #506 · Beat It #607 · Thriller #608)과 자동 연결.
- **SEO** — `/artist/:slug` `<title>` → `… — 음악사전 · 프로필·앨범 | OMP`, 설명은 음악사전 개요 첫 문단, JSON-LD `MusicGroup` 에 `album`(`MusicAlbum`) 목록 추가.

## v5.7 전체 가수 artists 자동 생성·연결 — 곡 428건의 wr_artist 265종 정리 (schema_version 57)

- **왜** — `omp.kr` 에 곡은 428건(단곡 369 + 논스톱 34)인데 정식 `/artist/:slug` 는 초기 아티스트 30명뿐이었습니다. 이제 음악 게시판 단곡의 모든 `wr_artist` 를 정규화해 **`artists` 30명 → 245명**(기존 30 + 신규 215)으로 늘리고, **단곡 369건 중 368건**에 `artist_slug` 를 연결했습니다(나머지 1건은 아래 제외).
- **정규화 규칙** — ① `(feat. …)` · `feat. …` 크레딧 제거 ② 끝 괄호는 별칭(`방탄소년단 (BTS)` → 방탄소년단 + BTS, `IU (아이유)` → IU + 아이유, `Silica Gel (실리카겔)` → Silica Gel) ③ `&` · `,` · `/` 표기는 첫 아티스트를 리드로 사용(`Ella Fitzgerald & Louis Armstrong` → Ella Fitzgerald, `Bruno Mars, Anderson .Paak, Silk Sonic` → Bruno Mars, `Charles Gounod / J.S. Bach` → Charles Gounod) ④ `Simon & Garfunkel` 같은 활동명은 쪼개지 않음 ⑤ 대소문자·구두점·`é/ë` 같은 발음 기호를 무시하고 기존 `artists` 의 `name_ko`·`name_en`·`name_local` 과 대조해 **같은 가수를 두 번 만들지 않음**(예: `X Japan`→`x-japan`, `Spitz`→`spitz`, `Michael Bublé`→`michael-buble`, `NewJeans`→`newjeans`).
- **슬러그** — `artist_upcoming_tracks`(v5.5 · 630곡)의 `artist_id` 와 같은 규칙을 우선 사용해 **신규 215명 중 139명**이 이미 1,000곡 마스터 표의 `대표 앨범 · 수록곡` 탭과 자동으로 연결됩니다(예: `AC/DC`→`acdc`, `(G)I-DLE`→`gidle`, `The Notorious B.I.G.`→`notorious-big`, `Frédéric Chopin`→`frederic-chopin`, `유재하`→`yoo-jaeha`). 나머지 76명은 이름에서 소문자 하이픈 슬러그를 새로 만들고(한글은 로마자: `성시경`→`seongsigyeong`), 슬러그가 겹치면 `-2` 를 붙입니다.
- **신규 아티스트 메타(가짜 경력 없음)** — `bio` = `등록된 곡 N곡 · 상세 음악사전 정보 준비 중`, `image_url` = 최다 조회 곡의 YouTube 썸네일(`i.ytimg.com/vi/<id>/hqdefault.jpg`), `country`·`continent` = 곡의 `country`/`continent` 최빈값, `popularity` = 등록 곡 수(최대 74 → 기존 30명 75~99 아래에 정렬), `initial_ko`(한글 이름 초성)·`initial_en`, `artist_type` = `solo`. `artist_encyclopedia` 는 비워 둡니다(상세 사전은 추후 작성).
- **DB (무손실 · 멱등, schema_version 57)** — `migrate_v57.sql` = 신규 아티스트 215명 `INSERT OR IGNORE` + `posts.artist_slug` 백필(`UPDATE … WHERE artist_slug IS NULL`) + `schema_version 57` · `v57_artist_backfill 1`. **이미 `artist_slug` 가 채워진 40곡은 절대 덮어쓰지 않습니다.** `shostakovich`(실제 앙드레 류) 레코드는 이름·내용 그대로 유지.
- **제외** — 논스톱 모음(`content_type='mix'` 34건 · Various Artists · Ballroom Mix 등)·매거진·뉴스 25건은 아티스트로 만들지 않고 `artist_slug` 를 비워 둡니다. 단곡 중 **`#393 Jazz In Paris`(`Media Right Productions`)** 1건은 제작사·스톡뮤직 채널 표기라 제외(아티스트 미생성 · `artist_slug` NULL).
- **향후 곡 자동 생성 (`src/index.js`)** — `resolveSongArtistSlug()` · `linkSongArtist()` 헬퍼.
  - `POST /api/posts`(글쓰기), `PUT /api/posts/:id`(`artist_slug` 가 비어 있는 곡 수정 시), `POST /api/agent/ingest`(에이전트 입고), `POST /api/admin/import`(관리자 일괄 등록)에서 새 음악 단곡이 들어오면 `wr_artist` 로 기존 아티스트를 찾거나(`name_ko/en/local`·슬러그 대조, 30초 캐시) 없으면 **`artists` 행을 자동 생성**하고 `posts.artist_slug` 를 연결합니다. 응답에 `artist_slug` 가 함께 돌아갑니다.
  - 논스톱 모음(`content_type='mix'`) · 음악 게시판이 아닌 글 · 빈 이름 · `Various Artists` / `Media Right Productions` 는 건너뜁니다. 이미 채워진 `artist_slug` 는 덮어쓰지 않습니다.
  - 자동 생성 아티스트(`등록된 곡 N곡 · …` 소개문)만 곡 수·인기도를 다시 맞추고(`refreshAutoArtistStats`), 사람이 쓴 소개문이 있는 기존 아티스트는 건드리지 않습니다.
- **아티스트 페이지 레이아웃 개편 (v5.7 · 사용자 요청)** — ① 히어로 아래를 가로막던 큰 `음악사전 프로필` 섹션을 없애고 **탭 안으로 이동**. ② 히어로 한 줄 소개 아래 남는 공간에 음악사전 개요 첫 단락 **요약글**(`hero-summary`, 최대 180자 · 2~3줄 말줄임)과 **핵심 칩 2~3개**(`hero-facts`: 출생 · 국적 · 활동 시기)를 은은하게 배치(백과가 없는 아티스트는 아무것도 넣지 않아 깔끔). ③ **메인 탭 3개**: **`대표곡 (영상) N`(기본 활성, 디폴트)** · **`프로필`**(음악사전 2열 표 + 목차 + 접기/펼치기 섹션 + 출처, 해시 `#profile`) · **`작품 · 앨범 X앨범 · Y곡`**(디스코그래피, 해시 `#albums`). 백과가 없으면 `프로필` 탭을 숨기고, 앨범도 없으면 탭 없이 `대표곡 (N)` 헤드만. ④ 히어로 가수명 옆 **`♪ 작품 · 앨범`** 버튼 → `#albums` 탭 전환. ⑤ 탭은 좌우 방향키로 이동, 모바일 390px 에서 3탭 한 줄(자연스러운 가로 스크롤) · 문서 가로 넘침 0 · JS 에러 0.
- **기타** — `APP_VERSION 5.7`, `ensureSchema()` 57(빠른 경로 `>= 57`, `idx_posts_artist` 보강), `/sitemap.xml` 아티스트 URL 한도 `200 → 1000`(245명 전원 포함).

## v5.8 `/artists` 페이지네이션·검색·필터 개편 + `/korea` 한국관 신설 (스키마 변경 없음 · D1 쓰기 0행)

- **`/artists` 개편** — 417명을 한 화면에 펼치던 목록을 **페이지당 24명 · 18페이지**로 나눴습니다. 24 = 카드 그리드 배수(데스크톱 6열×4줄, 모바일 2열×12줄).
  - **실시간 이름 검색** — 한글·영문·현지명(`name_ko` · `name_en` · `name_local`)을 공백 무시 부분 일치로 즉시 필터(입력할 때마다 결과·URL `?q=` 갱신, 서버 재요청 없음).
  - **국가 필터** — `전체(417) / 한국(KR)(54) / 해외(363)` 세그먼트 버튼(현재 검색어 기준 인원 표시).
  - **초성 필터** — 한글 초성 `ㄱ~ㅎ`(`initial_ko`) + 영문 `A~Z`(`initial_en`). 현재 국가·검색 조건에서 0명인 초성은 비활성 표시, 다시 누르면 해제.
  - **정렬** — `곡수순`(기본 · `song_count` 내림차순 → 인기도) / `이름순`(가나다/ABC). `GET /api/artists` 가 `song_count`·`has_encyclopedia` 를 함께 내려줍니다(읽기 전용 집계).
  - **📖 음악사전 배지** — `artist_encyclopedia` 에 등재된 **30명** 카드에 골드 `📖 음악사전` 배지(헤더에 `📖 음악사전 30명` 요약). 기존 `/artist/:slug` 링크 그대로.
  - 모든 필터·정렬·페이지 상태를 URL(`/artists?q=…&region=kr&initial_ko=ㄱ&sort=name&page=2`)에 동기화해 공유·새로고침·기존 홈 초성 링크(`/artists?initial_ko=…`)가 그대로 동작합니다.
- **`/korea` 한국관 신설** — D1 기존 데이터만 읽어 **자동 큐레이션**(읽기 전용 쿼리, 스키마 변경·D1 쓰기 0행).
  - **소스 규칙** — 한국 곡 = `posts.country='KR'` 단곡(**204곡**), 한국 아티스트 = `artists.country='KR'`(**54명**, 이 중 음악사전 **11명**).
  - **연대별 필터** — `전체 / 1970-80s(17) / 1990s(27) / 2000s(33) / 2010s+(118)`. `era_decade` 기준이며 연대 미표기 9곡은 `전체`에만 표시(안내 문구 노출).
  - **장르 탭(자동 분류 · 겹침 허용)** — `K-Pop(180) · 가요(38) · 발라드(56) · 트로트(5) · 인디·록(9) · OST·연주(6) · 힙합(4)`. `ca_name` 과 `tags` 규칙으로 서버에서 분류하며 어느 규칙에도 안 걸리는 곡은 `가요` 로 기본 분류합니다. `가요` = 1970~90년대 한국 대중가요 묶음.
  - **대표 한국 아티스트 12명** — `artists.country='KR'` 를 인기도·곡수순으로 정렬한 원형 카드(📖 음악사전 배지 포함) → `/artist/:slug`.
  - **대표 곡 리스트** — 조회+좋아요×2+재생 순, 24곡씩 먼저 보여 주고 `더 보기` 로 24곡씩 추가(최대 204곡). 카드에 자동 분류 장르·연도 표시.
  - **API** — `GET /api/korea?era=…&genre=…`(에지 캐시 대상 추가), 응답에 `eras`·`genres` 카운트, `stats`, `artists`(12명), `items`(필터된 전체 곡).
  - **SEO** — `/korea` 전용 `title`·`description`·`canonical`·OG/Twitter + `CollectionPage` JSON-LD(빵부스러기 + 한국 대표곡 `ItemList` 10곡), `sitemap.xml` staticPaths 및 사람용 `/sitemap` 에 등록, `wrangler.toml` `run_worker_first` 에 `/korea` 추가.
- **상단 내비게이션** — `한국관`(`/korea`) 메뉴를 차트관과 매거진 사이(order 6)에 추가, 매거진 7 · 발견 8 · 장비샵(숨김) 9 로 조정. `DEFAULT_NAV_MENU`(worker) · `DEFAULT_NAV_MENU_CLIENT`(app.js) · 라이브 D1 `site_settings.nav_menu` 1행을 함께 갱신(다른 설정·데이터 무변경). 모바일 390px·360px에서 8개 메뉴 1줄 유지(가로 넘침 0).
- **기타** — `APP_VERSION 5.8`, `ensureSchema()` 57 그대로(스키마 변경 없음). 변경 파일: `src/index.js` · `public/app.js` · `public/styles.css` · `wrangler.toml`.

## v5.9 하위 페이지 전수 에지 캐시 (caches.default · 5~10분 · 스키마 변경 없음 · D1 쓰기 0행)

기존 v5.1 에지 캐시는 홈·일부 목록 API(`/api/home` 등 8개, 30초)에만 걸려 있었고 HTML 페이지와 나머지 하위 API(`/api/charts`·`/api/posts`·`/api/posts/:id`·`/api/artists/:slug` 등)는 매 요청 D1 을 읽었습니다. v5.9 는 **비로그인 GET 공개 요청 전부**를 Cloudflare Cache API(`caches.default`)에 저장하고, 캐시 HIT 이면 D1 을 전혀 읽지 않습니다.

- **HTML 페이지 (스켈레톤 + 경로별 SEO 메타·JSON-LD 포함해 캐시)**
  - 목록·홈 **5분(`s-maxage=300`)**: `/` · `/charts` · `/artists` · `/korea` · `/genres` · `/eras` · `/collections` · `/discover` · `/search` · `/board/*` · `/market` · `/audio-market` · `/shop` · `/promote` · `/sitemap` · `/about` · `/privacy` · `/terms` · `/contact`
  - 상세 **10분(`s-maxage=600`)**: `/song/:id`(곡 상세) · `/artist/:slug`(아티스트·음악사전)
  - HTML `Cache-Control: public, s-maxage=<300|600>, max-age=60`
- **공개 GET API**
  - 목록 5분: `/api/home` · `/api/genres` · `/api/eras` · `/api/collections` · `/api/artists` · `/api/korea` · `/api/shop` · `/api/boards` · `/api/charts` · `/api/discovery` · `/api/settings` · `/api/search/suggest` · `/api/search/popular` · `/api/posts` · `/api/banners` · `/api/radio/queue` · `/api/market/items` · `/api/audio/items` · `/api/promote/slots` · `/api/members/:id/posts`
  - 상세 10분: `/api/posts/:id` · `/api/artists/:slug` · `/api/market/items/:id` · `/api/audio/items/:id`
  - API `Cache-Control: public, s-maxage=<300|600>, stale-while-revalidate=60` (브라우저 캐시 없음 — 관리자 수정 직후 갱신 지연 최소화)
- **`/sitemap.xml` 10분 캐시** (`/robots.txt` 는 정적이라 캐시 안 함)
- **절대 캐시하지 않음** — `/admin` · `/login` · `/register` · `/reset-password` · `/messages` · `/member/*` · `/write` · `/account` · `/my-music` · `/cart` · `/my-purchases` HTML, `/api/auth/*` · `/api/admin/*` · `/api/me*` · `/api/my*` · `/api/cart*` · `/api/orders*` · `/api/messages*` · `/api/chats*` · `/api/playlists*` · `/api/members/search` · `/api/market|audio/items/:id/image` 등 회원별·인증 API, `POST`/`PUT`/`PATCH`/`DELETE`, **로그인 세션 쿠키(`mp_session`) 보유 요청**, 그리고 **200 이 아닌 모든 응답(404·500·503)**. 응답 헤더 `X-OMP-Cache: HIT|MISS` 로 캐시 상태를 확인할 수 있습니다.
- **D1 한도 초과 안내** — D1 무료 일일 한도 에러(`free tier daily row read/write limit` 등)일 때 500 대신 **503** 안내(HTML 은 “잠시 이용할 수 없습니다 … 매일 오전 9시(한국 시간)에 자동으로 초기화됩니다”, API 는 `{ code: 'D1_DAILY_LIMIT' }` JSON)를 `Cache-Control: no-store` 로 반환하며 절대 캐시하지 않습니다.
- `APP_VERSION 5.9`, 스키마 변경 없음(`ensureSchema 57` 그대로), D1 쓰기 0행. 변경 파일: `src/index.js` · `README_KR.md`.
