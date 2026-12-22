#!/usr/bin/env node
// Draws every picture on the profile from profile.json, plus live numbers
// from GitHub. Each picture comes in a dark and a light version, and
// README.md picks the one that matches the reader's GitHub theme.
//
//   node scripts/build.mjs           draw everything
//
// No packages needed: Node 20+ only. GitHub Actions runs it every day.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'assets');
const profile = JSON.parse(await readFile(join(ROOT, 'profile.json'), 'utf8'));

// ---------------------------------------------------------------- themes

const THEMES = {
  dark: {
    bg1: '#0d1117', bg2: '#11161f', border: '#30363d', text: '#f0f6fc', muted: '#9198a1',
    faint: '#21262d', chip: '#161b22', chipBorder: '#30363d', chipText: '#c9d1d9',
    green: '#3fb950', amber: '#d29922', blue: '#58a6ff', glow: 0.55, grid: 0.07,
    accents: { 'living-tools': '#ff7b5c', 'models-agents': '#a78bfa', products: '#2dd4bf' },
  },
  light: {
    bg1: '#ffffff', bg2: '#f6f8fa', border: '#d1d9e0', text: '#1f2328', muted: '#59636e',
    faint: '#eaeef2', chip: '#f6f8fa', chipBorder: '#d1d9e0', chipText: '#31373d',
    green: '#1a7f37', amber: '#9a6700', blue: '#0969da', glow: 0.3, grid: 0.09,
    accents: { 'living-tools': '#d9480f', 'models-agents': '#7048e8', products: '#0c8599' },
  },
};

// The terminal stays dark in both themes, as terminals do.
const TERM = {
  bg: '#0b0f14', bar: '#12171f', border: '#2a313c', text: '#e6edf3', muted: '#7d8590',
  prompt: '#ff7b5c', violet: '#a78bfa', amber: '#e3b341', green: '#3fb950',
};

const SANS = "'Segoe UI', -apple-system, BlinkMacSystemFont, 'Helvetica Neue', Helvetica, Arial, sans-serif";
const SERIF = "Georgia, 'Iowan Old Style', 'Times New Roman', serif";
const MONO = "ui-monospace, 'SF Mono', 'Cascadia Code', 'JetBrains Mono', Consolas, 'Liberation Mono', monospace";

// ---------------------------------------------------------------- helpers

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r1 = (n) => Math.round(n * 10) / 10;

/** Roughly how wide a line of text is, in px. Errs on the wide side. */
function textWidth(s, size, mono = false) {
  if (mono) return [...s].length * size * 0.61;
  let w = 0;
  for (const ch of s) {
    if ("il.,:;'|!I ()[]".includes(ch)) w += 0.3;
    else if ('mwMW@%'.includes(ch)) w += 0.86;
    else if (/[A-Z0-9$~]/.test(ch)) w += 0.64;
    else w += 0.53;
  }
  return w * size;
}

/** Splits text into lines no wider than max; the last line ends in … if it runs over. */
function wrap(text, size, max, maxLines) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (textWidth(next, size) <= max || !line) line = next;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (textWidth(`${last} …`, size) > max) last = last.split(' ').slice(0, -1).join(' ');
    kept[maxLines - 1] = `${last} …`;
    return kept;
  }
  return lines;
}

