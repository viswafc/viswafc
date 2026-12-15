import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import * as simpleIcons from 'simple-icons';
import subsetFont from 'subset-font';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_PATH = path.join(__dirname, 'data', 'github.json');
const CARDS_DIR = path.join(__dirname, 'cards');
const README_PATH = path.join(ROOT, 'README.md');
const PREVIEW_PATH = path.join(__dirname, 'preview.html');

const FONT_REG_PATH = path.join(ROOT, 'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2');
const FONT_BOLD_PATH = path.join(ROOT, 'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2');

// 5x7 pixel font for header name
const PIXEL_FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  ' ': ['000', '000', '000', '000', '000', '000', '000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '.': ['00', '00', '00', '00', '00', '11', '11']
};

const FALLBACK_ICONS = {
  linkedin:
    '<path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><rect x="2" y="9" width="4" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="4" cy="4" r="2" fill="none" stroke="currentColor" stroke-width="2"/>',
  visualstudiocode:
    '<path d="M16.5 3 21 5.2v13.6L16.5 21 3 14.5l2.2-1.8 11.3 5.3V6L5.2 11.3 3 9.5 16.5 3Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>'
};

const LANG_COLORS = {
  Python: '#10B981',
  JavaScript: '#A855F7',
  TypeScript: '#3B82F6',
  'C++': '#EC4899',
  C: '#6366F1',
  Java: '#F59E0B',
  HTML: '#EF4444',
  CSS: '#8B5CF6',
  Other: '#64748B'
};

function esc(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function seededRand(seedStr) {
  let h = crypto.createHash('sha256').update(seedStr).digest().readUInt32BE(0);
  return () => {
    h = (h * 1664525 + 1013904223) >>> 0;
    return h / 4294967296;
  };
}

function shortHash(text) {
  return crypto.createHash('sha1').update(text).digest('hex').slice(0, 7);
}

function getIconSvg(slug, color, size = 24) {
  const icon = Object.values(simpleIcons).find((i) => i.slug === slug);
  if (icon) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}" xmlns="http://www.w3.org/2000/svg"><path d="${icon.path}"/></svg>`;
  }
  const fb = FALLBACK_ICONS[slug];
  if (fb) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" style="color:${color}" xmlns="http://www.w3.org/2000/svg">${fb.replaceAll('currentColor', color)}</svg>`;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" xmlns="http://www.w3.org/2000/svg"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 9h6v6H9z"/></svg>`;
}

function generateSampleData(username) {
  const rand = seededRand(`sample-${username}-2026`);
  const weeks = [];
  const today = new Date('2026-12-15T00:00:00Z');
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() - 52 * 7 - start.getUTCDay());

  let total = 0;
  let longest = 0;
  let longestStart = null;
  let longestEnd = null;
  let run = 0;
  let runStart = null;

  for (let w = 0; w < 53; w++) {
    const days = [];
    for (let d = 0; d < 7; d++) {
      const dt = new Date(start);
      dt.setUTCDate(start.getUTCDate() + w * 7 + d);
      const iso = dt.toISOString().slice(0, 10);
      if (dt > today) {
        days.push({ date: iso, contributionCount: 0, weekday: d });
        continue;
      }
      // Create realistic streaks including a 23-day streak
      const inHighlightStreak = w >= 34 && w <= 37 && !(w === 34 && d < 2) && !(w === 37 && d > 3);
      const active = inHighlightStreak || rand() > 0.45;
      const count = active ? Math.floor(rand() * 8) + 1 : 0;
      total += count;
      if (count > 0) {
        if (run === 0) runStart = iso;
        run++;
        if (run > longest) {
          longest = run;
          longestStart = runStart;
          longestEnd = iso;
        }
      } else {
        run = 0;
        runStart = null;
      }
      days.push({ date: iso, contributionCount: count, weekday: d });
    }
    weeks.push({ contributionDays: days });
  }

  return {
    isSample: true,
    username,
    followers: 24,
    stats: {
      commits: 412,
      prs: 28,
      issues: 19,
      stars: 46,
      repos: 14
    },
    calendar: {
      totalContributions: total,
      weeks
    },
    streaks: {
      current: { count: 9, start: '2026-12-07', end: '2026-12-15' },
      longest: { count: longest, start: longestStart, end: longestEnd }
    },
    languages: [
      { name: 'Python', color: '#10B981', percent: 36 },
      { name: 'JavaScript', color: '#A855F7', percent: 24 },
      { name: 'C++', color: '#3B82F6', percent: 18 },
      { name: 'Java', color: '#F59E0B', percent: 13 },
      { name: 'C', color: '#6366F1', percent: 9 }
    ]
  };
}

async function buildFontCss(regBuf, boldBuf, textUsed) {
  const uniqueChars = Array.from(new Set((textUsed + ' 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.,:-/()[]->#@+$&').split(''))).join('');
  const [subReg, subBold] = await Promise.all([
    subsetFont(regBuf, uniqueChars, { targetFormat: 'woff2' }),
    subsetFont(boldBuf, uniqueChars, { targetFormat: 'woff2' })
  ]);
  return `
    @font-face {
      font-family: 'JetBrains Mono';
      font-style: normal;
      font-weight: 400;
      src: url(data:font/woff2;base64,${subReg.toString('base64')}) format('woff2');
    }
    @font-face {
      font-family: 'JetBrains Mono';
      font-style: normal;
      font-weight: 700;
      src: url(data:font/woff2;base64,${subBold.toString('base64')}) format('woff2');
    }
  `;
}

