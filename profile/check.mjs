import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { DOMParser } from '@xmldom/xmldom';

const cards = new URL('./cards/', import.meta.url);
const files = (await readdir(cards)).filter(name => name.endsWith('.svg')).sort();
const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');
const references = [...new Set([...readme.matchAll(/profile\/cards\/([^"]+\.svg)/g)].map(([, file]) => file))].sort();
assert.ok(files.length > 0, 'No rendered cards found.');
assert.deepEqual(files, references, 'Every card should be referenced in the README.');

for (const name of files) {
  const source = await readFile(new URL(name, cards), 'utf8');
  const doc = new DOMParser({ onError(level, message) { throw new Error(`${name}: ${level}: ${message}`); } })
    .parseFromString(source, 'image/svg+xml');
  const root = doc.documentElement;
  assert.equal(root.namespaceURI, 'http://www.w3.org/2000/svg', name);
  assert.equal(root.localName, 'svg', name);
  assert.ok(root.getAttribute('viewBox'), name);
  assert.ok(doc.getElementsByTagName('title')[0]?.textContent.trim(), name);
  assert.match(source, /@font-face.*data:font\/woff2;base64,/, name);
  assert.match(source, /@keyframes/, name);
  assert.match(source, /prefers-reduced-motion/, name);
  const nodes = [...Array.from(doc.getElementsByTagName('*'))];
  for (const node of nodes) {
    assert.ok(!['script', 'foreignObject', 'image', 'a'].includes(node.localName), name);
    for (const attr of Array.from(node.attributes)) {
      assert.doesNotMatch(attr.name, /^on/i, name);
      if (attr.localName === 'href') assert.match(attr.value, /^#/, name);
    }
  }
}

for (const picture of readme.matchAll(/<picture>(.*?)<\/picture>/g)) {
  assert.match(picture[1], /prefers-color-scheme: dark/);
  assert.match(picture[1], /prefers-color-scheme: light/);
  assert.match(picture[1], /<img alt="[^"]+" [^>]+ width="(100|49|23)%">/);
}
console.log(`Validated ${files.length} standalone SVGs and their README references.`);