const svg = (w, h, title, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
${body}
</svg>
`;

/** CSS shared by every picture: animations stop for readers who ask for less motion. */
const baseCss = `
  .sans{font-family:${SANS}} .serif{font-family:${SERIF}} .mono{font-family:${MONO}}
  @media (prefers-reduced-motion: reduce){ *{animation:none !important} }`;

function statusTone(status, t) {
  if (/^(In use|Live|Released)/.test(status)) return t.green;
  if (/^Delivered/.test(status)) return t.blue;
  return t.amber;
}

async function save(name, content) {
  await mkdir(dirname(join(OUT, name)), { recursive: true });
  await writeFile(join(OUT, name), content);
}

// ---------------------------------------------------------------- hero

function hero(t) {
  const W = 1280, H = 460;
  const term = profile.terminal;
  const TX = 694, TY = 52, TW = 534, TH = 356;
  const lineX = TX + 24, line0Y = TY + 82, step = 31, size = 15;
  const CYCLE = 17;
  const pct = (s) => r1((s / CYCLE) * 100);

  // Line 0 types itself out; the rest appear one by one; then it all fades and starts over.
  const typeFrom = 0.5, typeTo = 2.2;
  const cmdX = lineX + textWidth('❯ ', size, true);
  const cmdW = textWidth(term.command, size, true) + 4;
  const chars = [...term.command].length;
  const lineAt = (i) => 2.9 + i * 0.95;

  let css = `
  .term{animation:fade ${CYCLE}s linear infinite}
  @keyframes fade{0%,93%{opacity:1} 97%,100%{opacity:0}}
  .cover{animation:type ${CYCLE}s infinite; transform:translateX(${r1(cmdW)}px)}
  @keyframes type{0%,${pct(typeFrom)}%{transform:translateX(0);animation-timing-function:steps(${chars},end)} ${pct(typeTo)}%,99.9%{transform:translateX(${r1(cmdW)}px)} 100%{transform:translateX(0)}}
  .caret{animation:blink 1s steps(1) infinite} @keyframes blink{50%{opacity:0}}
  .blob{animation:drift 22s ease-in-out infinite alternate} .b2{animation-duration:27s;animation-delay:-9s} .b3{animation-duration:31s;animation-delay:-17s}
  @keyframes drift{0%{transform:translate(0,0) scale(1)} 50%{transform:translate(70px,-30px) scale(1.15)} 100%{transform:translate(-50px,40px) scale(.9)}}
  .pulse{animation:pulse 2.2s ease-out infinite; transform-box:fill-box; transform-origin:center}
  @keyframes pulse{0%{transform:scale(1);opacity:.7} 80%,100%{transform:scale(2.8);opacity:0}}`;

  const rows = [];
  const lines = [...term.steps, { prompt: true }];
  lines.forEach((ln, i) => {
    const y = line0Y + (i + 1) * step;
    const at = lineAt(i);
    css += `\n  .l${i}{animation:l${i} ${CYCLE}s infinite} @keyframes l${i}{0%,${pct(at)}%{opacity:0;transform:translateY(5px)} ${pct(at + 0.25)}%,100%{opacity:1;transform:translateY(0)}}`;
    if (ln.prompt) {
      rows.push(`<g class="l${i}"><text x="${lineX}" y="${y}" class="mono" font-size="${size}" fill="${TERM.prompt}">❯</text>
      <rect class="caret" x="${r1(cmdX)}" y="${y - 13}" width="9" height="17" rx="1.5" fill="${TERM.text}"/></g>`);
    } else {
      const tone = TERM[ln.tone] || TERM.violet;
      rows.push(`<text class="l${i} mono" x="${lineX}" y="${y}" font-size="${size}" xml:space="preserve"><tspan fill="${tone}">  ${esc(ln.icon)}</tspan><tspan fill="${TERM.text}"> ${esc(ln.label.padEnd(9))}</tspan><tspan fill="${TERM.muted}">${esc(ln.text)}</tspan></text>`);
    }
  });

  // The loop under the headline: each word lights up in turn.
  const loopY = 404;
  let lx = 64;
  const loopParts = [];
  const L = profile.loop.length;
  profile.loop.forEach((word, i) => {
    const a = (i / L) * 100, b = ((i + 1) / L) * 100;
    css += `\n  .w${i}{animation:w${i} ${L * 1.1}s infinite} @keyframes w${i}{0%,${r1(a)}%{fill:${t.muted}} ${r1(a + 2)}%,${r1(b - 2)}%{fill:${t.text}} ${r1(b)}%,100%{fill:${t.muted}}}`;
    loopParts.push(`<text class="w${i} mono" x="${lx}" y="${loopY}" font-size="16" fill="${t.muted}">${esc(word)}</text>`);
    lx += textWidth(word, 16, true);
    if (i < L - 1) {
      loopParts.push(`<text class="mono" x="${lx + 10}" y="${loopY}" font-size="16" fill="${t.border}">→</text>`);
      lx += 10 + textWidth('→', 16, true) + 10;
    }
  });

  const [h1, h2, h3, h4] = profile.headline;
  const pillW = textWidth(profile.pill, 15) + 58;

  const body = `<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.bg1}"/><stop offset="1" stop-color="${t.bg2}"/></linearGradient>
  <linearGradient id="ink" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff7b5c"/><stop offset=".55" stop-color="#c06bff"/><stop offset="1" stop-color="#4cc9f0"/></linearGradient>
  <filter id="blur" filterUnits="userSpaceOnUse" x="-300" y="-300" width="${W + 600}" height="${H + 600}"><feGaussianBlur stdDeviation="70"/></filter>
  <pattern id="dots" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1.2" fill="${t.text}" opacity="${t.grid}"/></pattern>
  <clipPath id="card"><rect width="${W}" height="${H}" rx="24"/></clipPath>
  <clipPath id="screen"><rect x="${TX + 1}" y="${TY + 43}" width="${TW - 2}" height="${TH - 44}"/></clipPath>
