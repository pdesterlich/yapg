/**
 * Offline-only generator for the committed PWA icons.
 *
 * The geometry and colours come from favicon.svg. The ordinary icons keep the
 * rounded favicon tile; the maskable and Apple icons instead use a full-bleed
 * tile so the system can apply its own mask. This script is not loaded by the
 * application and is not needed to publish it.
 */

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ICON_DIRECTORY = path.join(ROOT, 'icons');
const BACKGROUND = '#16805e';
const FOREGROUND = '#fff';
const ACCENT = '#9ee8cf';

const MARK = `
  <g fill="${FOREGROUND}">
    <rect x="14" y="14" width="26" height="6" rx="3"/>
    <rect x="14" y="24" width="36" height="6" rx="3"/>
    <rect x="14" y="34" width="30" height="6" rx="3"/>
    <rect x="14" y="44" width="22" height="6" rx="3"/>
  </g>
  <circle cx="49" cy="17" r="4" fill="${ACCENT}"/>
  <circle cx="49" cy="37" r="4" fill="${ACCENT}"/>
`;

function svg({ fullBleed, contentScale }) {
  const background = fullBleed
    ? `<rect width="64" height="64" fill="${BACKGROUND}"/>`
    : `<rect width="64" height="64" rx="15" fill="${BACKGROUND}"/>`;
  const content = fullBleed
    ? `<g transform="translate(32 32) scale(${contentScale}) translate(-32 -32)">${MARK}</g>`
    : MARK;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${background}${content}</svg>`;
}

const OUTPUTS = [
  { name: 'icon-192.png', size: 192, fullBleed: false, contentScale: 1 },
  { name: 'icon-512.png', size: 512, fullBleed: false, contentScale: 1 },
  { name: 'icon-maskable-192.png', size: 192, fullBleed: true, contentScale: 0.88 },
  { name: 'icon-maskable-512.png', size: 512, fullBleed: true, contentScale: 0.88 },
  { name: 'apple-touch-icon.png', size: 180, fullBleed: true, contentScale: 1.2 },
];

await mkdir(ICON_DIRECTORY, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const output of OUTPUTS) {
    const vector = svg(output);
    await page.setViewportSize({ width: output.size, height: output.size });
    await page.setContent(`<!doctype html>
      <style>
        html, body { margin: 0; padding: 0; background: transparent; }
        svg { display: block; width: ${output.size}px; height: ${output.size}px; }
      </style>
      ${vector}`);
    const png = await page.screenshot({
      type: 'png',
      omitBackground: !output.fullBleed,
    });
    await writeFile(path.join(ICON_DIRECTORY, output.name), png);
  }
} finally {
  await browser.close();
}
