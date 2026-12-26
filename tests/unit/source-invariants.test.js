import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { LANGUAGES, text } from '../../js/i18n.js';
import { DICTIONARY_CODES } from '../../js/languages.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const RUNTIME_CODE = [
  'index.html',
  'css/style.css',
  'js/app.js',
  'js/generator.js',
  'js/i18n.js',
  'js/languages.js',
  'js/pwa.js',
];

async function runtimeFiles() {
  const contents = {};
  for (const relative of RUNTIME_CODE) {
    contents[relative] = await readFile(path.join(ROOT, relative), 'utf8');
  }
  return contents;
}

test('production runtime contains no insecure randomness, storage, network APIs, unsafe DOM or logging', async () => {
  const files = await runtimeFiles();
  const combined = Object.entries(files).map(([name, content]) => `\n/* ${name} */\n${content}`).join('\n');

  const forbidden = [
    [/Math\.random/g, 'Math.random'],
    [/\blocalStorage\b/g, 'localStorage'],
    [/\bsessionStorage\b/g, 'sessionStorage'],
    [/\bindexedDB\b/g, 'indexedDB'],
    [/document\.cookie/g, 'document.cookie'],
    [/\bcaches\s*\./g, 'Cache API'],
    [/\bfetch\s*\(/g, 'fetch()'],
    [/\bXMLHttpRequest\b/g, 'XMLHttpRequest'],
    [/\bWebSocket\b/g, 'WebSocket'],
    [/\bEventSource\b/g, 'EventSource'],
    [/sendBeacon/g, 'sendBeacon'],
    [/\bconsole\s*\./g, 'console'],
    [/\beval\s*\(/g, 'eval()'],
    [/new\s+Function\b/g, 'new Function'],
    [/\.innerHTML\b/g, 'innerHTML'],
    [/\.outerHTML\b/g, 'outerHTML'],
    [/insertAdjacentHTML/g, 'insertAdjacentHTML'],
    [/document\.write\s*\(/g, 'document.write'],
    [/https?:\/\//g, 'absolute HTTP(S) URL'],
    [/\breadText\b/g, 'clipboard read'],
  ];

  for (const [pattern, label] of forbidden) {
    assert.equal(pattern.test(combined), false, `forbidden runtime construct: ${label}`);
  }

  // The only randomness API in production code is Web Crypto, used as a
  // method after an adapter check.
  assert.match(files['js/generator.js'], /getRandomValues\.call\(cryptoImpl,\s*values\)/);
  assert.match(files['js/generator.js'], /new Uint32Array\(1\)/);
});

test('the HTML declares a restrictive CSP and uses only relative resources', async () => {
  const html = await readFile(path.join(ROOT, 'index.html'), 'utf8');
  const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1];
  assert.ok(csp);
  for (const directive of [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self'",
    "connect-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "worker-src 'self'",
    "manifest-src 'self'",
  ]) {
    assert.ok(csp.split(';').map((part) => part.trim()).includes(directive), directive);
  }
  assert.equal(csp.includes('unsafe-inline'), false);
  assert.equal(csp.includes('unsafe-eval'), false);
  assert.equal(csp.includes("worker-src 'none'"), false);
  assert.equal(csp.includes("manifest-src 'none'"), false);

  const resources = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map((match) => match[1]);
  assert.ok(resources.length >= 3);
  for (const resource of resources) {
    assert.match(resource, /^\.\//, `relative resource: ${resource}`);
  }

  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  assert.equal(scripts.length, 1);
  assert.match(scripts[0][1], /\bsrc="\.\/js\/app\.js"/);
  assert.equal(scripts[0][2].trim(), '');
  assert.equal(/<style\b/i.test(html), false);
  assert.equal(/\sstyle="/i.test(html), false);
  assert.equal(html.includes('Limone3-Cavallo7-Pianeta2-Tavolo9-Bosco4'), false);
});

test('all translation hooks resolve in every language and the loader covers all five languages', async () => {
  const html = await readFile(path.join(ROOT, 'index.html'), 'utf8');
  const keys = [...html.matchAll(/data-i18n="([^"]+)"/g)].map((match) => match[1]);
  const uniqueKeys = [...new Set(keys)];
  assert.ok(uniqueKeys.length >= 6);
  for (const language of LANGUAGES) {
    for (const key of uniqueKeys) {
      assert.equal(typeof text(language.code, key), 'string');
      assert.ok(text(language.code, key).length > 0);
    }
  }

  assert.deepEqual(DICTIONARY_CODES, LANGUAGES.map(({ code }) => code));
});

test('the page starts hidden with no generated or example password, and no-JS text is present', async () => {
  const html = await readFile(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /<div id="app"[^>]*\bhidden\b/);
  assert.match(html, /<div id="boot"[^>]*\bhidden\b/);
  assert.equal(/<p[^>]*id="password"[^>]*>[^<]+<\/p>/.test(html), false);

  const noscript = html.match(/<noscript>([\s\S]*?)<\/noscript>/)?.[1];
  assert.ok(noscript);
  for (const language of ['it', 'en', 'fr', 'de', 'es']) {
    assert.match(noscript, new RegExp(`<p lang="${language}">`));
  }
});

test('the committed dictionary files have only the expected ASCII lowercase entries', async () => {
  for (const code of DICTIONARY_CODES) {
    const moduleText = await readFile(path.join(ROOT, 'dictionaries', `${code}.js`), 'utf8');
    const rows = [...moduleText.matchAll(/^  "([a-z]+)",?$/gm)].map((match) => match[1]);
    assert.ok(rows.length >= 2000 && rows.length <= 4000, code);
    assert.equal(new Set(rows).size, rows.length, code);
    assert.ok(rows.every((row) => row.length >= 5), code);
    assert.equal(moduleText.includes('\\u'), false, code);
    assert.match(moduleText, /CC BY-SA 4\.0/);
  }
});
