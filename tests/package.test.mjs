import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { apply } from '../index.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const manifest = JSON.parse(read('package.json'));

test('the public bundle, loader patch and browser factory use the same identity', () => {
  assert.equal(manifest.name, 'dsh-preview-annotate');
  assert.equal(manifest.license, 'SEE LICENSE IN LICENSE');
  assert.match(read('LICENSE'), /MIT \+ NO CLAUDE License \(MITNC-1\.0\)/);
  assert.equal(manifest.private, undefined);
  assert.equal(typeof apply, 'function');
  const patch = read(manifest.dsh.bundle.patch);
  assert.deepEqual([...patch.matchAll(/(?:id|name): (\S+)$/gm)].map(match => match[1]), [manifest.name, manifest.name]);
  let registration;
  vm.runInNewContext(read(manifest.exports['./client']), {
    window: { __ModuleLoader__: { load(entry) { registration = entry; } } },
  });
  assert.equal(registration.id, manifest.name);
  assert.equal(typeof registration.factory(() => ({})).apply, 'function');
});

test('both plugin locales and the icon are bundled resources', () => {
  for (const locale of ['zh', 'en']) {
    const metadata = JSON.parse(read(manifest.exports['./locale/*.json'].replace('*', locale))).meta;
    assert.ok(metadata.title && metadata.description);
  }
  assert.match(read(manifest.exports['./icon']), /^<svg[\s>]/);
});