</defs>
<style>${baseCss}${css}
</style>
<g clip-path="url(#card)">
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <g filter="url(#blur)" opacity="${t.glow}">
    <circle class="blob" cx="980" cy="90" r="170" fill="#ff7b5c"/>
    <circle class="blob b2" cx="1160" cy="380" r="160" fill="#7c5cff"/>
    <circle class="blob b3" cx="560" cy="470" r="150" fill="#22d3ee"/>
  </g>
  <rect width="${W}" height="${H}" fill="url(#dots)"/>
</g>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="24" fill="none" stroke="${t.border}"/>

<g transform="translate(64 52)">
  <rect width="${r1(pillW)}" height="34" rx="17" fill="${t.text}" fill-opacity=".05" stroke="${t.border}"/>
  <circle class="pulse" cx="20" cy="17" r="5" fill="${t.green}"/>
  <circle cx="20" cy="17" r="5" fill="${t.green}"/>
  <text x="36" y="22.5" class="sans" font-size="15" fill="${t.text}">${esc(profile.pill)}</text>
</g>
<text x="60" y="170" class="serif" font-size="78" fill="${t.text}" letter-spacing="-1.5">${esc(profile.name)}</text>
<text x="64" y="214" class="sans" font-size="23" font-weight="600" fill="${t.text}">${esc(profile.roles)}</text>
<text x="64" y="244" class="sans" font-size="17" fill="${t.muted}">${esc(profile.where)}</text>
<text x="64" y="316" class="sans" font-size="31" fill="${t.text}">${esc(h1)}<tspan fill="url(#ink)" font-weight="700">${esc(h2)}</tspan>${esc(h3)}</text>
<text x="64" y="356" class="sans" font-size="31" fill="${t.text}">${esc(h4)}</text>
${loopParts.join('\n')}

<g>
  <rect x="${TX}" y="${TY}" width="${TW}" height="${TH}" rx="16" fill="${TERM.bg}" stroke="${TERM.border}"/>
  <path d="M${TX} ${TY + 16}a16 16 0 0 1 16-16h${TW - 32}a16 16 0 0 1 16 16v26h-${TW}z" fill="${TERM.bar}"/>
  <line x1="${TX}" y1="${TY + 42}" x2="${TX + TW}" y2="${TY + 42}" stroke="${TERM.border}"/>
  <circle cx="${TX + 22}" cy="${TY + 21}" r="6" fill="#ff5f57"/><circle cx="${TX + 42}" cy="${TY + 21}" r="6" fill="#febc2e"/><circle cx="${TX + 62}" cy="${TY + 21}" r="6" fill="#28c840"/>
  <text x="${TX + TW / 2}" y="${TY + 26}" text-anchor="middle" class="mono" font-size="13" fill="${TERM.muted}">${esc(term.title)}</text>
  <g class="term" clip-path="url(#screen)">
    <text x="${lineX}" y="${line0Y}" class="mono" font-size="${size}" xml:space="preserve"><tspan fill="${TERM.prompt}">❯ </tspan><tspan fill="${TERM.text}">${esc(term.command)}</tspan></text>
    <rect class="cover" x="${r1(cmdX)}" y="${line0Y - 16}" width="${r1(cmdW + 12)}" height="22" fill="${TERM.bg}"/>
    ${rows.join('\n    ')}
  </g>