function wrapSvg({ width, height, title, fontCss, styles, body, theme }) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(title)}">
  <title>${esc(title)}</title>
  <style>
    ${fontCss}
    * { box-sizing: border-box; }
    text {
      font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
      fill: ${theme.text};
    }
    .muted { fill: ${theme.secondary}; }
    .accent { fill: ${theme.accent}; }
    .accent-alt { fill: ${theme.accentAlt}; }
    ${styles}
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
      }
      .anim-end { opacity: 1 !important; transform: none !important; }
    }
  </style>
  <defs>
    <linearGradient id="bg-grad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${theme.card}"/>
      <stop offset="72%" stop-color="${theme.card}"/>
      <stop offset="100%" stop-color="${theme.accent}" stop-opacity="0.06"/>
    </linearGradient>
  </defs>
  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="16" fill="${theme.card}" stroke="${theme.border}" stroke-width="2"/>
  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="16" fill="url(#bg-grad)"/>
  ${body}
</svg>
`;
}

async function computeAvatarGrid(config) {
  const imgPath = path.join(ROOT, config.avatar.file);
  const meta = await sharp(imgPath).metadata();
  const crop = config.avatar.crop;
  const extract = {
    left: Math.max(0, Math.round(crop.left * meta.width)),
    top: Math.max(0, Math.round(crop.top * meta.height)),
    width: Math.min(meta.width, Math.round(crop.width * meta.width)),
    height: Math.min(meta.height, Math.round(crop.height * meta.height))
  };

  const { data } = await sharp(imgPath)
    .extract(extract)
    .resize(40, 40, { fit: 'cover' })
    .grayscale()
    .normalise()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Return 40x40 normalized brightness 0..255
  return Array.from(data);
}

function buildNameGrid(name) {
  const upper = name.toUpperCase();
  const rows = 7;
  const cols = [];
  for (let i = 0; i < upper.length; i++) {
    const ch = PIXEL_FONT[upper[i]] || PIXEL_FONT[' '];
    const w = ch[0].length;
    for (let x = 0; x < w; x++) {
      const col = [];
      for (let y = 0; y < rows; y++) col.push(ch[y][x] === '1');
      cols.push(col);
    }
    if (i < upper.length - 1) {
      cols.push(Array(rows).fill(false));
    }
  }
  return cols;
}

function getPalette7(theme, isDark) {
  // 7 shades from empty background to strongest contrast
  if (isDark) {
    return [
      theme.squares[0], // 0: empty/wall
      '#24183D',        // 1: faint purple
      '#3B1F6E',        // 2: deep purple
      '#6D28D9',        // 3: mid purple
      '#10B981',        // 4: emerald
      '#4ADE80',        // 5: bright green
      '#A7F3D0'         // 6: highlight
    ];
  }
  return [
    theme.squares[0], // 0: empty/wall
    '#DDD6FE',        // 1: soft lavender
    '#A7F3D0',        // 2: soft mint
    '#34D399',        // 3: green
    '#10B981',        // 4: emerald
    '#7C3AED',        // 5: rich purple
    '#3B0764'         // 6: deep shadow
  ];
}

function renderHeaderCard({ config, theme, fontCss }) {
  // Full-width name pixel grid without avatar pattern
  const nameCols = buildNameGrid(config.shortName);
  const padCols = 4;
  const padRows = 2;
  const totalCols = Math.max(nameCols.length + padCols * 2, 54);
  const totalRows = 7 + padRows * 2;
  const gridX = 56;
  const gridY = 66;
  const cellStep = 21.4;
  const cellSize = 17.5;
  const rand = seededRand(`header-${config.username}`);

  let nameRects = '';
  for (let c = 0; c < totalCols; c++) {
    for (let r = 0; r < totalRows; r++) {
      const nc = c - padCols;
      const nr = r - padRows;
      const isName = nc >= 0 && nc < nameCols.length && nr >= 0 && nr < 7 && nameCols[nc][nr];
      const bgShade = theme.squares[Math.floor(rand() * 2)];
      const activeShade = (c + r) % 2 === 0 ? theme.accent : theme.squares[4];
      const px = (gridX + c * cellStep).toFixed(1);
      const py = (gridY + r * cellStep).toFixed(1);
      const delay = (c * 0.03 + r * 0.02).toFixed(3);

      if (isName) {
        nameRects += `<rect class="bg-sq" x="${px}" y="${py}" width="${cellSize}" height="${cellSize}" rx="3.5" fill="${bgShade}"/>`;
        nameRects += `<rect class="name-sq anim-end" x="${px}" y="${py}" width="${cellSize}" height="${cellSize}" rx="3.5" fill="${activeShade}" style="animation-delay:${delay}s"/>`;
      } else {
        nameRects += `<rect class="bg-sq anim-end" x="${px}" y="${py}" width="${cellSize}" height="${cellSize}" rx="3.5" fill="${bgShade}" opacity="0.65"/>`;
      }
    }
  }

  const styles = `
    @keyframes nameReveal {
      0%, 8% { opacity: 0.12; }
      22%, 44% { opacity: 1; filter: brightness(1); }
      52% { opacity: 1; filter: brightness(1.3); }
      60%, 84% { opacity: 1; filter: brightness(1); }
      93%, 100% { opacity: 0.12; }
    }
    .name-sq { animation: nameReveal 12s ease-in-out infinite; }
  `;

  const body = `
    <text x="56" y="46" font-size="13" font-weight="700" class="muted" letter-spacing="1.5">@${esc(config.username.toUpperCase())} // PROFILE</text>
    ${nameRects}
    <text x="56" y="330" font-size="22" font-weight="700">${esc(config.role)}</text>
    <text x="56" y="365" font-size="16" class="muted">${esc(config.location)}</text>
    <rect x="1032" y="349" width="14" height="14" rx="3" fill="${theme.accent}"/>
    <rect x="1052" y="349" width="14" height="14" rx="3" fill="${theme.accentAlt}"/>
    <text x="1076" y="361" font-size="13" class="muted">github.com/${esc(config.username)}</text>
  `;

  return wrapSvg({
    width: 1280,
    height: 400,
    title: `${config.shortName} GitHub Profile Header`,
    fontCss,
    styles,
    body,
    theme
  });
}

function renderAboutCard({ config, theme, fontCss }) {
  const rowH = 54;
  const startY = 88;
  const totalH = config.about.length * rowH;

  let commits = '';
  config.about.forEach((item, idx) => {
    const y = startY + idx * rowH;
    const hash = shortHash(`${item.message}-${item.date}`);
    const delay = (idx * 0.35).toFixed(2);
    const isHead = idx === 0;
    const dotColor = isHead ? theme.accentAlt : theme.accent;
    const headBadge = isHead ? `<text x="195" y="${y + 4}" font-size="13" font-weight="700" class="accent">(HEAD -&gt; main)</text>` : '';
    const msgX = isHead ? 335 : 195;

    commits += `
      <g class="commit-row anim-end" style="animation-delay:${delay}s">
        <rect x="53" y="${y - 7}" width="14" height="14" rx="3" fill="${dotColor}"/>
        <text x="86" y="${y + 4}" font-size="14" font-weight="700" class="accent">${hash}</text>
        ${headBadge}
        <text x="${msgX}" y="${y + 4}" font-size="15">${esc(item.message)}</text>
        <text x="1230" y="${y + 4}" font-size="13" class="muted" text-anchor="end">${esc(item.date)}</text>
      </g>
    `;
  });

  const styles = `
    @keyframes drawLine {
      0%, 3% { stroke-dashoffset: ${totalH}; }
      28%, 85% { stroke-dashoffset: 0; }
      94%, 100% { stroke-dashoffset: ${totalH}; }
    }
    @keyframes rowIn {
      0%, 5% { opacity: 0; transform: translateX(-10px); }
      18%, 85% { opacity: 1; transform: translateX(0); }
      94%, 100% { opacity: 0; transform: translateX(-10px); }
    }
    .branch-line { stroke-dasharray: ${totalH}; animation: drawLine 12s ease-in-out infinite; }
    .commit-row { animation: rowIn 12s ease-out infinite; }
  `;

  const body = `
    <text x="44" y="44" font-size="14" font-weight="700" class="muted" letter-spacing="1.5">$ git log --graph --oneline</text>
    <line class="branch-line anim-end" x1="60" y1="${startY}" x2="60" y2="${startY + (config.about.length - 1) * rowH}" stroke="${theme.border}" stroke-width="3" stroke-linecap="round"/>
    ${commits}
  `;

  return wrapSvg({
    width: 1280,
    height: 300,
    title: 'About - Git Log',
    fontCss,
    styles,
    body,
    theme
  });
}

function renderStackCard({ config, theme, fontCss }) {
  const cols = 8;
  const tileW = 136;
  const tileH = 104;
  const gapX = 15;
  const gapY = 16;
  const startX = 44;
  const startY = 72;

  let tiles = '';
  config.stack.slice(0, 16).forEach((tool, idx) => {
    const c = idx % cols;
    const r = Math.floor(idx / cols);
    const x = startX + c * (tileW + gapX);
    const y = startY + r * (tileH + gapY);
    const delay = (idx * 0.1).toFixed(2);
    const iconColor = idx % 2 === 0 ? theme.accent : theme.accentAlt;
    const iconSvg = getIconSvg(tool.slug, iconColor, 30);

    tiles += `
      <g class="tile anim-end" style="animation-delay:${delay}s">
        <rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="12" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1.5"/>
        <g transform="translate(${x + tileW / 2 - 15}, ${y + 22})">${iconSvg}</g>
        <text x="${x + tileW / 2}" y="${y + 82}" font-size="13" font-weight="700" text-anchor="middle">${esc(tool.name)}</text>
      </g>
    `;
  });

  const styles = `
    @keyframes flipTile {
      0%, 4% { opacity: 0; transform: scaleY(0.15); }
      16%, 85% { opacity: 1; transform: scaleY(1); }
      94%, 100% { opacity: 0; transform: scaleY(0.15); }
    }
    .tile { transform-box: fill-box; transform-origin: center; animation: flipTile 12s ease-out infinite; }
  `;

  const body = `
    <text x="44" y="44" font-size="14" font-weight="700" class="muted" letter-spacing="1.5">STACK // TOOLS &amp; TECHNOLOGIES</text>
    ${tiles}
  `;

  return wrapSvg({
    width: 1280,
    height: 320,
    title: 'Tech Stack',
    fontCss,
    styles,
    body,
    theme
  });
}

function renderStatsCard({ data, theme, fontCss }) {
  const items = [
    { label: 'Commits', val: data.stats.commits, color: theme.accent },
    { label: 'PRs', val: data.stats.prs, color: theme.accentAlt },
    { label: 'Issues', val: data.stats.issues, color: theme.accent },
    { label: 'Stars', val: data.stats.stars, color: theme.accentAlt },
    { label: 'Repos', val: data.stats.repos, color: theme.accent }
  ];

  const maxLog = Math.max(...items.map((i) => Math.log10(i.val + 1)), 1);
  const maxBlocks = 8;
  const baseY = 258;
  const colW = 72;
  const gap = 36;
  const startX = 62;
  const blockH = 18;
  const blockGap = 4;

  let towers = '';
  items.forEach((item, i) => {
    const x = startX + i * (colW + gap);
    const ratio = Math.log10(item.val + 1) / maxLog;
    const count = Math.max(1, Math.round(ratio * maxBlocks));

    for (let b = 0; b < count; b++) {
      const y = baseY - (b + 1) * (blockH + blockGap);
      const delay = (i * 0.14 + b * 0.08).toFixed(2);
      towers += `<rect class="drop-blk anim-end" x="${x}" y="${y}" width="${colW}" height="${blockH}" rx="4" fill="${item.color}" opacity="${(0.55 + (b / maxBlocks) * 0.45).toFixed(2)}" style="animation-delay:${delay}s"/>`;
    }

    const topY = baseY - count * (blockH + blockGap) - 10;
    const numDelay = (i * 0.14 + count * 0.08 + 0.08).toFixed(2);
    towers += `<text class="fade-num anim-end" x="${x + colW / 2}" y="${topY}" font-size="16" font-weight="700" text-anchor="middle" style="animation-delay:${numDelay}s">${item.val}</text>`;
    towers += `<text x="${x + colW / 2}" y="286" font-size="13" class="muted" text-anchor="middle">${item.label}</text>`;
  });

  const sampleBadge = data.isSample
    ? `<rect x="498" y="24" width="98" height="24" rx="6" fill="${theme.squares[0]}" stroke="${theme.border}"/><text x="547" y="40" font-size="11" class="muted" text-anchor="middle">Sample data</text>`
    : '';

  const styles = `
    @keyframes dropIn {
      0%, 4% { opacity: 0; transform: translateY(-28px); }
      16%, 85% { opacity: 1; transform: translateY(0); }
      94%, 100% { opacity: 0; transform: translateY(-28px); }
    }
    @keyframes fadeNum {
      0%, 8% { opacity: 0; }
      20%, 85% { opacity: 1; }
      94%, 100% { opacity: 0; }
    }
    .drop-blk { animation: dropIn 12s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
    .fade-num { animation: fadeNum 12s ease-out infinite; }
  `;

  const body = `
    <text x="34" y="42" font-size="14" font-weight="700" class="muted" letter-spacing="1.5">GITHUB STATS</text>
    ${sampleBadge}
    ${towers}
  `;

  return wrapSvg({
    width: 630,
    height: 320,
    title: 'GitHub Stats',
    fontCss,
    styles,
    body,
    theme
  });
}

function renderLanguagesCard({ data, theme, fontCss }) {
  const langs = data.languages.slice(0, 5);
  const sumPct = langs.reduce((s, l) => s + l.percent, 0) || 100;
  const counts = langs.map((l) => Math.round((l.percent / sumPct) * 100));
  const diff = 100 - counts.reduce((s, c) => s + c, 0);
  if (counts.length > 0) counts[0] += diff;

  const palette = [theme.squares[4], theme.squares[3], theme.squares[2], theme.squares[1], theme.accent];
  const cells = [];
  langs.forEach((l, idx) => {
    const color = palette[idx % palette.length];
    for (let k = 0; k < counts[idx]; k++) cells.push(color);
  });

  const gridX = 36;
  const gridY = 72;
  const step = 22;
  const size = 18;
  let squares = '';

  for (let i = 0; i < 100; i++) {
    const r = Math.floor(i / 10);
    const c = i % 10;
    const x = gridX + c * step;
    const y = gridY + r * step;
    const delay = (i * 0.022).toFixed(3);
    squares += `<rect class="lang-sq anim-end" x="${x}" y="${y}" width="${size}" height="${size}" rx="4" fill="${cells[i] || theme.squares[0]}" style="animation-delay:${delay}s"/>`;
  }

  let legend = '';
  langs.forEach((l, idx) => {
    const ly = 90 + idx * 40;
    const color = palette[idx % palette.length];
    legend += `
      <rect x="292" y="${ly - 12}" width="14" height="14" rx="3" fill="${color}"/>
      <text x="316" y="${ly}" font-size="15" font-weight="700">${esc(l.name)}</text>
      <text x="588" y="${ly}" font-size="14" class="muted" text-anchor="end">${l.percent}%</text>
    `;
  });

  const sampleBadge = data.isSample
    ? `<rect x="498" y="24" width="98" height="24" rx="6" fill="${theme.squares[0]}" stroke="${theme.border}"/><text x="547" y="40" font-size="11" class="muted" text-anchor="middle">Sample data</text>`
    : '';

  const styles = `
    @keyframes fillSq {
      0%, 4% { opacity: 0.12; transform: scale(0.5); }
      14%, 85% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0.12; transform: scale(0.5); }
    }
    .lang-sq { transform-box: fill-box; transform-origin: center; animation: fillSq 12s ease-out infinite; }
  `;

  const body = `
    <text x="34" y="42" font-size="14" font-weight="700" class="muted" letter-spacing="1.5">LANGUAGES // 1 SQUARE = 1%</text>
    ${sampleBadge}
    ${squares}
    ${legend}
  `;

  return wrapSvg({
    width: 630,
    height: 320,
    title: 'Languages Breakdown',
    fontCss,
    styles,
    body,
    theme
  });
}

function renderStreakCard({ data, theme, fontCss }) {
  const weeks = data.calendar.weeks.slice(-53);
  const longestStart = data.streaks.longest.start;
  const longestEnd = data.streaks.longest.end;

  const gridX = 44;
  const gridY = 128;
  const step = 15.8;
  const size = 12.5;
  let cells = '';
  let streakStep = 0;

  weeks.forEach((w, wi) => {
    w.contributionDays.forEach((d, di) => {
      const x = (gridX + wi * step).toFixed(1);
      const y = (gridY + di * step).toFixed(1);
      const c = d.contributionCount;
      let fill = theme.squares[0];
      if (c >= 7) fill = theme.squares[4];
      else if (c >= 4) fill = theme.squares[3];
      else if (c >= 2) fill = theme.squares[2];
      else if (c >= 1) fill = theme.squares[1];

      const inStreak = longestStart && longestEnd && d.date >= longestStart && d.date <= longestEnd;
      if (inStreak) {
        const delay = (1.1 + streakStep * 0.055).toFixed(3);
        streakStep++;
        cells += `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="2.5" fill="${fill}"/>`;
        cells += `<rect class="streak-sq anim-end" x="${x}" y="${y}" width="${size}" height="${size}" rx="2.5" fill="${theme.accent}" style="animation-delay:${delay}s"/>`;
      } else {
        const delay = (wi * 0.015).toFixed(3);
        cells += `<rect class="cal-sq anim-end" x="${x}" y="${y}" width="${size}" height="${size}" rx="2.5" fill="${fill}" style="animation-delay:${delay}s"/>`;
      }
    });
  });

  const sampleBadge = data.isSample
    ? `<rect x="1138" y="24" width="98" height="24" rx="6" fill="${theme.squares[0]}" stroke="${theme.border}"/><text x="1187" y="40" font-size="11" class="muted" text-anchor="middle">Sample data</text>`
    : '';

  const curRange = data.streaks.current.start ? `${data.streaks.current.start} -> ${data.streaks.current.end}` : 'No active streak';
  const longRange = data.streaks.longest.start ? `${data.streaks.longest.start} -> ${data.streaks.longest.end}` : 'N/A';

  const styles = `
    @keyframes calPop {
      0%, 3% { opacity: 0; }
      12%, 85% { opacity: 1; }
      94%, 100% { opacity: 0; }
    }
    @keyframes streakLit {
      0%, 10% { opacity: 0; transform: scale(0.6); }
      24%, 85% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.6); }
    }
    .cal-sq { animation: calPop 12s ease-out infinite; }
    .streak-sq { transform-box: fill-box; transform-origin: center; animation: streakLit 12s ease-out infinite; }
  `;

  const body = `
    <text x="44" y="44" font-size="14" font-weight="700" class="muted" letter-spacing="1.5">CONTRIBUTION STREAK // YEAR IN SQUARES</text>
    ${sampleBadge}
    <text x="44" y="88" font-size="26" font-weight="700">${data.calendar.totalContributions}</text>
    <text x="128" y="88" font-size="14" class="muted">contributions in the last year</text>
    ${cells}
    <rect x="920" y="128" width="316" height="62" rx="10" fill="${theme.squares[0]}" stroke="${theme.border}"/>
    <text x="940" y="154" font-size="13" class="muted">Current Streak</text>
    <text x="1216" y="156" font-size="20" font-weight="700" class="accent-alt" text-anchor="end">${data.streaks.current.count} days</text>
    <text x="940" y="176" font-size="11" class="muted">${esc(curRange)}</text>

    <rect x="920" y="204" width="316" height="62" rx="10" fill="${theme.squares[0]}" stroke="${theme.border}"/>
    <text x="940" y="230" font-size="13" class="muted">Longest Streak</text>
    <text x="1216" y="232" font-size="20" font-weight="700" class="accent" text-anchor="end">${data.streaks.longest.count} days</text>
    <text x="940" y="252" font-size="11" class="muted">${esc(longRange)}</text>
  `;

  return wrapSvg({
    width: 1280,
    height: 300,
    title: 'Contribution Streak',
    fontCss,
    styles,
    body,
    theme
  });
}

function getRepoTheme(theme, isDark) {
  if (isDark) {
    return {
      ...theme,
      card: '#110B1C',
      border: '#3B2366',
      accent: '#A855F7',
      accentAlt: '#C084FC',
      squares: ['#1B122E', '#4C1D95', '#6D28D9', '#9333EA', '#C084FC']
    };
  }
  return {
    ...theme,
    card: '#F8F5FE',
    border: '#D8C7F7',
    accent: '#7C3AED',
    accentAlt: '#9333EA',
    squares: ['#EDE5FB', '#DDD6FE', '#C4B5FD', '#8B5CF6', '#6D28D9']
  };
}

function renderProjectsHeadingCard({ theme, isDark, fontCss }) {
  const rTheme = getRepoTheme(theme, isDark);
  const purple = rTheme.accent;
  const purpleAlt = rTheme.accentAlt;
  let sqs = '';
  for (let i = 0; i < 8; i++) {
    const color = i % 2 === 0 ? purple : theme.accent;
    sqs += `<rect class="hd-sq anim-end" x="${1096 + i * 18}" y="31" width="13" height="13" rx="3" fill="${color}" style="animation-delay:${(i * 0.08).toFixed(2)}s"/>`;
  }
  const styles = `
    @keyframes hdPop {
      0%, 5% { opacity: 0.2; }
      20%, 85% { opacity: 1; }
      94%, 100% { opacity: 0.2; }
    }
    .hd-sq { animation: hdPop 12s ease-in-out infinite; }
  `;
  const body = `
    <rect x="44" y="30" width="14" height="14" rx="3" fill="${purple}"/>
    <text x="72" y="42" font-size="15" font-weight="700" letter-spacing="1.5">REPOSITORIES // FEATURED GRID</text>
    ${sqs}
  `;
  return wrapSvg({
    width: 1280,
    height: 76,
    title: 'Repositories Heading',
    fontCss,
    styles,
    body,
    theme: rTheme
  });
}

function renderProjectCard({ project, idx, theme, isDark, fontCss }) {
  const rTheme = getRepoTheme(theme, isDark);
  const purple = rTheme.accent;
  const purpleAlt = rTheme.accentAlt;
  const langColor = purple;
  let tagsSvg = '';
  let tx = 34;
  project.tags.slice(0, 3).forEach((tag) => {
    const w = tag.length * 8.5 + 22;
    tagsSvg += `
      <rect x="${tx}" y="156" width="${w}" height="26" rx="6" fill="${rTheme.squares[0]}" stroke="${rTheme.border}"/>
      <text x="${tx + w / 2}" y="173" font-size="12" fill="${purpleAlt}" text-anchor="middle">#${esc(tag)}</text>
    `;
    tx += w + 10;
  });

  // 3x3 decorative square grid in top right
  let corner = '';
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const active = (r + c + idx) % 2 === 0;
      const color = active ? ((r + c) % 3 === 0 ? theme.accent : c % 2 === 0 ? purple : purpleAlt) : rTheme.squares[0];
      const delay = ((r + c) * 0.12).toFixed(2);
      corner += `<rect class="prj-sq anim-end" x="${548 + c * 15}" y="${28 + r * 15}" width="11" height="11" rx="2.5" fill="${color}" style="animation-delay:${delay}s"/>`;
    }
  }

  // Word-wrap description into 2 lines max
  const words = project.description.split(' ');
  let line1 = '';
  let line2 = '';
  for (const w of words) {
    if ((line1 + ' ' + w).trim().length <= 52) line1 = (line1 + ' ' + w).trim();
    else line2 = (line2 + ' ' + w).trim();
  }

  const styles = `
    @keyframes prjPop {
      0%, 5% { opacity: 0.2; }
      20%, 85% { opacity: 1; }
      94%, 100% { opacity: 0.2; }
    }
    .prj-sq { animation: prjPop 12s ease-in-out infinite; }
  `;

  const body = `
    ${corner}
    <text x="34" y="48" font-size="22" font-weight="700">${esc(project.name)}</text>
    <text x="34" y="88" font-size="14" class="muted">${esc(line1)}</text>
    ${line2 ? `<text x="34" y="110" font-size="14" class="muted">${esc(line2)}</text>` : ''}
    <circle cx="42" cy="138" r="5" fill="${langColor}"/>
    <text x="56" y="142" font-size="13" font-weight="700">${esc(project.language)}</text>
    ${tagsSvg}
  `;

  return wrapSvg({
    width: 630,
    height: 210,
    title: `Project: ${project.name}`,
    fontCss,
    styles,
    body,
    theme: rTheme
  });
}

function renderLinkCard({ link, idx, theme, isDark, fontCss }) {
  const color = idx % 2 === 0 ? theme.accent : theme.accentAlt;
  const dotPurple = isDark ? '#A855F7' : '#7C3AED';
  const iconSvg = getIconSvg(link.slug, color, 26);

  const styles = `
    @keyframes lnkPulse {
      0%, 5% { opacity: 0.35; }
      22%, 85% { opacity: 1; }
      94%, 100% { opacity: 0.35; }
    }
    .lnk-dot { animation: lnkPulse 12s ease-in-out infinite; }
  `;

  const body = `
    <g transform="translate(26, 42)">${iconSvg}</g>
    <text x="68" y="48" font-size="18" font-weight="700">${esc(link.name)}</text>
    <text x="68" y="74" font-size="13" class="muted">${esc(link.handle)}</text>
    <rect class="lnk-dot anim-end" x="266" y="20" width="12" height="12" rx="3" fill="${dotPurple}"/>
  `;

  return wrapSvg({
    width: 300,
    height: 110,
    title: `Link: ${link.name}`,
    fontCss,
    styles,
    body,
    theme
  });
}

function renderFooterCard({ theme, fontCss }) {
  const blocks = 32;
  let bar = '';
  for (let i = 0; i < blocks; i++) {
    const x = 44 + i * 24;
    const delay = (i * 0.06).toFixed(2);
    const color = i % 3 === 0 ? theme.accentAlt : theme.accent;
    bar += `<rect x="${x}" y="76" width="18" height="18" rx="4" fill="${theme.squares[0]}"/>`;
    bar += `<rect class="bar-sq anim-end" x="${x}" y="76" width="18" height="18" rx="4" fill="${color}" style="animation-delay:${delay}s"/>`;
  }

  const styles = `
    @keyframes barFill {
      0%, 5% { opacity: 0; transform: scale(0.4); }
      22%, 85% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0; transform: scale(0.4); }
    }
    @keyframes doneText {
      0%, 24% { opacity: 0; }
      32%, 85% { opacity: 1; }
      94%, 100% { opacity: 0; }
    }
    .bar-sq { transform-box: fill-box; transform-origin: center; animation: barFill 12s ease-out infinite; }
    .done-txt { animation: doneText 12s ease-out infinite; }
  `;

  const body = `
    <text x="44" y="50" font-size="16" font-weight="700"><tspan class="accent-alt">$</tspan> git push origin main</text>
    ${bar}
    <text class="done-txt anim-end" x="1236" y="91" font-size="16" font-weight="700" class="accent" fill="${theme.accent}" text-anchor="end">Everything up-to-date</text>
  `;

  return wrapSvg({
    width: 1280,
    height: 130,
    title: 'Footer - Git Push',
    fontCss,
    styles,
    body,
    theme
  });
}

function pictureHtml(baseName, alt, widthAttr) {
  return `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${baseName}-dark.svg"><source media="(prefers-color-scheme: light)" srcset="profile/cards/${baseName}-light.svg"><img alt="${esc(alt)}" src="profile/cards/${baseName}-dark.svg" width="${widthAttr}"></picture>`;
}

