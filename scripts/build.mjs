#!/usr/bin/env node
// Draws every picture on the profile from profile.json, plus live numbers
// from GitHub, in the palette of fzarnob.com: a night sky, teal and crimson,
// and particles.
//
//   node scripts/build.mjs
//
// No packages needed: Node 20+ only. GitHub Actions runs it every day.

import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bag, scene } from './syncbot.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'assets');
const profile = JSON.parse(await readFile(join(ROOT, 'profile.json'), 'utf8'));

// ---------------------------------------------------------------- the look
// The site's two looks: its default dark one (styles/base.css) and its light
// Aurora look (styles/skins.css), in the dark look's cyan and crimson (the
// cyan a shade deeper, to read on a light page). Every picture is drawn in both,
// and the README shows the one that matches the reader's GitHub theme.

const DARK = {
  night: '#07090d', surface: '#0d1118', raise: '#121925',
  line: 'rgba(232,238,246,.09)', line2: 'rgba(232,238,246,.16)',
  text: '#e9edf3', dim: '#c3ccd9', faint: '#9ba8ba',
  signal: '#00d3b4', signal2: '#5ff0d9', accent: '#fd2155',
  spark: '#ffffff', badgeText: '#fff', badge: '#0d1118',
};
const LIGHT = {
  night: '#f5f6fb', surface: '#ffffff', raise: '#eef0f8',
  line: 'rgba(20,22,31,.1)', line2: 'rgba(20,22,31,.2)',
  text: '#14161f', dim: '#464c5f', faint: '#676d82',
  signal: '#00b39a', signal2: '#008f7b', accent: '#fd2155',
  spark: '#00b39a', badgeText: '#333', badge: '#eef0f8',
};
let C = DARK;

