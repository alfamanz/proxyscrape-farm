#!/usr/bin/env node
// proxyscrape-farm · check-alive.js
// Tes semua proxy di proxies/proxy-YYYY-MM-DD.txt, tulis yang hidup ke
// proxies/proxy-YYYY-MM-DD-alive.txt.
//
// Usage: node check-alive.js [--day 2026-12-24] [--target https://ipinfo.io/ip] [--concurrency 10]
//
// Catatan: target harus https. Proxy ProxyScrape sering jawab 407 untuk http:// polos.

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const arg = (n, d) => {
  const i = process.argv.indexOf('--' + n);
  return i === -1 ? d : (process.argv[i + 1] || d);
};
const day = arg('day', new Date().toISOString().slice(0, 10));
const target = arg('target', 'https://ipinfo.io/ip');
const concurrency = Number(arg('concurrency', 10));
const timeoutS = Number(arg('timeout', 12));

const dir = path.join(__dirname, 'proxies');
const inFile = path.join(dir, 'proxy-' + day + '.txt');
const outFile = path.join(dir, 'proxy-' + day + '-alive.txt');

if (!fs.existsSync(inFile)) {
  console.error('tidak ada file: ' + inFile);
  process.exit(1);
}
const proxies = fs.readFileSync(inFile, 'utf8')
  .split(/\r?\n/).map((s) => s.trim()).filter(Boolean);

function test(proxy) {
  return new Promise((resolve) => {
    execFile('curl',
      ['-s', '-m', String(timeoutS), '-x', 'http://' + proxy, target],
      { timeout: (timeoutS + 5) * 1000 },
      (err, stdout) => {
        const ip = (stdout || '').trim();
        resolve({ proxy, ok: !err && /^\d{1,3}(\.\d{1,3}){3}$/.test(ip), ip });
      });
  });
}

(async () => {
  const alive = [];
  let idx = 0;
  async function worker() {
    while (idx < proxies.length) {
      const p = proxies[idx++];
      const r = await test(p);
      if (r.ok) {
        alive.push(r.proxy);
        console.log('ALIVE ' + r.ip + ' ' + r.proxy.split('@')[1]);
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  // urutan mengikuti file asli
  const aliveSet = new Set(alive);
  const ordered = proxies.filter((p) => aliveSet.has(p));
  fs.writeFileSync(outFile, ordered.join('\n') + '\n');
  console.log('---');
  console.log('alive ' + ordered.length + '/' + proxies.length + ' -> ' + outFile);
})();
