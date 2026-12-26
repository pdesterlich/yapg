import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const BACKGROUND = [0x16, 0x80, 0x5e];
const FOREGROUND = [255, 255, 255];
const ACCENT = [0x9e, 0xe8, 0xcf];
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const EXPECTED_SHELL = [
  'index.html',
  'css/style.css',
  'js/app.js',
  'js/generator.js',
  'js/i18n.js',
  'js/languages.js',
  'js/pwa.js',
  'dictionaries/it.js',
  'dictionaries/en.js',
  'dictionaries/fr.js',
  'dictionaries/de.js',
  'dictionaries/es.js',
  'favicon.svg',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-192.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
];

function paeth(a, b, c) {
  const estimate = a + b - c;
  const distanceA = Math.abs(estimate - a);
  const distanceB = Math.abs(estimate - b);
  const distanceC = Math.abs(estimate - c);
  if (distanceA <= distanceB && distanceA <= distanceC) {
    return a;
  }
  return distanceB <= distanceC ? b : c;
}

function decodePng(buffer) {
  assert.deepEqual(buffer.subarray(0, 8), PNG_SIGNATURE, 'PNG signature');
  let offset = 8;
  let header;
  const imageData = [];
  let ended = false;
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;
    if (type === 'IHDR') {
      header = {
        width: data.readUInt32BE(0),
        height: data.readUInt32BE(4),
        bitDepth: data[8],
        colorType: data[9],
        compression: data[10],
        filter: data[11],
        interlace: data[12],
      };
    } else if (type === 'IDAT') {
      imageData.push(data);
    } else if (type === 'IEND') {
      ended = true;
      break;
    }
  }
  assert.ok(header, 'PNG header');
  assert.ok(ended, 'PNG has an end chunk');
  assert.equal(header.bitDepth, 8);
  assert.equal(header.compression, 0);
  assert.equal(header.filter, 0);
  assert.equal(header.interlace, 0);
  assert.ok(header.colorType === 2 || header.colorType === 6, 'RGB or RGBA');
  const channels = header.colorType === 6 ? 4 : 3;
  const stride = header.width * channels;
  const raw = inflateSync(Buffer.concat(imageData));
  assert.equal(raw.length, (stride + 1) * header.height);
  const pixels = Buffer.alloc(stride * header.height);

  for (let y = 0; y < header.height; y += 1) {
    const rowStart = y * (stride + 1);
    const filter = raw[rowStart];
    assert.ok(filter <= 4, 'known PNG filter');
    for (let x = 0; x < stride; x += 1) {
      const value = raw[rowStart + 1 + x];
      const left = x >= channels ? pixels[y * stride + x - channels] : 0;
      const above = y > 0 ? pixels[(y - 1) * stride + x] : 0;
      const aboveLeft = y > 0 && x >= channels
        ? pixels[(y - 1) * stride + x - channels]
        : 0;
      let decoded;
      if (filter === 0) decoded = value;
      else if (filter === 1) decoded = value + left;
      else if (filter === 2) decoded = value + above;
      else if (filter === 3) decoded = value + Math.floor((left + above) / 2);
      else decoded = value + paeth(left, above, aboveLeft);
      pixels[y * stride + x] = decoded & 0xff;
    }
  }

  return {
    ...header,
    channels,
    pixel(x, y) {
      const start = (y * header.width + x) * channels;
      return [...pixels.subarray(start, start + channels)];
    },
  };
}

function isColor(pixel, expected) {
  return expected.every((channel, index) => pixel[index] === channel);
}

async function readPng(relative) {
  return decodePng(await readFile(path.join(ROOT, relative)));
}

