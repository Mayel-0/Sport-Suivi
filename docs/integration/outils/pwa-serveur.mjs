// Serveur du parcours hors ligne (MAEL-480) : sert un build de production comme Nginx
// (deploy/nginx/sport-https.conf : mêmes Cache-Control, index.html en secours) et relaie /api vers le back.
// Le dossier servi se change sans redémarrer : POST /__version {"dossier": "…"} (passage d'une version à l'autre).
// Usage : node pwa-serveur.mjs <dossier dist> [port=5471] [api=http://localhost:3471]
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';

let dossier = process.argv[2] && resolve(process.argv[2]);
const PORT = Number(process.argv[3] ?? 5471);
const API = new URL(process.argv[4] ?? 'http://localhost:3471');
if (!dossier || !existsSync(join(dossier, 'index.html'))) throw new Error('usage : node pwa-serveur.mjs <dossier dist>');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
};
const NE_JAMAIS_GARDER = /^\/(sw\.js|registerSW\.js|workbox-[\w-]+\.js|version\.json|index\.html|manifest\.webmanifest)$/;

function cacheControl(chemin) {
  if (chemin.startsWith('/assets/')) return 'public, max-age=31536000, immutable';
  if (NE_JAMAIS_GARDER.test(chemin)) return 'no-cache, no-store, must-revalidate';
  return 'no-cache';
}

function relayer(req, res) {
  const proxy = request({ host: API.hostname, port: API.port, path: req.url, method: req.method, headers: { ...req.headers, host: API.host } }, (r) => {
    res.writeHead(r.statusCode ?? 502, r.headers);
    r.pipe(res);
  });
  proxy.on('error', () => {
    res.writeHead(502, { 'Content-Type': 'text/html' });
    res.end('<h1>502</h1>');
  });
  req.pipe(proxy);
}

createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/__version' && req.method === 'POST') {
    let corps = '';
    req.on('data', (c) => (corps += c));
    req.on('end', () => {
      dossier = resolve(JSON.parse(corps).dossier);
      res.end('ok');
    });
    return;
  }
  if (url.pathname.startsWith('/api/')) return relayer(req, res);
  let chemin = normalize(decodeURIComponent(url.pathname));
  let fichier = join(dossier, chemin);
  if (!fichier.startsWith(dossier) || !existsSync(fichier) || statSync(fichier).isDirectory()) {
    if (chemin.startsWith('/assets/')) {
      res.writeHead(404);
      return res.end();
    }
    chemin = '/index.html';
    fichier = join(dossier, 'index.html');
  }
  res.writeHead(200, { 'Content-Type': TYPES[extname(fichier)] ?? 'application/octet-stream', 'Cache-Control': cacheControl(chemin) });
  createReadStream(fichier).pipe(res);
}).listen(PORT, () => console.log(`http://localhost:${PORT} → ${dossier}`));
