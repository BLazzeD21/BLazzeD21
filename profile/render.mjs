import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import { activity, languageShares, timeline } from './activity.mjs';
import { drawing, escape, icon, motion, readPortrait, rule, square, wrap } from './svg.mjs';

const config = JSON.parse(await readFile(new URL('./config.json', import.meta.url), 'utf8'));
const { copy } = config;
const data = await activity(config.username);
const [commits, ...otherMetrics] = copy.metrics.map((label, index) => ({ label, value: data.stats.values[index] }));
const statsMetrics = [...otherMetrics, commits];
const portrait = await readPortrait(config.portrait);
const glyphs = Object.fromEntries([
  'A E H H V H H H', 'B U H H U H H U', 'C F G G G G G F', 'D U H H H H H U',
  'E V G G U G G V', 'F V G G U G G G', 'G F G G N H H F', 'H H H H V H H H',
  'I E 4 4 4 4 4 E', 'J 7 2 2 2 I I C', 'K H I K O K I H', 'L G G G G G G V',
  'M H R L L H H H', 'N H P P L J J H', 'O E H H H H H E', 'P U H H U G G G',
  'Q E H H H L I D', 'R U H H U K I H', 'S F G G E 1 1 U', 'T V 4 4 4 4 4 4',
  'U H H H H H H E', 'V H H H H H A 4', 'W H H H L L R H', 'X H H A 4 A H H',
  'Y H H A 4 4 4 4', 'Z V 1 2 4 8 G V', '? E H 2 4 4 0 4'
].map(encoded => {
  const [letter, ...rows] = encoded.split(' ');
  return [letter, rows.map(row => parseInt(row, 32))];
}));

const fmt = value => Number.isInteger(value) ? value.toLocaleString('en-US') : '—';
const validColor = (value, fallback) => /^#[0-9a-f]{6}$/i.test(value ?? '') ? value : fallback;
const sampleTitle = (title, sample) => sample ? `${title} (${copy.sample})` : title;
const range = ({ start, end }) => start ? (start === end ? start : `${start} → ${end}`) : '—';
const group = (content, type, phase) => `<g ${motion(type, phase)}>${content}</g>`;
const pixelName = config.pixelName.toUpperCase();
if (!/^[A-Z]{1,8}$/.test(pixelName)) throw new Error('pixelName must be 1–8 letters A–Z.');

const rows = [
  [{ id: 'header', width: 100, alt: `${config.name}. ${config.role}. ${config.location}.` }],
  [{ id: 'about', width: 100, alt: config.about.map(item => `${item.date} ${item.message}`).join('. ') }],
  [{ id: 'stack', width: 100, alt: `${copy.stack}: ${config.stack.map(([name]) => name).join(', ')}` }],
  [
    { id: 'stats', width: 49, alt: sampleTitle(`${copy.stats}: ${statsMetrics.map(({ label, value }) => `${label} ${fmt(value)}`).join(', ')}`, data.stats.sample) },
    { id: 'languages', width: 49, alt: sampleTitle(`${copy.languages}: ${languageShares(data.languages.values, copy.other).map(({ name, share }) => `${name} ${share}%`).join(', ') || copy.noLanguages}`, data.languages.sample) }
  ],
  [{ id: 'streak', width: 100, alt: sampleTitle(`${copy.streak}. ${fmt(data.calendar.total)} contributions, current streak ${timeline(data.calendar.days).current.length} days, longest streak ${timeline(data.calendar.days).longest.length} days.`, data.calendar.sample) }],
  [{ id: 'projects', width: 100, alt: copy.projects }],
  ...Array.from({ length: Math.ceil(config.projects.length / 2) }, (_, row) =>
    config.projects.slice(row * 2, row * 2 + 2).map((project, index) => ({
      id: `project-${row * 2 + index + 1}`, width: 49, url: project.url,
      alt: `${project.name}. ${project.description} ${project.language}.`
    }))),
  [ ...config.links.map(([label, url], index) => ({ id: `link-${index + 1}`, width: 23, url, alt: label })) ],
  [{ id: 'footer', width: 100, alt: `${copy.push}. ${copy.done}.` }]
];