function buildReadme(config) {
  const projectLinks = config.projects.map((p, i) => `<a href="${esc(p.url)}">${pictureHtml(`project-${i + 1}`, `${p.name}: ${p.description}`, '49%')}</a>`);
  const linkBtns = config.links.map((l, i) => `<a href="${esc(l.url)}">${pictureHtml(`link-${i + 1}`, `${l.name} (${l.handle})`, '23%')}</a>`).join(' ');

  return `<p align="center">
  ${pictureHtml('header', `${config.shortName} - ${config.role}`, '100%')}
</p>

<p align="center">
  ${pictureHtml('about', 'About me as a git log', '100%')}
</p>

<p align="center">
  ${pictureHtml('stack', 'Tech stack and tools', '100%')}
</p>

<p align="center">
  ${pictureHtml('stats', 'GitHub stats', '49%')}
  ${pictureHtml('languages', 'Most used languages', '49%')}
</p>

<p align="center">
  ${pictureHtml('streak', 'Contribution calendar and streak', '100%')}
</p>

<p align="center">
  ${pictureHtml('projects-heading', 'Featured repositories', '100%')}
</p>

<p align="center">
  ${projectLinks[0]}
  ${projectLinks[1]}
</p>

<p align="center">
  ${projectLinks[2]}
  ${projectLinks[3]}
</p>

<p align="center">
  ${linkBtns}
</p>

<p align="center">
  ${pictureHtml('footer', 'git push origin main - Everything up-to-date', '100%')}
</p>
`;
}

