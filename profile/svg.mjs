import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import * as simpleIcons from 'simple-icons';
import subsetFont from 'subset-font';

export const escape = value => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);

export const square = (x, y, size, fill, extra = '') =>
  `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${Math.min(3, size / 5)}" fill="${fill}"${extra ? ` ${extra}` : ''}/>`;
export const rule = (x, y, end, color) =>
  `<path d="M${x} ${y}H${end}" stroke="${color}" stroke-width="1"/>`;

const icons = new Map(Object.values(simpleIcons).filter(item => item?.slug)
  .map(item => [item.slug, item.path]));
const outlineIcons = {
  email: 'M2 5h20v14H2z M2 6l10 8L22 6',
  linkedin: 'M3 9h3v11H3z M9 9h3v11H9z M12 13c0-6 8-6 8 0v7h-3v-6c0-3-5-3-5 0 M3 4h3v2H3z',
  playwright: 'M2 5l8 1 4-2v7c0 3-2 6-5 7-4-1-7-4-7-8z M15 8l7 2v5c0 3-2 5-5 6-2-1-3-2-4-3 M5 10h1m4 0h1m-6 3q2 2 5 0m6 0h1m2 0h1m-4 4q2-2 4 0',
  default: 'M9 6l-6 6 6 6m6-12l6 6-6 6'
};

export function icon(slug, x, y, size, color) {
  const path = icons.get(slug);
  const body = path
    ? `<path d="${path}" fill="${color}"/>`
    : `<path d="${outlineIcons[slug] ?? outlineIcons.default}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`;
  return `<g transform="translate(${x} ${y}) scale(${size / 24})">${body}</g>`;
}

export function wrap(value, limit) {
  const lines = [];
  let line = '';
  for (const word of value.split(/\s+/)) {
    if (line && line.length + word.length + 1 > limit) {
      lines.push(line);
      line = '';
    }
    line += line ? ` ${word}` : word;
  }
  if (line) lines.push(line);
  return lines;
}

const fontStyles = await readFile(new URL(import.meta.resolve('@fontsource/jetbrains-mono/500.css')), 'utf8');
const fontDirectory = new URL('.', import.meta.resolve('@fontsource/jetbrains-mono/500.css'));
const fontFiles = await Promise.all([...fontStyles.matchAll(/src: url\(([^)]+\.woff2)\)[^;]+;\s*unicode-range: ([^;]+);/g)]
  .map(async ([, file, ranges]) => ({
    bytes: await readFile(new URL(file, fontDirectory)),
    ranges: ranges.split(',').map(range => {
      const [start, end = start] = range.trim().slice(2).split('-');
      return [parseInt(start, 16), parseInt(end, 16)];
    })
  })));
const fontCache = new Map();

async function embeddedFonts(characters) {
  const key = [...characters].sort().join('');
  if (!fontCache.has(key)) {
    const assigned = new Set();
    const faces = [];
    for (const { bytes, ranges } of [...fontFiles].reverse()) {
      const subset = [...key].filter(character => {
        const code = character.codePointAt(0);
        return !assigned.has(character) && ranges.some(([start, end]) => code >= start && code <= end);
      });
      if (!subset.length) continue;
      subset.forEach(character => assigned.add(character));
      const data = await subsetFont(bytes, subset.join(''), { targetFormat: 'woff2' });
      const range = subset.map(character => `U+${character.codePointAt(0).toString(16)}`).join(',');
      faces.push(`@font-face{font-family:JetBrains;src:url(data:font/woff2;base64,${data.toString('base64')}) format('woff2');unicode-range:${range}}`);
    }
    fontCache.set(key, faces.join('\n'));
  }
  return fontCache.get(key);
}

