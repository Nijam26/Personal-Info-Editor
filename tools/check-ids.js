/* Cross-check every static element id requested by the app against index.html.
   Run: node tools/check-ids.js */
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const htmlIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));

const jsFiles = fs.readdirSync(path.join(root, 'assets', 'js')).filter((f) => f.endsWith('.js'));
const requested = new Map();
for (const file of jsFiles) {
  const src = fs.readFileSync(path.join(root, 'assets', 'js', file), 'utf8');
  for (const m of src.matchAll(/(?:getElementById|el)\(\s*'([^']+)'\s*\)/g)) {
    if (!requested.has(m[1])) requested.set(m[1], new Set());
    requested.get(m[1]).add(file);
  }
}

// Ids created later by the renderer or by the crop controls.
const dynamic = new Set(['crop-preview', 'crop-zoom', 'crop-width', 'crop-bg', 'crop-threshold']);
const missing = [...requested.keys()].filter((id) => {
  if (htmlIds.has(id) || dynamic.has(id)) return false;
  return !['section-', 'f-', 'h-'].some((prefix) => id.startsWith(prefix));
});

console.log('ids in HTML:', htmlIds.size, '| ids requested by JS:', requested.size);
const duplicates = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1])
  .filter((id, i, all) => all.indexOf(id) !== i);
if (duplicates.length) console.log('DUPLICATE ids:', duplicates);

if (missing.length) {
  console.log('MISSING ids requested by JS:');
  missing.forEach((id) => console.log('  ', id, '->', [...requested.get(id)].join(', ')));
} else {
  console.log('Every static id requested by JS exists.');
}
process.exit(duplicates.length || missing.length ? 1 : 0);
