# 뮤직 포털 v3.1 (`music-portal-cf-v3_1`) 배포 & 업그레이드 가이드

Cloudflare **Workers + D1 무료 플랜** 기준, 기존 v3 디자인·데이터·보안을 유지하면서 9가지 핵심 품질/기능 업그레이드를 적용한 패키지입니다.

## 적용된 9가지 업그레이드
1. **모바일 홈 가로 오버플로(`4478px`) 완전 해결** — `@media (max-width: 980px)`에서 `minmax(0, 1fr)` 적용, `.portal-main/.portal-side/.panel/.hero-banner > * { min-width: 0 }`, 관리자 모바일 가로 탭바 및 `.table-scroll` 적용(`html`/`body`에 `overflow-x: hidden` 미사용).
2. **가로 스크롤바 숨김 + `인기 아티스트` 무한 마키 자동 슬라이드** — hover/focus 일시정지, `prefers-reduced-motion` 존중.
3. **`동라디오` YouTube 임베드 `200×200px` 정책 준수** — PC/모바일 모두 최소 `200×200px` 확보, 모바일 접기 시 `iframe.src=''`로 재생 완전 중단, `차트 TOP · 최신곡 · 모음(1h+) · 즐겨찾기` 4탭 + 시대/장르 필터 + 셔플, `--radio-h` ResizeObserver 동기화.
4. **모바일 헤더 정리** — 로그인 시 보조 메뉴(`곡 등록`, `내 음악`, `내 계정`, `관리자`, `로그아웃`)를 `☰` 메뉴로 수납.
5. **`논스톱 모음 (1h+)`** — `posts.content_type('song'|'mix')`, `duration_min` 컬럼 추가, 홈 우측 사이드바 + 발견 탭 + 동라디오 `모음(1h+)` 연결.
6. **관리자 4대 API UI 연결** — 아티스트 추가/편집, 연도 스토리 편집, 게시판 추가/수정/삭제(`1=전체/2=회원/10=관리자` 힌트), 곡 상태 변경, 도구 탭 게시판 선택 및 건너뜀 건수, 환경설정 `adsense_client`/`radio_autoplay`.
7. **게시판별 승인제 (`bo_use_approval` / `wr_status`)** — `community=0`(즉시게시), 나머지 `1`(승인대기). 공개 목록/차트/검색/라디오/사이트맵은 `wr_status='published'`만 반환.
8. **에이전트 전용 등록 API (`POST /api/agent/ingest`)** — `X-Agent-Key` 헤더를 Cloudflare Secret `AGENT_API_KEYS`와 대조(소스코드 평문 키 없음), 최대 50건, 중복 YouTube ID 스킵, 해설 200자 미만 경고, oEmbed 확인.
9. **다국어(i18n) 확장 슬롯** — `wr_lang`, `title_en`, `title_ko`, `artist_en` 컬럼 및 헤더 `🌐` 전환 스텁.

## DB 적용 (무손실)
```bash
# 기존 v3 DB 업그레이드
wrangler d1 execute music-portal-db --remote --file=./migrate_v3_1.sql

# 에이전트 API 키 시크릿 설정 (선택)
wrangler secret put AGENT_API_KEYS
# 예: {"claude":"YOUR_SECRET_KEY","gemini":"YOUR_SECRET_KEY"}

# 신규 설치
wrangler d1 execute music-portal-db --remote --file=./schema.sql
wrangler deploy
```
