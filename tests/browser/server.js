import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

/**
 * Serve the real project under a repository-like prefix so that every relative
 * URL and module import is tested in the same shape as a GitHub Pages project
 * site. Development test helper only.
 */
export async function startStaticServer(root, prefix = '/yapg/') {
  const prefixes = (Array.isArray(prefix) ? prefix : [prefix]).map((value) => (
    value.endsWith('/') ? value : `${value}/`
  ));
  let activeRoot = path.resolve(root);
  const requests = [];
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://127.0.0.1');
      requests.push({
        method: request.method,
        pathname: url.pathname,
        search: url.search,
      });
      const requestPrefix = prefixes.find((value) => url.pathname.startsWith(value));
      if (requestPrefix === undefined) {
        response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
        response.end('Not found');
        return;
      }

      let relative = decodeURIComponent(url.pathname.slice(requestPrefix.length));
      if (relative === '' || relative.endsWith('/')) {
        relative += 'index.html';
      }

      const file = path.resolve(activeRoot, relative);
      if (
        file !== path.join(activeRoot, 'index.html') &&
        !file.startsWith(`${activeRoot}${path.sep}`)
      ) {
        response.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
        response.end('Forbidden');
        return;
      }

      const data = await readFile(file);
      response.writeHead(200, {
        'content-type': MIME[path.extname(file)] ?? 'application/octet-stream',
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      });
      response.end(data);
    } catch {
      response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Not found');
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address();
  const origin = `http://127.0.0.1:${port}`;
  return {
    server,
    baseURL: `${origin}${prefixes[0]}`,
    urls: Object.fromEntries(prefixes.map((value) => [value, `${origin}${value}`])),
    origin,
    requests,
    setRoot(nextRoot) {
      activeRoot = path.resolve(nextRoot);
    },
    async close() {
      await new Promise((resolve) => server.close(resolve));
    },
  };
}
