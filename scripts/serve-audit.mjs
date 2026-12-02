/**
 * Server tĩnh cho audit (scripts/audit-devices.mjs), mô phỏng nginx trên VPS:
 *   DIST_DIR=dist-sites/<domain> PORT=4192 node scripts/serve-audit.mjs
 * - <route>/index.html, route không tồn tại → 404.html (bản /en → en/404.html nếu có)
 * - CSP_HEADER: header Content-Security-Policy gửi kèm trang HTML; "__CSP_NONCE__" trong header và trong HTML
 *   được thay bằng một nonce mới mỗi lượt tải (giống sub_filter của nginx) → bắt được lỗi CSP / Trusted Types như production.
 */
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const root = path.resolve(process.env.DIST_DIR || 'dist');
const CSP = process.env.CSP_HEADER || '';
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.avif': 'image/avif', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.webmanifest': 'application/manifest+json',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.pdf': 'application/pdf',
};
const exists = async (f) => fs.stat(f).then((s) => s.isFile()).catch(() => false);

http.createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(/\/+$/, '') || '/';
    const rel = pathname.replace(/^\/+/, '');
    const base = path.resolve(root, rel);
    if (base !== root && !base.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    let file = null, status = 200;
    for (const f of [base, path.join(base, 'index.html'), base + '.html']) if (await exists(f)) { file = f; break; }
    if (!file) {
      status = 404;
      const en = path.join(root, 'en', '404.html');
      file = pathname.startsWith('/en/') && (await exists(en)) ? en : path.join(root, '404.html');
    }
    const ext = path.extname(file);
    const headers = { 'Content-Type': mime[ext] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' };
    let body = await fs.readFile(file);
    if (ext === '.html' && CSP) {
      const nonce = randomUUID().replace(/-/g, '');
      headers['Content-Security-Policy'] = CSP.replaceAll('__CSP_NONCE__', nonce);
      body = Buffer.from(body.toString('utf8').replaceAll('__CSP_NONCE__', nonce));
    }
    res.writeHead(status, headers);
    res.end(body);
  } catch {
    res.writeHead(500); res.end('Server error');
  }
}).listen(Number(process.env.PORT || 4192), '127.0.0.1', () => console.log(`Audit server: http://127.0.0.1:${process.env.PORT || 4192} → ${root}${CSP ? ' (CSP)' : ''}`));
