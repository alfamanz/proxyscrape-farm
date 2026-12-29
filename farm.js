#!/usr/bin/env node
// proxyscrape-farm · farm.js
// Alur satu akun: signup -> OTP dari dotrick (localhost:3000) -> verify
// -> claim free trial -> download proxy list -> LOGOUT.
//
// Mode:
//   node farm.js --email a@gmail.com --password 'x'      # satu akun
//   node farm.js --all                                   # semua akun pool dotrick
//   node farm.js --all --limit 2 --headful               # lihat prosesnya
//
// Exit: 0 ok · 2 email sudah terdaftar · 3 OTP gagal · 1 error lain

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const PW = path.join(__dirname, 'solver-cf', 'node_modules', 'playwright-core');
const { chromium } = require(PW);

const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const DOTRICK = process.env.DOTRICK_URL || 'http://127.0.0.1:3000';
const SOLVER = process.env.SOLVER_URL || 'http://127.0.0.1:8123';
const SITEKEY = process.env.PS_SITEKEY || '0x4AAAAAAAFWUVCKyusT9T8r';
const BASE = 'https://dashboard.proxyscrape.com';
const SIGNUP_URL = BASE + '/v2/sign-up';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
  + '(KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36';

// ---------- args ----------
function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return def;
  const v = process.argv[i + 1];
  return v && !v.startsWith('--') ? v : true;
}
const ARG_EMAIL = arg('email');
const ARG_PASSWORD = arg('password');
const ALL = arg('all', false) === true;
const LIMIT = Number(arg('limit', 0)) || 0;
const HEADFUL = arg('headful', false) === true;
const DELAY_MS = Number(arg('delay', 20000));
const ARG_PROXY = arg('proxy');
const TEMPMAIL = arg('tempmail', false) === true
  || arg('mail') === 'tempmail'
  || (ARG_EMAIL && ARG_EMAIL !== true && !/@gmail\.com$/i.test(ARG_EMAIL));
const TEMPMAIL_BASE = process.env.TEMPMAIL_BASE
  || 'https://temp-mail-all.kurolabs.workers.dev';
const TEMPMAIL_DOMAIN = process.env.TEMPMAIL_DOMAIN || 'yurikomai.tech';

// --proxy http://user:pass@host:port  (opsional; dipakai kalau IP kena block)
function proxyOption(raw) {
  if (!raw || raw === true) return undefined;
  try {
    const u = new URL(raw);
    return {
      server: u.protocol + '//' + u.host,
      username: decodeURIComponent(u.username) || undefined,
      password: decodeURIComponent(u.password) || undefined,
    };
  } catch (e) {
    return { server: String(raw) };
  }
}

const OUT_DIR = path.join(__dirname, 'proxies');
const ACCOUNTS_CSV = path.join(__dirname, 'accounts.csv');
const CSV_HEADER = 'email,password,proxy_user,proxy_pass,service_id,proxies,file,created_at';
fs.mkdirSync(OUT_DIR, { recursive: true });
if (!fs.existsSync(ACCOUNTS_CSV)) fs.writeFileSync(ACCOUNTS_CSV, CSV_HEADER + '\n');