</g>`;
  return svg(W, H, `${profile.name}: ${profile.roles}. ${profile.headline.join('')}`, body);
}

// ---------------------------------------------------------------- live data

async function getJson(url) {
  const headers = { 'User-Agent': 'profile-readme-build', Accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

/** The public contribution calendar, read from the same page the profile shows. */
async function contributions(login) {
  const res = await fetch(`https://github.com/users/${login}/contributions`, { headers: { 'User-Agent': 'profile-readme-build' } });
  if (!res.ok) throw new Error(`contributions: ${res.status}`);
  const html = await res.text();
  const cells = new Map(); // id -> { date, week }
  for (const m of html.matchAll(/<td[^>]*?data-date="(\d{4}-\d{2}-\d{2})"[^>]*?id="contribution-day-component-(\d+)-(\d+)"/g)) {
    cells.set(`contribution-day-component-${m[2]}-${m[3]}`, { date: m[1], week: Number(m[3]) });
  }
  const days = [];
  for (const m of html.matchAll(/<tool-tip[^>]*?for="(contribution-day-component-\d+-\d+)"[^>]*>([^<]*)<\/tool-tip>/g)) {
    const cell = cells.get(m[1]);
    if (!cell) continue;
    const n = /^No contributions/.test(m[2]) ? 0 : Number((m[2].match(/^([\d,]+)/) || [0, '0'])[1].replace(/,/g, ''));
    days.push({ ...cell, count: n });
  }
  if (days.length < 300) throw new Error(`contributions: only ${days.length} days found, page layout may have changed`);
  days.sort((a, b) => a.date.localeCompare(b.date));
  const total = days.reduce((s, d) => s + d.count, 0);
  const active = days.filter((d) => d.count > 0).length;

  const weeks = [];
  for (const d of days) (weeks[d.week] ||= []).push(d.count);
  const weekly = weeks.filter(Boolean).map((w) => w.reduce((a, b) => a + b, 0));

  let longest = 0, run = 0;
  for (const d of days) { run = d.count ? run + 1 : 0; longest = Math.max(longest, run); }
  let current = 0;
  let i = days.length - 1;
  if (i >= 0 && days[i].count === 0) i--; // today may not have started yet
  for (; i >= 0 && days[i].count > 0; i--) current++;
  return { total, weekly, longest, current, active };
}

/** Most-used primary languages across public, non-fork repositories. */
async function languages(login) {
  const repos = await getJson(`https://api.github.com/users/${login}/repos?per_page=100&type=owner`);
  const counts = {};
  let stars = 0;
  for (const r of repos) {
    stars += r.stargazers_count;
    if (r.fork || !r.language) continue;
    counts[r.language] = (counts[r.language] || 0) + 1;
  }
  const list = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  return { list, publicRepos: repos.filter((r) => !r.fork).length, stars };
}

/** Same formula as the counter on fzarnob.com. */
function linesOfCode(g, now = Date.now()) {
  const DAY = 86_400_000;
  const here = now + g.utc_offset * 3_600_000;
  const start = Date.parse(`${g.since}T00:00:00Z`);
  let total = g.base;
  const firstYear = new Date(start).getUTCFullYear();
  for (let day = start; day < here; day += DAY) {
    const date = new Date(day);
    if (!g.workdays.includes(date.getUTCDay())) continue;
    total += (g.per_workday + g.yearly_step * (date.getUTCFullYear() - firstYear)) * Math.min(1, (here - day) / DAY);
  }
  return Math.floor(total);
}