/** A colour between two hex colours. */
function mix(a, b, t) {
  const h = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const [x, y] = [h(a), h(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * The sweep of light under the hero, as a stroke: transparent, teal, crimson,
 * transparent. Returns the colour and opacity at a point t (0..1) along it.
 */
function sweepAt(t) {
  const color = t < 0.5 ? C.signal : t < 0.8 ? mix(C.signal, C.accent, (t - 0.5) / 0.3) : C.accent;
  const opacity = t < 0.5 ? t / 0.5 : t < 0.8 ? 1 : (1 - t) / 0.2;
  return { color, opacity: r2(Math.max(0, opacity)) };
}

/** The same sweep as a gradient, for bars that slide. */
const sweepGradient = (id) => `<linearGradient id="${id}" x1="0" x2="1"><stop offset="0" stop-color="${C.signal}" stop-opacity="0"/><stop offset=".5" stop-color="${C.signal}"/><stop offset=".8" stop-color="${C.accent}"/><stop offset="1" stop-color="${C.accent}" stop-opacity="0"/></linearGradient>`;

/**
 * That sweep running round a card's rounded border, again and again: short
 * dashes in its colours, each a step ahead of the last, all moving together.
 */
function flowingBorder(W, H, rx, T = 9) {
  const a = 0.75, w = W - a, h = H - a;
  const d = `M${rx + a} ${a} H${w - rx} A${rx} ${rx} 0 0 1 ${w} ${rx + a} V${h - rx} A${rx} ${rx} 0 0 1 ${w - rx} ${h} H${rx + a} A${rx} ${rx} 0 0 1 ${a} ${h - rx} V${rx + a} A${rx} ${rx} 0 0 1 ${rx + a} ${a} Z`;
  const N = 16, seg = 9;
  const css = `
  .edge-run{stroke-dasharray:${seg + 0.6} ${1000 - seg - 0.6};animation:edge-run ${T}s linear infinite} @keyframes edge-run{from{stroke-dashoffset:0} to{stroke-dashoffset:-1000}}`;
  const parts = Array.from({ length: N }, (_, i) => {
    const { color, opacity } = sweepAt((i + 0.5) / N);
    return `<path class="edge-run" style="animation-delay:-${r2(((i * seg) / 1000) * T)}s" d="${d}" pathLength="1000" fill="none" stroke="${color}" stroke-opacity="${opacity}" stroke-width="2"/>`;
  }).join('');
  return { css, body: parts };
}
const SANS = "Geist, Inter, 'Segoe UI Variable Display', 'Segoe UI', -apple-system, BlinkMacSystemFont, 'Helvetica Neue', Arial, sans-serif";
const MONO = "'Geist Mono', ui-monospace, 'SF Mono', 'Cascadia Code', Consolas, Menlo, monospace";
const EASE = 'cubic-bezier(.22,1,.36,1)';

// ---------------------------------------------------------------- helpers

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r1 = (n) => Math.round(n * 10) / 10;
const r2 = (n) => Math.round(n * 100) / 100;

/** A seeded random number generator, so the stars and particles stay put from day to day. */
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Roughly how wide a line of text is, in px. Errs on the wide side. */
function textWidth(s, size, { mono = false, bold = false } = {}) {
  if (mono) return [...s].length * size * 0.61;
  let w = 0;
  for (const ch of s) {
    if ("il.,:;'|!I ()[]".includes(ch)) w += 0.3;
    else if ('mwMW@%'.includes(ch)) w += 0.86;
    else if (/[A-Z0-9$~]/.test(ch)) w += 0.65;
    else w += 0.54;
  }
  return w * size * (bold ? 1.06 : 1);
}

/** Splits text into lines no wider than max; the last line ends in … if it runs over. */
function wrap(text, size, max, maxLines) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (textWidth(next, size) <= max || !line) line = next;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  while (textWidth(`${last} …`, size) > max) last = last.split(' ').slice(0, -1).join(' ');
  kept[maxLines - 1] = `${last} …`;
  return kept;
}

const svg = (w, h, title, css, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
<style>
  .sans{font-family:${SANS}} .mono{font-family:${MONO}}${css}
  @media (prefers-reduced-motion: reduce){ *{animation:none !important} }
</style>
${body}
</svg>
`;

/** A kicker like the site's section marks: a short line, then mono capitals in teal. */
const kicker = (x, y, label, size = 13) => `<line x1="${x}" y1="${y - size * 0.35}" x2="${x + 26}" y2="${y - size * 0.35}" stroke="${C.signal}" stroke-opacity=".7"/>
<text x="${x + 38}" y="${y}" class="mono" font-size="${size}" letter-spacing="${r1(size * 0.2)}" fill="${C.signal}">${esc(label.toUpperCase())}</text>`;

/** "I build {living tools}:" → tspans, with the braced words in teal. */
const highlight = (line) => line.split(/(\{[^}]+\})/).filter(Boolean)
  .map((part) => part.startsWith('{') ? `<tspan fill="${C.signal}">${esc(part.slice(1, -1))}</tspan>` : esc(part)).join('');
const plain = (line) => line.replace(/[{}]/g, '');

async function save(name, content) {
  await mkdir(dirname(join(OUT, name)), { recursive: true });
  await writeFile(join(OUT, name), content);
}

// ---------------------------------------------------------------- hero

function hero() {
  const W = 1280, H = 500;
  const rand = rng(7);
  let css = `
  .glow{animation:breathe 9s ease-in-out infinite alternate} .glow2{animation-delay:-4.5s}
  @keyframes breathe{from{opacity:.75} to{opacity:1}}
  .star{animation:tw var(--t) ease-in-out var(--d) infinite alternate}
  @keyframes tw{from{opacity:var(--o)} to{opacity:.08}}
  .p{animation:gather 2.2s ${EASE} var(--d) both}
  @keyframes gather{from{transform:translate(var(--x),var(--y));opacity:0}}
  .float{animation:float 7s ease-in-out 2.4s infinite alternate}
  @keyframes float{from{transform:translate(0,0)} to{transform:translate(-6px,-12px)}}
  .spark{opacity:0;animation:spark var(--t) ease-in-out var(--d) infinite}
  @keyframes spark{0%,100%{opacity:0} 50%{opacity:1}}
  .rise{animation:rise 1.1s ${EASE} var(--d) both}
  @keyframes rise{from{transform:translateY(26px);opacity:0}}
  .sweep{animation:sweep 6s ease-in-out infinite}
  @keyframes sweep{from{transform:translateX(-420px)} to{transform:translateX(${W + 40}px)}}`;

  // Stars: a fixed sky that twinkles.
  const stars = [];
  for (let i = 0; i < 90; i++) {
    const x = rand() * W, y = rand() * H, r = 0.5 + rand() * rand() * 1.5;
    const o = 0.25 + rand() * 0.6;
    stars.push(`<circle class="star" cx="${r1(x)}" cy="${r1(y)}" r="${r2(r)}" fill="${C.dim}" style="--o:${r2(o)};--t:${r1(2 + rand() * 4)}s;--d:-${r1(rand() * 6)}s"/>`);
  }

  // The loop as an orbit of particles: they fly in and gather into a ring that
  // slowly turns, and a comet runs round it, lighting each step as it passes.
  const OX = 1036, OY = 250, R = 158, T = 10; // centre, radius, seconds per lap
  const rr = rng(11);
  const dots = [];
  const sparks = [];
  for (let i = 0; i < 420; i++) {
    const a = rr() * Math.PI * 2;
    const spread = (rr() + rr() + rr() - 1.5) * 16; // most near the ring, a few drifting off it
    const px = OX + Math.cos(a) * (R + spread), py = OY + Math.sin(a) * (R + spread);
    const out = 160 + rr() * 260, b = rr() * Math.PI * 2;
    const fill = rr() < 0.16 ? C.accent : C.signal;
    const r = 0.7 + rr() * 1.3;
    dots.push(`<circle class="p" cx="${r1(px)}" cy="${r1(py)}" r="${r2(r)}" fill="${fill}" fill-opacity="${r2(0.35 + rr() * 0.6)}" style="--x:${r1(Math.cos(b) * out)}px;--y:${r1(Math.sin(b) * out)}px;--d:${r2(0.1 + rr() * 0.9)}s"/>`);
    if (rr() < 0.08) sparks.push(`<circle class="spark" cx="${r1(px)}" cy="${r1(py)}" r="${r2(r + 0.4)}" fill="${C.spark}" style="--t:${r1(2 + rr() * 3)}s;--d:${r1(2.2 + rr() * 4)}s"/>`);
  }
  // An inner dotted ring, turning the other way.
  const inner = `<circle class="spin-back" cx="${OX}" cy="${OY}" r="${R - 44}" fill="none" stroke="${C.line2}" stroke-width="1.2" stroke-dasharray="2 9" stroke-linecap="round"/>`;

  // The steps of the loop around the ring, top first, clockwise; each lights up as the comet reaches it.
  const L = profile.loop.length;
  const nodes = profile.loop.map((word, i) => {
    const ang = -Math.PI / 2 + (i / L) * Math.PI * 2;
    const nx = OX + Math.cos(ang) * R, ny = OY + Math.sin(ang) * R;
    const lx = OX + Math.cos(ang) * (R + 32), ly = OY + Math.sin(ang) * (R + 32) + 6;
    const anchor = Math.abs(Math.cos(ang)) < 0.2 ? 'middle' : Math.cos(ang) > 0 ? 'start' : 'end';
    const at = (i / L) * 100;
    const on = i === 0 ? `0%,4%{fill:${C.signal};opacity:1} 9%,91%{fill:${C.faint};opacity:.75} 96%,100%{fill:${C.signal};opacity:1}`
      : `0%,${r1(at - 5)}%{fill:${C.faint};opacity:.75} ${r1(at)}%,${r1(at + 4)}%{fill:${C.signal};opacity:1} ${r1(at + 9)}%,100%{fill:${C.faint};opacity:.75}`;
    css += `\n  .n${i}{animation:n${i} ${T}s linear 2s infinite} @keyframes n${i}{${on}}`;
    css += `\n  .k${i}{animation:k${i} ${T}s linear 2s infinite} @keyframes k${i}{${on.replace(/fill:[^;]+;/g, '')}}`;
    return `<circle class="k${i}" cx="${r1(nx)}" cy="${r1(ny)}" r="5" fill="${C.night}" stroke="${C.signal}" stroke-width="2" opacity=".75"/>
  <text class="n${i} mono" x="${r1(lx)}" y="${r1(ly)}" text-anchor="${anchor}" font-size="17" letter-spacing="1" fill="${C.faint}">${esc(word)}</text>`;
  });
  css += `
  .orbit{animation:turn 90s linear infinite;transform-origin:${OX}px ${OY}px}
  .spin-back{animation:turn 60s linear infinite reverse;transform-origin:${OX}px ${OY}px}
  .comet{animation:turn ${T}s linear 2s infinite;transform-origin:${OX}px ${OY}px}
  @keyframes turn{to{transform:rotate(360deg)}}
  .core{animation:breathe 4s ease-in-out infinite alternate}`;
  // The comet: a bright head and a fading tail, drawn at the top and turned round the centre.
  const tail = Array.from({ length: 18 }, (_, i) => {
    const a = -Math.PI / 2 - i * 0.045;
    return `<circle cx="${r1(OX + Math.cos(a) * R)}" cy="${r1(OY + Math.sin(a) * R)}" r="${r2(3.6 - i * 0.17)}" fill="${C.signal2}" fill-opacity="${r2(0.9 - i * 0.05)}"/>`;
  }).join('');
  const comet = `<g class="comet">${tail}<circle cx="${OX}" cy="${OY - R}" r="9" fill="${C.signal}" fill-opacity=".25"/><circle cx="${OX}" cy="${OY - R}" r="4.2" fill="${C.spark}"/></g>`;

  // Text on the left: the headline rising line by line, then the meta line.
  const X = 72;
  const Y = 172; // the first line's baseline: the block sits in the middle of the frame
  const lines = profile.headline.map((line, i) => `<text class="rise sans" style="--d:${r2(0.2 + i * 0.14)}s" x="${X - 3}" y="${Y + i * 76}" font-size="68" font-weight="700" letter-spacing="-2.3" fill="${C.text}">${highlight(line)}</text>`);

  const body = `<defs>
  <radialGradient id="g1" gradientUnits="userSpaceOnUse" cx="${OX}" cy="${OY - 40}" r="560"><stop offset="0" stop-color="${C.signal}" stop-opacity=".22"/><stop offset=".35" stop-color="${C.signal}" stop-opacity=".09"/><stop offset="1" stop-color="${C.signal}" stop-opacity="0"/></radialGradient>
  <radialGradient id="g2" gradientUnits="userSpaceOnUse" cx="60" cy="${H + 40}" r="520"><stop offset="0" stop-color="${C.accent}" stop-opacity=".2"/><stop offset=".4" stop-color="${C.accent}" stop-opacity=".07"/><stop offset="1" stop-color="${C.accent}" stop-opacity="0"/></radialGradient>
  <radialGradient id="core"><stop offset="0" stop-color="${C.signal}" stop-opacity=".16"/><stop offset="1" stop-color="${C.signal}" stop-opacity="0"/></radialGradient>
  <linearGradient id="edge" x1="0" x2="1"><stop offset="0" stop-color="${C.signal}" stop-opacity="0"/><stop offset=".5" stop-color="${C.signal}"/><stop offset=".8" stop-color="${C.accent}"/><stop offset="1" stop-color="${C.accent}" stop-opacity="0"/></linearGradient>
  <clipPath id="frame"><rect width="${W}" height="${H}" rx="24"/></clipPath>
</defs>
<g clip-path="url(#frame)">
  <rect width="${W}" height="${H}" fill="${C.night}"/>
  <rect class="glow" width="${W}" height="${H}" fill="url(#g1)"/>
  <rect class="glow glow2" width="${W}" height="${H}" fill="url(#g2)"/>
  ${stars.join('')}
  <circle class="core" cx="${OX}" cy="${OY}" r="${R - 20}" fill="url(#core)"/>
  <g class="float"><g class="orbit">${dots.join('')}${sparks.join('')}</g>${inner}${comet}
  ${nodes.join('\n  ')}</g>
  <rect class="sweep" x="0" y="${H - 2}" width="420" height="2" fill="url(#edge)"/>
</g>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="24" fill="none" stroke="${C.line2}"/>
${lines.join('\n')}
<text class="rise sans" style="--d:.7s" x="${X}" y="${Y + profile.headline.length * 76 - 8}" font-size="21" fill="${C.faint}">${esc(profile.meta)}</text>`;
  return svg(W, H, `${profile.name}. ${profile.headline.map(plain).join(' ')} ${profile.meta}`, css, body);
}

// ---------------------------------------------------------------- live data

const UA = { 'User-Agent': 'profile-readme-build' };

async function getJson(url) {
  const headers = { ...UA, Accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

/** One contribution calendar, as the profile shows it (private days included when the profile shows them). */
async function calendar(login, range = '') {
  const res = await fetch(`https://github.com/users/${login}/contributions${range}`, { headers: UA });
  if (!res.ok) throw new Error(`contributions: ${res.status}`);
  const html = await res.text();
  const cells = new Map();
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
  return days.sort((a, b) => a.date.localeCompare(b.date));
}

/** The last year week by week (for the bars), and every day since the account began (for active days). */
async function activity(login, since) {
  const recent = await calendar(login);
  const weeks = [];
  for (const d of recent) (weeks[d.week] ||= []).push(d.count);
  const weekly = weeks.filter(Boolean).map((w) => w.reduce((a, b) => a + b, 0));
  const active = new Set();
  for (let y = since; y <= new Date().getUTCFullYear(); y++) {
    for (const d of await calendar(login, `?from=${y}-01-01&to=${y}-12-31`)) if (d.count) active.add(d.date);
  }
  return { weekly, active: active.size };
}

/** Every commit since the account began, in public and private repositories, a year at a time. */
async function commits(login, since) {
  if (!process.env.GITHUB_TOKEN) throw new Error('commits: GITHUB_TOKEN is not set');
  const years = [];
  for (let y = since; y <= new Date().getUTCFullYear(); y++) years.push(y);
  const fields = years.map((y) => `y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${y}-12-31T23:59:59Z") { totalCommitContributions restrictedContributionsCount }`).join(' ');
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { ...UA, Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: `query($login: String!) { user(login: $login) { ${fields} } }`, variables: { login } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(`commits: ${res.status} ${JSON.stringify(json.errors || '')}`);
  // Commits in private repositories are counted under restricted contributions.
  return Object.values(json.data.user).reduce((sum, y) => sum + y.totalCommitContributions + y.restrictedContributionsCount, 0);
}

async function publicRepos(login) {
  const repos = await getJson(`https://api.github.com/users/${login}/repos?per_page=100&type=owner`);
  return repos.filter((r) => !r.fork).length;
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

// ---------------------------------------------------------------- SyncBot

/*
 * SyncBot as on fzarnob.com (BotMark, styles/agent.css), from the same
 * measurements: a 160 x 195 figure. Antenna, a rimmed head whose screen has a
 * teal strip down its left and along its bottom, two glowing eyes, a body on
 * two legs, and red arms. It blinks (once, then a double blink) and every few
 * seconds hops and waves its right arm, as it does on the site.
 */
const BOT_CSS = `
  .bot-eye{transform-box:fill-box;transform-origin:center;animation:bot-blink 3s infinite}
  @keyframes bot-blink{0%,40%,46%,84%,88%,94%,100%{transform:scaleY(1)} 43%,86%,91%{transform:scaleY(.15)}}
  .bot-wave{transform-box:fill-box;transform-origin:0 50%;animation:bot-wave 5s ease-in-out 1s infinite}
  @keyframes bot-wave{0%,64%,100%{transform:rotate(0)} 69%,91%{transform:rotate(-55deg)} 74%,86%{transform:rotate(-25deg)} 80%{transform:rotate(-60deg)}}
  .bot-hop{animation:bot-hop 5s ease-in-out 1s infinite}
  @keyframes bot-hop{0%,58%,68%,100%{transform:translateY(0)} 62%{transform:translateY(-12px)}}`;

function bot(x, y, h, id = 'b') {
  const k = h / 195;
  return `<defs><filter id="${id}-glow" x="-60%" y="-30%" width="220%" height="160%"><feGaussianBlur stdDeviation="5"/></filter></defs>
<g transform="translate(${r2(x)} ${r2(y)}) scale(${Math.round(k * 10000) / 10000})"><g class="bot-hop">
  <rect x="66" y="0" width="27" height="30" rx="5" fill="${C.text}"/>
  <rect x="0" y="20" width="158" height="122" rx="30" fill="${C.text}"/>
  <rect x="20" y="40" width="118" height="82" rx="13" fill="${C.signal}"/>
  <rect x="40" y="40" width="98" height="75" rx="11" fill="${C.night}"/>
  <g filter="url(#${id}-glow)" opacity=".7"><rect class="bot-eye" x="58" y="53" width="20" height="42" rx="10" fill="${C.signal}"/><rect class="bot-eye" x="105" y="53" width="20" height="42" rx="10" fill="${C.signal}"/></g>
  <rect class="bot-eye" x="58" y="53" width="20" height="42" rx="10" fill="${C.signal}"/>
  <rect class="bot-eye" x="105" y="53" width="20" height="42" rx="10" fill="${C.signal}"/>
  <rect x="43" y="140" width="72" height="30" fill="${C.text}"/>
  <rect x="46" y="160" width="25" height="35" rx="4" fill="${C.text}"/>
  <rect x="88" y="160" width="25" height="35" rx="4" fill="${C.text}"/>
  <rect x="11" y="150" width="27" height="38" rx="4" fill="${C.accent}"/>
  <rect class="bot-wave" x="121" y="150" width="39" height="22" rx="4" fill="${C.accent}"/>
</g></g>`;
}

// ---------------------------------------------------------------- badges

/*
 * The links under the hero, drawn here in shields.io's badge style (28 px
 * tall, Verdana capitals, the logo in the look's colour), so each has a light
 * and a dark copy GitHub can choose between; Ask my AI carries SyncBot.
 */
const LINKEDIN = 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.064 2.064 0 1 1 0-4.128 2.064 2.064 0 0 1 0 4.128zM7.119 20.452H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z';

function badge(label, textLength, logoW, logo, css = '') {
  // shields.io's for-the-badge geometry: 9 px in, the logo, 9 px, the text, 12 px out.
  const start = 9 + logoW + 9;
  const W = r2(start + textLength + 12);
  const style = css ? `<style>${css}
  @media (prefers-reduced-motion: reduce){ *{animation:none !important} }</style>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="28" role="img" aria-label="${esc(label)}"><title>${esc(label)}</title>${style}<g shape-rendering="crispEdges"><rect width="${W}" height="28" fill="${C.badge}"/></g>${logo}<g fill="${C.badgeText}" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" text-rendering="geometricPrecision" font-size="100"><text transform="scale(.1)" x="${r2((start + textLength / 2) * 10)}" y="175" textLength="${textLength * 10}" font-weight="bold">${esc(label)}</text></g></svg>
`;
}

/** The other links' logos, from shields.io (simple-icons), and their text widths there. */
const LOGOS = {
  web: { label: 'FZARNOB.COM', textLength: 95.75, d: 'M12 0C8.21 0 4.831 1.757 2.632 4.501l3.953 6.848A5.454 5.454 0 0 1 12 6.545h10.691A12 12 0 0 0 12 0zM1.931 5.47A11.943 11.943 0 0 0 0 12c0 6.012 4.42 10.991 10.189 11.864l3.953-6.847a5.45 5.45 0 0 1-6.865-2.29zm13.342 2.166a5.446 5.446 0 0 1 1.45 7.09l.002.001h-.002l-5.344 9.257c.206.01.413.016.621.016 6.627 0 12-5.373 12-12 0-1.54-.29-3.011-.818-4.364zM12 16.364a4.364 4.364 0 1 1 0-8.728 4.364 4.364 0 0 1 0 8.728Z' },
  mail: { label: 'FZ.ARNOB@GMAIL.COM', textLength: 154.5, d: 'M24 5.457v13.909c0 .904-.732 1.636-1.636 1.636h-3.819V11.73L12 16.64l-6.545-4.91v9.273H1.636A1.636 1.636 0 0 1 0 19.366V5.457c0-2.023 2.309-3.178 3.927-1.964L5.455 4.64 12 9.548l6.545-4.91 1.528-1.145C21.69 2.28 24 3.434 24 5.457z' },
  leetcode: { label: 'LEETCODE', textLength: 67, d: 'M13.483 0a1.374 1.374 0 0 0-.961.438L7.116 6.226l-3.854 4.126a5.266 5.266 0 0 0-1.209 2.104 5.35 5.35 0 0 0-.125.513 5.527 5.527 0 0 0 .062 2.362 5.83 5.83 0 0 0 .349 1.017 5.938 5.938 0 0 0 1.271 1.818l4.277 4.193.039.038c2.248 2.165 5.852 2.133 8.063-.074l2.396-2.392c.54-.54.54-1.414.003-1.955a1.378 1.378 0 0 0-1.951-.003l-2.396 2.392a3.021 3.021 0 0 1-4.205.038l-.02-.019-4.276-4.193c-.652-.64-.972-1.469-.948-2.263a2.68 2.68 0 0 1 .066-.523 2.545 2.545 0 0 1 .619-1.164L9.13 8.114c1.058-1.134 3.204-1.27 4.43-.278l3.501 2.831c.593.48 1.461.387 1.94-.207a1.384 1.384 0 0 0-.207-1.943l-3.5-2.831c-.8-.647-1.766-1.045-2.774-1.202l2.015-2.158A1.384 1.384 0 0 0 13.483 0zm-2.866 12.815a1.38 1.38 0 0 0-1.38 1.382 1.38 1.38 0 0 0 1.38 1.382H20.79a1.38 1.38 0 0 0 1.38-1.382 1.38 1.38 0 0 0-1.38-1.382z' },
  codeforces: { label: 'CODEFORCES', textLength: 86.5, d: 'M4.5 7.5C5.328 7.5 6 8.172 6 9v10.5c0 .828-.672 1.5-1.5 1.5h-3C.673 21 0 20.328 0 19.5V9c0-.828.673-1.5 1.5-1.5h3zm9-4.5c.828 0 1.5.672 1.5 1.5v15c0 .828-.672 1.5-1.5 1.5h-3c-.827 0-1.5-.672-1.5-1.5v-15c0-.828.673-1.5 1.5-1.5h3zm9 7.5c.828 0 1.5.672 1.5 1.5v7.5c0 .828-.672 1.5-1.5 1.5h-3c-.828 0-1.5-.672-1.5-1.5V12c0-.828.672-1.5 1.5-1.5h3z' },
  linkedin: { label: 'LINKEDIN', textLength: 67, d: LINKEDIN },
};
const logoBadge = (k) => badge(LOGOS[k].label, LOGOS[k].textLength, 14, `<svg x="9" y="7" width="14" height="14" viewBox="0 0 24 24"><path fill="${C.signal}" d="${LOGOS[k].d}"/></svg>`);
const askBadge = () => badge('ASK MY AI', 70.25, 16.5, bot(9, 4, 20, 'bb'), BOT_CSS.replace('translateY(-12px)', 'translateY(-10px)'));

// ---------------------------------------------------------------- live numbers

function pulse(data) {
  const W = 1280, H = 292, P = 48;
  const { loc, commitCount, active, repos, years, weekly } = data;
  const stats = [
    { value: `${(loc / 1e6).toFixed(2)}`, unit: 'M', label: profile.lines_of_code.label },
    { value: commitCount.toLocaleString('en-US'), label: ['commits, all-time', 'public and private repos'] },
    { value: active.toLocaleString('en-US'), label: ['days active on GitHub,', `all-time · ${repos} public repos`] },
    { value: years.toFixed(1), unit: 'yrs', label: ['of industry experience'] },
  ];
  const colW = (W - 2 * P) / stats.length;
  const border = flowingBorder(W, H, 24);
  const css = `${border.css}
  .bar{transform-box:fill-box;transform-origin:50% 100%;animation:grow 1s ${EASE} both}
  @keyframes grow{from{transform:scaleY(0)}}
  .live{animation:live 1.8s ease-in-out infinite} @keyframes live{50%{opacity:.2}}
  .in{animation:in .9s ${EASE} var(--d) both} @keyframes in{from{transform:translateY(14px);opacity:0}}`;

  const cols = stats.map((s, i) => {
    const x = P + i * colW;
    const sep = i ? `<line x1="${r1(x - 24)}" y1="74" x2="${r1(x - 24)}" y2="184" stroke="${C.line}"/>` : '';
    return `${sep}<g class="in" style="--d:${r2(0.1 + i * 0.1)}s">
    <text x="${r1(x)}" y="124" class="sans" font-size="54" font-weight="700" letter-spacing="-1.6" fill="${C.text}">${esc(s.value)}${s.unit ? `<tspan dx="5" font-size="26" font-weight="600" letter-spacing="0" fill="${C.signal}">${esc(s.unit)}</tspan>` : ''}</text>
    ${s.label.map((l, j) => `<text x="${r1(x)}" y="${156 + j * 23}" class="sans" font-size="17" fill="${C.faint}">${esc(l)}</text>`).join('')}
  </g>`;
  }).join('\n');

  const weeks = weekly.slice(-53);
  const max = Math.max(1, ...weeks);
  const top = weeks.indexOf(max);
  const bx = P, bw = W - 2 * P, by = H - 30, bh = 42, gap = 4;
  const barW = (bw - gap * (weeks.length - 1)) / weeks.length;
  const bars = weeks.map((v, i) => {
    const h = v ? Math.max(3, (v / max) * bh) : 2;
    const fill = i === top ? C.accent : v ? C.signal : C.line2;
    const op = v ? r2(0.45 + 0.55 * (v / max)) : 1;
    return `<rect class="bar" style="animation-delay:${r2(0.3 + i * 0.012)}s" x="${r1(bx + i * (barW + gap))}" y="${r1(by - h)}" width="${r1(barW)}" height="${r1(h)}" rx="1.5" fill="${fill}" fill-opacity="${op}"/>`;
  }).join('');

  const body = `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="24" fill="${C.night}" stroke="${C.line2}"/>
${kicker(P, 48, 'Live on GitHub', 15)}
<circle class="live" cx="${r1(P + 38 + 'LIVE ON GITHUB'.length * (15 * 0.61 + 3) + 10)}" cy="43" r="4" fill="${C.signal}"/>
${border.body}
${cols}
${bars}`;
  return svg(W, H, `Live on GitHub: ${stats.map((s) => `${s.value}${s.unit || ''} ${s.label.join(' ')}`).join('; ')}`, css, body);
}

// ---------------------------------------------------------------- experience

/** The roles left to right on one line, oldest first; a light runs along it to the ones going on now. */
function experience() {
  const W = 1280, P = 48, H = 360, LY = 98;
  const roles = profile.experience;
  const colW = (W - 2 * P) / roles.length;
  const css = `
  .in{animation:in .9s ${EASE} var(--d) both} @keyframes in{from{transform:translateY(14px);opacity:0}}
  .run{animation:run 5s ease-in-out infinite} @keyframes run{from{transform:translateX(-260px);opacity:0} 12%{opacity:1} 82%{opacity:1} to{transform:translateX(${r1(W - 2 * P - 120)}px);opacity:0}}
  .ping{transform-box:fill-box;transform-origin:center;animation:ping 2.4s ease-out infinite} @keyframes ping{0%{transform:scale(1);opacity:.7} 80%,100%{transform:scale(3);opacity:0}}`;
  const cols = roles.map((r, i) => {
    const x = P + i * colW;
    const lines = wrap(r.line, 17, colW - 30, 5);
    const node = r.now
      ? `<circle class="ping" cx="${r1(x + 5)}" cy="${LY}" r="5" fill="${C.signal}"/><circle cx="${r1(x + 5)}" cy="${LY}" r="5" fill="${C.signal}"/>`
      : `<circle cx="${r1(x + 5)}" cy="${LY}" r="5" fill="${C.night}" stroke="${C.signal}" stroke-width="2"/>`;
    return `${node}
<g class="in" style="--d:${r2(0.15 + i * 0.12)}s">
  <text x="${r1(x)}" y="${LY + 44}" class="mono" font-size="15" letter-spacing="1" fill="${r.now ? C.signal : C.faint}">${esc(r.when.toUpperCase())}</text>
  <text x="${r1(x)}" y="${LY + 80}" class="sans" font-size="23" font-weight="700" letter-spacing="-.4" fill="${C.text}">${esc(r.role)}</text>
  <text x="${r1(x)}" y="${LY + 106}" class="sans" font-size="17" font-weight="600" fill="${C.signal2}">${esc(r.org)}</text>
  ${lines.map((l, j) => `<text x="${r1(x)}" y="${LY + 140 + j * 25}" class="sans" font-size="17" fill="${C.faint}">${esc(l)}</text>`).join('')}
</g>`;
  }).join('\n');
  const body = `<defs><linearGradient id="track" x1="0" x2="1"><stop offset="0" stop-color="${C.line2}"/><stop offset="1" stop-color="${C.signal}" stop-opacity=".6"/></linearGradient>
${sweepGradient('sweep')}</defs>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="24" fill="${C.night}" stroke="${C.line2}"/>
${kicker(P, 48, 'Experience', 15)}
<text x="${W - P}" y="48" text-anchor="end" class="mono" font-size="15" fill="${C.faint}">${esc(profile.experience_note)}</text>
<line x1="${P + 5}" y1="${LY}" x2="${W - P}" y2="${LY}" stroke="url(#track)" stroke-width="2"/>
<rect class="run" x="${P + 5}" y="${LY - 1.5}" width="300" height="3" rx="1.5" fill="url(#sweep)"/>
${cols}`;
  return svg(W, H, `Experience: ${roles.map((r) => `${r.role}, ${r.org}, ${r.when}. ${r.line}`).join(' ')}`, css, body);
}

// ---------------------------------------------------------------- stacks

/** Every stack, a row per area: what I use now lit in teal, what I've used before beside it. */
function stacks() {
  const W = 1280, P = 48, labelW = 232, top = 78, chipH = 34, gapX = 9, gapY = 9, rowPad = 17, size = 15;
  const maxW = W - 2 * P - labelW;
  let y = top;
  const css = `
  .in{animation:in .8s ${EASE} var(--d) both} @keyframes in{from{transform:translateY(10px);opacity:0}}
  .lit{opacity:0;animation:lit 7s ease-in-out var(--l) infinite} @keyframes lit{0%,12%,100%{opacity:0} 6%{opacity:1}}`;
  const rows = profile.stack.map((group, gi) => {
    const chips = [...group.now.map((t) => ({ t, now: true })), ...group.before.map((t) => ({ t, now: false }))];
    let x = 0, line = 0;
    const placed = chips.map((c) => {
      const w = textWidth(c.t, size, { mono: true }) + 28 + (c.now ? 13 : 0);
      if (x && x + w > maxW) { x = 0; line++; }
      const at = { ...c, x, line, w };
      x += w + gapX;
      return at;
    });
    const h = (line + 1) * chipH + line * gapY;
    const y0 = y + rowPad;
    const out = `${gi ? `<line x1="${P}" y1="${y}" x2="${W - P}" y2="${y}" stroke="${C.line}"/>` : ''}
<g class="in" style="--d:${r2(0.08 + gi * 0.07)}s">
  <text x="${P}" y="${y0 + 23}" class="sans" font-size="19" font-weight="600" fill="${C.text}">${esc(group.title)}</text>
  ${placed.map((c, ci) => {
    const cx = P + labelW + c.x, cy = y0 + c.line * (chipH + gapY);
    return c.now
      ? `<rect x="${r1(cx)}" y="${r1(cy)}" width="${r1(c.w)}" height="${chipH}" rx="${chipH / 2}" fill="${C.signal}" fill-opacity=".08" stroke="${C.signal}" stroke-opacity=".45"/><rect class="lit" style="--l:${r2(gi * 0.6 + ci * 0.11)}s" x="${r1(cx)}" y="${r1(cy)}" width="${r1(c.w)}" height="${chipH}" rx="${chipH / 2}" fill="url(#chip-fill)" stroke="url(#chip-line)" stroke-width="1.5"/><circle cx="${r1(cx + 15)}" cy="${r1(cy + chipH / 2)}" r="3.2" fill="${C.signal}"/><text x="${r1(cx + 27)}" y="${r1(cy + 22.5)}" class="mono" font-size="${size}" fill="${C.signal2}">${esc(c.t)}</text>`
      : `<rect x="${r1(cx)}" y="${r1(cy)}" width="${r1(c.w)}" height="${chipH}" rx="${chipH / 2}" fill="${C.surface}" stroke="${C.line2}"/><text x="${r1(cx + 14)}" y="${r1(cy + 22.5)}" class="mono" font-size="${size}" fill="${C.faint}">${esc(c.t)}</text>`;
  }).join('\n  ')}
</g>`;
    y = y0 + h + rowPad;
    return out;
  }).join('\n');
  const H = Math.ceil(y + 12);
  const R = W - P;
  const body = `<defs><linearGradient id="chip-fill" x1="0" x2="1"><stop offset="0" stop-color="${C.signal}" stop-opacity=".28"/><stop offset="1" stop-color="${C.accent}" stop-opacity=".28"/></linearGradient>
<linearGradient id="chip-line" x1="0" x2="1"><stop offset="0" stop-color="${C.signal}"/><stop offset="1" stop-color="${C.accent}"/></linearGradient></defs>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="24" fill="${C.night}" stroke="${C.line2}"/>
${kicker(P, 48, 'Stacks I build with', 15)}
<text x="${R}" y="49" text-anchor="end" class="mono" font-size="15" fill="${C.faint}">used before</text>
<rect x="${r1(R - textWidth('used before', 15, { mono: true }) - 30)}" y="35" width="20" height="20" rx="10" fill="${C.surface}" stroke="${C.line2}"/>
<text x="${r1(R - textWidth('used before', 15, { mono: true }) - 48)}" y="49" text-anchor="end" class="mono" font-size="15" fill="${C.signal2}">using now</text>
<rect x="${r1(R - textWidth('used before', 15, { mono: true }) - textWidth('using now', 15, { mono: true }) - 78)}" y="35" width="20" height="20" rx="10" fill="${C.signal}" fill-opacity=".12" stroke="${C.signal}" stroke-opacity=".45"/><circle cx="${r1(R - textWidth('used before', 15, { mono: true }) - textWidth('using now', 15, { mono: true }) - 68)}" cy="45" r="3.2" fill="${C.signal}"/>
${rows}`;
  return svg(W, H, `Stacks: ${profile.stack.map((g) => `${g.title}: now ${g.now.join(', ')}; before ${g.before.join(', ')}`).join('. ')}`, css, body);
}

// ---------------------------------------------------------------- the loop

/*
 * How a living tool works, drawn as a run of one: a light leaves the idea,
 * passes plan and build, reaches check, is sent down to fix (not right yet)
 * and back up, passes check this time and lands on ship. Each step lights as
 * the light reaches it; check lights red the first time, teal the second.
 */
function loop() {
  const W = 1280, H = 396, P = 48, RY = 136, FY = 320, R = 30, T = 10, RUN = 0.82;
  const steps = Object.fromEntries(profile.living_loop.map((s) => [s.step.toLowerCase(), s]));
  const X = { idea: 112, plan: 330, build: 548, check: 766, ship: 1150 };
  const pos = { idea: [X.idea, RY], plan: [X.plan, RY], build: [X.build, RY], check: [X.check, RY], fix: [X.check, FY], ship: [X.ship, RY] };
  const route = ['idea', 'plan', 'build', 'check', 'fix', 'check', 'ship'];
  const legs = route.slice(1).map((s, i) => Math.hypot(pos[s][0] - pos[route[i]][0], pos[s][1] - pos[route[i]][1]));
  const total = legs.reduce((a, b) => a + b, 0);
  const at = [0];
  legs.forEach((l, i) => at.push(at[i] + (l / total) * RUN * 100));
  const frames = route.map((s, i) => `${r1(at[i])}%{transform:translate(${pos[s][0]}px,${pos[s][1]}px)}`).join(' ');

  const off = `stroke:${C.line2};fill:${C.surface};fill-opacity:1`;
  const on = (c) => `stroke:${c};fill:${c};fill-opacity:.18`;
  const lightAt = (name, t, c, hold = 7) => `.on-${name}{animation:on-${name} ${T}s linear infinite} @keyframes on-${name}{0%,${r1(Math.max(0, t - 0.5))}%{${off}} ${r1(t + 1)}%,${r1(t + hold)}%{${on(c)}} ${r1(Math.min(100, t + hold + 5))}%,100%{${off}}}`;
  const css = `
  .light{animation:light ${T}s ease-in-out infinite} @keyframes light{${frames} 100%{transform:translate(${pos.ship[0]}px,${pos.ship[1]}px)}}
  .flow{stroke-dasharray:4 8;animation:flow 1.2s linear infinite} @keyframes flow{to{stroke-dashoffset:-12}}
  .in{animation:in .9s ${EASE} var(--d) both} @keyframes in{from{transform:translateY(12px);opacity:0}}
  ${lightAt('idea', 0.6, C.signal)}
  ${lightAt('plan', at[1], C.signal)}
  ${lightAt('build', at[2], C.signal)}
  ${lightAt('fix', at[4], C.accent)}
  .on-ship{animation:on-ship ${T}s linear infinite} @keyframes on-ship{0%,${r1(at[6] - 0.5)}%{${off}} ${r1(at[6] + 1)}%,97%{${on(C.signal)}} 100%{${off}}}
  .on-check{animation:on-check ${T}s linear infinite} @keyframes on-check{0%,${r1(at[3] - 0.5)}%{${off}} ${r1(at[3] + 1)}%,${r1(at[4] - 1)}%{${on(C.accent)}} ${r1(at[4] + 1)}%,${r1(at[5] - 0.5)}%{${off}} ${r1(at[5] + 1)}%,${r1(at[6] - 1)}%{${on(C.signal)}} ${r1(at[6] + 2)}%,100%{${off}}}
  .no{opacity:0;animation:no ${T}s linear infinite} @keyframes no{0%,${r1(at[3])}%{opacity:0} ${r1(at[3] + 1)}%,${r1(at[4] + 2)}%{opacity:1} ${r1(at[4] + 5)}%,100%{opacity:0}}
  .yes{opacity:0;animation:yes ${T}s linear infinite} @keyframes yes{0%,${r1(at[5])}%{opacity:0} ${r1(at[5] + 1)}%,${r1(at[6] + 2)}%{opacity:1} ${r1(at[6] + 6)}%,100%{opacity:0}}`;

  const arrow = (x1, x2, y) => `<line class="flow" x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${C.signal}" stroke-opacity=".5" stroke-width="2"/><path d="M${x2 - 8} ${y - 5} L${x2} ${y} L${x2 - 8} ${y + 5}" fill="none" stroke="${C.signal}" stroke-opacity=".75" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
  const edges = [
    arrow(X.idea + R + 8, X.plan - R - 8, RY), arrow(X.plan + R + 8, X.build - R - 8, RY),
    arrow(X.build + R + 8, X.check - R - 8, RY), arrow(X.check + R + 8, X.ship - R - 14, RY),
    // check to fix down the left, fix back to check up the right
    `<path class="flow" d="M${X.check - 10} ${RY + R + 82} C ${X.check - 34} ${RY + R + 94}, ${X.check - 34} ${FY - R - 18}, ${X.check - 10} ${FY - R - 6}" fill="none" stroke="${C.accent}" stroke-opacity=".7" stroke-width="2"/><path d="M${X.check - 16} ${FY - R - 12} L${X.check - 10} ${FY - R - 5} L${X.check - 19} ${FY - R - 4}" fill="none" stroke="${C.accent}" stroke-opacity=".8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
    `<path class="flow" d="M${X.check + 10} ${FY - R - 6} C ${X.check + 34} ${FY - R - 18}, ${X.check + 34} ${RY + R + 94}, ${X.check + 10} ${RY + R + 82}" fill="none" stroke="${C.signal}" stroke-opacity=".7" stroke-width="2"/><path d="M${X.check + 19} ${RY + R + 80} L${X.check + 10} ${RY + R + 81} L${X.check + 16} ${RY + R + 88}" fill="none" stroke="${C.signal}" stroke-opacity=".8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  ].join('\n');

  const ink = `fill="none" stroke="${C.text}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"`;
  const icon = {
    idea: `<path ${ink} d="M-4 9h8M-3 12.5h6M-8-2a8 8 0 1 1 16 0c0 4-3 5-3.5 8h-9C-5 3-8 2-8-2z"/>`,
    plan: `<path ${ink} d="M-8-8h16M-8-2.7h11M-8 2.7h16M-8 8h8"/>`,
    build: `<path ${ink} d="M-5-8l-6 8 6 8M5-8l6 8-6 8M2-11l-4 22"/>`,
    check: `<circle ${ink} cx="-2" cy="-2" r="7.5"/><path ${ink} d="M3.5 3.5l6 6"/>`,
    fix: `<path ${ink} d="M8.5-3.5a9 9 0 1 0 .8 6.5M9.5-10v6.8h-6.8"/>`,
    ship: `<path ${ink} d="M-10 1l20-10-7 20-3.5-7.5z"/>`,
  };
  const node = (name, i) => {
    const [x, y] = pos[name];
    const s = steps[name];
    const r = name === 'ship' ? R + 6 : R;
    const label = name === 'fix'
      ? `<text x="${x + r + 22}" y="${y - 3}" class="sans" font-size="21" font-weight="700" fill="${C.text}">${esc(s.step)}</text><text x="${x + r + 22}" y="${y + 21}" class="sans" font-size="16" fill="${C.faint}">${esc(s.line)}</text>`
      : `<text x="${x}" y="${y + r + 36}" text-anchor="middle" class="sans" font-size="21" font-weight="700" fill="${C.text}">${esc(s.step)}</text>${wrap(s.line, 16, 204, 2).map((l, j) => `<text x="${x}" y="${y + r + 61 + j * 21}" text-anchor="middle" class="sans" font-size="16" fill="${C.faint}">${esc(l)}</text>`).join('')}`;
    return `<g class="in" style="--d:${r2(0.1 + i * 0.08)}s"><circle class="on-${name}" cx="${x}" cy="${y}" r="${r}" fill="${C.surface}" stroke="${C.line2}" stroke-width="2"/>
<g transform="translate(${x} ${y})">${icon[name]}</g>${label}</g>`;
  };
  const body = `<defs><radialGradient id="glow"><stop offset="0" stop-color="${C.spark}"/><stop offset=".35" stop-color="${C.signal2}"/><stop offset="1" stop-color="${C.signal}" stop-opacity="0"/></radialGradient></defs>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="24" fill="${C.night}" stroke="${C.line2}"/>
${kicker(P, 48, 'How a living tool works', 15)}
<text x="${W - P}" y="48" text-anchor="end" class="mono" font-size="15" fill="${C.faint}">it keeps going until the result is right</text>
${edges}
${['idea', 'plan', 'build', 'check', 'fix', 'ship'].map(node).join('\n')}
<text class="no mono" x="${X.check - 40}" y="${RY + R + 116}" text-anchor="end" font-size="15" fill="${C.accent}">✗ not yet</text>
<text class="yes mono" x="${X.check + R + 16}" y="${RY - R - 10}" font-size="15" fill="${C.signal}">✓ matches</text>
<g class="light"><circle r="17" fill="url(#glow)" opacity=".85"/><circle r="4.5" fill="${C.spark}"/></g>`;
  return svg(W, H, `How a living tool works: ${profile.living_loop.map((s) => `${s.step}: ${s.line}`).join('; ')}. Check sends it to fix until the result matches, then it ships.`, css, body);
}

// ---------------------------------------------------------------- project cards

const LIVE = /^(In use|Live|Released)/;

function card(c) {
  const W = 600, H = 296, P = 34;
  const tagline = wrap(c.tagline, 18.5, W - 2 * P, 3);
  const group = (profile.groups[c.group] || c.group);
  const dot = LIVE.test(c.status) ? C.signal : C.accent;
  const statusW = textWidth(c.status, 15, { mono: true });

  let metric = '';
  if (c.metric) {
    const vw = textWidth(c.metric.value, 28, { bold: true });
    const label = wrap(c.metric.label, 17, W - 2 * P - vw - 12, 1)[0];
    metric = `<text x="${P}" y="232" class="sans" font-size="28" font-weight="700" letter-spacing="-.5" fill="${C.signal}">${esc(c.metric.value)}<tspan dx="10" font-size="17" font-weight="400" letter-spacing="0" fill="${C.faint}">${esc(label)}</tspan></text>`;
  }

  const isPrivate = c.repo === 'private';
  const repoLabel = isPrivate ? 'private repo' : 'source ↗';
  const repoW = textWidth(repoLabel, 15, { mono: true }) + (isPrivate ? 20 : 0);
  const repoTag = isPrivate
    ? `<g transform="translate(${r1(W - P - repoW)} 257.5)"><rect x=".5" y="6" width="10" height="8" rx="1.6" fill="${C.faint}"/><path d="M2.6 6V4.2a2.9 2.9 0 0 1 5.8 0V6" fill="none" stroke="${C.faint}" stroke-width="1.5"/></g>
<text x="${W - P}" y="271" text-anchor="end" class="mono" font-size="15" fill="${C.faint}">${repoLabel}</text>`
    : `<text x="${W - P}" y="271" text-anchor="end" class="mono" font-size="15" fill="${C.signal}">${repoLabel}</text>`;

  // The stack as one quiet mono line, as many as fit.
  let stackLine = '';
  for (const chip of c.chips) {
    const next = stackLine ? `${stackLine}  ·  ${chip}` : chip;
    if (textWidth(next, 15, { mono: true }) > W - 2 * P - repoW - 24) break;
    stackLine = next;
  }

  const css = `
  .pulse{animation:pulse 2.4s ease-out infinite;transform-box:fill-box;transform-origin:center}
  @keyframes pulse{0%{transform:scale(1);opacity:.6} 80%,100%{transform:scale(2.8);opacity:0}}`;

  const body = `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="20" fill="${C.surface}" stroke="${C.line2}"/>
<rect x="${P}" y="0" width="56" height="2" fill="${C.signal}"/>
${kicker(P, 44, group, 14)}
<circle class="pulse" cx="${r1(W - P - statusW - 12)}" cy="39" r="3.8" fill="${dot}"/><circle cx="${r1(W - P - statusW - 12)}" cy="39" r="3.8" fill="${dot}"/>
<text x="${W - P}" y="44" text-anchor="end" class="mono" font-size="15" fill="${C.dim}">${esc(c.status)}</text>
<text x="${P}" y="98" class="sans" font-size="32" font-weight="700" letter-spacing="-.8" fill="${C.text}">${esc(c.name)}</text>
${tagline.map((l, i) => `<text x="${P}" y="${134 + i * 26}" class="sans" font-size="18.5" fill="${C.faint}">${esc(l)}</text>`).join('\n')}
${metric}
<line x1="${P}" y1="249" x2="${W - P}" y2="249" stroke="${C.line}"/>
<text x="${P}" y="271" class="mono" font-size="15" fill="${C.dim}">${esc(stackLine)}</text>
${repoTag}`;
  return svg(W, H, `${c.name} (${c.status}, ${isPrivate ? 'private repo' : 'public repo'}): ${c.tagline}`, css, body);
}

// ---------------------------------------------------------------- button

/**
 * The one button, with SyncBot in its orb as on the site's launcher, doing
 * what it does there: a rest, then a gesture, round the whole shuffled bag.
 * The picture is wider and taller than the button so it has room to stroll
 * out, perch on top and run its lap round the orb.
 */
async function button(label, sub) {
  const M = 80, MY = 50, BW = 640, BH = 92;
  const W = BW + 2 * M, H = BH + 2 * MY, CX = M + 48, CY = MY + BH / 2, R = 31;
  const bot = await scene({ size: 36, orb: { x: CX, y: CY, d: 2 * R }, rest: GAP, order: ORDER, scope: 'sb' });
  const vars = `--text:${C.text};--night:${C.night};--signal:${C.signal};--signal-2:${C.signal2};--accent:${C.accent};--sans:${SANS}`;
  const css = `
  .ring{animation:spin 6s linear infinite;transform-origin:${CX}px ${CY}px} @keyframes spin{to{transform:rotate(360deg)}}
  .arrow{animation:nudge 1.6s ease-in-out infinite} @keyframes nudge{50%{transform:translateX(5px)}}
  ${bot.css}`;
  const body = `<defs>
  <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.signal}"/><stop offset=".55" stop-color="${C.signal}" stop-opacity=".2"/><stop offset="1" stop-color="${C.accent}"/></linearGradient>
</defs>
<rect x="${M + 0.5}" y="${MY + 0.5}" width="${BW - 1}" height="${BH - 1}" rx="${(BH - 1) / 2}" fill="${C.surface}" stroke="${C.line2}"/>
<circle cx="${CX}" cy="${CY}" r="${R}" fill="${C.night}"/>
<circle class="ring" cx="${CX}" cy="${CY}" r="${R}" fill="none" stroke="url(#ring)" stroke-width="2.5"/>
<text x="${M + 96}" y="${CY - 4}" class="sans" font-size="23" font-weight="700" fill="${C.text}">${esc(label)}</text>
<text x="${M + 96}" y="${CY + 21}" class="sans" font-size="16" fill="${C.faint}">${esc(sub)}</text>
<text class="arrow sans" x="${M + BW - 54}" y="${CY + 8}" font-size="26" fill="${C.signal}">→</text>
<foreignObject x="0" y="0" width="${W}" height="${H}"><div xmlns="http://www.w3.org/1999/xhtml" class="sb" style="position:relative;width:${W}px;height:${H}px;${vars}">${bot.html}</div></foreignObject>`;
  return svg(W, H, `${label}. ${sub}`, css, body);
}

// ---------------------------------------------------------------- main

const now = new Date();
const years = (now - new Date(profile.career_start)) / (365.25 * 86_400_000);
// SyncBot's gestures for today: a fresh shuffle each day, with the site's rest between them.
const ORDER = bag(Math.floor(now / 86_400_000));
const GAP = 4;

let live = null;
try {
  // PREVIEW_COMMITS stands in for the commit count on a computer without a GitHub token.
  const [act, commitCount, repos] = await Promise.all([
    activity(profile.login, profile.github_since),
    process.env.PREVIEW_COMMITS ? Number(process.env.PREVIEW_COMMITS) : commits(profile.login, profile.github_since),
    publicRepos(profile.login),
  ]);
  live = { ...act, commitCount, repos, loc: linesOfCode(profile.lines_of_code), years };
} catch (err) {
  // Keep yesterday's numbers rather than drawing wrong ones.
  console.warn(`Live numbers skipped: ${err.message}`);
}

await rm(join(OUT, 'stack.svg'), { force: true });
for (const [dir, look] of [['', DARK], ['light/', LIGHT]]) {
  C = look;
  await rm(join(OUT, dir, 'cards'), { recursive: true, force: true });
  await save(`${dir}hero.svg`, hero());
  for (const k of Object.keys(LOGOS)) await save(`${dir}badges/${k}.svg`, logoBadge(k));
  await save(`${dir}badges/ask.svg`, askBadge());
  await save(`${dir}experience.svg`, experience());
  await save(`${dir}stacks.svg`, stacks());
  await save(`${dir}loop.svg`, loop());
  await save(`${dir}ask.svg`, await button('Ask SyncBot anything about me', 'My AI answers from my profile and the live web'));
  for (const c of profile.cards) await save(`${dir}cards/${c.slug}.svg`, card(c));
  if (live) await save(`${dir}pulse.svg`, pulse(live));
}

console.log(live
  ? `Drew everything. ${live.commitCount} commits, ${live.active} active days, ${live.loc.toLocaleString('en-US')} lines.`
  : 'Drew everything except the live numbers.');
