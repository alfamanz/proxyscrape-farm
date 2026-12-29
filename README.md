# proxyscrape-farm

Automation akun ProxyScrape + claim free trial + download proxy. Sumber email:
**temp-mail** (`temp-mail-all.kurolabs.workers.dev`, domain `yurikomai.tech`) atau
**dotrick** (`http://127.0.0.1:3000`). Turnstile dipecahkan oleh **solver-cf**
(`http://127.0.0.1:8123`).

## Alur per akun

1. Buat alamat baru (`--tempmail`) atau pakai alamat dotrick pool (`--all` / `--email`).
2. Signup `dashboard.proxyscrape.com/v2/sign-up` (Email + Password + TOS + Turnstile).
3. Kalau Turnstile tidak selesai sendiri dalam 25 dtk, token diminta ke solver-cf
   (`POST /solve {type:"turnstile", url, sitekey}`) lalu di-inject ke form.
4. Halaman `/v2/verify`: kode OTP 10 hex dibaca otomatis dari inbox, diisi
   **huruf kecil** (lihat temuan di bawah), lalu Verify email.
5. Skip onboarding → **Claim free trial** (Premium: 100 proxy, 10 GB, 7 hari, 10 koneksi).
6. Tab *Proxy list* → tombol *Download* → digabung ke `proxies/proxy-YYYY-MM-DD.txt`
   (multi-akun otomatis merge + dedupe).
7. **Logout** (`POST /v2/v4/account/auth/logout`) lalu cookie dibersihkan.
8. Hasil dicatat di `accounts.csv`; kegagalan (the email di + password) di `failed.csv`.

## Pakai

```bash
# satu akun temp-mail baru
node farm.js --tempmail

# 3 akun temp-mail berurutan (jeda 20 dtk)
node farm.js --tempmail --limit 3

# lihat prosesnya
node farm.js --tempmail --headful

# akun tertentu (gmail pool dotrick atau temp-mail yang sudah ada)
node farm.js --email nama@gmail.com --password 'Rahasia1!'
node farm.js --email luckylynx816@yurikomai.tech --password 'Ps...!9'

# semua akun pool dotrick yang belum ada di accounts.csv
node farm.js --all --limit 3

# kalau IP kena Cloudflare, lewatkan proxy trial yang masih hidup
node farm.js --tempmail --proxy 'http://user:pass@1.2.3.4:3129'
```

Opsi: `--headful`, `--delay <ms>`, `--limit <n>`, `--proxy <url>`, `--tempmail`.
Env: `DOTRICK_URL`, `SOLVER_URL`, `PS_SITEKEY`, `CHROME_PATH`, `DOWNLOAD_DIR`,
`TEMPMAIL_BASE`, `TEMPMAIL_DOMAIN`.

## Service yang harus hidup

### Windows (cmd / PowerShell)
```bat
cd C:\Users\alfa\proxyscrape-farm
install.cmd        :: sekali: install python venv + requirements + playwright-core
start-solver.cmd  :: jalankan solver-cf di http://127.0.0.1:8123 (biarkan terbuka)
:: jendela cmd kedua:
farm.cmd --tempmail --limit 2
```

### Termux / Linux (sh)
```sh
cd ~/proxyscrape-farm
sh install.sh        # otomatis install python/node/chromium (pkg/apt/dnf/pacman/apk) + dependency
sh start-solver.sh   # jalankan solver-cf di http://127.0.0.1:8123 (biarkan terbuka)
# terminal kedua:
sh farm.sh --tempmail --limit 2
```

`install.cmd` dan `install.sh` idempoten: kalau dependency sudah ada, tidak diinstall ulang.
`start-solver.cmd` / `start-solver.sh` otomatis memanggil installer kalau venv atau
`node_modules/playwright-core` belum ada, lalu mendeteksi Chrome/Chromium yang terpasang.

Service manual lainnya:
```bash
# dotrick (kalau pakai email pool Gmail) - http://127.0.0.1:3000
cd C:/Users/alfa/Documents/dotrick && npm start
```

