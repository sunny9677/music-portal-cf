# 뮤직 포털 v3 (`music-portal-cf-v3`) 업그레이드 & 배포 가이드

Cloudflare **Workers + D1 무료 플랜** 기준, 기존 v2 데이터와 보안을 그대로 유지하면서 **5가지 핵심 기능을 업그레이드**한 패키지입니다.
기존 `singer-songs` 및 `music-portal-g7`은 절대 건드리지 않습니다.

## 1. v3 핵심 추가 기능
1. **상단 `동라디오` 버튼 + 하단 고정 미니 플레이어** — 대비 색상(`동` 노랑 / `라디오` 코랄 + `LIVE` 배지), 라우트 이동 중에도 끊김 없는 재생(SPA `#appRoot` 외부 배치), 이전/재생·일시정지/다음/좋아요/닫기 + 우측 대기열 드로어(`차트 TOP` / `즐겨찾기`).
2. **홈 가로 카드 선반 무한 자동 슬라이드(Marquee)** — `hover`/`focus-within` 일시정지, 수동 스크롤/터치 지원, `prefers-reduced-motion` 존중.
3. **게시판 커스텀 스킨 시스템 (`boards.bo_skin`)** — `list`, `webzine`, `gallery`, `video`, `timeline` 5종 스킨, 관리자 화면에서 즉시 변경·저장.
4. **매거진 5종 & 연도별 스토리(`era_stories`) 관리자 CRUD + 상단 `곡 등록` 바로가기**.
5. **그누보드 7 스타일 좌측 사이드바 관리자 센터 (`/admin`) 7개 탭** — 대시보드 / 환경설정(`site_settings`, `shop_enabled=0`) / 회원 관리 / 게시판·매거진 관리 / 음악 콘텐츠 관리 / 도구·자동화 / 쇼핑몰 관리(영카트형 확장 예약).

## 2. DB 적용 방법 (기존 데이터 보호)

### 기존 v2 D1 DB를 v3로 안전하게 업그레이드 (`migrate_v3.sql`)
```bash
wrangler d1 execute music-portal-db --remote --file=./migrate_v3.sql
wrangler deploy
```

### 신규 D1 DB에 처음 설치 (`schema.sql`)
```bash
wrangler d1 create music-portal-db
# 생성된 database_id를 wrangler.toml에 입력 후
wrangler d1 execute music-portal-db --remote --file=./schema.sql
wrangler deploy
```
