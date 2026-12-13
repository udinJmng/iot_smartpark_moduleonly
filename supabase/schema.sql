-- ============================================================
-- Smart Parking IoT & AI Vision - Supabase Database Schema
-- Jalankan seluruh script ini di SQL Editor dashboard Supabase
-- ============================================================

-- 1. Tabel Status Slot Parkir (Realtime Trigger & Live Status)
CREATE TABLE IF NOT EXISTS parking_slots (
    id TEXT PRIMARY KEY,                          -- Contoh: 'A1', 'A2'
    status TEXT NOT NULL DEFAULT 'EMPTY'
        CHECK (status IN ('EMPTY', 'OCCUPIED')),
    distance_cm DOUBLE PRECISION DEFAULT 0,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Trigger otomatis memperbarui updated_at setiap ada PATCH/UPDATE dari ESP32
CREATE OR REPLACE FUNCTION update_parking_slot_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_parking_slots_updated_at ON parking_slots;
CREATE TRIGGER trg_parking_slots_updated_at
    BEFORE UPDATE ON parking_slots
    FOR EACH ROW
    EXECUTE FUNCTION update_parking_slot_timestamp();

-- Data awal untuk slot parkir A1
INSERT INTO parking_slots (id, status, distance_cm)
VALUES ('A1', 'EMPTY', 0)
ON CONFLICT (id) DO NOTHING;

-- 2. Tabel Riwayat / Log Parkir (Hasil Analisis Claude Vision AI)
CREATE TABLE IF NOT EXISTS parking_logs (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    slot_id TEXT REFERENCES parking_slots(id) ON DELETE CASCADE,
    plate_number TEXT NOT NULL,                   -- Hasil OCR plat nomor dari Claude
    is_tilted BOOLEAN DEFAULT FALSE,              -- True jika mobil miring / menginjak garis
    ai_notes TEXT,                                -- Penjelasan singkat dari Claude
    image_url TEXT,                               -- URL foto bukti di Supabase Storage
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Aktifkan Supabase Realtime pada tabel parking_slots dan parking_logs
DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE parking_slots;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE parking_logs;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- 4. Row Level Security (RLS) Policies untuk ESP32 & Frontend (anon key)
ALTER TABLE parking_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE parking_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read parking_slots" ON parking_slots;
CREATE POLICY "Allow public read parking_slots"
    ON parking_slots FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "Allow public update parking_slots" ON parking_slots;
CREATE POLICY "Allow public update parking_slots"
    ON parking_slots FOR UPDATE
    TO anon, authenticated
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public insert parking_slots" ON parking_slots;
CREATE POLICY "Allow public insert parking_slots"
    ON parking_slots FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public read parking_logs" ON parking_logs;
CREATE POLICY "Allow public read parking_logs"
    ON parking_logs FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "Allow public insert parking_logs" ON parking_logs;
CREATE POLICY "Allow public insert parking_logs"
    ON parking_logs FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public delete parking_logs" ON parking_logs;
CREATE POLICY "Allow public delete parking_logs"
    ON parking_logs FOR DELETE
    TO anon, authenticated
    USING (true);

-- 5. Storage Bucket 'parking-captures' (Public) + Policies
INSERT INTO storage.buckets (id, name, public)
VALUES ('parking-captures', 'parking-captures', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public read parking-captures" ON storage.objects;
CREATE POLICY "Public read parking-captures"
    ON storage.objects FOR SELECT
    TO anon, authenticated
    USING (bucket_id = 'parking-captures');

DROP POLICY IF EXISTS "Public upload parking-captures" ON storage.objects;
CREATE POLICY "Public upload parking-captures"
    ON storage.objects FOR INSERT
    TO anon, authenticated
    WITH CHECK (bucket_id = 'parking-captures');

DROP POLICY IF EXISTS "Public delete parking-captures" ON storage.objects;
CREATE POLICY "Public delete parking-captures"
    ON storage.objects FOR DELETE
    TO anon, authenticated
    USING (bucket_id = 'parking-captures');
