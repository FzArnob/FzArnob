// SyncBot as it is on fzarnob.com, for a picture that cannot run scripts.
//
// On the site, SyncBot rests a few seconds, then plays one of its gestures
// (wave, hop, stroll, sleep...), drawn from a shuffled bag so every gesture
// comes round before any repeats and never the same one twice in a row. The
// site does that with a timer that puts a class such as .act-wave on the
// robot; the gestures themselves are CSS (scripts/syncbot.css, copied from
// the site).
//
// A README picture has no timer, so this lays one round of the bag out on a
// single repeating timeline: every gesture's animations are moved to the
// moment its turn comes, joined per part and per property into one long
// animation, with the robot at rest (and blinking) in between. The bag is
// shuffled again each time the picture is redrawn.

import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Each gesture and how long it runs, in ms (BOT_ACTS in ui/Icons.tsx). */
export const ACTS = {
  wave: 2800, hop: 2000, stroll: 6400, sleep: 6800, sit: 6000, spin: 2000, look: 4600, dance: 4400,
  signal: 3800, stretch: 4000, think: 4600, perch: 6000, orbit: 4600, groove: 4400, notice: 3600, peek: 5000,
};

/** The little marks some gestures make (BOT_FX in ui/Icons.tsx). */
const FX = { sleep: ['z', 'z', 'Z'], signal: ['', '', ''], think: ['?', '!'], groove: ['♪', '♫', '♪'], notice: ['!'] };

// ---------------------------------------------------------------- reading the CSS

/** Top-level blocks: { head, body }, braces matched. */
function blocks(text) {
  const out = [];
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf('{', i);
    if (open < 0) break;
    let depth = 1, j = open + 1;
    while (depth && j < text.length) {
      if (text[j] === '{') depth++;
      else if (text[j] === '}') depth--;
      j++;
    }
    out.push({ head: text.slice(i, open).trim(), body: text.slice(open + 1, j - 1) });
    i = j;
  }
  return out;
}

