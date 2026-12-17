import { readFile } from 'node:fs/promises';

const DAY = 86_400_000;
const iso = timestamp => new Date(timestamp).toISOString().slice(0, 10);
const sampleEnd = Date.parse('2026-12-17');
const sampleStart = sampleEnd - 364 * DAY;
const sampleDays = Array.from({ length: 365 }, (_, index) => {
  const rolled = ((Math.imul(index + 11, 2654435761) >>> 15) ^ (index * 19)) % 29;
  const count = index >= 213 && index < 228 ? rolled % 9 + 1
    : index >= 360 ? rolled % 5 + 1
      : rolled > 15 ? (rolled - 15) : 0;
  return { date: iso(sampleStart + index * DAY), count };
});

export async function activity(username) {
  let fetched;
  try {
    fetched = JSON.parse(await readFile(new URL('./data/github.json', import.meta.url), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (fetched?.username?.toLowerCase() !== username.toLowerCase()) fetched = undefined;

  const keys = ['commits', 'prs', 'issues', 'stars', 'repos'];
  const values = keys.map(key => fetched?.stats?.[key]);
  const hasStats = values.some(Number.isInteger);
  const hasLanguages = Array.isArray(fetched?.languages);
  const hasCalendar = Array.isArray(fetched?.days) && fetched.days.length > 0;
  return {
    stats: { sample: !hasStats, values: hasStats ? values : [326, 38, 21, 64, 34] },
    languages: {
      sample: !hasLanguages,
      values: hasLanguages ? fetched.languages : [
        { name: 'TypeScript', size: 53, color: '#3178C6' },
        { name: 'JavaScript', size: 19, color: '#C38D22' },
        { name: 'CSS', size: 12, color: '#8C59AA' },
        { name: 'HTML', size: 8, color: '#E65B40' },
        { name: 'Python', size: 5, color: '#43899B' },
        { name: 'Shell', size: 3, color: '#77902D' }
      ]
    },
    calendar: {
      sample: !hasCalendar,
      days: hasCalendar ? fetched.days : sampleDays,
      total: hasCalendar && Number.isInteger(fetched.totalContributions)
        ? fetched.totalContributions : (hasCalendar ? fetched.days : sampleDays).reduce((sum, day) => sum + day.count, 0)
    }
  };
}

export function languageShares(values, otherLabel) {
  const sorted = values.filter(item => item.size > 0)
    .sort((a, b) => b.size - a.size || a.name.localeCompare(b.name, 'en'));
  const total = sorted.reduce((sum, item) => sum + item.size, 0);
  if (!total) return [];
  const groups = sorted.slice(0, 5);
  if (sorted.length > 5) {
    groups.push({ name: otherLabel, size: sorted.slice(5).reduce((sum, item) => sum + item.size, 0) });
  }
  const shares = groups.map(group => {
    const raw = group.size * 100 / total;
    return { ...group, share: Math.floor(raw), fraction: raw % 1 };
  });
  const unassigned = 100 - shares.reduce((sum, group) => sum + group.share, 0);
  [...shares].sort((a, b) => b.fraction - a.fraction).slice(0, unassigned)
    .forEach(group => group.share++);
  return shares;
}

export function timeline(days) {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const start = Date.parse(sorted[0].date);
  const end = Date.parse(sorted.at(-1).date);
  const sunday = start - new Date(start).getUTCDay() * DAY;
  const positions = sorted.map(day => {
    const index = (Date.parse(day.date) - sunday) / DAY;
    return { ...day, row: index % 7, column: Math.floor(index / 7) };
  });
  const empty = { length: 0 };
  let run = empty;
  let longest = empty;
  let current = empty;
  for (const day of sorted) {
    if (day.count <= 0) {
      run = empty;
      continue;
    }
    const consecutive = Date.parse(day.date) - Date.parse(run.end ?? '') === DAY;
    run = { start: consecutive ? run.start : day.date, end: day.date, length: consecutive ? run.length + 1 : 1 };
    if (run.length >= longest.length) longest = run;
    if (end - Date.parse(day.date) <= DAY) current = run;
  }
  return { start: iso(start), end: iso(end), positions, longest, current };
}
