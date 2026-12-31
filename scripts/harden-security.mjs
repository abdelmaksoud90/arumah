/* Security hardening 2026-12-15 — توليد CSP صارمة ببصمات SHA-256
   للسكربتات والأنماط المضمّنة، بلا unsafe-inline.
   IMPORTANT: re-run after ANY index.html / assets/offline.html change,
   otherwise hashes go stale and the browser will block inline blocks. */
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const hash = s => `'sha256-${crypto.createHash('sha256').update(s, 'utf8').digest('base64')}'`;
function blocks(html, tag) {
  const out = [];
  const re = new RegExp(`<${tag}(?![^>]*\\bsrc=)[^>]*>([\\s\\S]*?)</${tag}>`, 'gi');
  let m; while ((m = re.exec(html))) out.push(m[1]);
  return out;
}
const publicMode = process.argv.includes('--public');
const index = fs.readFileSync(path.join(root, publicMode ? 'dist-public/index.html' : 'index.html'), 'utf8');
const offline = fs.readFileSync(path.join(root, publicMode ? 'dist-public/assets/offline.html' : 'assets/offline.html'), 'utf8');
const extraPages = publicMode ? ['about.html','methodology.html','lab.html','tools.html'].map(f => fs.readFileSync(path.join(root, 'dist-public', f), 'utf8')) : [];
const scripts = [...blocks(index, 'script'), ...extraPages.flatMap(h => blocks(h, 'script'))];
/* نمط صفحة الطباعة في تصدير PDF: مستند about:blank يرث CSP الصفحة الأم */
const pdfStyle = 'body{font-family:serif;line-height:2;margin:2cm;white-space:pre-wrap}';
const styles = [...blocks(index, 'style').filter(s => !s.includes('font-family:serif;line-height:2')),
  ...extraPages.flatMap(h => blocks(h, 'style')), ...blocks(offline, 'style'), pdfStyle];
const scriptHashes = [...new Set(scripts.map(hash))];
const styleHashes = [...new Set(styles.map(hash))];
const csp = [
  `default-src 'none'`,
  `script-src 'self' ${scriptHashes.join(' ')}`,
  `script-src-attr 'none'`,
  `style-src 'self' ${styleHashes.join(' ')}`,
  `style-src-attr 'none'`,
  `img-src 'self' data: blob:`,
  `font-src 'self'`,
  `connect-src 'self' blob:`,
  `media-src 'self' data: blob:`,
  `worker-src 'self'`,
  `manifest-src 'self'`,
  `child-src 'none'`,
  `frame-src 'none'`,
  `object-src 'none'`,
  `base-uri 'none'`,
  `form-action 'self'`,
  `frame-ancestors 'none'`,
  `upgrade-insecure-requests`,
].join('; ');
const vercel = {
  ...(publicMode ? { buildCommand: 'node build-public-bundle.mjs', outputDirectory: 'dist-public', framework: null, installCommand: '' } : {}),
  headers: [{
    source: '/(.*)',
    headers: [
      { key: 'Content-Security-Policy', value: csp },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Permissions-Policy', value: 'accelerometer=(), autoplay=(), camera=(), display-capture=(), encrypted-media=(), fullscreen=(self), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), midi=(), payment=(), picture-in-picture=(), publickey-credentials-get=(), screen-wake-lock=(), sync-xhr=(), usb=(), xr-spatial-tracking=()' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
      { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
      { key: 'Cross-Origin-Embedder-Policy', value: 'require-corp' },
      { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
      { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
      { key: 'Origin-Agent-Cluster', value: '?1' },
    ],
  }, {
    /* Fix18-3: أيقونات/مانيفست/صفحة دون اتصال — كاش HTTP يوم + SWR أسبوع.
       البيانات لا تُكاش HTTP طويلًا حتى لا تتقادم بعد النشر. */
    source: '/assets/(.*)',
    headers: [
      { key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' },
    ],
  }, {
    /* Cycle 7: content-hashed assets (app-*, boot-guard-*) never change
       under their name, so they are immutable for a year; the SW script
       itself always revalidates so updates land immediately. These
       rules must live here because this script regenerates vercel.json. */
    source: '/assets/app-(.*)',
    headers: [
      { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
    ],
  }, {
    source: '/assets/boot-guard-(.*)',
    headers: [
      { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
    ],
  }, {
    source: '/sw.js',
    headers: [
      { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
    ],
  }, {
    source: '/assets/sw.js',
    headers: [
      { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
    ],
  }],
};
fs.writeFileSync(path.join(root, 'vercel.json'), JSON.stringify(vercel, null, 2) + '\n');
console.log(JSON.stringify({ scripts: scripts.length, scriptHashes: scriptHashes.length,
  styles: styles.length, styleHashes: styleHashes.length,
  unsafeInline: csp.includes('unsafe-inline'), cspLength: csp.length }));
