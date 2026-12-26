# Cloudflare Workers + D1 뮤직 포털 배포 가이드

> **안내:** 현재 환경에서는 Cloudflare 원격 로그인 시 CAPTCHA가 차단되어 자동 로그인할 수 없습니다. 아래 순서대로 본인 PC 터미널(`wrangler deploy`) 또는 **GitHub 연동 자동 배포**로 직접 올려주세요.

---

## 1. 프로젝트 폴더 구조

```text
music-portal/
├── wrangler.toml        # Worker / D1 / 정적 에셋 바인딩 설정
├── schema.sql           # 그누보드5 + 영카트5 스타일 D1 SQLite 스키마 & 시드
├── src/
│   └── index.js         # Zero-dependency API & 인증 Worker
└── public/
    ├── index.html       # 야후 스타일 뮤직 포털 화면
    ├── styles.css       # 네이비·퍼플 반응형 스타일
    └── app.js           # 목록·검색·YouTube 임베드·로그인·관리자 SPA 로직
```

---

## 2. Node.js 및 Wrangler 준비

```bash
npm install -g wrangler
wrangler login
```

---

## 3. D1 데이터베이스 생성 및 `wrangler.toml` 수정

```bash
wrangler d1 create music-portal-db
```

출력 결과에 표시되는 `database_id` 값을 복사해 `wrangler.toml`에 붙여 넣습니다.

```toml
[[d1_databases]]
binding = "DB"
database_name = "music-portal-db"
database_id = "여기에_생성된_UUID_입력"
```

---

## 4. 스키마 및 샘플 데이터 반영

```bash
# 원격 D1에 테이블 생성 + 시드 데이터 입력
wrangler d1 execute music-portal-db --remote --file=./schema.sql
```

로컬에서 미리 테스트하고 싶다면 `--remote` 대신 `--local` 옵션을 사용합니다.

```bash
wrangler d1 execute music-portal-db --local --file=./schema.sql
wrangler dev
```

---

## 5. 배포하기 (택 1)

### 방법 A. 터미널에서 즉시 배포
```bash
wrangler deploy
```

### 방법 B. GitHub 연동 자동 배포 (권장)
1. 이 폴더 전체를 본인 GitHub 저장소에 Push 합니다.
2. Cloudflare 대시보드 → **Workers & Pages** → **Create** → **Connect to Git**을 선택합니다.
3. 저장소를 연결하고 Build/Deploy 명령을 기본값(`npx wrangler deploy`)으로 둡니다.
4. Worker 설정의 **Bindings**에서 D1 바인딩 이름 `DB`가 `music-portal-db`에 연결되어 있는지 확인합니다.

---

## 6. 첫 최고관리자(레벨 10) 지정

보안을 위해 시드 `admin` 계정은 로그인 잠금 상태입니다. 배포 후 **실제 사용할 아이디로 먼저 회원가입**한 뒤, 아래 명령으로 해당 계정을 레벨 10 관리자로 승격하세요.

```bash
wrangler d1 execute music-portal-db --remote --command="UPDATE members SET mb_level = 10 WHERE mb_id = '본인아이디';"
```

브라우저를 새로고침하면 상단에 **관리자** 버튼이 나타납니다.

---

## 7. 추후 영카트5 스타일 쇼핑몰 확장

`schema.sql`에 이미 아래 3개 테이블이 준비되어 있습니다.
- `shop_products` (상품)
- `shop_cart` (장바구니)
- `shop_orders` (주문)

추후 토스페이먼츠·포트원 등 결제 모듈을 붙일 때 `src/index.js`에 `/api/shop/*` 라우트만 추가하면 바로 활성화할 수 있습니다.
