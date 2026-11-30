const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon'
};

// 允许代理的 OSS 域名白名单（防止被当作开放代理滥用）
const isAllowedOssHost = host => {
  const h = String(host).toLowerCase();
  return /^[a-z0-9][a-z0-9-]*\.oss-[a-z0-9-]+\.aliyuncs\.com$/.test(h);
};

const server = http.createServer((req, res) => {
  let urlObj;
  try { urlObj = new URL(req.url, 'http://localhost'); }
  catch (_) { res.writeHead(400); return res.end('bad url'); }

  // 同源 OSS 反向代理：/oss/<bucket-host>/<object-path>?query
  if (urlObj.pathname.startsWith('/oss/')) {
    const rest = urlObj.pathname.slice('/oss/'.length);
    const slash = rest.indexOf('/');
    if (slash < 1) { res.writeHead(400); return res.end('bad proxy path'); }
    const host = rest.slice(0, slash);
    const objectPath = rest.slice(slash);

    if (!isAllowedOssHost(host)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('host not allowed');
    }

    const target = 'https://' + host + objectPath + urlObj.search;
    const upstream = https.get(target, {
      headers: {
        'User-Agent': req.headers['user-agent'] || 'Mozilla/5.0',
        'Accept': req.headers['accept'] || '*/*',
        ...(req.headers['range'] ? { 'Range': req.headers['range'] } : {})
      }
    }, up => {
      const headers = {};
      for (const key of ['content-type', 'content-length', 'content-disposition', 'etag', 'last-modified', 'accept-ranges', 'content-range']) {
        if (up.headers[key]) headers[key] = up.headers[key];
      }
      headers['Access-Control-Allow-Origin'] = '*';
      headers['Cache-Control'] = 'no-cache';
      res.writeHead(up.statusCode || 502, headers);
      up.pipe(res);
    });
    upstream.on('error', err => {
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
      }
      res.end('proxy error: ' + err.message);
    });
    upstream.setTimeout(30000, () => upstream.destroy(new Error('upstream timeout')));
    return;
  }

  // 静态文件服务
  let filePath = decodeURIComponent(urlObj.pathname);
  if (filePath === '/' || filePath === '/index.html') filePath = '/index.html';
  const full = path.join(ROOT, path.normalize(filePath).replace(/^(\.\.(\/|\\|$))+/, ''));
  if (!full.startsWith(ROOT)) { res.writeHead(403); return res.end('forbidden'); }

  fs.readFile(full, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('not found');
    }
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    res.end(data);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('invoice-site listening on port ' + PORT);
});
