# 뮤직포털 v4.0 (리자 최종 완성판) — `music-portal-cf`

Cloudflare **Workers + D1 무료 플랜** 기준. 제미나이 v3.1(2단 포털 홈 디자인·동라디오·게시판 스킨·승인제)을 기반으로 그누보드7 스타일의 모듈(회원·게시판·관리자·댓글·좋아요·쪽지)을 완성한 버전입니다.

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