// ---------------------------------------------------------------- live stats

const LANG_COLORS = {
  Java: '#b07219', Python: '#3572A5', JavaScript: '#f1e05a', TypeScript: '#3178c6', PHP: '#4F5D95',
  CSS: '#663399', HTML: '#e34c26', Rust: '#dea584', Dart: '#00B4AB', Shell: '#89e051', Kotlin: '#A97BFF',
};

function pulse(t, data) {
  const W = 1280, H = 330;
  const { loc, contrib, langs, years, drawn } = data;
  const tiles = [
    { value: `${(loc / 1e6).toFixed(2)}M`, label: profile.lines_of_code.label, note: 'written, generated and reviewed' },
    { value: contrib.total.toLocaleString('en-US'), label: 'contributions in the last year', note: `${langs.publicRepos} public repositories` },
    { value: `${contrib.active}`, label: 'active days in the last year', note: `longest streak: ${contrib.longest} days in a row` },
    { value: years.toFixed(1), unit: 'yrs', label: 'shipping software professionally', note: 'since September 2021' },
  ];
  const tileW = (W - 64 - 3 * 20) / 4;
  let css = `
  .bar{transform-box:fill-box;transform-origin:50% 100%;animation:grow .9s cubic-bezier(.2,.8,.2,1) both}
  @keyframes grow{from{transform:scaleY(0)}}
  .live{animation:live 1.6s ease-in-out infinite} @keyframes live{50%{opacity:.25}}`;

  const tilesSvg = tiles.map((tile, i) => {
    const x = 32 + i * (tileW + 20);
    return `<g transform="translate(${r1(x)} 70)">
    <rect width="${r1(tileW)}" height="132" rx="16" fill="${t.text}" fill-opacity=".035" stroke="${t.border}"/>
    <text x="22" y="62" class="sans" font-size="46" font-weight="700" fill="${t.text}" letter-spacing="-1">${esc(tile.value)}${tile.unit ? `<tspan font-size="20" font-weight="500" fill="${t.muted}" dx="6">${esc(tile.unit)}</tspan>` : ''}</text>
    <text x="22" y="92" class="sans" font-size="15" fill="${t.text}">${esc(tile.label)}</text>
    <text x="22" y="114" class="sans" font-size="13" fill="${t.muted}">${esc(tile.note)}</text>
  </g>`;
  }).join('\n');

  // 52 weekly bars.
  const weeks = contrib.weekly.slice(-53);
  const max = Math.max(1, ...weeks);
  const bx = 32, bw = W - 64, by = 290, bh = 58;
  const gap = 3, barW = (bw - gap * (weeks.length - 1)) / weeks.length;
  const bars = weeks.map((v, i) => {
    const h = v ? Math.max(3, (v / max) * bh) : 2;
    return `<rect class="bar" style="animation-delay:${r1(i * 0.018)}s" x="${r1(bx + i * (barW + gap))}" y="${r1(by - h)}" width="${r1(barW)}" height="${r1(h)}" rx="2" fill="${v ? 'url(#barInk)' : t.faint}"/>`;
  }).join('');

  // Languages line, right-aligned in the header.
  const top = langs.list.slice(0, 5);
  let lx = W - 32;
  const langParts = [];
  for (const [name] of [...top].reverse()) {
    const w = textWidth(name, 14);
    lx -= w;
    langParts.push(`<text x="${r1(lx)}" y="44" class="sans" font-size="14" fill="${t.muted}">${esc(name)}</text>`);
    lx -= 16;
    langParts.push(`<circle cx="${r1(lx + 6)}" cy="39" r="5" fill="${LANG_COLORS[name] || t.muted}"/>`);
    lx -= 14;
  }

  const body = `<defs>
  <linearGradient id="barInk" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#7c5cff"/><stop offset="1" stop-color="#ff7b5c"/></linearGradient>
</defs>
<style>${baseCss}${css}
</style>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="24" fill="${t.bg1}" stroke="${t.border}"/>
<circle class="live" cx="40" cy="39" r="6" fill="${t.green}"/>
<text x="56" y="44" class="mono" font-size="14" fill="${t.text}" letter-spacing="1">LIVE</text>
<text x="104" y="44" class="sans" font-size="14" fill="${t.muted}">· redrawn ${esc(drawn)} by GitHub Actions</text>
${langParts.join('\n')}
${tilesSvg}
<text x="32" y="${by - bh - 12}" class="sans" font-size="13" fill="${t.muted}">contributions per week, last 12 months</text>
${bars}`;
  return svg(W, H, `Live stats: ${tiles.map((x) => `${x.value}${x.unit ? ` ${x.unit}` : ''} ${x.label}`).join('; ')}`, body);
}