const log = (...a) => console.log('[' + new Date().toISOString().slice(11, 19) + ']', ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const slugOf = (e) => e.replace(/[^a-z0-9]+/gi, '_').toLowerCase();
const newPassword = () => 'Ps' + crypto.randomBytes(8).toString('hex') + '!9';

// ---------- dotrick ----------
function canonical(email) {
  const [local, domain] = String(email).toLowerCase().split('@');
  return local.replace(/\+.*$/, '').replace(/\./g, '') + '@' + domain;
}

async function dotrickStatus() {
  const r = await fetch(DOTRICK + '/api/status');
  const j = await r.json();
  return j.data || {};
}

async function dotrickAccountId(email) {
  const accounts = (await dotrickStatus()).accounts || [];
  const acc = accounts.find((a) => a.email.toLowerCase() === email.toLowerCase())
    || accounts.find((a) => canonical(a.email) === canonical(email));
  if (!acc) throw new Error('Gmail ' + email + ' tidak ada di pool dotrick');
  return acc.id;
}

async function latestOtp(accountId, sinceMs) {
  const r = await fetch(DOTRICK + '/api/emails?accountId=' + accountId + '&maxResults=10');
  const j = await r.json();
  if (!j.success) throw new Error('dotrick: ' + JSON.stringify(j.error));
  const mails = (j.data?.emails || []).filter(
    (m) => /proxyscrape/i.test(m.sender || '') && /verification code/i.test(m.subject || ''),
  );
  for (const m of mails) {
    const at = Date.parse(m.receivedAt || m.date || 0);
    if (sinceMs && at && at < sinceMs - 120000) continue; // email sisa percobaan lama
    const d = await fetch(DOTRICK + '/api/emails/' + m.id + '?accountId=' + accountId);
    const dj = await d.json();
    const body = ((dj.data?.bodyText || '') + '\n' + (dj.data?.bodyHtml || '')).replace(/<[^>]+>/g, ' ');
    const hit = body.match(/\b[0-9A-Fa-f]{10}\b/);
    if (hit) return { code: hit[0].toUpperCase(), receivedAt: m.receivedAt };
  }
  return null;
}

async function waitForOtp(accountId, sinceMs, timeoutMs = 180000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const found = await latestOtp(accountId, sinceMs);
    if (found) return found;
    await sleep(5000);
  }
  return null;
}

// ---------- temp mail ----------
async function generateTempMail() {
  const url = TEMPMAIL_BASE + '/api/generate?domain=' + encodeURIComponent(TEMPMAIL_DOMAIN)
    + '&username_style=adjective-noun';
  const r = await fetch(url, { headers: { accept: '*/*' } });
  const j = await r.json();
  if (!j.email) throw new Error('temp mail generate gagal: ' + JSON.stringify(j).slice(0, 200));
  return { email: j.email, inboxUrl: j.inboxUrl || ('/api/inbox/' + encodeURIComponent(j.email)) };
}

async function tempInbox(email) {
  const url = TEMPMAIL_BASE + '/api/inbox/' + encodeURIComponent(email);
  const r = await fetch(url, { headers: { accept: '*/*' } });
  const j = await r.json();
  return j.emails || [];
}

async function latestOtpTemp(email, sinceMs) {
  const mails = await tempInbox(email);
  const hits = mails.filter((m) => /proxyscrape/i.test(
    String(m.from || m.sender || '') + ' ' + String(m.subject || '')));
  for (const m of hits) {
    const at = m.receivedAt || m.date || m.createdAt || 0;
    const ms = typeof at === 'number' ? at : Date.parse(at);
    if (sinceMs && ms && ms < sinceMs - 120000) continue;
    // kode OTP hanya ada di detail, bukan di daftar inbox
    let body = JSON.stringify(m);
    try {
      const d = await fetch(TEMPMAIL_BASE + '/api/email/' + encodeURIComponent(email) + '/' + m.id,
        { headers: { accept: '*/*' } });
      const dj = await d.json();
      body = [dj.text, dj.html, dj.body, dj.snippet, JSON.stringify(dj)].filter(Boolean).join('\n');
    } catch (e) { /* pakai isi daftar apa adanya */ }
    const plain = body.replace(/<[^>]+>/g, ' ');
    // kode selalu tepat setelah "Verify your email"; fallback: baris yang isinya
    // hanya 10 karakter hex (link tracking punya segmen hex yang bisa nyasar)
    const ctx = plain.match(/Verify your email[\s\S]{0,80}?\b([0-9A-F]{10})\b/i);
    const line = plain.split(/\r?\n/).map((s) => s.trim()).find((s) => /^[0-9A-F]{10}$/i.test(s));
    const code = ctx ? ctx[1] : line;
    if (code) return { code: code.toUpperCase(), receivedAt: new Date(ms || Date.now()).toISOString() };
  }
  return null;
}

