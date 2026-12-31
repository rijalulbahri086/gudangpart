-- ============================================================================
-- RESET DATA GUDANGPART UNTUK MULAI AWAL TAHUN 2027
-- ============================================================================
-- PENTING:
-- 1. Pastikan Anda SUDAH mengunduh & mengecek file "Backup_GudangPart_YYYY-MM-DD.xlsx"
--    dari menu Admin -> Kelola -> Export Backup Excel SEBELUM menjalankan script ini!
-- 2. Script ini menghapus:
--      - stock_logs (audit log & histori pergantian mesin)
--      - stock_requests (semua pengajuan stok)
--      - chat_messages (semua pesan diskusi tim)
--      - spare_parts (semua master katalog barang)
-- 3. Script ini TIDAK menghapus:
--      - users & auth.users (akun Admin & Teknisi tetap bisa login)
--      - Manual Book Mesin (tersimpan di kode aplikasi, bukan di tabel ini)
--
-- Jalankan di Supabase Dashboard -> SQL Editor -> New query -> Run.
-- ============================================================================

BEGIN;

TRUNCATE TABLE
  public.stock_logs,
  public.stock_requests,
  public.chat_messages,
  public.spare_parts
RESTART IDENTITY CASCADE;

COMMIT;

-- ============================================================================
-- OPSIONAL (HAPUS FOTO LAMA DI STORAGE):
-- Jika ingin sekalian mengosongkan file foto part & foto bukti lama agar
-- kuota Supabase Storage bersih untuk 2027:
--   Buka Supabase Dashboard -> Storage -> bucket "sparepart-images"
--   -> klik tombol titik tiga (...) atau pilih semua file/folder -> Empty bucket.
-- ============================================================================
