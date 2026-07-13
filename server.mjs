import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DEFAULT_PORT = 4174;
const DEFAULT_HOST = '127.0.0.1';

export function getContentType(filePath) {
  const extension = path.extname(filePath).toLowerCase();
  const types = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
  };
  return types[extension] ?? 'application/octet-stream';
}

export function resolveStaticPath(urlPath, rootDir) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(urlPath);
  } catch {
    return null;
  }

  const requestedPath = decodedPath === '/' ? '/index.html' : decodedPath;
  const normalized = path.normalize(requestedPath.replace(/^[/\\]+/, ''));
  if (normalized.startsWith('..') || path.isAbsolute(normalized)) {
    return null;
  }
  const filePath = path.join(rootDir, normalized);
  const relative = path.relative(rootDir, filePath);

  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    return null;
  }

  return filePath;
}

export function createStaticServer({ rootDir, host = DEFAULT_HOST } = {}) {
  const root = rootDir ?? path.dirname(fileURLToPath(import.meta.url));
  return http.createServer(async (request, response) => {
    const requestUrl = new URL(request.url ?? '/', `http://${host}`);
    const filePath = resolveStaticPath(requestUrl.pathname, root);

    if (!filePath) {
      response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Forbidden');
      return;
    }

    try {
      const file = await fs.readFile(filePath);
      response.writeHead(200, {
        'Cache-Control': 'no-store',
        'Content-Type': getContentType(filePath),
      });
      response.end(file);
    } catch (error) {
      const missing = error?.code === 'ENOENT' || error?.code === 'EISDIR';
      response.writeHead(missing ? 404 : 500, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end(missing ? 'Not found' : 'Server error');
    }
  });
}

function startServer() {
  const port = Number(process.env.PORT || DEFAULT_PORT);
  const host = process.env.HOST || DEFAULT_HOST;
  const rootDir = path.dirname(fileURLToPath(import.meta.url));
  const server = createStaticServer({ rootDir, host });

  server.listen(port, host, () => {
    console.log(`小听写已启动：http://${host}:${port}/`);
    console.log('关闭这个窗口即可停止服务。');
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  startServer();
}