async function waitForOtpTemp(email, sinceMs, timeoutMs = 180000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const found = await latestOtpTemp(email, sinceMs);
    if (found) return found;
    await sleep(5000);
  }
  return null;
}

// ---------- page helpers ----------
const turnstileToken = (page) => page.evaluate(() => {
  const el = document.querySelector('input[name="cf-turnstile-response"]');
  return el ? el.value : '';
});

async function waitTurnstile(page, timeoutMs = 25000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await turnstileToken(page)) return true;
    await sleep(1000);
  }
  return false;
}

async function solveTurnstile(page) {
  log('  Turnstile belum kelar, minta token ke solver-cf...');
  const r = await fetch(SOLVER + '/solve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'turnstile', url: SIGNUP_URL, sitekey: SITEKEY, timeout_s: 90 }),
  });
  const j = await r.json();
  if (!j.ok || !j.token) throw new Error('solver gagal: ' + (j.error || JSON.stringify(j).slice(0, 160)));
  log('  token solver ok (' + j.elapsed_ms + ' ms, ' + j.token.length + ' char)');
  await page.evaluate((token) => {
    const el = document.querySelector('input[name="cf-turnstile-response"]');
    if (!el) return;
    el.value = token;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, j.token);
}

const formError = (page) => page.evaluate(() => [...document.querySelectorAll('.MuiFormHelperText-root, [role=alert]')]
  .map((e) => e.textContent.trim()).filter(Boolean).join(' | '));

async function loginFlow(page, email, password) {
  log('  login pakai kredensial...');
  await page.goto(BASE + '/v2/sign-up', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);
  await page.evaluate(() => { const a = document.querySelector('a[href="/v2/login"]'); if (a) a.click(); });
  await page.waitForTimeout(3500);
  const filled = await page.evaluate(([e, p]) => {
    const set = (el, v) => {
      const d = Object.getOwnPropertyDescriptor(el.constructor.prototype, 'value');
      d.set.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const em = document.querySelector('input[type=email]') || document.querySelector('input[name=email]');
    const pw = document.querySelector('input[type=password]');
    if (!em || !pw) return false;
    set(em, e); set(pw, p);
    return true;
  }, [email, password]);
  if (!filled) throw new Error('form login tidak ditemukan');
  if (!(await waitTurnstile(page, 20000))) await solveTurnstile(page);
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')]
      .find((x) => /log ?in|sign in/i.test(x.textContent.trim()) && !x.disabled);
    if (b) b.click();
  });
  await page.waitForTimeout(9000);
  log('  setelah login: ' + page.url().split('/v2/')[1]);
  return /\/v2\/(overview|onboarding|verify)/.test(page.url());
}

async function logout(page) {
  await page.evaluate(async () => {
    try {
      await fetch('/v2/v4/account/auth/logout', {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' }, body: '{}',
      });
    } catch (e) { /* cookie tetap dibersihkan di bawah */ }
  });
  await page.waitForTimeout(1500);
  await page.context().clearCookies();
  log('  logout: cookie sesi dibersihkan');
}