function renderTheme(themeName, theme) {
  const { card, border, secondary, squares: s } = theme;
  const accent = s[4];
  const sketches = new Map();
  function draw(id, width, height, paint) {
    const alt = rows.flat().find(item => item.id === id).alt;
    const canvas = drawing(theme);
    const sample = (show, end, y = 52) => {
      if (!show) return '';
      const size = copy.sample.length * 9 + 21;
      return `<rect x="${end - size}" y="${y - 19}" width="${size}" height="28" rx="5" fill="${s[0]}"/>`
        + canvas.text(copy.sample, end - 10, y, { size: 15, anchor: 'end', color: secondary });
    };
    const { content, defs } = paint({ ...canvas, sample });
    sketches.set(`${id}-${themeName}.svg`, () => canvas.svg(width, height, alt, content, defs));
  }

  draw('header', 1280, 420, ({ text }) => {
    const face = portrait.map((value, index) => {
      const column = index % 40;
      const row = Math.floor(index / 40);
      const tone = themeName === 'light' ? value : 6 - value;
      const fill = value < 0 ? s[0] : theme.portrait[6 - tone];
      return square(46 + column * 8, 50 + row * 8, 6.7, fill, value < 0 ? '' : motion('pop', (column + row) / 85));
    }).join('');
    const step = 16;
    const panelX = 426;
    const panelY = 119;
    const cells = [];
    const pixels = [];
    const clips = [];
    for (let x = 0; x < 50; x++) {
      const letter = glyphs[pixelName[Math.floor(x / 6)]];
      for (let y = 0; y < 9; y++) {
        const px = panelX + step * x;
        const py = panelY + step * y;
        const chance = (Math.imul(x + 33, 2246822519) ^ Math.imul(y + 17, 3266489917)) >>> 0;
        const shade = chance % 13;
        cells.push(square(px, py, 12, shade < 8 ? s[0] : s[Math.min(3, shade - 7)]));
        if (x % 6 < 5 && (letter?.[y - 1] & (16 >> (x % 6)))) {
          pixels.push(square(px, py, 12, accent, motion('pop', x / 50)));
          clips.push(square(px, py, 12, 'white'));
        }
      }
    }
    return {
      defs: `<clipPath id="pixel-letters">${clips.join('')}</clipPath><linearGradient id="glow"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`,
      content: [
        `<rect x="34" y="38" width="342" height="342" rx="9" fill="none" stroke="${border}"/>`,
        face,
        `<path d="M398 38v342" stroke="${border}"/>`,
        square(426, 69, 13, s[3]),
        text(`@${config.username}`, 453, 83, { size: 27 }),
        `<g class="pattern">${cells.join('')}</g>`,
        pixels.join(''),
        '<g clip-path="url(#pixel-letters)"><rect class="glint" x="326" y="119" width="180" height="142" fill="url(#glow)"/></g>',
        rule(426, 276, 1218, border),
        group(wrap(config.role, 60).map((line, index) => text(line, 426, 310 + index * 30, { size: 24 })).join('')
          + square(427, 363, 10, s[3]) + text(config.location, 449, 374, { size: 20, color: secondary }), 'fade', 0.9)
      ].join('')
    };
  });

  const about = config.about.map(item => ({ ...item, lines: wrap(item.message, 71) }));
  const aboutHeight = 114 + about.reduce((sum, item) => sum + 50 + (item.lines.length - 1) * 29, 0);
  draw('about', 1280, aboutHeight, ({ heading, text }) => {
    let y = 120;
    const entries = about.map(({ date, message, lines }, index) => {
      const phase = (index + 1) / (about.length + 1);
      const hash = createHash('sha256').update(message).digest('hex').slice(0, 7);
      const height = 50 + (lines.length - 1) * 29;
      const branch = index < about.length - 1
        ? `<path d="M48 ${y - 5}v${height}" stroke="${s[2]}" stroke-width="2" ${motion('trace', phase)}/>` : '';
      const entry = branch + group(square(41, y - 13, 14, index === 0 ? accent : s[2])
        + text(hash, 76, y, { size: 21, color: accent })
        + lines.map((line, lineIndex) => text(line, 187, y + lineIndex * 29, { size: 22 })).join('')
        + (index === 0 ? text(copy.head, 1111, y - 22, { size: 17, color: accent, anchor: 'end' }) : '')
        + text(date, 1241, y, { size: 19, color: secondary, anchor: 'end' }), 'fade', phase);
      y += height;
      return entry;
    });
    return { content: heading(copy.about) + rule(36, 76, 1244, border) + entries.join('') };
  });

  draw('stack', 1280, 107 + 151 * Math.ceil(config.stack.length / 8), ({ heading, text }) => ({
    content: heading(copy.stack) + config.stack.map(([label, slug], index) => {
      const x = 36 + (index % 8) * 152;
      const y = 83 + Math.floor(index / 8) * 151;
      return `<rect x="${x}" y="${y}" width="144" height="144" rx="8" fill="${s[0]}" opacity=".35"/>`
        + group(`<rect x="${x}" y="${y}" width="144" height="144" rx="8" fill="${card}" stroke="${border}"/>`
          + square(x + 10, y + 10, 7, s[2])
          + icon(slug, x + 47, y + 33, 50, accent)
          + wrap(label, 12).map((line, i) => text(line, x + 72, y + 109 + i * 19, { size: 17, anchor: 'middle' })).join(''),
        'flip', index / Math.max(1, config.stack.length - 1));
    }).join('')
  }));

  draw('stats', 630, 400, ({ sample, heading, text }) => {
    const peak = Math.log1p(Math.max(1, ...statsMetrics.map(({ value }) => value).filter(Number.isInteger)));
    const baseline = 319;
    const columns = statsMetrics.map(({ label, value }, index) => {
      const x = 83 + index * 116;
      const count = value > 0 ? Math.max(1, Math.round(Math.log1p(value) * 6 / peak)) : 0;
      const blocks = Array.from({ length: count }, (_, block) =>
        square(x - 12, baseline - (block + 1) * 29, 24, s[Math.min(4, 2 + Math.floor(block / 2))],
          motion('drop', (index + block * 0.8) / 9))).join('');
      return blocks + group(text(fmt(value), x, baseline - count * 29 - 12, { size: 27, anchor: 'middle' }), 'fade', 0.97)
        + text(label, x, 350, { size: 19, color: secondary, anchor: 'middle' });
    });
    return { content: heading(copy.stats) + sample(data.stats.sample, 594)
      + text(copy.statsScope, 37, 85, { size: 17, color: secondary })
      + text(copy.repoScope, 37, 109, { size: 17, color: secondary })
      + rule(36, baseline + 1, 594, border) + columns.join('') };
  });

  draw('languages', 630, 400, ({ sample, heading, text }) => {
    const shares = languageShares(data.languages.values, copy.other);
    const shades = shares.map(value => validColor(value.color, secondary));
    const fills = shares.flatMap(({ share }, index) => Array(share).fill(shades[index]));
    const cells = Array.from({ length: 100 }, (_, index) => {
      const x = 37 + (index % 10) * 25;
      const y = 123 + Math.floor(index / 10) * 25;
      return square(x, y, 20, s[0])
        + (fills[index] ? square(x, y, 20, fills[index], motion('pop', index / 99)) : '');
    }).join('');
    const legend = shares.map(({ name, share }, index) => {
      const y = 148 + index * 41;
      const label = name.length > 23 ? name.slice(0, 22) + '…' : name;
      return square(317, y - 15, 14, shades[index])
        + text(label, 342, y, { size: 17 })
        + text(`${share}%`, 594, y, { size: 20, anchor: 'end' })
        + rule(317, y + 12, 594, border);
    }).join('');
    return { content: heading(copy.languages) + sample(data.languages.sample, 594)
      + text(copy.languageScope, 37, 85, { size: 17, color: secondary }) + cells
      + group(legend || text(copy.noLanguages, 317, 148, { color: secondary }), 'fade', 0.9) };
  });

  draw('streak', 1280, 310, ({ sample, heading, text }) => {
    const calendar = timeline(data.calendar.days);
    const levels = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];
    const dayX = 47;
    const blocks = [];
    const labels = [];
    let lastMonth;
    for (const { date, row, column, count, level } of calendar.positions) {
      const x = dayX + column * 15.5;
      const y = 130 + row * 16;
      const month = date.slice(0, 7);
      if (month !== lastMonth && (lastMonth || Number(date.slice(8)) <= 12) && x < 835) {
        labels.push(text(new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' }).format(new Date(date)),
          x, 115, { size: 14, color: secondary }));
      }
      lastMonth = month;
      const shade = levels.includes(level) ? levels.indexOf(level) : Math.min(4, Math.ceil(count / 3));
      const highlight = date >= calendar.longest.start && date <= calendar.longest.end;
      blocks.push(square(x, y, 12, s[0]));
      if (shade) blocks.push(square(x, y, 12, highlight ? s[2] : s[shade], motion('pop', column / 80)));
      if (highlight) {
        const day = (Date.parse(date) - Date.parse(calendar.longest.start)) / 86_400_000;
        const phase = 0.69 + 0.31 * day / Math.max(calendar.longest.length - 1, 1);
        blocks.push(square(x, y, 12, accent, motion('pop', phase)));
      }
    }
    const metrics = [
      [copy.contributions, fmt(data.calendar.total), range(calendar)],
      [copy.current, `${calendar.current.length} ${copy.days}`, range(calendar.current)],
      [copy.longest, `${calendar.longest.length} ${copy.days}`, range(calendar.longest)]
    ];
    const summary = metrics.map(([label, value, dates], index) => {
      const y = 111 + index * 65;
      return text(label, 921, y, { size: 18 })
        + text(value, 1242, y, { size: 24, anchor: 'end', color: accent })
        + text(dates, 921, y + 23, { size: 15, color: secondary })
        + (index < metrics.length - 1 ? rule(921, y + 34, 1242, border) : '');
    }).join('');
    return { content: heading(copy.streak) + sample(data.calendar.sample, 1243) + labels.join('') + blocks.join('')
      + `<path d="M893 76v195" stroke="${border}"/>`
      + group(summary, 'fade', 0.85)
      + text(copy.streakScope, 47, 272, { size: 17, color: secondary })
      + s.map((color, index) => square(775 + index * 19, 257, 13, color)).join('') };
  });

  draw('projects', 1280, 90, ({ heading }) => ({
    content: group(heading(copy.projects), 'fade', 0.45)
      + Array.from({ length: 14 }, (_, index) => square(975 + index * 19, 38, 12,
        s[1 + index % 4], motion('pop', index / 13))).join('')
  }));

  config.projects.forEach(({ name, description, language, tags }, index) => {
    const descriptionLines = wrap(description, 44);
    const headingSize = Math.min(34, 500 / (name.length * 0.61));
    draw(`project-${index + 1}`, 630, 237 + Math.max(0, descriptionLines.length - 2) * 27, ({ text }) => {
      const tagY = 176 + Math.max(0, descriptionLines.length - 2) * 27;
      let tagX = 35;
      return { content: [
        square(35, 29, 13, s[3]) + text(language, 58, 42, { size: 18, color: secondary })
          + `<path d="M572 44l22-22m-19 0h19v19" fill="none" stroke="${accent}" stroke-width="2.5"/>`,
        group(text(name, 35, 84, { size: headingSize }) + descriptionLines.map((line, lineIndex) =>
          text(line, 35, 120 + lineIndex * 27, { size: 21, color: secondary })).join(''), 'fade', 0.65),
        rule(35, tagY - 5, 595, border),
        tags.map((tag, tagIndex) => {
          const x = tagX;
          const width = Math.ceil(tag.length * 10.25) + 32;
          tagX += width + 10;
          return group(`<rect x="${x}" y="${tagY + 9}" width="${width}" height="33" rx="5" fill="${s[0]}"/>`
            + text(tag, x + 16, tagY + 31, { size: 17 }), 'pop', 0.65 + tagIndex * 0.14);
        }).join('')
      ].join('') };
    });
  });

  config.links.forEach(([label, , slug], index) => {
    draw(`link-${index + 1}`, 296, 94, ({ text }) => ({
      content: group(square(19, 21, 52, s[0]) + icon(slug, 30, 32, 30, accent), 'flip', 0.25 + index * 0.14)
        + group(text(label, 84, 55, { size: 25 }), 'fade', 0.65 + index * 0.1)
        + `<path d="M252 40h15v15m0-15-15 15" fill="none" stroke="${secondary}" stroke-width="2"/>`
    }));
  });

  draw('footer', 1280, 100, ({ text }) => ({
    content: square(36, 43, 13, s[3]) + text(copy.push, 63, 56, { size: 22 })
      + Array.from({ length: 28 }, (_, index) => square(393 + index * 19, 43, 13, s[0])
        + square(393 + index * 19, 43, 13, s[2 + Math.min(2, Math.floor(index / 10))], motion('pop', index / 29))).join('')
      + group(text(copy.done, 1242, 56, { size: 22, color: secondary, anchor: 'end' }), 'fade', 1)
  }));
  return sketches;
}

