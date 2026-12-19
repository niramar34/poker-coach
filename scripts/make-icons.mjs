// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
// Renders public/icons/icon.svg to the PNG sizes needed by Android/iOS.
// Usage: node scripts/make-icons.mjs   (needs Playwright + Chromium available)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { readFileSync } from 'node:fs';

const svg = readFileSync('public/icons/icon.svg', 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();
const shots = [
  { file: 'icon-192.png', size: 192, pad: 0, radius: true },
  { file: 'icon-512.png', size: 512, pad: 0, radius: true },
  // Maskable: full-bleed background, artwork inside the 80% safe zone.
  { file: 'icon-maskable-512.png', size: 512, pad: 0.12, radius: false },
  // iOS applies its own rounded corners; give it a square, opaque icon.
  { file: 'apple-touch-icon.png', size: 180, pad: 0.06, radius: false },
];
for (const s of shots) {
  await page.setViewportSize({ width: s.size, height: s.size });
  const inner = Math.round(s.size * (1 - 2 * s.pad));
  await page.setContent(`<html><body style="margin:0;background:${s.radius ? 'transparent' : '#0c4a2b'};display:grid;place-items:center;width:${s.size}px;height:${s.size}px">
    <div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div></body></html>`);
  await page.screenshot({ path: `public/icons/${s.file}`, omitBackground: s.radius });
  console.log('wrote', s.file);
}
await browser.close();
