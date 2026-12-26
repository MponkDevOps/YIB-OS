-- Idempotent: key = code, id dibuat DB, baris yang sudah diedit tidak ditimpa.
-- DRAFT daftar jibengong dasar: minta head coach verifikasi.
BEGIN;

INSERT INTO master_jibengong (code, name, category, sort_order) VALUES
  ('JBG-BX-MABU','Ma Bu','buxing',10),
  ('JBG-BX-GONGBU','Gong Bu','buxing',20),
  ('JBG-BX-PUBU','Pu Bu','buxing',30),
  ('JBG-BX-XUBU','Xu Bu','buxing',40),
  ('JBG-BX-XIEBU','Xie Bu','buxing',50),
  ('JBG-SX-QUAN','Quan (kepalan)','shouxing',60),
  ('JBG-SX-ZHANG','Zhang (telapak)','shouxing',70),
  ('JBG-SX-GOU','Gou (kait)','shouxing',80),
  ('JBG-SF-CHONGQUAN','Chong Quan','shoufa',90),
  ('JBG-SF-TUIZHANG','Tui Zhang','shoufa',100),
  ('JBG-TF-ZHENGTI','Zheng Ti Tui','tuifa',110),
  ('JBG-TF-CETI','Ce Ti Tui','tuifa',120),
  ('JBG-TF-LIHE','Li He Tui','tuifa',130),
  ('JBG-TF-WAIBAI','Wai Bai Tui','tuifa',140),
  ('JBG-TF-TANTUI','Tan Tui','tuifa',150),
  ('JBG-TF-DENGTUI','Deng Tui','tuifa',160),
  ('JBG-PH-TIXI','Ti Xi Ping Heng','pingheng',170),
  ('JBG-TY-FEIJIAO','Teng Kong Fei Jiao','tiaoyue',180),
  ('JBG-TY-XUANFENG','Xuan Feng Jiao','tiaoyue',190)
ON CONFLICT (code) DO NOTHING;

-- Mapping hanya ke jurus changquan yang sudah ada; 0 baris jika master_jurus kosong.
INSERT INTO master_jurus_jibengong (jurus_id, jibengong_id)
SELECT j.id, g.id
FROM master_jurus j
JOIN master_jibengong g ON g.code LIKE 'JBG-%'
WHERE j.is_active AND g.is_active
  AND (j.category ILIKE '%changquan%' OR j.category ILIKE '%chang quan%')
ON CONFLICT DO NOTHING;

COMMIT;