// ---------- satu akun ----------
async function runAccount(email, password) {
  const startedAt = Date.now();
  const slug = slugOf(email);
  const profileDir = path.join(__dirname, 'data', 'profiles', slug);
  fs.mkdirSync(profileDir, { recursive: true });
  log('== ' + email);
  log('  password: ' + password);

  const accountId = TEMPMAIL ? null : await dotrickAccountId(email);
  const ctx = await chromium.launchPersistentContext(profileDir, {
    executablePath: CHROME,
    headless: !HEADFUL,
    viewport: { width: 1366, height: 800 },
    userAgent: UA,
    proxy: proxyOption(ARG_PROXY),
    args: ['--disable-blink-features=AutomationControlled'],
  });
  const page = ctx.pages()[0] || (await ctx.newPage());

  const doVerify = async () => {
    if (!/\/v2\/verify/.test(page.url())) return;
    await page.evaluate(() => {
      window.__vres = null;
      const of = window.fetch;
      window.fetch = async function (input, init = {}) {
        const url = typeof input === 'string' ? input : input.url;
        if (!url.includes('verify-email')) return of.apply(this, arguments);
        const res = await of.apply(this, arguments);
        try { window.__vres = { status: res.status, body: await res.clone().text() }; } catch (e) {}
        return res;
      };
      const XO = window.XMLHttpRequest;
      window.XMLHttpRequest = function () {
        const x = new XO();
        const open = x.open;
        const send = x.send;
        x.open = function (m, u) {
          x.__u = u;
          x.__m = m;
          x.addEventListener('load', () => {
            if (String(x.__u).includes('verify-email')) {
              window.__vres = { status: x.status, body: String(x.responseText) };
            }
          });
          return open.apply(x, arguments);
        };
        x.send = function (b) {
          if (String(x.__u).includes('verify-email')) window.__vreq = { method: x.__m, url: x.__u, body: b };
          return send.apply(x, arguments);
        };
        return x;
      };
    });
    log('  tunggu OTP di ' + (TEMPMAIL ? 'temp-mail' : 'dotrick') + '...');
    const otp = TEMPMAIL
      ? await waitForOtpTemp(email, startedAt)
      : await waitForOtp(accountId, startedAt);
    if (!otp) { process.exitCode = 3; throw new Error('OTP tidak masuk dalam 3 menit'); }
    log('  OTP ' + otp.code + ' (' + otp.receivedAt + ')');
    // HTML email memuat kode lowercase; server verify case-sensitive.
    const codeToUse = otp.code.toLowerCase();
    await page.getByLabel('Verification code').fill(codeToUse);
    log('  input sekarang: '
      + await page.getByLabel('Verification code').inputValue());
    await page.getByRole('button', { name: 'Verify email' }).click();
    for (let i = 0; i < 12; i++) {
      await page.waitForTimeout(2000);
      if (!/\/v2\/verify/.test(page.url())) break;
    }
    log('  setelah verify: ' + page.url().split('/v2/')[1]);
    const vreq = await page.evaluate(() => window.__vreq);
    if (vreq) log('  api verify request: ' + vreq.method + ' ' + vreq.url + ' body=' + String(vreq.body));
    const vres = await page.evaluate(() => window.__vres);
    if (vres) log('  api verify: ' + vres.status + ' ' + String(vres.body).slice(0, 160));
    const verr = await formError(page);
    if (verr) log('  verify: ' + verr);

    // kalau kode ditolak, coba kirim lowercase lewat XHR langsung (diagnostik)
    if (/\/v2\/verify/.test(page.url()) && /Incorrect/i.test(verr || '')) {
      const lower = otp.code.toLowerCase();
      const res = await page.evaluate((code) => new Promise((resolve) => {
        const x = new XMLHttpRequest();
        x.open('POST', '/v2/v4/account/verify-email');
        x.setRequestHeader('Content-Type', 'application/json');
        x.onload = () => resolve({ status: x.status, body: String(x.responseText).slice(0, 160) });
        x.onerror = () => resolve({ status: 0, body: 'xhr error' });
        x.send(JSON.stringify({ verificationCode: code }));
      }), lower);
      log('  coba lowercase ' + lower + ': ' + res.status + ' ' + res.body);
      if (res.status < 300 && /success|true/i.test(res.body)) {
        await page.goto(BASE + '/v2/overview', { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(5000);
        log('  verify via API berhasil -> ' + page.url().split('/v2/')[1]);
      }
    }

    // kode bisa kedaluwarsa / ditolak: minta kode baru lalu coba sekali lagi
    if (/\/v2\/verify/.test(page.url())) {
      const resent = await page.evaluate(() => {
        const b = [...document.querySelectorAll('button')]
          .find((x) => /resend/i.test(x.textContent) && !x.disabled);
        if (b) { b.click(); return true; }
        return false;
      });
      if (resent) {
        log('  minta kode baru (resend)...');
        await page.waitForTimeout(6000);
        const otp2 = TEMPMAIL
          ? await waitForOtpTemp(email, Date.now() - 60000)
          : await waitForOtp(accountId, Date.now() - 60000);
        if (otp2 && otp2.code !== otp.code) {
          log('  OTP baru ' + otp2.code);
          await page.getByLabel('Verification code').fill(otp2.code);
          await page.getByRole('button', { name: 'Verify email' }).click();
          for (let i = 0; i < 12; i++) {
            await page.waitForTimeout(2000);
            if (!/\/v2\/verify/.test(page.url())) break;
          }
          log('  setelah verify#2: ' + page.url().split('/v2/')[1]);
          const verr2 = await formError(page);
          if (verr2) log('  verify#2: ' + verr2);
        } else {
          log('  tidak ada kode baru dari resend');
        }
      }
    }
  };

  try {
    await page.goto(SIGNUP_URL, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(4000);

    if (!/\/v2\/(sign-up)/.test(page.url())) {
      // profil lama masih login: pakai sesi itu
      log('  profil sudah login (' + page.url().split('/v2/')[1] + ')');
    } else {
      await page.getByLabel('Email Address').fill(email);
      await page.getByLabel('Password', { exact: true }).fill(password);
      await page.getByLabel('Confirm New Password').fill(password);
      await page.evaluate(() => {
        const cb = document.querySelector('input[type=checkbox]');
        if (cb && !cb.checked) (cb.closest('label') ?? cb.parentElement).click();
      });

      if (!(await waitTurnstile(page))) await solveTurnstile(page);
      await page.waitForTimeout(1500);

      const clicked = await page.evaluate(() => {
        const b = [...document.querySelectorAll('button')]
          .find((x) => x.textContent.trim() === 'Continue' && !x.disabled);
        if (b) { b.click(); return true; }
        return false;
      });
      if (!clicked) throw new Error('tombol Continue tidak aktif');
      await page.waitForTimeout(8000);

      const err = await formError(page);
      if (/too many attempts/i.test(err)) {
        throw new Error('rate limit ProxyScrape: ' + err);
      }
      if (/already (registered|exists)/i.test(err)) {
        log('  SUDAH TERDAFTAR: ' + err);
        if (TEMPMAIL) {
          const ok = await loginFlow(page, email, password).catch((e) => { log('  ' + e.message); return false; });
          if (!ok) {
            await logout(page);
            return { email, status: 'already_registered' };
          }
          await doVerify();
        } else {
          await logout(page);
          process.exitCode = 2;
          return { email, status: 'already_registered' };
        }
      }
      if (err) log('  form: ' + err);

      await doVerify();

      if (/\/v2\/onboarding/.test(page.url())) {
        await page.evaluate(() => {
          const b = [...document.querySelectorAll('button')]
            .find((x) => x.textContent.trim() === 'Skip for now');
          if (b) b.click();
        });
        await page.waitForTimeout(6000);
      }
    }

    // sesi lama bisa langsung mendarat di /v2/verify
    await doVerify();

    if (!/\/v2\/overview/.test(page.url())) {
      await page.goto(BASE + '/v2/overview', { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(5000);
    }

    // claim trial: tunggu tombolnya ada DAN aktif (di --headful tombol sempat
    // disabled selagi state trial-eligibility belum selesai dimuat)
    let claimed = false;
    for (let i = 0; i < 20; i++) {
      const state = await page.evaluate(() => {
        const b = [...document.querySelectorAll('button')]
          .find((x) => x.textContent.trim() === 'Claim free trial');
        if (!b) return 'absent';
        if (b.disabled) return 'disabled';
        b.click();
        return 'clicked';
      });
      if (state === 'clicked') { claimed = true; break; }
      await page.waitForTimeout(1500);
    }
    log('  claim free trial: ' + (claimed ? 'diklik' : 'tidak ada tombol / tombol tetap disabled'));

    // setelah claim, app melakukan window.location.href ke halaman service.
    // tunggu navigasinya sampai selesai (bisa > 9 dtk saat --headful).
    if (claimed) {
      for (let i = 0; i < 30; i++) {
        await page.waitForTimeout(1000);
        if (/\/v2\/services\/premium\//.test(page.url())) break;
      }
    }

    if (!/\/v2\/services\/premium\//.test(page.url())) {
      // fallback: buka service trial dari sidebar
      const clickedService = await page.evaluate(() => {
        const b = [...document.querySelectorAll('button')]
          .find((x) => /Premium trial/i.test(x.textContent || ''));
        if (b) { b.click(); return true; }
        return false;
      });
      log('  buka service trial (button): ' + clickedService);
      await page.waitForTimeout(7000);
      if (!/\/v2\/services\/premium\//.test(page.url())) {
        const href = await page.evaluate(() => {
          const a = document.querySelector('a[href*="/services/premium/"]');
          return a ? a.getAttribute('href') : null;
        });
        log('  buka service trial (link): ' + href);
        if (href) {
          await page.goto(BASE + href, { waitUntil: 'domcontentloaded' });
          await page.waitForTimeout(6000);
        }
      }
    }
    if (!/\/v2\/services\/premium\//.test(page.url())) {
      const snippet = (await page.evaluate(() => document.body.innerText)).slice(0, 300).replace(/\s+/g, ' ');
      throw new Error('tidak masuk halaman service premium: url=' + page.url() + ' text=' + snippet);
    }

    // kredensial + daftar proxy ada di tab Proxy list
    await page.getByRole('tab', { name: 'Proxy list' }).click().catch(() => {});
    await page.waitForTimeout(5000);

    // kredensial + service id
    const bodyText = await page.evaluate(() => document.body.innerText);
    const cred = bodyText.match(/http:\/\/([A-Za-z0-9]+):([A-Za-z0-9]+)@/);
    if (!cred) throw new Error('kredensial proxy tidak ditemukan');
    const [, proxyUser, proxyPass] = cred;
    const serviceId = (page.url().match(/premium\/[a-z-]+\/([0-9a-f-]{36})/) || [])[1] || '';
    log('  service ' + serviceId + ' · ' + proxyUser + ':' + proxyPass);

    // download -> satu file harian: proxy-YYYY-MM-DD.txt
    const day = new Date().toISOString().slice(0, 10);
    const outFile = path.join(OUT_DIR, 'proxy-' + day + '.txt');
    const tmpFile = path.join(OUT_DIR, '.tmp_' + slug + '.txt');
    const dlStart = Date.now();
    try {
      const [dl] = await Promise.all([
        page.waitForEvent('download', { timeout: 30000 }),
        page.evaluate(() => {
          const b = [...document.querySelectorAll('button')]
            .find((x) => x.textContent.trim() === 'Download');
          if (b) b.click();
          return !!b;
        }),
      ]);
      await dl.saveAs(tmpFile);
    } catch (e) {
      // fallback: ambil file terbaru dari folder Downloads Chrome
      const dlDir = process.env.DOWNLOAD_DIR || 'C:\\Users\\alfa\\Downloads';
      const cands = fs.readdirSync(dlDir)
        .map((f) => ({ f, t: fs.statSync(path.join(dlDir, f)).mtimeMs }))
        .filter((x) => x.t >= dlStart - 5000
          && /proxyscrape_premium_http_proxies|\.tmp$/i.test(x.f))
        .sort((a, b) => b.t - a.t);
      if (!cands.length) throw new Error('download gagal: ' + e.message);
      log('  download event gagal, pakai file Downloads: ' + cands[0].f);
      fs.copyFileSync(path.join(dlDir, cands[0].f), tmpFile);
    }
    const fresh = fs.readFileSync(tmpFile, 'utf8').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    fs.unlinkSync(tmpFile);
    const seen = new Set(
      fs.existsSync(outFile)
        ? fs.readFileSync(outFile, 'utf8').split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
        : [],
    );
    let added = 0;
    for (const line of fresh) {
      if (!seen.has(line)) { seen.add(line); added++; }
    }
    fs.writeFileSync(outFile, [...seen].join('\n') + '\n');
    log('  proxy: +' + added + ' baru, total ' + seen.size + ' -> ' + path.basename(outFile));

    // catat
    const row = [email, password, proxyUser, proxyPass, serviceId, fresh.length,
      path.basename(outFile), new Date().toISOString()].map((v) => '"' + String(v) + '"').join(',');
    fs.appendFileSync(ACCOUNTS_CSV, row + '\n');

    // logout
    await logout(page);
    log('  SELESAI');
    return { email, status: 'ok', proxies: fresh.length, file: outFile };
  } catch (e) {
    log('  GAGAL: ' + e.message);
    try {
      const failedCsv = path.join(__dirname, 'failed.csv');
      if (!fs.existsSync(failedCsv)) {
        fs.writeFileSync(failedCsv, 'email,password,created_at,error\n');
      }
      fs.appendFileSync(failedCsv, [email, password, new Date().toISOString(), e.message]
        .map((v) => '"' + String(v).replace(/"/g, "'") + '"').join(',') + '\n');
    } catch (e2) { /* abaikan */ }
    await logout(page).catch(() => {});
    process.exitCode = process.exitCode || 1;
    return { email, status: 'error', error: e.message };
  } finally {
    await ctx.close().catch(() => {});
  }
}

// ---------- dispatcher ----------
(async () => {
  let targets = [];
  if (TEMPMAIL) {
    if (ARG_EMAIL && ARG_EMAIL !== true) {
      targets = [{ email: ARG_EMAIL, password: ARG_PASSWORD || newPassword() }];
    } else {
      const count = LIMIT || 1;
      for (let i = 0; i < count; i++) {
        const box = await generateTempMail();
        log('temp-mail: ' + box.email);
        targets.push({ email: box.email, password: newPassword() });
      }
    }
  } else if (ARG_EMAIL && ARG_EMAIL !== true) {
    targets = [{ email: ARG_EMAIL, password: ARG_PASSWORD || newPassword() }];
  } else if (ALL) {
    const accounts = (await dotrickStatus()).accounts || [];
    const done = new Set(fs.readFileSync(ACCOUNTS_CSV, 'utf8').split(/\r?\n/)
      .map((l) => (l.split(',')[0] || '').replace(/^"|"$/g, '').toLowerCase()));
    targets = accounts
      .filter((a) => a.is_connected && a.is_enabled)
      .filter((a) => !done.has(a.email.toLowerCase()))
      .map((a) => ({ email: a.email, password: newPassword() }));
    if (LIMIT) targets = targets.slice(0, LIMIT);
  } else {
    console.error('usage: node farm.js --email <gmail> --password <pass> | --all [--limit N] [--headful]');
    process.exit(1);
  }

  if (!targets.length) {
    log('tidak ada target baru; semua akun pool sudah tercatat di accounts.csv');
    return;
  }

  log('target: ' + targets.length + ' akun');
  const results = [];
  for (let i = 0; i < targets.length; i++) {
    results.push(await runAccount(targets[i].email, targets[i].password));
    if (i < targets.length - 1) {
      log('jeda ' + Math.round(DELAY_MS / 1000) + ' detik...');
      await sleep(DELAY_MS);
    }
  }

  log('--- ringkasan ---');
  for (const r of results) {
    log(r.email + ': ' + r.status + (r.proxies ? ' (' + r.proxies + ' proxy)' : '') + (r.error ? ' — ' + r.error : ''));
  }
})();
