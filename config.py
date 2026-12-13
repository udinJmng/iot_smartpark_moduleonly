# Konfigurasi ESP32 Smart Parking (MicroPython)
# Isi kredensial Wi-Fi dan Supabase sebelum upload ke ESP32 via MicroPico.

WIFI_SSID = "Yustina"
WIFI_PASSWORD = "iwanating"

# Contoh: "https://abcdefghijklmno.supabase.co" (tanpa trailing slash)
SUPABASE_URL = "https://zujmnirsizltoqwstmwc.supabase.co"
SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inp1am1uaXJzaXpsdG9xd3N0bXdjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3OTQ1MDYsImV4cCI6MjExMjM3MDUwNn0.GehY527y4yu0d5ezheBm-de46fV3LAOMfmvJgMD5XS8"

# Konfigurasi Slot & Pin HC-SR04 (sesuai blueprint.md)
SLOT_ID = "A1"
TRIG_PIN = 5
ECHO_PIN = 18
STATUS_LED_PIN = 2

# Ambang batas jarak & debounce (ms) — diset untuk deteksi maket jarak 7-11 cm
OCCUPIED_THRESHOLD_CM = 12.0      # Mobil terdeteksi masuk jika jarak <= 12.0 cm (area 7-11 cm)
EMPTY_THRESHOLD_CM = 20.0         # Mobil dianggap keluar jika jarak > 20.0 cm (histeresis anti-pantul)
OCCUPIED_HOLD_MS = 1000           # Tahan <= 12.0 cm selama >= 1 detik untuk trigger otomatis
EMPTY_HOLD_MS = 2000              # Harus > 20.0 cm terus selama 2 detik baru dianggap keluar
SAMPLE_INTERVAL_MS = 250          # Interval pembacaan sensor saat EMPTY / konfirmasi keluar
OCCUPIED_POLL_INTERVAL_MS = 1000  # Interval santai saat OCCUPIED (menunggu mobil keluar)
