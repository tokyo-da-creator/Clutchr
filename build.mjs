// node build.mjs → dist/index.html (live site) and dist/preview.html (real-data snapshot for review)
import fs from 'node:fs';
const r = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
// Placeholder mark until the tuxedo icon file is dropped in as src/icon.svg
const icon = fs.existsSync(new URL('./src/icon.svg', import.meta.url)) ? r('./src/icon.svg')
  : '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M2 6.5 10 10.6v2.8L2 17.5zM22 6.5 14 10.6v2.8l8 4.1zM10.3 9.6h3.4a.8.8 0 0 1 .8.8v3.2a.8.8 0 0 1-.8.8h-3.4a.8.8 0 0 1-.8-.8v-3.2a.8.8 0 0 1 .8-.8z"/></svg>';
const iconHref = 'data:image/svg+xml,' + encodeURIComponent(icon.replace('currentColor', '#0c3420').replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '));
const page = snap => r('./src/shell.html')
  .replace('{{STYLE}}', () => r('./src/style.css'))
  .replace('{{ICON}}', () => icon).replace('{{ICON_HREF}}', () => iconHref)
  .replace('{{DATA}}', () => r('./src/data.js'))
  .replace('{{APP}}', () => r('./src/app.js'))
  .replace('{{SNAP}}', () => snap ? `<script>window.SNAP=${snap.replace(/</g, '\\u003c')}</script>` : '');
fs.mkdirSync(new URL('./dist/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('./dist/index.html', import.meta.url), page(''));
if (fs.existsSync(new URL('./snap.json', import.meta.url))) {
  const snap = JSON.parse(r('./snap.json'));
  if (fs.existsSync(new URL('./imgs.json', import.meta.url))) snap.__img = JSON.parse(r('./imgs.json'));
  fs.writeFileSync(new URL('./dist/preview.html', import.meta.url), page(JSON.stringify(snap)));
}
console.log('built');