/** Splits on a separator outside brackets. */
function split(text, sep) {
  const out = [];
  let depth = 0, cur = '';
  for (const ch of text) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    if (depth === 0 && (sep === ' ' ? /\s/.test(ch) : ch === sep)) {
      if (cur.trim()) out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const declarations = (body) => split(body, ';').map((d) => {
  const k = d.indexOf(':');
  return [d.slice(0, k).trim(), d.slice(k + 1).replace(/\s*!important/, '').trim()];
});

function keyframes(body) {
  const at = new Map();
  for (const { head, body: b } of blocks(body)) {
    const d = declarations(b);
    const tf = d.find(([k]) => k === 'animation-timing-function')?.[1];
    for (const o of head.split(',')) {
      const s = o.trim();
      const off = s === 'from' ? 0 : s === 'to' ? 1 : parseFloat(s) / 100;
      const f = at.get(off) || { off, props: {}, tf: undefined };
      for (const [k, v] of d) if (k !== 'animation-timing-function') f.props[k] = v;
      if (tf) f.tf = tf;
      at.set(off, f);
    }
  }
  return [...at.values()].sort((a, b) => a.off - b.off);
}

const TIMING = /^(linear|ease|ease-in|ease-out|ease-in-out|step-start|step-end|cubic-bezier\(.*\)|steps\(.*\))$/;

function animations(value) {
  if (value === 'none') return [];
  return split(value, ',').map((part) => {
    const a = { name: null, dur: 0, delay: 0, count: 1, dir: 'normal', fill: 'none', tf: 'ease' };
    let times = 0;
    for (const t of split(part, ' ')) {
      if (/^-?[\d.]+m?s$/.test(t)) {
        const v = t.endsWith('ms') ? parseFloat(t) / 1000 : parseFloat(t);
        if (times++ === 0) a.dur = v; else a.delay = v;
      } else if (TIMING.test(t)) a.tf = t;
      else if (/^(infinite|[\d.]+)$/.test(t)) a.count = t === 'infinite' ? Infinity : parseFloat(t);
      else if (/^(normal|reverse|alternate|alternate-reverse)$/.test(t)) a.dir = t;
      else if (/^(forwards|backwards|both)$/.test(t)) a.fill = t;
      else if (!/^(running|paused|none)$/.test(t)) a.name = t;
    }
    return a;
  });
}

/** An easing run backwards, as an alternate iteration plays it. */
function reversed(tf) {
  const named = { ease: [0.25, 0.1, 0.25, 1], 'ease-in': [0.42, 0, 1, 1], 'ease-out': [0, 0, 0.58, 1], 'ease-in-out': [0.42, 0, 0.58, 1] };
  const m = tf.match(/^cubic-bezier\(([^)]*)\)$/);
  const p = named[tf] || (m && m[1].split(',').map(Number));
  if (!p) return tf;
  const [x1, y1, x2, y2] = p;
  return `cubic-bezier(${+(1 - x2).toFixed(3)}, ${+(1 - y2).toFixed(3)}, ${+(1 - x1).toFixed(3)}, ${+(1 - y1).toFixed(3)})`;
}

/** A gesture's selector, as the part it moves when nothing marks the gesture any more. */
function target(sel, act) {
  let s = sel
    .replace(/:has\(\.act-[a-z]+\)/g, '')
    .replace(/\.bot\.act-[a-z]+/g, '.bot')
    .replace(/\.bot\[class\*='act-'\]/g, '.bot')
    .replace(/\.act-[a-z]+/g, '.bot');
  if (act) s = s.replace(/\.bot-fx(?![-\w])/g, `.bot-fx-${act}`);
  return s.replace(/\s+/g, ' ').trim();
}

/** What a part shows when no gesture moves it. */
function rest(part, prop) {
  if (prop === 'opacity') return /bot-fx|::after/.test(part) ? '0' : '1';
  if (prop === 'background') return /bot-eye/.test(part) ? 'var(--glow)' : /bot-arm/.test(part) ? 'var(--limb)' : 'var(--ink)';
  if (prop === 'box-shadow') return /bot-eye/.test(part) ? '0 0 0.9em color-mix(in srgb, var(--glow) 70%, transparent)' : 'none';
  if (prop === 'transform-origin') return '50% 50%';
  return 'none'; // transform, clip-path
}

// ---------------------------------------------------------------- the scene

let parsed;
async function load() {
  if (parsed) return parsed;
  const text = (await readFile(join(dirname(fileURLToPath(import.meta.url)), 'syncbot.css'), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
  const frames = {}, base = [], acts = [], idle = {};
  // Only the robot on its button: not the chat's empty state, hover, the
  // thinking look, the retro look, or the reduced-motion rule (added below).
  const skip = /agent-empty-bot|agent-is-|data-theme|:hover|is-waving|is-busy|focus-visible/;
  for (const { head, body } of blocks(text)) {
    if (head.startsWith('@keyframes')) { frames[head.split(/\s+/)[1]] = keyframes(body); continue; }
    if (head.startsWith('@')) continue;
    const decls = declarations(body);
    for (const sel of split(head, ',')) {
      if (skip.test(sel)) continue;
      const act = (sel.match(/\.act-([a-z]+)/) || sel.match(/\.bot-fx-([a-z]+)/) || [])[1];
      if (act || sel.includes("[class*='act-']")) acts.push({ act: act || '*', part: target(sel, act), sel, decls });
      else {
        const anim = decls.find(([k]) => k === 'animation');
        if (anim) idle[target(sel)] = animations(anim[1]);
        base.push({ sel, decls: decls.filter(([k]) => k !== 'animation') });
      }
    }
  }
  parsed = { frames, base, acts, idle };
  return parsed;
}

/** One round of the bag, as the site draws it, from a seeded shuffle. */
export function bag(seed) {
  let s = seed >>> 0;
  const rand = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const all = Object.keys(ACTS);
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all;
}

/**
 * The robot standing in its orb, playing a round of gestures with a rest
 * before each. Returns the CSS and the HTML (for a foreignObject) under a
 * class of its own. `size` is the robot's height in px, as BotMark's.
 */
export async function scene({ size = 36, orb, rest: gap = 4, order, scope = 'sb' }) {
  const { frames, base, acts, idle } = await load();
  const EPS = 0.004;

  // When each gesture plays.
  let t = 0;
  const turns = order.map((act) => {
    t += gap;
    const turn = { act, S: t, D: ACTS[act] / 1000 };
    t += turn.D;
    return turn;
  });
  const T = t + 0.6; // a moment's rest before the round starts again

  // Each part's gestures: its animations and its own settings, per gesture.
  const byPart = new Map();
  for (const r of acts) {
    if (!byPart.has(r.part)) byPart.set(r.part, []);
    byPart.get(r.part).push(r);
  }
  const specsFor = (part, act) => {
    const rules = (byPart.get(part) || []).filter((r) => r.act === act);
    let specs = null, delay = null;
    for (const r of rules) for (const [k, v] of r.decls) {
      if (k === 'animation') specs = animations(v);
      if (k === 'animation-delay') delay = parseFloat(v);
    }
    // A mark that only sets its delay takes the rest from the rule for all its marks.
    if (!specs && delay !== null) {
      const parent = part.replace(/:nth-child\(\d+\)$/, '');
      for (const r of (byPart.get(parent) || []).filter((x) => x.act === act)) for (const [k, v] of r.decls) if (k === 'animation') specs = animations(v);
    }
    if (specs && delay !== null) specs = specs.map((s) => ({ ...s, delay }));
    return specs || [];
  };
  const originFor = (part, act) => {
    let v = null;
    for (const r of byPart.get(part) || []) {
      if (r.act !== '*' && r.act !== act) continue;
      for (const [k, val] of r.decls) if (k === 'transform-origin' && (r.act === act || v === null)) v = val;
    }
    return v;
  };

  // Settings a gesture gives a part that only it uses (a mark's place, the
  // ledge's shape) stay on all the time; they show only while it plays.
  const fixed = [];
  for (const r of acts) {
    const own = r.decls.filter(([k]) => !k.startsWith('animation') && k !== 'transform-origin');
    if (own.length) fixed.push({ sel: r.part, decls: own });
  }

  // The tracks: per part and property, every point in time it has a value.
  const tracks = new Map(); // `${part}|${prop}` -> { part, prop, pts, windows }
  const track = (part, prop) => {
    const k = `${part}|${prop}`;
    if (!tracks.has(k)) tracks.set(k, { part, prop, pts: [], windows: [] });
    return tracks.get(k);
  };
  for (const turn of turns) {
    const { act, S, D } = turn;
    for (const part of byPart.keys()) {
      for (const spec of specsFor(part, act)) {
        const kf = frames[spec.name];
        if (!kf) continue;
        const props = new Set(kf.flatMap((f) => Object.keys(f.props)));
        for (const prop of props) {
          const base0 = rest(part, prop);
          const fr = kf.filter((f) => prop in f.props).map((f) => ({ off: f.off, v: f.props[prop], tf: f.tf }));
          if (fr[0].off > 0) fr.unshift({ off: 0, v: base0 });
          if (fr[fr.length - 1].off < 1) fr.push({ off: 1, v: base0 });
          const tr = track(part, prop);
          tr.windows.push([S, S + D]);
          const start = S + spec.delay;
          const iters = spec.count === Infinity ? Math.ceil((D - spec.delay) / spec.dur) : spec.count;
          const back = spec.fill === 'backwards' || spec.fill === 'both';
          const fwd = spec.fill === 'forwards' || spec.fill === 'both';
          const pts = [{ t: S, v: back ? fr[0].v : base0, tf: 'linear' }];
          if (spec.delay > EPS) pts.push({ t: start - EPS, v: back ? fr[0].v : base0, tf: 'linear' });
          let last = fr[fr.length - 1].v;
          for (let i = 0; i < iters; i++) {
            const rev = spec.dir === 'reverse' || (spec.dir === 'alternate' && i % 2 === 1) || (spec.dir === 'alternate-reverse' && i % 2 === 0);
            const seq = rev
              ? fr.map((f, k) => ({ off: 1 - f.off, v: f.v, tf: k > 0 ? reversed(fr[k - 1].tf || spec.tf) : 'linear' })).reverse()
              : fr.map((f) => ({ off: f.off, v: f.v, tf: f.tf || spec.tf }));
            for (const f of seq) pts.push({ t: start + (i + f.off) * spec.dur, v: f.v, tf: f.tf });
            last = seq[seq.length - 1].v;
          }
          const end = start + iters * spec.dur;
          if (fwd) pts.push({ t: S + D - EPS, v: last, tf: 'linear' });
          pts.push({ t: Math.min(end, S + D) + EPS, v: base0, tf: 'linear' });
          tr.pts.push(...pts.filter((p) => p.t <= S + D + EPS));
        }
      }
      // Where a gesture turns a part about a point of its own.
      const origin = originFor(part, act);
      if (origin) {
        const tr = track(part, 'transform-origin');
        tr.pts.push({ t: S, v: origin, tf: 'linear' }, { t: S + D, v: origin, tf: 'linear' });
      }
    }
  }

  // At rest: the eyes blink (once, then a double blink), as on the site.
  for (const [part, specs] of Object.entries(idle)) {
    for (const spec of specs) {
      const kf = frames[spec.name];
      if (!kf) continue;
      for (const prop of new Set(kf.flatMap((f) => Object.keys(f.props)))) {
        const tr = track(part, prop);
        const busy = tr.windows.slice().sort((a, b) => a[0] - b[0]);
        const gaps = [];
        let from = 0;
        for (const [a, b] of busy) { if (a > from) gaps.push([from, a]); from = Math.max(from, b); }
        if (from < T) gaps.push([from, T]);
        for (const [a, b] of gaps) {
          for (let c = Math.floor(a / spec.dur); c * spec.dur < b; c++) {
            for (const f of kf) {
              if (!(prop in f.props)) continue;
              const at = (c + f.off) * spec.dur;
              if (at > a + 2 * EPS && at < b - 2 * EPS) tr.pts.push({ t: at, v: f.props[prop], tf: f.tf || spec.tf });
            }
          }
        }
      }
    }
  }

  // Each track as one animation over the whole round.
  let css = '';
  const lists = new Map();
  let n = 0;
  for (const tr of tracks.values()) {
    const base0 = tr.prop === 'transform-origin' ? null : rest(tr.part, tr.prop);
    const pts = tr.pts.slice().sort((a, b) => a.t - b.t);
    if (base0 !== null) {
      if (!pts.length || pts[0].t > EPS) pts.unshift({ t: 0, v: base0, tf: 'linear' });
      if (pts[pts.length - 1].t < T - EPS) pts.push({ t: T, v: base0, tf: 'linear' });
    }
    let prev = -1;
    const lines = [];
    for (const p of pts) {
      let pct = Math.max(0, Math.min(100, (p.t / T) * 100));
      if (pct <= prev) pct = prev + 0.0005;
      if (pct > 100) continue;
      prev = pct;
      lines.push(`${+pct.toFixed(4)}%{${tr.prop}:${p.v};animation-timing-function:${p.tf || 'linear'}}`);
    }
    const name = `${scope}-${n++}`;
    css += `@keyframes ${name}{${lines.join('')}}\n`;
    if (!lists.has(tr.part)) lists.set(tr.part, []);
    lists.get(tr.part).push(`${name} ${+T.toFixed(3)}s linear infinite`);
  }

  const sc = (sel) => `.${scope} ${sel.replace(/^\s*/, '')}`;
  const rules = [
    ...base.map((r) => `${sc(r.sel)}{${r.decls.map(([k, v]) => `${k}:${v}`).join(';')}}`),
    ...fixed.map((r) => `${sc(r.sel)}{${r.decls.map(([k, v]) => `${k}:${v}`).join(';')}}`),
    ...[...lists].map(([part, list]) => `${sc(part)}{animation:${list.join(',')}}`),
    `@media (prefers-reduced-motion: reduce){.${scope} *,.${scope} *::after{animation:none !important}}`,
  ];

  const s = size / 19.5;
  const marks = Object.entries(FX).map(([act, bs]) => `<span class="bot-fx bot-fx-${act}">${bs.map((b) => `<b>${b}</b>`).join('')}</span>`).join('');
  const html = `<div class="agent-launcher-orb" style="position:absolute;left:${orb.x - orb.d / 2}px;top:${orb.y - orb.d / 2}px;width:${orb.d}px;height:${orb.d}px;display:grid;place-items:center;border-radius:50%"><span class="bot" style="font-size:${+s.toFixed(4)}px;--gx:-0.6;--gy:-0.8"><span class="bot-upper"><i class="bot-antenna"></i><i class="bot-head"></i><i class="bot-eye l"></i><i class="bot-eye r"></i></span><span class="bot-mid"><i class="bot-arm l"></i><i class="bot-arm r"></i><i class="bot-torso"></i></span><i class="bot-leg l"></i><i class="bot-leg r"></i>${marks}</span></div>`;
  return { css: `${css}${rules.join('\n')}`, html, T, turns };
}
