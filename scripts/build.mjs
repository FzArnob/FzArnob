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

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'assets');
const profile = JSON.parse(await readFile(join(ROOT, 'profile.json'), 'utf8'));

// ---------------------------------------------------------------- the look
// The same values as the site's default theme (styles/base.css).

const C = {
  night: '#07090d', surface: '#0d1118', raise: '#121925',
  line: 'rgba(232,238,246,.09)', line2: 'rgba(232,238,246,.16)',
  text: '#e9edf3', dim: '#c3ccd9', faint: '#9ba8ba',
  signal: '#00d3b4', signal2: '#5ff0d9', accent: '#fd2155',
};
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
    if (rr() < 0.08) sparks.push(`<circle class="spark" cx="${r1(px)}" cy="${r1(py)}" r="${r2(r + 0.4)}" fill="#ffffff" style="--t:${r1(2 + rr() * 3)}s;--d:${r1(2.2 + rr() * 4)}s"/>`);
  }
  // An inner dotted ring, turning the other way.
  const inner = `<circle class="spin-back" cx="${OX}" cy="${OY}" r="${R - 44}" fill="none" stroke="${C.line2}" stroke-width="1.2" stroke-dasharray="2 9" stroke-linecap="round"/>`;

  // The steps of the loop around the ring, top first, clockwise; each lights up as the comet reaches it.
  const L = profile.loop.length;
  const nodes = profile.loop.map((word, i) => {
    const ang = -Math.PI / 2 + (i / L) * Math.PI * 2;
    const nx = OX + Math.cos(ang) * R, ny = OY + Math.sin(ang) * R;
    const lx = OX + Math.cos(ang) * (R + 30), ly = OY + Math.sin(ang) * (R + 30) + 5;
    const anchor = Math.abs(Math.cos(ang)) < 0.2 ? 'middle' : Math.cos(ang) > 0 ? 'start' : 'end';
    const at = (i / L) * 100;
    const on = i === 0 ? `0%,4%{fill:${C.signal};opacity:1} 9%,91%{fill:${C.faint};opacity:.75} 96%,100%{fill:${C.signal};opacity:1}`
      : `0%,${r1(at - 5)}%{fill:${C.faint};opacity:.75} ${r1(at)}%,${r1(at + 4)}%{fill:${C.signal};opacity:1} ${r1(at + 9)}%,100%{fill:${C.faint};opacity:.75}`;
    css += `\n  .n${i}{animation:n${i} ${T}s linear 2s infinite} @keyframes n${i}{${on}}`;
    css += `\n  .k${i}{animation:k${i} ${T}s linear 2s infinite} @keyframes k${i}{${on.replace(/fill:[^;]+;/g, '')}}`;
    return `<circle class="k${i}" cx="${r1(nx)}" cy="${r1(ny)}" r="5" fill="${C.night}" stroke="${C.signal}" stroke-width="2" opacity=".75"/>
  <text class="n${i} mono" x="${r1(lx)}" y="${r1(ly)}" text-anchor="${anchor}" font-size="15" letter-spacing="1" fill="${C.faint}">${esc(word)}</text>`;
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
  const comet = `<g class="comet">${tail}<circle cx="${OX}" cy="${OY - R}" r="9" fill="${C.signal}" fill-opacity=".25"/><circle cx="${OX}" cy="${OY - R}" r="4.2" fill="#ffffff"/></g>`;

  // Text on the left: kicker, headline rising line by line, the meta line, the loop.
  const X = 72;
  const lines = profile.headline.map((line, i) => `<text class="rise sans" style="--d:${r2(0.35 + i * 0.14)}s" x="${X - 3}" y="${214 + i * 74}" font-size="64" font-weight="700" letter-spacing="-2.2" fill="${C.text}">${highlight(line)}</text>`);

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
<g class="rise" style="--d:.1s">${kicker(X, 120, profile.kicker, 14)}</g>
${lines.join('\n')}
<text class="rise sans" style="--d:.85s" x="${X}" y="${214 + profile.headline.length * 74 - 10}" font-size="19" fill="${C.faint}">${esc(profile.meta)}</text>`;
  return svg(W, H, `${profile.name}. ${profile.headline.map(plain).join(' ')} ${profile.meta}`, css, body);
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
  days.sort((a, b) => a.date.localeCompare(b.date));
  const total = days.reduce((s, d) => s + d.count, 0);
  const active = days.filter((d) => d.count > 0).length;
  const weeks = [];
  for (const d of days) (weeks[d.week] ||= []).push(d.count);
  const weekly = weeks.filter(Boolean).map((w) => w.reduce((a, b) => a + b, 0));
  let longest = 0, run = 0;
  for (const d of days) { run = d.count ? run + 1 : 0; longest = Math.max(longest, run); }
  return { total, weekly, longest, active };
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

// ---------------------------------------------------------------- live numbers

function pulse(data) {
  const W = 1280, H = 250, P = 48;
  const { loc, contrib, repos, years, drawn } = data;
  const stats = [
    { value: `${(loc / 1e6).toFixed(2)}`, unit: 'M', label: profile.lines_of_code.label },
    { value: contrib.total.toLocaleString('en-US'), label: 'contributions this year' },
    { value: `${contrib.active}`, label: `active days · ${repos} public repos` },
    { value: years.toFixed(1), unit: 'yrs', label: 'shipping software' },
  ];
  const colW = (W - 2 * P) / stats.length;
  const css = `
  .bar{transform-box:fill-box;transform-origin:50% 100%;animation:grow 1s ${EASE} both}
  @keyframes grow{from{transform:scaleY(0)}}
  .live{animation:live 1.8s ease-in-out infinite} @keyframes live{50%{opacity:.2}}
  .in{animation:in .9s ${EASE} var(--d) both} @keyframes in{from{transform:translateY(14px);opacity:0}}`;

  const cols = stats.map((s, i) => {
    const x = P + i * colW;
    const sep = i ? `<line x1="${r1(x - 24)}" y1="74" x2="${r1(x - 24)}" y2="150" stroke="${C.line}"/>` : '';
    return `${sep}<g class="in" style="--d:${r2(0.1 + i * 0.1)}s">
    <text x="${r1(x)}" y="122" class="sans" font-size="52" font-weight="700" letter-spacing="-1.6" fill="${C.text}">${esc(s.value)}${s.unit ? `<tspan dx="5" font-size="24" font-weight="600" letter-spacing="0" fill="${C.signal}">${esc(s.unit)}</tspan>` : ''}</text>
    <text x="${r1(x)}" y="150" class="sans" font-size="15" fill="${C.faint}">${esc(s.label)}</text>
  </g>`;
  }).join('\n');

  const weeks = contrib.weekly.slice(-53);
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
${kicker(P, 48, 'Live on GitHub', 13)}
<circle class="live" cx="${r1(P + 38 + 'LIVE ON GITHUB'.length * (13 * 0.61 + 2.6) + 10)}" cy="43.5" r="4" fill="${C.signal}"/>
<text x="${W - P}" y="48" text-anchor="end" class="mono" font-size="13" fill="${C.faint}">redrawn ${esc(drawn)}</text>
${cols}
${bars}`;
  return svg(W, H, `Live on GitHub: ${stats.map((s) => `${s.value}${s.unit || ''} ${s.label}`).join('; ')}`, css, body);
}

// ---------------------------------------------------------------- project cards

const LIVE = /^(In use|Live|Released)/;

function card(c) {
  const W = 600, H = 270, P = 34;
  const tagline = wrap(c.tagline, 17, W - 2 * P, 3);
  const group = (profile.groups[c.group] || c.group);
  const dot = LIVE.test(c.status) ? C.signal : C.accent;
  const statusW = textWidth(c.status, 13, { mono: true });

  let metric = '';
  if (c.metric) {
    const vw = textWidth(c.metric.value, 26, { bold: true });
    const label = wrap(c.metric.label, 15, W - 2 * P - vw - 12, 1)[0];
    metric = `<text x="${P}" y="212" class="sans" font-size="26" font-weight="700" letter-spacing="-.5" fill="${C.signal}">${esc(c.metric.value)}<tspan dx="10" font-size="15" font-weight="400" letter-spacing="0" fill="${C.faint}">${esc(label)}</tspan></text>`;
  }

  const isPrivate = c.repo === 'private';
  const repoLabel = isPrivate ? 'private repo' : 'source ↗';
  const repoW = textWidth(repoLabel, 13, { mono: true }) + (isPrivate ? 18 : 0);
  const repoTag = isPrivate
    ? `<g transform="translate(${r1(W - P - repoW)} 233.5)"><rect x=".5" y="6" width="10" height="8" rx="1.6" fill="${C.faint}"/><path d="M2.6 6V4.2a2.9 2.9 0 0 1 5.8 0V6" fill="none" stroke="${C.faint}" stroke-width="1.5"/></g>
<text x="${W - P}" y="246" text-anchor="end" class="mono" font-size="13" fill="${C.faint}">${repoLabel}</text>`
    : `<text x="${W - P}" y="246" text-anchor="end" class="mono" font-size="13" fill="${C.signal}">${repoLabel}</text>`;

  // The stack as one quiet mono line, as many as fit.
  let stack = '';
  for (const chip of c.chips) {
    const next = stack ? `${stack}  ·  ${chip}` : chip;
    if (textWidth(next, 13, { mono: true }) > W - 2 * P - repoW - 24) break;
    stack = next;
  }

  const css = `
  .pulse{animation:pulse 2.4s ease-out infinite;transform-box:fill-box;transform-origin:center}
  @keyframes pulse{0%{transform:scale(1);opacity:.6} 80%,100%{transform:scale(2.8);opacity:0}}`;

  const body = `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="20" fill="${C.surface}" stroke="${C.line2}"/>
<rect x="${P}" y="0" width="56" height="2" fill="${C.signal}"/>
${kicker(P, 42, group, 12)}
<circle class="pulse" cx="${r1(W - P - statusW - 12)}" cy="37.5" r="3.5" fill="${dot}"/><circle cx="${r1(W - P - statusW - 12)}" cy="37.5" r="3.5" fill="${dot}"/>
<text x="${W - P}" y="42" text-anchor="end" class="mono" font-size="13" fill="${C.dim}">${esc(c.status)}</text>
<text x="${P}" y="92" class="sans" font-size="30" font-weight="700" letter-spacing="-.8" fill="${C.text}">${esc(c.name)}</text>
${tagline.map((l, i) => `<text x="${P}" y="${126 + i * 24}" class="sans" font-size="17" fill="${C.faint}">${esc(l)}</text>`).join('\n')}
${metric}
<line x1="${P}" y1="226" x2="${W - P}" y2="226" stroke="${C.line}"/>
<text x="${P}" y="246" class="mono" font-size="13" fill="${C.dim}">${esc(stack)}</text>
${repoTag}`;
  return svg(W, H, `${c.name} (${c.status}, ${isPrivate ? 'private repo' : 'public repo'}): ${c.tagline}`, css, body);
}

// ---------------------------------------------------------------- stack

function stack() {
  const W = 1280, P = 48, labelW = 270, rowH = 62;
  const n = profile.stack.length;
  const H = 70 + n * rowH + 20;
  const cyc = n * 0.8 + 1.6;
  let css = '';
  const rows = profile.stack.map((layer, i) => {
    const y = 70 + i * rowH;
    // A pulse climbs the stack: Data lights first, Ship last.
    const k = n - 1 - i;
    const a = r1(((k * 0.8) / cyc) * 100), b = r1(((k * 0.8 + 0.8) / cyc) * 100);
    css += `\n  .s${i}{animation:s${i} ${r1(cyc)}s ease-in-out infinite} @keyframes s${i}{0%,${a}%{opacity:.25} ${r1((+a + +b) / 2)}%{opacity:1} ${b}%,100%{opacity:.25}}`;
    let tools = '';
    for (const t of layer.tools) {
      const next = tools ? `${tools}  ·  ${t}` : t;
      if (textWidth(next, 15, { mono: true }) > W - 2 * P - labelW) break;
      tools = next;
    }
    return `${i ? `<line x1="${P}" y1="${y}" x2="${W - P}" y2="${y}" stroke="${C.line}"/>` : ''}
<circle class="s${i}" cx="${P + 5}" cy="${y + rowH / 2}" r="4" fill="${C.signal}"/>
<text x="${P + 24}" y="${y + rowH / 2 + 6}" class="sans" font-size="18" font-weight="600" fill="${C.text}">${esc(layer.title)}</text>
<text x="${P + labelW}" y="${y + rowH / 2 + 5}" class="mono" font-size="15" fill="${C.dim}">${esc(tools)}</text>`;
  }).join('\n');
  const body = `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="24" fill="${C.night}" stroke="${C.line2}"/>
${kicker(P, 46, 'The stack, top to bottom', 13)}
${rows}`;
  return svg(W, H, `My stack: ${profile.stack.map((l) => `${l.title}: ${l.tools.join(', ')}`).join('. ')}`, css, body);
}

// ---------------------------------------------------------------- button

function button(label, sub) {
  const W = 640, H = 84;
  const css = `
  .ring{animation:spin 6s linear infinite;transform-origin:44px 42px} @keyframes spin{to{transform:rotate(360deg)}}
  .arrow{animation:nudge 1.6s ease-in-out infinite} @keyframes nudge{50%{transform:translateX(5px)}}`;
  const body = `<defs>
  <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.signal}"/><stop offset="1" stop-color="${C.accent}"/></linearGradient>
</defs>
<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="${(H - 1) / 2}" fill="${C.surface}" stroke="${C.line2}"/>
<circle class="ring" cx="44" cy="42" r="21" fill="none" stroke="url(#ring)" stroke-width="2.5"/>
<rect x="33" y="33" width="22" height="17" rx="5" fill="${C.text}"/>
<circle cx="40" cy="41.5" r="2.2" fill="${C.night}"/><circle cx="48" cy="41.5" r="2.2" fill="${C.night}"/>
<rect x="42.5" y="27" width="3" height="6" rx="1.5" fill="${C.signal}"/>
<text x="80" y="${H / 2 - 3}" class="sans" font-size="21" font-weight="700" fill="${C.text}">${esc(label)}</text>
<text x="80" y="${H / 2 + 19}" class="sans" font-size="14" fill="${C.faint}">${esc(sub)}</text>
<text class="arrow sans" x="${W - 54}" y="${H / 2 + 8}" font-size="26" fill="${C.signal}">→</text>`;
  return svg(W, H, `${label}. ${sub}`, css, body);
}

// ---------------------------------------------------------------- main

const now = new Date();
const drawn = now.toLocaleDateString('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', year: 'numeric' });
const years = (now - new Date(profile.career_start)) / (365.25 * 86_400_000);

let live = null;
try {
  const [contrib, repos] = await Promise.all([contributions(profile.login), publicRepos(profile.login)]);
  live = { contrib, repos, loc: linesOfCode(profile.lines_of_code), years, drawn };
} catch (err) {
  // Keep yesterday's numbers rather than drawing wrong ones.
  console.warn(`Live numbers skipped: ${err.message}`);
}

await rm(join(OUT, 'cards'), { recursive: true, force: true });
await save('hero.svg', hero());
await save('stack.svg', stack());
await save('ask.svg', button('Ask SyncBot anything about me', 'The AI on fzarnob.com answers from my profile and the live web'));
for (const c of profile.cards) await save(`cards/${c.slug}.svg`, card(c));
if (live) await save('pulse.svg', pulse(live));

console.log(live
  ? `Drew everything. ${live.contrib.total} contributions, ${live.contrib.active} active days, ${live.loc.toLocaleString('en-US')} lines.`
  : 'Drew everything except the live numbers.');