// ---------------------------------------------------------------- project cards

function card(t, c) {
  const W = 600, H = 300, P = 32;
  const accent = t.accents[c.group];
  const tone = statusTone(c.status, t);
  const statusW = textWidth(c.status, 13) + 34;
  const groupLabel = (profile.groups[c.group] || c.group).toUpperCase();
  const tagline = wrap(c.tagline, 17, W - 2 * P, 3);

  let metric = '';
  if (c.metric) {
    const vw = textWidth(c.metric.value, 26);
    const labelMax = W - 2 * P - vw - 14;
    const label = wrap(c.metric.label, 15, labelMax, 1)[0];
    metric = `<text x="${P}" y="226" class="sans" font-size="26" font-weight="700" fill="${accent}">${esc(c.metric.value)}</text>
<text x="${r1(P + vw + 12)}" y="225" class="sans" font-size="15" fill="${t.muted}">${esc(label)}</text>`;
  }

  // Bottom right: whether the code is public (the card links to it) or private (it links to the site).
  const isPrivate = c.repo === 'private';
  const repoLabel = isPrivate ? 'private repo' : 'source ↗';
  const repoW = textWidth(repoLabel, 13, true) + (isPrivate ? 18 : 0);
  const lockX = W - P - repoW;
  const repoTag = isPrivate
    ? `<g transform="translate(${r1(lockX)} 256)" fill="none" stroke="${t.muted}" stroke-width="1.6"><rect x="0.8" y="6" width="10" height="8" rx="1.6" fill="${t.muted}" stroke="none"/><path d="M2.8 6V4a3 3 0 0 1 6 0v2"/></g>
<text x="${W - P}" y="268.5" text-anchor="end" class="mono" font-size="13" fill="${t.muted}">${repoLabel}</text>`
    : `<text x="${W - P}" y="268.5" text-anchor="end" class="mono" font-size="13" fill="${t.accents[c.group]}">${repoLabel}</text>`;

  let cx = P;
  const chips = [];
  for (const chip of c.chips) {
    const w = textWidth(chip, 13, true) + 22;
    if (cx + w > W - P - repoW - 14) break;
    chips.push(`<rect x="${r1(cx)}" y="250" width="${r1(w)}" height="28" rx="14" fill="${t.chip}" stroke="${t.chipBorder}"/><text x="${r1(cx + 11)}" y="268.5" class="mono" font-size="13" fill="${t.chipText}">${esc(chip)}</text>`);
    cx += w + 8;
  }

  const css = `
  .pulse{animation:pulse 2.2s ease-out infinite; transform-box:fill-box; transform-origin:center}
  @keyframes pulse{0%{transform:scale(1);opacity:.7} 80%,100%{transform:scale(2.6);opacity:0}}`;

  const body = `<defs>
  <radialGradient id="glow" cx="1" cy="0" r="1"><stop offset="0" stop-color="${accent}" stop-opacity=".22"/><stop offset=".6" stop-color="${accent}" stop-opacity="0"/></radialGradient>
</defs>
<style>${baseCss}${css}
</style>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="20" fill="${t.bg1}" stroke="${t.border}"/>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="20" fill="url(#glow)"/>
<rect x="${P}" y="30" width="22" height="3" rx="1.5" fill="${accent}"/>
<text x="${P + 32}" y="36" class="mono" font-size="12.5" letter-spacing="1.6" fill="${accent}">${esc(groupLabel)}</text>
<g transform="translate(${r1(W - P - statusW)} 16)">
  <rect width="${r1(statusW)}" height="28" rx="14" fill="${t.bg1}" stroke="${t.border}"/>
  <circle class="pulse" cx="15" cy="14" r="4" fill="${tone}"/><circle cx="15" cy="14" r="4" fill="${tone}"/>
  <text x="26" y="18.5" class="sans" font-size="13" fill="${t.text}">${esc(c.status)}</text>
</g>
<text x="${P}" y="92" class="sans" font-size="29" font-weight="700" fill="${t.text}" letter-spacing="-.4">${esc(c.name)}</text>
${tagline.map((l, i) => `<text x="${P}" y="${128 + i * 24}" class="sans" font-size="17" fill="${t.muted}">${esc(l)}</text>`).join('\n')}
${metric}
${chips.join('\n')}
${repoTag}`;
  return svg(W, H, `${c.name} (${c.status}): ${c.tagline}`, body);
}

