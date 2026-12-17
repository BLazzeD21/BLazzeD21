import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const host = '127.0.0.1';
const port = Number(process.env.PROFILE_PREVIEW_PORT || 4173);
const readme = new URL('../README.md', import.meta.url);

function page(markup, theme) {
  const choices = { light: 'Light', dark: 'Dark', auto: 'System' };
  function show(mode) {
    const body = mode === 'auto' ? markup : markup
      .replace(/<source [^>]+>/g, '')
      .replace(/src="(profile\/cards\/[^"]+)-light\.svg"/g, `src="$1-${mode}.svg"`);
    return `<section class="${mode}" id="${mode}"><h2>${choices[mode]}</h2>${body}</section>`;
  }
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>GitHub profile preview</title>
<link rel="icon" href="data:,">
<style>
  *{box-sizing:border-box}
  body{margin:0;background:#eaeef2;color:#1f2328;font:15px/1.5 system-ui,sans-serif}
  header{padding:14px 20px;text-align:center;background:#fff;border-bottom:1px solid #d1d9e0}
  header a{margin-inline:9px;color:#0969da}
  main{display:flex;flex-wrap:wrap;justify-content:center;align-items:flex-start;gap:12px;padding:12px}
  section{flex:0 1 896px;min-width:0;padding:16px;border:1px solid #d1d9e0;border-radius:8px;background:#fff}
  section.dark{background:#0d1117;color:#e6edf3;border-color:#30363d}
  h2{margin:0 0 12px;font-size:15px}
  p{margin:0 0 12px;text-align:center}
  p:last-child{margin-bottom:0}
  img{max-width:100%;height:auto;vertical-align:middle}
  @media(prefers-color-scheme:dark){section.auto{background:#0d1117;color:#e6edf3;border-color:#30363d}}
</style>
<header><strong>GitHub profile preview</strong> <a href="/">Both themes</a><a href="/?theme=light">Light</a><a href="/?theme=dark">Dark</a><a href="/?theme=auto">System</a></header>
<main>${Object.hasOwn(choices, theme) ? show(theme) : show('light') + show('dark')}</main>
</html>`;
}

createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${host}:${port}`);
    const file = url.pathname.match(/^\/profile\/cards\/([a-z0-9-]+\.svg)$/)?.[1];
    if (file) {
      const svg = await readFile(new URL(`./cards/${file}`, import.meta.url));
      response.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' }).end(svg);
      return;
    }
    if (url.pathname !== '/') {
      response.writeHead(404).end();
      return;
    }
    const markdown = await readFile(readme, 'utf8');
    const markup = markdown.replace(/^<!--[^]*?-->\s*/, '');
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(page(markup, url.searchParams.get('theme')));
  } catch (error) {
    response.writeHead(error.code === 'ENOENT' ? 404 : 500).end(error.code === 'ENOENT' ? 'Run npm run render first.' : 'Preview failed.');
  }
}).listen(port, host, () => console.log(`Preview: http://${host}:${port}/`));