const animation = `
text{font-family:JetBrains,monospace;font-weight:400}
.pop,.drop,.flip,.trace,.fade,.pattern,.glint{animation-duration:12s;animation-iteration-count:infinite;animation-timing-function:ease-out;animation-delay:var(--offset,0s);transform-box:fill-box;transform-origin:center}
.pop{animation-name:pop}.drop{animation-name:drop}.flip{animation-name:flip}
.trace{animation-name:trace;transform-origin:center top}.fade{animation-name:fade}
.pattern{animation-name:pattern;opacity:.34}
.glint{animation-name:glint;opacity:0}
@keyframes pop{0%,17%,100%{opacity:0;transform:scale(.38)}25%,91%{opacity:1;transform:scale(1)}97%{opacity:0;transform:scale(.38)}}
@keyframes drop{0%,17%,100%{opacity:0;transform:translateY(-28px)}25%,91%{opacity:1;transform:translateY(0)}97%{opacity:0;transform:translateY(-8px)}}
@keyframes flip{0%,17%,100%{opacity:0;transform:scaleX(.04)}26%,91%{opacity:1;transform:scaleX(1)}97%{opacity:0;transform:scaleX(.04)}}
@keyframes trace{0%,17%,100%{transform:scaleY(0)}26%,91%{transform:scaleY(1)}97%{transform:scaleY(0)}}
@keyframes fade{0%,17%,100%{opacity:0}25%,91%{opacity:1}97%{opacity:0}}
@keyframes pattern{0%,21%{opacity:.80}34%,91%{opacity:.34}100%{opacity:.80}}
@keyframes glint{0%,26%{opacity:0;transform:translateX(-150px)}30%{opacity:.55}46%{opacity:.55;transform:translateX(850px)}50%,100%{opacity:0;transform:translateX(850px)}}
@media (prefers-reduced-motion:reduce){.pop,.drop,.flip,.trace,.fade,.pattern,.glint{animation:none}}
`;

export function motion(type, phase = 0.5) {
  return `class="${type}" style="--offset:-${(2.04 - 1.94 * phase).toFixed(2)}s"`;
}

export function drawing(theme) {
  const characters = new Set();
  function text(value, x, y, { size = 20, color = theme.text, anchor = 'start', spacing = 0 } = {}) {
    [...String(value)].forEach(character => characters.add(character));
    return `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" text-anchor="${anchor}"${spacing ? ` letter-spacing="${spacing}"` : ''}>${escape(value)}</text>`;
  }
  function heading(value, y = 55) {
    return square(36, y - 16, 11, theme.squares[3]) + text(value, 60, y, { size: 29 });
  }
  async function svg(width, height, alt, content, defs = '') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title">
<title id="title">${escape(alt)}</title>
<defs><style><![CDATA[
${await embeddedFonts(characters)}
${animation}
]]></style>${defs}</defs>
<rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="16" fill="${theme.card}" stroke="${theme.border}" stroke-width="2"/>
${content}
</svg>
`;
  }
  return { text, heading, svg };
}

function isInside(x, y, points) {
  let inside = false;
  for (let index = 0, last = points.length - 1; index < points.length; last = index++) {
    const [x1, y1] = points[index];
    const [x2, y2] = points[last];
    if ((y1 > y) !== (y2 > y) && x < (x2 - x1) * (y - y1) / (y2 - y1) + x1) inside = !inside;
  }
  return inside;
}

export async function readPortrait({ source, crop, outline }) {
  let input;
  if (/^https?:\/\//i.test(source)) {
    const response = await fetch(source, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error(`Could not load portrait (HTTP ${response.status}).`);
    input = Buffer.from(await response.arrayBuffer());
  } else {
    input = await readFile(new URL(source, import.meta.url));
  }
  const oriented = await sharp(input).autoOrient().toBuffer();
  const { width, height } = await sharp(oriented).metadata();
  const size = Math.round(Math.min(width, height) * crop.size);
  const left = Math.round(width * crop.x);
  const top = Math.round(height * crop.y);
  const pixels = await sharp(oriented).extract({ left, top, width: size, height: size })
    .resize(40, 40).removeAlpha().toColourspace('srgb').raw().toBuffer();
  return Array.from({ length: 1600 }, (_, index) => {
    const column = index % 40;
    const row = Math.floor(index / 40);
    if (outline?.length && !isInside((column + 0.5) / 40, (row + 0.5) / 40, outline)) return -1;
    const [red, green, blue] = pixels.subarray(index * 3, index * 3 + 3);
    const value = (0.50 * red + 0.40 * green + 0.10 * blue) / 255;
    return Math.min(6, Math.floor(Math.pow(value, 0.72) * 8.6));
  });
}