// ---------------------------------------------------------------- stack

function stack(t) {
  const W = 1280, P = 32, labelW = 300, rowGap = 14, chipH = 32, chipGap = 10;
  const accents = [t.blue, t.accents.products, t.accents['models-agents'], '#c06bff', t.accents['living-tools']];
  let y = 24;
  const rows = [];
  const n = profile.stack.length;
  let css = '';
  profile.stack.forEach((layer, i) => {
    // Chips flow left to right and wrap.
    const x0 = P + labelW;
    const maxX = W - P - 24;
    let cx = x0, cy = 0;
    const chips = [];
    for (const tool of layer.tools) {
      const w = textWidth(tool, 15, true) + 26;
      if (cx + w > maxX) { cx = x0; cy += chipH + chipGap; }
      chips.push({ x: cx, y: cy, w, tool });
      cx += w + chipGap;
    }
    const h = Math.max(76, cy + chipH + 44);
    const accent = accents[i % accents.length];
    // A pulse travels up the stack, from Data to Ship: the bottom row lights first.
    const k = n - 1 - i;
    const cyc = n * 0.9 + 1.5;
    const a = r1((k * 0.9 / cyc) * 100), b = r1(((k * 0.9 + 0.9) / cyc) * 100);
    css += `\n  .s${i}{animation:s${i} ${r1(cyc)}s ease-in-out infinite} @keyframes s${i}{0%,${a}%{opacity:.25} ${r1((+a + +b) / 2)}%{opacity:1} ${b}%,100%{opacity:.25}}`;
    rows.push(`<g transform="translate(0 ${y})">
  <rect x="${P}" width="${W - 2 * P}" height="${h}" rx="16" fill="${t.text}" fill-opacity=".03" stroke="${t.border}"/>
  <rect class="s${i}" x="${P}" y="14" width="4" height="${h - 28}" rx="2" fill="${accent}"/>
  <text x="${P + 28}" y="${h / 2 - 2}" class="sans" font-size="20" font-weight="700" fill="${t.text}">${esc(layer.title)}</text>
  <text x="${P + 28}" y="${h / 2 + 22}" class="sans" font-size="16" fill="${t.muted}">${esc(layer.line)}</text>
  ${chips.map((c) => `<rect x="${r1(c.x)}" y="${22 + c.y}" width="${r1(c.w)}" height="${chipH}" rx="9" fill="${t.chip}" stroke="${t.chipBorder}"/><text x="${r1(c.x + 13)}" y="${22 + c.y + 21}" class="mono" font-size="15" fill="${t.chipText}">${esc(c.tool)}</text>`).join('')}
</g>`);
    y += h + rowGap;
  });
  const H = y + 10;
  const body = `<style>${baseCss}${css}
</style>
${rows.join('\n')}`;
  return svg(W, H, `My stack, layer by layer: ${profile.stack.map((l) => `${l.title}: ${l.tools.join(', ')}`).join('. ')}`, body);
}

