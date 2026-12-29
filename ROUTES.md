# Route ProxyScrape (hasil rekam browser)

Base: `https://dashboard.proxyscrape.com`

## Auth

| Method | Path | Body | Catatan |
|---|---|---|---|
| POST | `/v2/v4/account/auth/register` | `{"email","password","cf_turnstile_token"}` | sukses → 200 + sesi; gagal → 400 `inbox_registered` / `account_exists` |
| POST | `/v2/v4/account/auth/login` | `{"email","password","cf_turnstile_token"}` | tanpa token → `400 No Cloudflare Turnstile token provided.` |
| POST | `/v2/v4/account/auth/logout` | `{}` | cookie sesi dihapus |
| GET | `/v2/v4/account/auth/me` | — | profil sesi |
| POST | `/v2/v4/account/auth/refresh` | — | refresh sesi |
| POST | `/v2/v4/account/verify-email` | kode OTP | dipanggil halaman `/v2/verify` |
| POST | `/v2/v4/account/reset-verification-code` | — | kirim ulang kode |
| POST | `/v2/v4/account/auth/send-password-reset-link` | `{email}` | reset password |
| POST | `/v2/v4/account/auth/reset-password` | token + password baru | — |

## Premium trial

| Method | Path | Catatan |
|---|---|---|
| GET | `/v2/v4/account/premium/trial-eligibility` | respons berisi `claimed` |
| POST | `/v2/v4/account/premium/claim-trial` | tanpa body; membuat service Premium trial (100 proxy / 10 GB / 7 hari) |

## Download proxy

Tombol **Download** di tab *Proxy list* memicu unduhan file
`proxyscrape_premium_http_proxies.txt` (format `user:pass@host:port`).
Endpoint API-nya belum terekam — jalur paling andal tetap klik tombolnya di browser.

## Cloudflare

- Semua `/v2/v4/*` di belakang Cloudflare. Request non-browser (curl/urllib) dijawab
  `403 Just a moment...`, jadi butuh cookie `cf_clearance` **atau** dijalankan dari
  browser sungguhan.
- Halaman `/v2/login` paling sering kena WAF kalau dibuka langsung; masuk lewat link
  *Log In* di halaman `/v2/sign-up`.
- Turnstile: sitekey `0x4AAAAAAAFWUVCKyusT9T8r` (solver-cf sudah bisa menghasilkan
  token 730–770 char dalam ~20 dtk).

## Bukti normalisasi email

`POST /register` untuk `r.y.u.p.a.ris0.5@gmail.com` (varian titik dari
`ryuparis05@gmail.com`) → `400 {"error":"inbox_registered"}`. Artinya titik dan `+tag`
Gmail dibuang sebelum cek duplikat.
