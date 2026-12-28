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