// ---------------------------------------------------------------- button

function button(t, label, sub) {
  const W = 640, H = 84;
  const css = `
  .sheen{animation:sheen 4.5s ease-in-out infinite} @keyframes sheen{0%,55%{transform:translateX(-200px)} 100%{transform:translateX(${W + 200}px)}}
  .arrow{animation:nudge 1.6s ease-in-out infinite} @keyframes nudge{50%{transform:translateX(5px)}}`;
  const body = `<defs>
  <linearGradient id="edge" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff7b5c"/><stop offset=".55" stop-color="#c06bff"/><stop offset="1" stop-color="#4cc9f0"/></linearGradient>
  <linearGradient id="shine" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity="${t === THEMES.dark ? '.09' : '.5'}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <clipPath id="pill"><rect x="2" y="2" width="${W - 4}" height="${H - 4}" rx="${(H - 4) / 2}"/></clipPath>
</defs>
<style>${baseCss}${css}
</style>
<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="${(H - 2) / 2}" fill="url(#edge)"/>
<rect x="3" y="3" width="${W - 6}" height="${H - 6}" rx="${(H - 6) / 2}" fill="${t.bg1}"/>
<g clip-path="url(#pill)"><rect class="sheen" x="0" y="0" width="160" height="${H}" fill="url(#shine)"/></g>
<circle cx="44" cy="${H / 2}" r="18" fill="url(#edge)"/>
<path d="M36 ${H / 2 - 6}h16a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-9l-6 5v-5h-1a3 3 0 0 1-3-3v-8a3 3 0 0 1 3-3z" fill="#fff"/>
<text x="76" y="${H / 2 - 3}" class="sans" font-size="21" font-weight="700" fill="${t.text}">${esc(label)}</text>
<text x="76" y="${H / 2 + 19}" class="sans" font-size="14" fill="${t.muted}">${esc(sub)}</text>
<text class="arrow sans" x="${W - 52}" y="${H / 2 + 8}" font-size="26" fill="${t.text}">→</text>`;
  return svg(W, H, `${label}. ${sub}`, body);
}

// ---------------------------------------------------------------- main

const tz = { timeZone: 'Asia/Dhaka' };
const now = new Date();
const drawn = now.toLocaleDateString('en-GB', { ...tz, day: 'numeric', month: 'short', year: 'numeric' });
const years = (now - new Date(profile.career_start)) / (365.25 * 86_400_000);

let live = null;
try {
  const [contrib, langs] = await Promise.all([contributions(profile.login), languages(profile.login)]);
  live = { contrib, langs, loc: linesOfCode(profile.lines_of_code), years, drawn };
} catch (err) {
  // Keep yesterday's stats rather than drawing wrong ones.
  console.warn(`Live stats skipped: ${err.message}`);
}

for (const [mode, t] of Object.entries(THEMES)) {
  await save(`hero-${mode}.svg`, hero(t));
  await save(`stack-${mode}.svg`, stack(t));
  await save(`ask-${mode}.svg`, button(t, 'Ask SyncBot anything about me', 'The AI on fzarnob.com answers from my profile and the live web'));
  for (const c of profile.cards) await save(`cards/${c.slug}-${mode}.svg`, card(t, c));
  if (live) await save(`pulse-${mode}.svg`, pulse(t, live));
}

console.log(live
  ? `Drew everything. ${live.contrib.total} contributions, ${live.contrib.active} active days, longest streak ${live.contrib.longest}, ${live.loc.toLocaleString('en-US')} lines, languages: ${live.langs.list.slice(0, 5).map((l) => l[0]).join(', ')}`
  : 'Drew everything except the live stats.');
