import gc
import json
import os
import time
import network
from machine import Pin, time_pulse_us

try:
    import requests as urequests
except ImportError:
    import urequests

import config


trig = Pin(config.TRIG_PIN, Pin.OUT)
echo = Pin(config.ECHO_PIN, Pin.IN)

try:
    led = Pin(config.STATUS_LED_PIN, Pin.OUT)
except Exception:
    led = None


def set_led(on):
    if led is not None:
        led.value(1 if on else 0)


def describe_wifi_status(code):
    status_map = {
        getattr(network, "STAT_IDLE", 1000): "IDLE",
        getattr(network, "STAT_CONNECTING", 1001): "CONNECTING (masih mencoba konek)",
        getattr(network, "STAT_GOT_IP", 1010): "GOT_IP (terhubung)",
        getattr(network, "STAT_NO_AP_FOUND", 201): "NO_AP_FOUND (SSID tidak ditemukan / Wi-Fi 5GHz?)",
        getattr(network, "STAT_WRONG_PASSWORD", 202): "WRONG_PASSWORD (password salah / WPA3-only)",
        getattr(network, "STAT_ASSOC_FAIL", 203): "ASSOC_FAIL (gagal asosiasi ke router)",
        getattr(network, "STAT_HANDSHAKE_TIMEOUT", 204): "HANDSHAKE_TIMEOUT (gagal handshake / sinyal lemah)",
        getattr(network, "STAT_BEACON_TIMEOUT", 200): "BEACON_TIMEOUT (sinyal hilang)",
    }
    return status_map.get(code, "KODE_" + str(code))


last_wifi_attempt_ms = -30000


def connect_wifi(timeout_s=20, force=False):
    global last_wifi_attempt_ms
    wlan = network.WLAN(network.STA_IF)

    if not wlan.active():
        wlan.active(True)
        time.sleep_ms(300)

    if wlan.isconnected():
        return wlan

    now = time.ticks_ms()
    if not force and time.ticks_diff(now, last_wifi_attempt_ms) < 10000:
        return None
    last_wifi_attempt_ms = now

    print("Board:", os.uname().machine)
    print("Menghubungkan ke Wi-Fi:", config.WIFI_SSID)

    # Bersihkan state Wi-Fi lama (sering terjadi setelah soft-reset / Run di MicroPico)
    for attempt in range(2):
        try:
            try:
                wlan.disconnect()
            except Exception:
                pass
            time.sleep_ms(200)
            wlan.connect(config.WIFI_SSID, config.WIFI_PASSWORD)
            break
        except OSError as exc:
            print("Reset Wi-Fi interface karena error state:", exc)
            wlan.active(False)
            time.sleep_ms(500)
            wlan.active(True)
            time.sleep_ms(500)
            if attempt == 1:
                print("Gagal inisialisasi Wi-Fi:", exc)
                return None

    start = time.ticks_ms()
    while not wlan.isconnected():
        st = wlan.status()
        if st in (201, 202, 203, 204):
            print("Gagal konek Wi-Fi! Penyebab:", describe_wifi_status(st))
            break
        if time.ticks_diff(time.ticks_ms(), start) > timeout_s * 1000:
            print("Gagal konek Wi-Fi (timeout). Status:", describe_wifi_status(st))
            break
        set_led(True)
        time.sleep_ms(150)
        set_led(False)
        time.sleep_ms(350)

    if not wlan.isconnected():
        # Wajib disconnect dulu sebelum scan agar driver ESP32 tidak mengembalikan list kosong
        try:
            wlan.disconnect()
        except Exception:
            pass
        time.sleep_ms(200)
        try:
            nets = wlan.scan()
            ssids = []
            for n in nets:
                name = n[0].decode("utf-8", "ignore")
                rssi = n[3]
                label = "{} ({}dBm)".format(name or "<hidden>", rssi)
                if label not in ssids:
                    ssids.append(label)
            print("Hasil scan Wi-Fi 2.4GHz ({} AP):".format(len(nets)), ssids[:8] if ssids else "KOSONG")
        except Exception as exc:
            print("Scan Wi-Fi gagal:", exc)
        return None

    print("Wi-Fi terhubung! IP:", wlan.ifconfig()[0])
    set_led(True)
    return wlan