function buildPreviewHtml(config) {
  const renderSet = (mode) => {
    const projectGrid = config.projects
      .map((p, i) => `<a href="${esc(p.url)}" target="_blank"><img src="cards/project-${i + 1}-${mode}.svg" alt="${esc(p.name)}" /></a>`)
      .join('');
    const linksRow = config.links
      .map((l, i) => `<a href="${esc(l.url)}" target="_blank"><img src="cards/link-${i + 1}-${mode}.svg" alt="${esc(l.name)}" /></a>`)
      .join('');

    return `
      <div class="readme-frame ${mode}">
        <div class="badge">${mode.toUpperCase()} MODE PREVIEW (GitHub README width: 896px)</div>
        <img class="full" src="cards/header-${mode}.svg" alt="Header" />
        <img class="full" src="cards/about-${mode}.svg" alt="About" />
        <img class="full" src="cards/stack-${mode}.svg" alt="Stack" />
        <div class="pair">
          <img src="cards/stats-${mode}.svg" alt="Stats" />
          <img src="cards/languages-${mode}.svg" alt="Languages" />
        </div>
        <img class="full" src="cards/streak-${mode}.svg" alt="Streak" />
        <img class="full" src="cards/projects-heading-${mode}.svg" alt="Repositories" />
        <div class="pair">${projectGrid}</div>
        <div class="links-row">${linksRow}</div>
        <img class="full" src="cards/footer-${mode}.svg" alt="Footer" />
      </div>
    `;
  };

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(config.shortName)} — GitHub Profile Preview</title>
  <style>
    body { margin: 0; font-family: system-ui, sans-serif; background: #18181b; color: #f4f4f5; padding: 24px; }
    .controls { max-width: 920px; margin: 0 auto 20px; display: flex; gap: 12px; align-items: center; }
    button { padding: 8px 16px; border-radius: 8px; border: 1px solid #3f3f46; background: #27272a; color: #fff; cursor: pointer; font-weight: 600; }
    button.active { background: #10b981; border-color: #10b981; color: #052e16; }
    .readme-frame { max-width: 896px; margin: 0 auto 40px; padding: 28px; border-radius: 12px; display: flex; flex-direction: column; gap: 12px; }
    .readme-frame.dark { background: #0d1117; border: 1px solid #30363d; }
    .readme-frame.light { background: #ffffff; border: 1px solid #d0d7de; color: #1f2328; }
    .badge { font-size: 12px; font-weight: 700; opacity: 0.7; letter-spacing: 0.08em; margin-bottom: 4px; }
    img.full { width: 100%; height: auto; display: block; }
    .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .pair img, .pair a img { width: 100%; height: auto; display: block; }
    .links-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
    .links-row img { width: 100%; height: auto; display: block; }
    .hidden { display: none; }
  </style>
</head>
<body>
  <div class="controls">
    <strong>Profile Preview:</strong>
    <button id="btn-dark" class="active" onclick="show('dark')">Dark Mode</button>
    <button id="btn-light" onclick="show('light')">Light Mode</button>
    <button id="btn-both" onclick="show('both')">Both</button>
  </div>
  <div id="wrap-dark">${renderSet('dark')}</div>
  <div id="wrap-light" class="hidden">${renderSet('light')}</div>
  <script>
    function show(mode) {
      document.getElementById('wrap-dark').classList.toggle('hidden', mode === 'light');
      document.getElementById('wrap-light').classList.toggle('hidden', mode === 'dark');
      ['dark','light','both'].forEach(m => document.getElementById('btn-' + m).classList.toggle('active', m === mode));
    }
  </script>
</body>
</html>`;
}

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  let data;
  try {
    data = JSON.parse(await fs.readFile(DATA_PATH, 'utf8'));
    data.isSample = false;
  } catch {
    data = generateSampleData(config.username);
  }

  const [regBuf, boldBuf] = await Promise.all([
    fs.readFile(FONT_REG_PATH),
    fs.readFile(FONT_BOLD_PATH)
  ]);

  const allText = [
    config.username,
    config.shortName,
    config.role,
    config.location,
    ...config.about.map((a) => `${a.message} ${a.date}`),
    ...config.stack.map((s) => s.name),
    ...config.projects.map((p) => `${p.name} ${p.description} ${p.language} ${p.tags.join(' ')}`),
    ...config.links.map((l) => `${l.name} ${l.handle}`),
    ...data.languages.map((l) => l.name),
    'Sample data Current Streak Longest Streak Everything up-to-date git push origin main'
  ].join(' ');

  const fontCss = await buildFontCss(regBuf, boldBuf, allText);
  await fs.mkdir(CARDS_DIR, { recursive: true });

  const writes = [];
  for (const mode of ['light', 'dark']) {
    const isDark = mode === 'dark';
    const theme = config.colors[mode];
    const files = {
      [`header-${mode}.svg`]: renderHeaderCard({ config, theme, fontCss }),
      [`about-${mode}.svg`]: renderAboutCard({ config, theme, fontCss }),
      [`stack-${mode}.svg`]: renderStackCard({ config, theme, fontCss }),
      [`stats-${mode}.svg`]: renderStatsCard({ data, theme, fontCss }),
      [`languages-${mode}.svg`]: renderLanguagesCard({ data, theme, fontCss }),
      [`streak-${mode}.svg`]: renderStreakCard({ data, theme, fontCss }),
      [`projects-heading-${mode}.svg`]: renderProjectsHeadingCard({ theme, isDark, fontCss }),
      [`footer-${mode}.svg`]: renderFooterCard({ theme, fontCss })
    };

    config.projects.forEach((project, idx) => {
      files[`project-${idx + 1}-${mode}.svg`] = renderProjectCard({ project, idx, theme, isDark, fontCss });
    });

    config.links.forEach((link, idx) => {
      files[`link-${idx + 1}-${mode}.svg`] = renderLinkCard({ link, idx, theme, isDark, fontCss });
    });

    for (const [name, content] of Object.entries(files)) {
      writes.push(fs.writeFile(path.join(CARDS_DIR, name), content, 'utf8'));
    }
  }

  writes.push(fs.writeFile(README_PATH, buildReadme(config), 'utf8'));
  writes.push(fs.writeFile(PREVIEW_PATH, buildPreviewHtml(config), 'utf8'));
  await Promise.all(writes);

  console.log(`Rendered ${Object.keys(config.projects).length * 2 + Object.keys(config.links).length * 2 + 16} SVG cards to profile/cards/, updated README.md, and wrote profile/preview.html.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
