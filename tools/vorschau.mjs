import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const files = [
  ['index.html', 'text/html; charset=utf-8'],
  ['aktuell.html', 'text/html; charset=utf-8'],
  ['styles.css', 'text/css; charset=utf-8'],
  ['app.mjs', 'text/javascript; charset=utf-8'],
  ['model.mjs', 'text/javascript; charset=utf-8'],
  ['storage.mjs', 'text/javascript; charset=utf-8'],
  ['sw.js', 'text/javascript; charset=utf-8'],
  ['manifest.webmanifest', 'application/manifest+json'],
  ...['icon-192', 'icon-512', 'icon-maskable', 'apple-touch-icon'].map(name => [`icons/${name}.png`, 'image/png'])
];
const types = new Map(files);
const args = process.argv.slice(2);
const portArgument = args.find(arg => arg.startsWith('--port='));
const port = portArgument ? Number(portArgument.slice(7)) : 8765;
const prefix = args.includes('--unterordner') ? '/hofapotheke/' : '/';

const server = createServer(async (request, response) => {
  const path = new URL(request.url, 'http://127.0.0.1').pathname;
  const relative = path.startsWith(prefix) ? path.slice(prefix.length) || 'index.html' : null;
  if (!types.has(relative)) {
    response.writeHead(404).end();
    return;
  }
  try {
    const asset = await readFile(new URL(relative, root));
    response.writeHead(200, {
      'Content-Type': types.get(relative), 'Content-Length': asset.length, 'Cache-Control': 'no-cache'
    }).end(asset);
  } catch {
    response.writeHead(500).end();
  }
});

server.on('error', error => {
  console.error(`Die Vorschau konnte nicht gestartet werden (${error.code}).`);
  process.exitCode = 1;
});

server.listen(port, '127.0.0.1', () => {
  const address = `http://127.0.0.1:${server.address().port}${prefix}`;
  console.log(`Hofapotheke ist erreichbar unter ${address}`);
  if (args.includes('--open') && process.platform === 'win32') {
    const browser = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', address], { windowsHide: true });
    browser.on('error', () => console.log('Öffne die Adresse oben im Browser.'));
  }
});
