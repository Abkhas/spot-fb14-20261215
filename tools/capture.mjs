// Captures the four screenshot scenes from the running game page.
//
// Usage: node tools/capture.mjs <server origin> <out dir>
// Example: node tools/capture.mjs http://localhost:8317 out/shots
//
// Each scene is exported by the page itself (main.js writes the canvas as a data URL into a
// hidden <pre id="shot">), because a headless Chrome --screenshot of this canvas comes out blank.
// Chrome is asked for the DOM, and the PNG is decoded and written here.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const CHROME = process.env.CHROME
  ?? (process.platform === 'win32' ? String.raw`C:\Program Files\Google\Chrome\Application\chrome.exe` : 'google-chrome');
const origin = process.argv[2] ?? 'http://localhost:8317';
const outDir = process.argv[3] ?? 'out/shots';
const shots = ['cover', 'tools', 'atlas', 'finale'];

mkdirSync(outDir, { recursive: true });
for (const name of shots) {
  const dom = execFileSync(
    CHROME,
    ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--window-size=1280,800', '--virtual-time-budget=10000', '--dump-dom', `${origin}/?shot=${name}`],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  const match = dom.match(/<pre id="shot" hidden="">data:image\/png;base64,([^<]+)<\/pre>/);
  if (!match) throw new Error(`no shot data for ${name}: the page did not export a frame`);
  const file = join(outDir, `shot-${name}.png`);
  writeFileSync(file, Buffer.from(match[1], 'base64'));
  console.log(`${name}: ${file}`);
}
