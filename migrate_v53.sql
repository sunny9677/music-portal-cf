-- =====================================================================
-- OMP v5.3 결제수단 7종 · OMP 포인트 결제 · 현금영수증 (무손실 · 멱등 마이그레이션)
--   · market_orders: payment_method · mo_points · mo_pay_amount · cash_receipt_type · cash_receipt_no
--   · promote_requests: pr_payment_method (홍보 신청서 결제수단 선택)
--   · site_settings: payment_methods(7종 ON/OFF JSON) · point_min · point_max_ratio
-- 기존 테이블·데이터는 삭제/변경하지 않고 누락 컬럼만 추가합니다.
-- (Worker 의 ensureSchema() 가 PRAGMA table_info 로 누락 컬럼을 확인해 1회 멱등 적용하며,
--  이 파일은 수동 적용/기록용입니다. 이미 컬럼이 있는 DB에서 수동 실행 시
--  "duplicate column name" 오류는 이미 적용된 것이므로 무시하세요.)
-- =====================================================================

ALTER TABLE market_orders ADD COLUMN payment_method TEXT NOT NULL DEFAULT 'bank';
ALTER TABLE market_orders ADD COLUMN mo_points INTEGER NOT NULL DEFAULT 0;
ALTER TABLE market_orders ADD COLUMN mo_pay_amount INTEGER NOT NULL DEFAULT 0;
ALTER TABLE market_orders ADD COLUMN cash_receipt_type TEXT NOT NULL DEFAULT '';
ALTER TABLE market_orders ADD COLUMN cash_receipt_no TEXT NOT NULL DEFAULT '';
ALTER TABLE promote_requests ADD COLUMN pr_payment_method TEXT NOT NULL DEFAULT '';

-- v5.3 기본 설정 키 (이미 값이 있으면 덮어쓰지 않음)
INSERT OR IGNORE INTO site_settings (setting_key, setting_value) VALUES
  ('payment_methods', '{"card":true,"kakaopay":true,"naverpay":true,"tosspay":true,"bank":true,"vbank":true,"point":true}'),
  ('point_min', '100'),
  ('point_max_ratio', '100');
