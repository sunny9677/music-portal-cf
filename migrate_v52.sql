-- =====================================================================
-- OMP v5.2 마켓플레이스 (무손실 · 멱등 마이그레이션)
--   · /market 중고 악기·장비 직거래 (market_items)
--   · /audio-market 자작곡·BGM 디지털 마켓 (audio_products)
--   · 장바구니·주문·무통장 입금 확인 (cart_items, market_orders, market_order_items)
--   · /promote 신곡 홍보 슬롯 예약 (promote_requests)
-- 기존 테이블·데이터는 절대 삭제/변경하지 않고 신규 테이블만 CREATE IF NOT EXISTS 로 추가합니다.
-- (Worker 의 ensureSchema() 가 요청 시 1회 멱등 적용하며, 이 파일은 수동 적용/기록용입니다.)
-- =====================================================================

CREATE TABLE IF NOT EXISTS market_items (
  mi_id INTEGER PRIMARY KEY AUTOINCREMENT,
  mb_id TEXT NOT NULL,
  mi_title TEXT NOT NULL,
  mi_category TEXT NOT NULL DEFAULT 'other',
  mi_price INTEGER NOT NULL DEFAULT 0,
  mi_region TEXT NOT NULL DEFAULT '',
  mi_status TEXT NOT NULL DEFAULT 'selling',
  mi_desc TEXT NOT NULL DEFAULT '',
  mi_image TEXT NOT NULL DEFAULT '',
  is_example INTEGER NOT NULL DEFAULT 0,
  is_hidden INTEGER NOT NULL DEFAULT 0,
  view_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_market_items_list ON market_items(is_hidden, mi_status, mi_category, mi_id DESC);
CREATE INDEX IF NOT EXISTS idx_market_items_mb ON market_items(mb_id, mi_id DESC);

CREATE TABLE IF NOT EXISTS audio_products (
  ap_id INTEGER PRIMARY KEY AUTOINCREMENT,
  mb_id TEXT NOT NULL,
  ap_title TEXT NOT NULL,
  ap_genre TEXT NOT NULL DEFAULT '',
  ap_bpm INTEGER,
  ap_use TEXT NOT NULL DEFAULT '',
  ap_price INTEGER NOT NULL DEFAULT 0,
  ap_license TEXT NOT NULL DEFAULT 'personal',
  ap_desc TEXT NOT NULL DEFAULT '',
  ap_cover TEXT NOT NULL DEFAULT '',
  ap_preview_type TEXT NOT NULL DEFAULT 'youtube',
  ap_preview_url TEXT NOT NULL DEFAULT '',
  ap_file_url TEXT NOT NULL DEFAULT '',
  copyright_confirmed INTEGER NOT NULL DEFAULT 0,
  is_example INTEGER NOT NULL DEFAULT 0,
  is_hidden INTEGER NOT NULL DEFAULT 0,
  view_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audio_products_list ON audio_products(is_hidden, ap_id DESC);
CREATE INDEX IF NOT EXISTS idx_audio_products_mb ON audio_products(mb_id, ap_id DESC);

CREATE TABLE IF NOT EXISTS cart_items (
  ci_id INTEGER PRIMARY KEY AUTOINCREMENT,
  mb_id TEXT NOT NULL,
  ap_id INTEGER NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(mb_id, ap_id)
);
CREATE INDEX IF NOT EXISTS idx_cart_items_mb ON cart_items(mb_id, ci_id DESC);

CREATE TABLE IF NOT EXISTS market_orders (
  mo_id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_no TEXT NOT NULL UNIQUE,
  mb_id TEXT NOT NULL,
  mo_name TEXT NOT NULL DEFAULT '',
  mo_contact TEXT NOT NULL DEFAULT '',
  mo_memo TEXT NOT NULL DEFAULT '',
  mo_total INTEGER NOT NULL DEFAULT 0,
  mo_status TEXT NOT NULL DEFAULT 'pending',
  mo_bank_info TEXT NOT NULL DEFAULT '',
  paid_at TEXT,
  paid_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_market_orders_mb ON market_orders(mb_id, mo_id DESC);
CREATE INDEX IF NOT EXISTS idx_market_orders_status ON market_orders(mo_status, mo_id DESC);

CREATE TABLE IF NOT EXISTS market_order_items (
  moi_id INTEGER PRIMARY KEY AUTOINCREMENT,
  mo_id INTEGER NOT NULL,
  ap_id INTEGER NOT NULL,
  ap_title TEXT NOT NULL DEFAULT '',
  ap_price INTEGER NOT NULL DEFAULT 0,
  quantity INTEGER NOT NULL DEFAULT 1,
  ap_file_url TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_market_order_items_mo ON market_order_items(mo_id);

CREATE TABLE IF NOT EXISTS promote_requests (
  pr_id INTEGER PRIMARY KEY AUTOINCREMENT,
  mb_id TEXT NOT NULL DEFAULT '',
  pr_slot TEXT NOT NULL,
  pr_title TEXT NOT NULL DEFAULT '',
  pr_url TEXT NOT NULL DEFAULT '',
  pr_copy TEXT NOT NULL DEFAULT '',
  pr_contact TEXT NOT NULL DEFAULT '',
  pr_start_date TEXT NOT NULL DEFAULT '',
  pr_price INTEGER NOT NULL DEFAULT 0,
  pr_status TEXT NOT NULL DEFAULT 'pending',
  admin_memo TEXT NOT NULL DEFAULT '',
  pr_linked_type TEXT NOT NULL DEFAULT '',
  pr_linked_id INTEGER,
  handled_by TEXT,
  handled_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_promote_requests_status ON promote_requests(pr_status, pr_id DESC);
CREATE INDEX IF NOT EXISTS idx_promote_requests_mb ON promote_requests(mb_id, pr_id DESC);

-- v5.2 기본 설정 키 (이미 값이 있으면 덮어쓰지 않음)
INSERT OR IGNORE INTO site_settings (setting_key, setting_value) VALUES
  ('bank_name', ''),
  ('bank_account', ''),
  ('bank_holder', ''),
  ('promote_slots', '[]');
