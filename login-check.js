#!/usr/bin/env node
// cek kredensial login proxyscrape tanpa mengubah apa pun.
// /v2/login sering diblok WAF kalau dibuka langsung, jadi masuk lewat link di /sign-up.
const path = require('path');
const { chromium } = require(path.join(__dirname, 'solver-cf', 'node_modules', 'playwright-core'));

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const [email, password] = process.argv.slice(2);

(async () => {
  const ctx = await chromium.launchPersistentContext(
    path.join(__dirname, 'data', 'profiles', 'logincheck'),
    { executablePath: CHROME, headless: true, viewport: { width: 1366, height: 800 } },
  );
  const page = ctx.pages()[0] || (await ctx.newPage());
  await page.goto('https://dashboard.proxyscrape.com/v2/sign-up', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(5000);
  console.log(JSON.stringify({ loaded: page.url(), title: await page.title(),
    snippet: (await page.evaluate(() => document.body.innerText)).slice(0, 120) }));
  await page.getByRole('link', { name: 'Log In' }).click({ force: true, timeout: 15000 });
  await page.waitForTimeout(4000);
  console.log(JSON.stringify({ url: page.url(), title: await page.title() }));

  try {
    await page.getByLabel(/email address/i).fill(email);
    await page.getByLabel(/^password/i).fill(password);
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')]
        .find((x) => /log ?in|sign in/i.test(x.textContent.trim()) && !x.disabled);
      if (b) b.click();
    });
    await page.waitForTimeout(10000);
    const err = await page.evaluate(() => [...document.querySelectorAll('.MuiFormHelperText-root, [role=alert]')]
      .map((e) => e.textContent.trim()).filter(Boolean).join(' | '));
    console.log(JSON.stringify({ result_url: page.url(), error: err }));
  } catch (e) {
    console.log(JSON.stringify({ error: 'EX: ' + e.message, url: page.url() }));
  }
  await ctx.close();
})();
