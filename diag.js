#!/usr/bin/env node
// diagnostik: buka profil akun di proxyscrape, rekam API, dump isi halaman
const path = require('path');
const { chromium } = require(path.join(__dirname, 'solver-cf', 'node_modules', 'playwright-core'));

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const slug = process.argv[2] || 'deltagrid350_yurikomai_tech';

(async () => {
  const ctx = await chromium.launchPersistentContext(
    path.join(__dirname, 'data', 'profiles', slug),
    { executablePath: CHROME, headless: true, viewport: { width: 1366, height: 800 },
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',
      args: ['--disable-blink-features=AutomationControlled'] },
  );
  await ctx.addInitScript(() => {
    window.__cap = [];
    const of = window.fetch;
    window.fetch = async function (input, init = {}) {
      const url = typeof input === 'string' ? input : input.url;
      const rec = { method: (init.method || 'GET').toUpperCase(), url };
      try {
        const res = await of.apply(this, arguments);
        rec.status = res.status;
        rec.resp = (await res.clone().text()).slice(0, 500);
        window.__cap.push(rec);
        return res;
      } catch (e) { rec.error = String(e); window.__cap.push(rec); throw e; }
    };
  });
  const page = ctx.pages()[0] || (await ctx.newPage());
  await page.goto('https://dashboard.proxyscrape.com/v2/overview', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(9000);
  const out = await page.evaluate(() => ({
    url: location.href,
    text: document.body.innerText.slice(0, 1200),
    links: [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href'))
      .filter((h) => /service|premium/.test(h)),
    buttons: [...document.querySelectorAll('button')].map((b) => b.textContent.trim())
      .filter((t) => /premium|trial/i.test(t)),
    cap: (window.__cap || []).filter((c) => c.url.includes('/v2/v4/')),
  }));
  console.log(JSON.stringify(out, null, 2));
  await ctx.close();
})();
