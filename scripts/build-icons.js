// Builds public/icons.svg (an SVG sprite) with every Lucide icon the code uses.
// It scans views/, src/, server.js and public/js for icon names, so just run
// "npm run icons" after using a new icon anywhere.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const dir = path.join(root, 'node_modules', 'lucide-static', 'icons');
const all = new Set(fs.readdirSync(dir).map((f) => f.replace(/\.svg$/, '')));
const files = [];
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
  const p = path.join(d, e.name);
  if (e.isDirectory()) walk(p); else if (/\.(ejs|js)$/.test(e.name)) files.push(p);
});
['views', 'src', 'public/js'].forEach((d) => walk(path.join(root, d)));
files.push(path.join(root, 'server.js'));
const used = new Set();
files.forEach((f) => {
  const text = fs.readFileSync(f, 'utf8');
  for (const m of text.matchAll(/['"#]([a-z][a-z0-9]*(?:-[a-z0-9]+)*)['"]/g)) if (all.has(m[1])) used.add(m[1]);
  for (const m of text.matchAll(/icons\.svg#([a-z0-9-]+)/g)) if (all.has(m[1])) used.add(m[1]);
});
const names = [...used].sort();
const symbols = names.map((n) => {
  const svg = fs.readFileSync(path.join(dir, n + '.svg'), 'utf8');
  const inner = svg.replace(/<!--.*?-->/s, '').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').trim();
  return '<symbol id="' + n + '" viewBox="0 0 24 24">' + inner.replace(/\s*\n\s*/g, '') + '</symbol>';
});
fs.writeFileSync(path.join(root, 'public', 'icons.svg'), '<svg xmlns="http://www.w3.org/2000/svg" style="display:none">' + symbols.join('') + '</svg>\n');
console.log('icons.svg written with ' + names.length + ' icons');
