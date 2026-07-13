import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  getContentType,
  resolveStaticPath,
} from '../server.mjs';

test('resolveStaticPath maps root to index.html', () => {
  const root = '/tmp/study-tool';
  assert.equal(resolveStaticPath('/', root), path.join(root, 'index.html'));
});

test('resolveStaticPath allows project files', () => {
  const root = '/tmp/study-tool';
  assert.equal(resolveStaticPath('/src/app.mjs', root), path.join(root, 'src/app.mjs'));
});

test('resolveStaticPath blocks path traversal', () => {
  const root = '/tmp/study-tool';
  assert.equal(resolveStaticPath('/../secret.txt', root), null);
});

test('getContentType returns browser-friendly module types', () => {
  assert.equal(getContentType('/tmp/app.mjs'), 'text/javascript; charset=utf-8');
  assert.equal(getContentType('/tmp/styles.css'), 'text/css; charset=utf-8');
  assert.equal(getContentType('/tmp/index.html'), 'text/html; charset=utf-8');
});