test('the manifest is linked with relative URLs and describes the installable yapg app', async () => {
  const html = await readFile(path.join(ROOT, 'index.html'), 'utf8');
  const manifestHref = html.match(/<link\s+rel="manifest"\s+href="([^"]+)">/)?.[1];
  assert.ok(manifestHref, 'manifest link');
  assert.match(manifestHref, /^\.\//);
  assert.equal(manifestHref.includes('?'), false);

  const pageUrl = new URL('https://example.test/nome-repository/index.html');
  const manifestUrl = new URL(manifestHref, pageUrl);
  const appRoot = new URL('./', manifestUrl).href;
  const manifest = JSON.parse(
    await readFile(path.join(ROOT, 'manifest.webmanifest'), 'utf8'),
  );

  assert.deepEqual(Object.keys(manifest).sort(), [
    'background_color',
    'display',
    'icons',
    'id',
    'name',
    'scope',
    'short_name',
    'start_url',
    'theme_color',
  ]);
  assert.equal(manifest.name, 'yapg — Yet Another Password Generator');
  assert.equal(manifest.short_name, 'yapg');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.background_color, '#F5F6F8');
  assert.equal(manifest.theme_color, '#16805E');
  assert.equal('orientation' in manifest, false);
  for (const field of ['id', 'start_url', 'scope']) {
    assert.equal(manifest[field].includes('?'), false, `${field} has no query`);
    assert.equal(/^[\da-z][\w+.-]*:/i.test(manifest[field]), false, `${field} is relative`);
    assert.equal(manifest[field].startsWith('/'), false, `${field} is not root-relative`);
    assert.equal(new URL(manifest[field], manifestUrl).href, appRoot, `${field} points at app`);
  }

  assert.equal(manifest.icons.length, 4);
  for (const icon of manifest.icons) {
    assert.match(icon.src, /^icons\/[^/]+\.png$/);
    assert.equal(icon.src.includes('?'), false);
    assert.equal(icon.type, 'image/png');
    assert.ok(icon.purpose === 'any' || icon.purpose === 'maskable');
    const png = await readPng(icon.src);
    assert.equal(`${png.width}x${png.height}`, icon.sizes);
  }
  assert.deepEqual(
    manifest.icons.map(({ src, purpose }) => [src, purpose]),
    [
      ['icons/icon-192.png', 'any'],
      ['icons/icon-512.png', 'any'],
      ['icons/icon-maskable-192.png', 'maskable'],
      ['icons/icon-maskable-512.png', 'maskable'],
    ],
  );

  const appleHref = html.match(/<link\s+rel="apple-touch-icon"\s+href="([^"]+)"\s+sizes="180x180">/)?.[1];
  assert.equal(appleHref, './icons/apple-touch-icon.png');
  const apple = await readPng('icons/apple-touch-icon.png');
  assert.equal(apple.width, 180);
  assert.equal(apple.height, 180);
});

test('PWA icons are real, non-empty brand images with ordinary, safe maskable and Apple variants', async () => {
  for (const name of ['icon-192.png', 'icon-512.png']) {
    const png = await readPng(`icons/${name}`);
    assert.equal(png.colorType, 6, `${name}: alpha`);
    assert.equal(png.height, png.width);
    assert.deepEqual(png.pixel(0, 0), [0, 0, 0, 0], `${name}: transparent outside the tile`);
    let white = 0;
    let accent = 0;
    let green = 0;
    for (let y = 0; y < png.height; y += 1) {
      for (let x = 0; x < png.width; x += 1) {
        const pixel = png.pixel(x, y);
        if (isColor(pixel, FOREGROUND)) white += 1;
        if (isColor(pixel, ACCENT)) accent += 1;
        if (isColor(pixel, BACKGROUND)) green += 1;
      }
    }
    assert.ok(white > 100, `${name}: white mark pixels`);
    assert.ok(accent > 20, `${name}: accent pixels`);
    assert.ok(green > png.width * png.height / 2, `${name}: green tile`);
  }

  for (const name of ['icon-maskable-192.png', 'icon-maskable-512.png']) {
    const png = await readPng(`icons/${name}`);
    assert.equal(png.colorType, 2, `${name}: fully opaque RGB`);
    assert.equal(png.height, png.width);
    for (const [x, y] of [[0, 0], [png.width - 1, 0], [0, png.height - 1], [png.width - 1, png.height - 1]]) {
      assert.ok(isColor(png.pixel(x, y), BACKGROUND), `${name}: full background`);
    }
    const safeRadius = png.width * 0.4;
    let content = 0;
    for (let y = 0; y < png.height; y += 1) {
      for (let x = 0; x < png.width; x += 1) {
        const pixel = png.pixel(x, y);
        const fromCenter = Math.hypot(x + 0.5 - png.width / 2, y + 0.5 - png.height / 2);
        if (fromCenter > safeRadius) {
          assert.ok(isColor(pixel, BACKGROUND), `${name}: content outside the maskable safe circle`);
        }
        if (isColor(pixel, FOREGROUND) || isColor(pixel, ACCENT)) content += 1;
      }
    }
    assert.ok(content > 100, `${name}: visible mark inside the safe circle`);
  }

  const apple = await readPng('icons/apple-touch-icon.png');
  assert.equal(apple.colorType, 2, 'Apple icon has a fully opaque background');
  for (const [x, y] of [[0, 0], [apple.width - 1, 0], [0, apple.height - 1], [apple.width - 1, apple.height - 1]]) {
    assert.ok(isColor(apple.pixel(x, y), BACKGROUND), 'Apple icon full background');
  }
  let appleContent = 0;
  for (let y = 0; y < apple.height; y += 1) {
    for (let x = 0; x < apple.width; x += 1) {
      const pixel = apple.pixel(x, y);
      if (isColor(pixel, FOREGROUND) || isColor(pixel, ACCENT)) appleContent += 1;
    }
  }
  assert.ok(appleContent > 100, 'Apple icon visible mark');
});