const directories = { cards: new URL('./cards/', import.meta.url), data: new URL('./data/', import.meta.url) };
const designs = new Map(Object.entries(config.themes).flatMap(([name, theme]) => [...renderTheme(name, theme)]));
const images = await Promise.all([...designs].map(async ([name, draw]) => [name, await draw()]));
await Promise.all(Object.values(directories).map(path => mkdir(path, { recursive: true })));
await Promise.all(images.map(([name, svg]) => writeFile(new URL(name, directories.cards), svg)));
for (const name of await readdir(directories.cards)) {
  if (/^(project|link)-\d+-(light|dark)\.svg$/.test(name) && !designs.has(name)) {
    await unlink(new URL(name, directories.cards));
  }
}

function imageTag({ id, width, alt, url }) {
  const picture = [
    '<picture>',
    `<source media="(prefers-color-scheme: dark)" srcset="profile/cards/${id}-dark.svg">`,
    `<source media="(prefers-color-scheme: light)" srcset="profile/cards/${id}-light.svg">`,
    `<img alt="${escape(alt)}" src="profile/cards/${id}-light.svg" width="${width}%">`,
    '</picture>'
  ].join('');
  return url ? `<a href="${escape(url)}">${picture}</a>` : picture;
}
const markup = rows.map(row => `<p align="center">${row.map(imageTag).join(' ')}</p>`).join('\n\n');
const readme = '<!-- Generated by npm run render. Edit profile/config.json to update the profile. -->\n\n' + markup + '\n';
await writeFile(new URL('../README.md', import.meta.url), readme);
console.log(`Rendered ${images.length} SVGs and README.md.`);
