# 뮤직 포털 v2 (`music-portal-cf-v2`) 배포 & 업그레이드 가이드

Cloudflare **Workers + D1 무료 플랜** 기준, Zero-dependency(외부 npm 패키지 없음) 구조로 제작된 글로벌 음악 포털 v2입니다.
기존 `singer-songs` 및 `music-portal-g7`과 완전히 분리되어 동작합니다.

---

## 1. 주요 개선 사항 (v1 → v2)

- **필수 버그 수정**
  - `악보·가사` 카테고리 완전 제거 → **`곡 이야기·감상 포인트`**로 대체 + 외부 가사 검색 링크(네이버 / Google / Genius)
  - 비로그인 사용자에게 `수정·삭제` 버튼이 노출되던 CSS/DOM 버그 수정 (`[hidden], .hidden { display: none !important; }` + JS/API 이중 권한 검증)
- **다단 포털 메인 홈**
  - 1줄 고정 헤더 + 실시간 자동완성 검색 + 다크/라이트 모드
  - 오늘의 추천 히어로 배너
  - 인기 아티스트 원형 선반 (`ㄱ~ㅎ` / `A~Z` 색인)
  - 가로 카드 선반 4개 (`지금 인기 있는 곡`, `1970s~1990s 레전드`, `댄스스포츠 연습곡`, `국가별·글로벌 명곡`)
  - 우측 실시간 랭킹 사이드바 (`TOP 10`, `최신`, `댓글`)
- **풀세트 메뉴**
  - **차트관** (`/charts`): `TOP 200`, `장르별`, `시대별`, `뮤직비디오`
  - **매거진·게시판 5종**: `음악 뉴스`, `신곡·새 앨범`, `음악의 역사`, `장르·용어 백과`, `자유·추천`
  - **발견 4종** (`/discover`): `추천`, `인기`, `태그`, `히스토리`
  - **내 음악 5종** (`/my-music`, 구매 메뉴 제외): `맞춤 추천`, `최근 들은 곡`, `가장 많이 들은 곡`, `좋아한 음악`, `내 앨범`
  - **시대관 연도별 스토리 아카이브** (`/eras`, 벅스 연도별 스타일)
- **SEO · 보안**
  - 경로별 동적 `OG` / `Twitter` 메타 + JSON-LD (`WebSite SearchAction`, `MusicRecording`, `VideoObject`, `Article`)
  - 보안 응답 헤더 5종 (`CSP`, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`)
  - 동적 `/robots.txt` (`/api/`, `/login`, `/account`, `/admin`, `/write` 차단) 및 `/sitemap.xml`
  - `PBKDF2-SHA256` 10만 회 + `timingSafeEqual` + 로그인 시도 제한(`login_attempts`) + 비밀번호 변경 API
- **운영 편의**
  - 18명 글로벌 아티스트 + **38곡 검증 시드**(고해상도 YouTube 썸네일) + 6개 연도 스토리 + 5개 매거진 샘플 글
  - 관리자 `/admin`: 회원 관리, 따옴표·쉼표 안전 CSV/JSON 일괄 등록, YouTube oEmbed 깨진 영상 일괄 점검

---

## 2. 신규 D1 설치 vs 기존 v1 업그레이드

### 방법 A: 신규 DB 설치 (`schema.sql`)
```bash
wrangler d1 create music-portal-db
# 생성된 database_id를 wrangler.toml에 입력 후
wrangler d1 execute music-portal-db --remote --file=./schema.sql
wrangler deploy
```

### 방법 B: 기존 v1 `music-portal-cf` DB 무손실 업그레이드 (`migrate.sql`)
기존 회원/댓글/포인트/곡 데이터를 유지하면서 v2 테이블과 컬럼만 추가합니다.
```bash
wrangler d1 execute music-portal-db --remote --file=./migrate.sql
wrangler deploy
```

---

## 3. 첫 최고관리자(레벨 10) 지정

배포 후 실제 사용할 아이디로 먼저 회원가입한 뒤 실행하세요.
```bash
wrangler d1 execute music-portal-db --remote --command="UPDATE members SET mb_level = 10 WHERE mb_id = '본인아이디';"
```