def measure_distance_cm():
    # Ambil 3 sampel dan kembalikan median agar lebih tahan noise pantulan
    samples = []
    for _ in range(3):
        trig.value(0)
        time.sleep_us(2)
        trig.value(1)
        time.sleep_us(10)
        trig.value(0)

        duration = time_pulse_us(echo, 1, 30000)
        if duration > 0:
            dist = (duration * 0.0343) / 2.0
            if 1.0 <= dist <= 400.0:
                samples.append(dist)
        time.sleep_ms(30)

    if not samples:
        return None

    samples.sort()
    return samples[len(samples) // 2]


def patch_slot_status(status, distance_cm):
    base_url = config.SUPABASE_URL.rstrip("/")
    if "PROJECT_ID_ANDA" in base_url or "ANON_KEY_ANDA" in config.SUPABASE_ANON_KEY:
        print("[SKIP] Supabase config belum diisi di config.py ->", status, distance_cm)
        return False

    wlan = network.WLAN(network.STA_IF)
    if not wlan.isconnected():
        wlan = connect_wifi()
        if wlan is None or not wlan.isconnected():
            print("[ERR] Wi-Fi tidak tersambung, gagal kirim status:", status)
            return False

    url = "{}/rest/v1/parking_slots?id=eq.{}".format(base_url, config.SLOT_ID)
    headers = {
        "apikey": config.SUPABASE_ANON_KEY,
        "Authorization": "Bearer " + config.SUPABASE_ANON_KEY,
        "Content-Type": "application/json",
        "Prefer": "return=minimal",
    }
    payload = json.dumps({
        "status": status,
        "distance_cm": round(distance_cm, 2) if distance_cm is not None else 0,
    })

    gc.collect()
    res = None
    try:
        res = urequests.patch(url, headers=headers, data=payload)
        ok = 200 <= res.status_code < 300
        if ok:
            print("[SUPABASE] Slot {} -> {} ({:.2f} cm)".format(
                config.SLOT_ID, status, distance_cm or 0
            ))
        else:
            print("[SUPABASE ERR]", res.status_code, res.text)
        return ok
    except Exception as exc:
        print("[HTTP ERR]", exc)
        return False
    finally:
        if res is not None:
            res.close()
        gc.collect()


def main():
    print("Memulai Smart Parking ESP32 node untuk slot:", config.SLOT_ID)
    connect_wifi(force=True)

    current_status = "EMPTY"
    occupied_since = None
    empty_since = None
    last_printed_dist = None
    last_print_ms = -10000
    last_err_print_ms = -10000

    # Sinkronkan status awal saat ESP32 menyala
    patch_slot_status(current_status, 0)

    while True:
        dist = measure_distance_cm()
        now = time.ticks_ms()

        if dist is None:
            if time.ticks_diff(now, last_err_print_ms) >= 5000:
                print("Sensor di luar jangkauan / tidak terbaca (cek kabel / suplai 5V)")
                last_err_print_ms = now
            occupied_since = None
            empty_since = None
            time.sleep_ms(config.SAMPLE_INTERVAL_MS)
            continue

        if current_status == "EMPTY":
            if dist <= config.OCCUPIED_THRESHOLD_CM:
                if occupied_since is None:
                    occupied_since = now
                    print("Kendaraan terdeteksi ({:.2f} cm), menunggu konfirmasi...".format(dist))
                elif time.ticks_diff(now, occupied_since) >= config.OCCUPIED_HOLD_MS:
                    if patch_slot_status("OCCUPIED", dist):
                        current_status = "OCCUPIED"
                    occupied_since = None
            else:
                occupied_since = None
                # Jangan spam print jika jarak jauh/stabil; print hanya jika berubah signifikan atau tiap 10 detik
                min_delta = 1.0 if dist <= 30.0 else 5.0
                min_interval = 1000 if dist <= 30.0 else 10000
                elapsed_print = time.ticks_diff(now, last_print_ms)
                moved = last_printed_dist is None or abs(dist - last_printed_dist) >= min_delta
                if (moved and elapsed_print >= min_interval) or elapsed_print >= 10000:
                    print("Status: EMPTY | Jarak: {:.2f} cm".format(dist))
                    last_printed_dist = dist
                    last_print_ms = now

        elif current_status == "OCCUPIED":
            if dist > config.EMPTY_THRESHOLD_CM:
                if empty_since is None:
                    empty_since = now
                    print("Kendaraan mulai keluar ({:.2f} cm), konfirmasi 2 detik...".format(dist))
                elif time.ticks_diff(now, empty_since) >= config.EMPTY_HOLD_MS:
                    if patch_slot_status("EMPTY", 0):
                        current_status = "EMPTY"
                        last_printed_dist = dist
                        last_print_ms = time.ticks_ms()
                    empty_since = None
            else:
                empty_since = None

        # Saat OCCUPIED dan tidak sedang proses keluar, jeda lebih santai agar tidak terus menyecan
        sleep_ms = (
            config.OCCUPIED_POLL_INTERVAL_MS
            if (current_status == "OCCUPIED" and empty_since is None)
            else config.SAMPLE_INTERVAL_MS
        )
        time.sleep_ms(sleep_ms)


if __name__ == "__main__":
    main()