### Env yang dipakai solver
| Env | Default | Fungsi |
|---|---|---|
| `PORT` / `HOST` | `8123` / `127.0.0.1` | alamat API solver |
| `CHROME_PATH` | deteksi otomatis | path Chrome/Chromium |
| `CHROME_VERSION` | deteksi otomatis (`159` di Windows) | major version untuk UA |
| `UA_PLATFORM` | Windows di Windows, `X11; Linux x86_64` di Linux/Termux | platform UA |
| `PLAYWRIGHT_CORE_PATH` | `solver-cf/node_modules/playwright-core` | lokasi playwright-core |
| `WORKER_PROFILE` | `data/chrome-profile` | profil Chrome worker |
| `WORKER_HEADLESS` | `1` | 0 = tampilkan browser |

## Temuan penting

- **OTP verify ProxyScrape case-sensitive, harus lowercase.** Email versi teks
  menampilkan kode huruf besar (`211992B23C`), tapi HTML-nya lowercase
  (`211992b23c`) dan yang diterima server adalah lowercase. Huruf besar selalu
  dijawab `400 {"message":"Incorrect verification code."}`.
- **Titik dan `+tag` Gmail dinormalisasi.** `r.y.u.p.a.ris0.5@gmail.com` dan
  `ryuparis05+x1@gmail.com` ditolak `{"error":"inbox_registered"}`. 1 akun = 1 inbox
  asli. Varian dot dari Gmail yang sudah terdaftar tidak menambah akun.
- Signup/login API butuh `cf_turnstile_token`; request non-browser kena `403 Just a
  moment...` dari Cloudflare. Karena itu script pakai browser sungguhan.
- Setelah beberapa signup beruntun, Cloudflare mulai menampilkan
  `Sorry, you have been blocked` ke Chrome headless. Pakai `--delay` lebih besar,
  ganti IP, atau `--proxy`.
- Trial Premium: 100 proxy / 10 GB / 7 hari / 10 concurrent. Dari 100 IP hanya
  sebagian yang hidup (~55%). Proxy harus dites dengan target **https**, contoh:
  `curl -x http://user:pass@ip:port https://ipinfo.io/ip`. Request `http://` polos
  bisa dijawab `407` walau kredensial benar.

## File

```
farm.js               # automation utama
check-alive.js       # tes semua proxy di file harian, tulis subset -alive.txt
login-check.js        # tes kredensial login tanpa mengubah apa pun
diag.js               # diagnostik halaman dashboard + rekam API
ROUTES.md             # route API ProxyScrape hasil rekam
capture-signup.json   # hasil rekam signup (error inbox_registered)
accounts.csv          # email, password, kredensial proxy, service id, file
failed.csv            # akun yang gagal + password + error (biar tidak hilang)
proxies/
  proxy-YYYY-MM-DD.txt         # gabungan proxy semua akun hari itu
  proxy-YYYY-MM-DD-alive.txt   # subset yang lolos tes (manual)
data/profiles/<email>/        # profil Chrome per akun (cookie persist)
solver-cf/                    # Turnstile solver (sudah dipatch untuk Windows)
```

## Akun yang sudah jadi (9 akun, 900 proxy)

Detail lengkap ada di `accounts.csv`. Ringkasnya:

| File | Akun | Proxy |
|---|---|---|
| `proxies/proxy-2026-12-24.txt` | ryuparis05@gmail.com, deltagrid350@, rapidboar474@, neatstar894@, dizzypulse759@ | 500 |
| `proxies/proxy-2026-12-25.txt` | maxstag95@, bravesoul76@, pixelcobra34@, zestyvault602@ | 400 |

## Catatan fix `--headful`

Di mode `--headful`, halaman lebih lambat: tombol **Claim free trial** sempat berstatus
`disabled` saat state eligibility belum selesai dimuat, dan navigasi
`window.location.href` setelah claim bisa lebih dari 9 detik. Script sekarang:

- menunggu tombol *Claim free trial* ada **dan enabled** (maks 30 dtk) sebelum klik;
- menunggu URL berubah ke `/v2/services/premium/...` sampai 30 dtk;
- kalau masih belum, mencoba buka service lewat tombol sidebar lalu link;
- kalau tetap gagal, error menyertakan URL + potongan teks halaman.
- mendeteksi `Too many attempts` dan berhenti dengan pesan rate limit yang jelas.
