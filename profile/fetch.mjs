import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('GITHUB_TOKEN is unset. Skipping GitHub fetch and keeping any existing data.');
  process.exit(0);
}

const { username } = JSON.parse(await readFile(new URL('./config.json', import.meta.url), 'utf8'));
const end = new Date();
const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate() - 364));
const period = { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
const endpoint = 'https://api.github.com/graphql';

async function graphql(query, variables) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'github-profile-cards'
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(30_000)
  });
  if (!response.ok) throw new Error(`GitHub GraphQL request failed (HTTP ${response.status}).`);
  const { data, errors } = await response.json();
  if (errors?.length) throw new Error(errors.map(error => error.message).join('\n'));
  return data;
}

const languagePage = `
  edges { size node { name color } }
  pageInfo { hasNextPage endCursor }
`;

const { user } = await graphql(`
  query Profile($login: String!, $from: DateTime!, $to: DateTime!) {
    user(login: $login) {
      followers { totalCount }
      contributionsCollection(from: $from, to: $to) {
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        contributionCalendar {
          weeks { contributionDays { date contributionCount contributionLevel } }
        }
      }
    }
  }
`, { login: username, from: start.toISOString(), to: end.toISOString() });
if (!user) throw new Error(`GitHub user ${username} was not found.`);

const repositories = [];
const languages = new Map();
let cursor = null;
do {
  const page = await graphql(`
    query Repositories($login: String!, $cursor: String) {
      user(login: $login) {
        repositories(first: 50, after: $cursor, ownerAffiliations: [OWNER], privacy: PUBLIC,
          orderBy: {field: NAME, direction: ASC}) {
          nodes {
            id name stargazerCount isFork
            languages(first: 20, orderBy: {field: SIZE, direction: DESC}) { ${languagePage} }
          }
          pageInfo { hasNextPage endCursor }
        }
      }
    }
  `, { login: username, cursor });
  const connection = page.user.repositories;
  for (const repo of connection.nodes) {
    repositories.push({ name: repo.name, stars: repo.stargazerCount, fork: repo.isFork });
    if (repo.isFork) continue;

    let page = repo.languages;
    while (true) {
      for (const { size, node: { name, color } } of page.edges) {
        const language = languages.get(name) ?? { name, color, size: 0 };
        language.size += size;
        languages.set(name, language);
      }
      if (!page.pageInfo.hasNextPage) break;
      const { node } = await graphql(`
        query Languages($id: ID!, $cursor: String!) {
          node(id: $id) {
            ... on Repository {
              languages(first: 100, after: $cursor, orderBy: {field: SIZE, direction: DESC}) {
                ${languagePage}
              }
            }
          }
        }
      `, { id: repo.id, cursor: page.pageInfo.endCursor });
      page = node.languages;
    }
  }
  cursor = connection.pageInfo.hasNextPage ? connection.pageInfo.endCursor : null;
} while (cursor);

const contributions = user.contributionsCollection;
const days = contributions.contributionCalendar.weeks.flatMap(week => week.contributionDays)
  .filter(day => day.date >= period.start && day.date <= period.end)
  .map(({ date, contributionCount: count, contributionLevel: level }) => ({ date, count, level }));

const data = {
  username,
  period,
  stats: {
    commits: contributions.totalCommitContributions,
    prs: contributions.totalPullRequestContributions,
    issues: contributions.totalIssueContributions,
    stars: repositories.reduce((sum, repo) => sum + repo.stars, 0),
    repos: repositories.length,
    followers: user.followers.totalCount
  },
  days,
  totalContributions: days.reduce((sum, day) => sum + day.count, 0),
  repositories,
  languages: [...languages.values()].sort((a, b) => b.size - a.size || a.name.localeCompare(b.name, 'en'))
};

const directory = new URL('./data/', import.meta.url);
const target = new URL('github.json', directory);
const temporary = new URL(`github-${randomUUID()}.tmp`, directory);
await mkdir(directory, { recursive: true });
try {
  await writeFile(temporary, JSON.stringify(data, null, 2) + '\n');
  await rename(temporary, target);
} finally {
  await rm(temporary, { force: true });
}
console.log(`Saved GitHub data for ${username} to ${fileURLToPath(target)}.`);
