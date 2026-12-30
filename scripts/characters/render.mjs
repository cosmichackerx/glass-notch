/* global process, console, Buffer, setTimeout, clearTimeout */
// Turns free (CC0) 3D models and the dragons of dragons.js into the dances of the music stage:
// assets/stage/<character>/<dance>.png and, for Settings, assets/stage/preview/<character>.png.
//
//   npm i --no-save three@0.170.0 @pixiv/three-vrm@3.3.3 sharp@0.33.5
//   node scripts/characters/render.mjs <folder with the models> [names...]     (a name may pick dances: nova:slowA,slowB)
//
// The models are not kept in the repository; CREDITS.md lists where each one comes from.
// Set TOOLS_DIR when the packages above live in another folder.
import { spawn } from 'node:child_process';
import { createReadStream, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const [modelsArg, ...names] = process.argv.slice(2);
if (!modelsArg) throw new Error('Usage: node scripts/characters/render.mjs <models folder> [names...]');
const models = resolve(modelsArg);
const tools = resolve(process.env.TOOLS_DIR ?? root);
const esbuild = createRequire(join(root, 'package.json'))('esbuild');
const sharp = createRequire(join(tools, 'package.json'))('sharp');
const edgePath = process.env.EDGE_PATH ?? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const stage = join(root, 'assets', 'stage');
mkdirSync(join(stage, 'preview'), { recursive: true });

const CELL = 224;
const PREVIEW = 144;

async function save(character, dance, png) {
  mkdirSync(join(stage, character), { recursive: true });
  // 256 colours per dance: a quarter of the size, no visible difference at this scale
  await sharp(png).png({ palette: true, quality: 92, effort: 9 }).toFile(join(stage, character, `${dance}.png`));
  if (dance !== 'danceA') return;
  // Settings shows every other frame of one dance, as one row
  const strip = await Promise.all(
    Array.from({ length: 12 }, async (_, i) => {
      const f = i * 2;
      const input = await sharp(png)
        .extract({ left: (f % 12) * CELL, top: Math.floor(f / 12) * CELL, width: CELL, height: CELL })
        .resize(PREVIEW, PREVIEW)
        .png()
        .toBuffer();
      return { input, left: i * PREVIEW, top: 0 };
    })
  );
  await sharp({ create: { width: PREVIEW * 12, height: PREVIEW, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(strip)
    .png({ palette: true, quality: 90, effort: 9 })
    .toFile(join(stage, 'preview', `${character}.png`));
}

const script = esbuild.buildSync({
  entryPoints: [join(here, 'page.js')], bundle: true, format: 'esm', write: false, nodePaths: [join(tools, 'node_modules')],
}).outputFiles[0].text;
const profile = mkdtempSync(join(tmpdir(), 'gn-characters-'));

await new Promise((done, fail) => {
  let edge;
  let queue;
  const timer = setTimeout(() => stop(new Error('Timed out')), 25 * 60_000);
  const stop = (error) => {
    clearTimeout(timer);
    edge?.kill();
    server.close();
    if (error) fail(error);
    else done();
  };
  const server = createServer((req, res) => {
    const url = decodeURIComponent(req.url);
    if (url === '/') return res.setHeader('content-type', 'text/html').end('<!doctype html><script type="module" src="/page.js"></script>');
    if (url === '/page.js') return res.setHeader('content-type', 'text/javascript').end(script);
    if (url.startsWith('/next?')) { // which character to draw now; empty when all are done
      queue ??= names.length ? [...names] : url.slice(6).split(',');
      return res.end(queue.shift() ?? '');
    }
    if (url.startsWith('/models/')) return createReadStream(join(models, basename(url))).on('error', stop).pipe(res);
    if (url.startsWith('/log?')) { console.log(url.slice(5)); return res.end(); }
    if (url.startsWith('/save?')) {
      const parts = [];
      req.on('data', (d) => parts.push(d));
      return req.on('end', () => save(...url.slice(6).split('/').map((x) => basename(x)), Buffer.from(Buffer.concat(parts).toString(), 'base64')).then(() => res.end(), stop));
    }
    if (url === '/done') { res.end(); return stop(); }
    res.statusCode = 404;
    return res.end();
  });
  server.listen(0, '127.0.0.1', () => {
    edge = spawn(edgePath, ['--headless=new', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-first-run', '--enable-logging=stderr', `--user-data-dir=${profile}`, `http://127.0.0.1:${server.address().port}/`]);
    edge.stderr.on('data', (d) => { if (/CONSOLE.*(Uncaught|Error)/.test(String(d))) stop(new Error(String(d))); });
  });
});
try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 }); } catch { /* Edge may still hold it */ }