test('the worker precaches exactly the closed public shell, versioned and without its own file', async () => {
  const worker = await readFile(path.join(ROOT, 'sw.js'), 'utf8');
  const declared = worker.match(/const PRECACHE_PATHS = Object\.freeze\(\[([\s\S]*?)\]\);/)?.[1];
  assert.ok(declared, 'explicit precache list');
  const listed = [...declared.matchAll(/'([^']+)'/g)].map((match) => match[1]);
  assert.deepEqual(listed, EXPECTED_SHELL);
  assert.equal(new Set(listed).size, listed.length);
  for (const relative of listed) {
    assert.equal(/^[\da-z][\w+.-]*:/i.test(relative), false, `${relative}: local relative URL`);
    assert.equal(relative.startsWith('/'), false, `${relative}: no root-relative URL`);
    assert.equal(/[?#]/.test(relative), false, `${relative}: no query or fragment`);
    await readFile(path.join(ROOT, relative), 'utf8');
  }
  assert.equal(listed.includes('sw.js'), false);
  assert.equal(listed.some((relative) => relative.startsWith('tests/')), false);
  assert.equal(listed.some((relative) => relative.startsWith('tools/') || relative.startsWith('_docs/')), false);

  const revision = worker.match(/const SHELL_REVISION = '([^']+)'/)?.[1];
  assert.ok(revision);
  assert.match(revision, /^[0-9A-Za-z.-]+$/);
  assert.match(worker, /const CACHE_PREFIX = 'yapg-shell-';/);
  assert.match(worker, /const CACHE_NAMESPACE = `\$\{CACHE_PREFIX\}\$\{encodeScopePath\(SCOPE_PATH\)\}-`;/);
  assert.match(worker, /name\.startsWith\(CACHE_NAMESPACE\) && name !== CACHE_NAME/);
});

test('PWA facilities stay inside the bounded registration and worker modules', async () => {
  const worker = await readFile(path.join(ROOT, 'sw.js'), 'utf8');
  const registration = await readFile(path.join(ROOT, 'js/pwa.js'), 'utf8');
  const app = await readFile(path.join(ROOT, 'js/app.js'), 'utf8');

  for (const relative of ['index.html', 'css/style.css', 'js/app.js', 'js/generator.js', 'js/i18n.js', 'js/languages.js']) {
    const content = await readFile(path.join(ROOT, relative), 'utf8');
    assert.equal(/\bserviceWorker\b/.test(content), false, `${relative}: no worker access`);
    assert.equal(/\bcaches\s*\./.test(content), false, `${relative}: no direct Cache API access`);
  }
  assert.match(registration, /serviceWorker\.register\(workerUrl\.href\)/);
  assert.equal(/\bcaches\s*\./.test(registration), false);
  assert.equal(/fetch\s*\(/.test(registration), false);
  assert.match(app, /registerPwa\(\);/);
  assert.equal(/await\s+registerPwa/.test(app), false);

  for (const [pattern, label] of [
    [/^\s*import\b/m, 'imports'],
    [/\bimportScripts\b/, 'importScripts'],
    [/\bdocument\b/, 'DOM document'],
    [/\bwindow\b/, 'DOM window'],
    [/\bnavigator\b/, 'navigator/Clipboard access'],
    [/\bclients\s*\./, 'Clients API'],
    [/\bpostMessage\b/, 'messages'],
    [/addEventListener\(\s*['"]message['"]/, 'message handler'],
    [/\bclipboard\b/, 'clipboard'],
    [/\bpassword\b/i, 'password reference'],
    [/\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b|document\.cookie/, 'storage'],
    [/Math\.random|\beval\s*\(|new Function\b/, 'unsafe code or randomness'],
    [/\bconsole\s*\./, 'logging'],
    [/skipWaiting|clients\.claim|controllerchange|\.update\s*\(/, 'forced update lifecycle'],
    [/XMLHttpRequest|WebSocket|EventSource|sendBeacon/, 'other network API'],
    [/https?:\/\//, 'remote URL'],
  ]) {
    assert.equal(pattern.test(worker), false, `worker contains forbidden ${label}`);
  }
  for (const source of [worker, registration, app]) {
    assert.equal(/beforeinstallprompt/.test(source), false);
    assert.equal(/controllerchange/.test(source), false);
  }
});
