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

const FALLBACK_ICONS = {
  linkedin:
    '<path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><rect x="2" y="9" width="4" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="4" cy="4" r="2" fill="none" stroke="currentColor" stroke-width="2"/>'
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

function getIconSvg(slug, color, size = 18) {
  const icon = Object.values(simpleIcons).find((i) => i.slug === slug);
  if (icon) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}" xmlns="http://www.w3.org/2000/svg"><path d="${icon.path}"/></svg>`;
  }
  const fb = FALLBACK_ICONS[slug];
  if (fb) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">${fb.replaceAll('currentColor', color)}</svg>`;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" xmlns="http://www.w3.org/2000/svg"><rect x="4" y="4" width="16" height="16" rx="3"/></svg>`;
}

function generateSampleData(username) {
  const rand = seededRand(`ink-seal-${username}-2026`);
  const weeks = [];
  const today = new Date('2026-12-16T00:00:00Z');
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() - 52 * 7 - start.getUTCDay());

  let total = 0;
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
      const active = rand() > 0.72;
      const count = active ? Math.floor(rand() * 6) + 1 : 0;
      total += count;
      days.push({ date: iso, contributionCount: count, weekday: d });
    }
    weeks.push({ contributionDays: days });
  }

  return {
    isSample: true,
    username,
    followers: 1,
    stats: {
      commits: 184,
      prs: 12,
      issues: 6,
      stars: 1,
      repos: 18
    },
    calendar: {
      totalContributions: total,
      weeks
    },
    languages: [
      { name: 'TypeScript', percent: 44 },
      { name: 'JavaScript', percent: 28 },
      { name: 'Python', percent: 18 },
      { name: 'Java', percent: 10 }
    ],
    repoMap: {}
  };
}

async function buildFontCss(regBuf, boldBuf, textUsed) {
  const uniqueChars = Array.from(
    new Set((textUsed + ' 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.,:-/()[]->#@+$&*;').split(''))
  ).join('');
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

async function buildAvatarDataUri(config) {
  const imgPath = path.join(ROOT, config.avatar.file);
  const meta = await sharp(imgPath).metadata();
  const crop = config.avatar.crop;
  const extract = {
    left: Math.max(0, Math.round(crop.left * meta.width)),
    top: Math.max(0, Math.round(crop.top * meta.height)),
    width: Math.min(meta.width, Math.round(crop.width * meta.width)),
    height: Math.min(meta.height, Math.round(crop.height * meta.height))
  };

  const buf = await sharp(imgPath)
    .extract(extract)
    .resize(220, 220, { fit: 'cover' })
    .grayscale()
    .modulate({ brightness: 1.02 })
    .jpeg({ quality: 86 })
    .toBuffer();

  return `data:image/jpeg;base64,${buf.toString('base64')}`;
}

function wrapSvg({ width, height, title, fontCss, styles = '', body, theme, radius = 12 }) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(title)}">
  <title>${esc(title)}</title>
  <style>
    ${fontCss}
    * { box-sizing: border-box; }
    .mono { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; }
    .serif { font-family: Georgia, 'Times New Roman', Times, serif; }
    text { fill: ${theme.text}; }
    .muted { fill: ${theme.secondary}; }
    ${styles}
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
      }
    }
  </style>
  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="${radius}" fill="${theme.card}" stroke="${theme.border}" stroke-width="1.5"/>
  ${body}
</svg>
`;
}

function renderHeroCard({ config, data, theme, avatarUri, fontCss }) {
  const primaryCraft = data.languages?.[0]?.name || 'TypeScript';
  const stackSummary = data.languages?.slice(0, 3).map((l) => l.name).join(' · ') || config.stackLine;

  const styles = `
    @keyframes sealPulse {
      0%, 100% { opacity: 0.92; }
      50% { opacity: 1; }
    }
    .seal-anim { animation: sealPulse 6s ease-in-out infinite; }
  `;

  const body = `
    <defs>
      <clipPath id="avatar-clip">
        <circle cx="1012" cy="134" r="56"/>
      </clipPath>
    </defs>

    <!-- Subtle organic wave in lower-right of hero upper panel -->
    <path d="M 780 262 C 890 198, 995 250, 1110 194 C 1175 162, 1235 182, 1278 168 L 1278 262 Z" fill="${theme.surface}" opacity="0.65"/>

    <!-- Top monograph bar -->
    <text x="28" y="34" font-size="11" class="mono muted" letter-spacing="1.4">MONOGRAPH SCROLL · @${esc(config.username.toUpperCase())}</text>
    <text x="1252" y="34" font-size="11" class="mono muted" text-anchor="end">github.com/${esc(config.username)}</text>
    <line x1="20" y1="50" x2="1260" y2="50" stroke="${theme.border}" stroke-width="1"/>

    <!-- Left identity block -->
    <rect x="28" y="76" width="8" height="8" rx="1.5" fill="${theme.coral}"/>
    <text x="44" y="84" font-size="12" font-weight="700" class="mono muted" letter-spacing="1.4">${esc(config.displayName)} · ${esc(config.location)}</text>

    <text x="28" y="156" font-size="66" font-weight="700" class="serif" letter-spacing="-1">${esc(config.shortName)}<tspan fill="${theme.coral}">.</tspan></text>
    <text x="28" y="196" font-size="19" font-style="italic" class="serif muted">${esc(config.tagline)}</text>

    <text x="28" y="244" font-size="12" class="mono muted">STACK · ${esc(config.stackLine)}</text>

    <!-- Right portrait + red seal stamp -->
    <circle cx="1012" cy="134" r="58" fill="${theme.surface}" stroke="${theme.coral}" stroke-width="2" stroke-opacity="0.7"/>
    <image href="${avatarUri}" x="956" y="78" width="112" height="112" clip-path="url(#avatar-clip)" preserveAspectRatio="xMidYMid slice"/>

    <g class="seal-anim" transform="translate(1118, 78)">
      <rect x="0" y="0" width="82" height="82" rx="8" fill="${theme.coral}"/>
      <rect x="6" y="6" width="70" height="70" rx="5" fill="none" stroke="${theme.card}" stroke-width="1.8"/>
      <path d="M22 20 V62 M41 20 V62 M60 20 V42 M22 41 H60 M41 28 H54 M22 52 H34" stroke="${theme.card}" stroke-width="2.2" stroke-linecap="round"/>
      <text x="41" y="102" font-size="10" font-weight="700" class="mono" fill="${theme.coral}" text-anchor="middle" letter-spacing="1.8">${esc(config.sealLabel)}</text>
    </g>

    <!-- Horizontal & vertical dividers for 4-column stat strip -->
    <line x1="20" y1="262" x2="1260" y2="262" stroke="${theme.border}" stroke-width="1"/>
    <line x1="330" y1="262" x2="330" y2="368" stroke="${theme.border}" stroke-width="1"/>
    <line x1="640" y1="262" x2="640" y2="368" stroke="${theme.border}" stroke-width="1"/>
    <line x1="950" y1="262" x2="950" y2="368" stroke="${theme.border}" stroke-width="1"/>

    <!-- Col 1: Public Repos -->
    <rect x="28" y="284" width="7" height="7" rx="1" fill="${theme.coral}"/>
    <text x="42" y="291" font-size="10.5" font-weight="700" class="mono muted" letter-spacing="1.2">PUBLIC REPOS</text>
    <text x="28" y="326" font-size="26" font-weight="700" class="serif">${data.stats.repos}</text>
    <text x="28" y="350" font-size="11.5" class="mono muted">${esc(stackSummary)}</text>

    <!-- Col 2: Total Stars -->
    <rect x="354" y="284" width="7" height="7" rx="1" fill="${theme.teal}"/>
    <text x="368" y="291" font-size="10.5" font-weight="700" class="mono muted" letter-spacing="1.2">TOTAL STARS</text>
    <text x="354" y="326" font-size="26" font-weight="700" class="serif">${data.stats.stars}</text>
    <text x="354" y="350" font-size="11.5" class="mono muted">Verified Open Source</text>

    <!-- Col 3: Followers -->
    <rect x="664" y="284" width="7" height="7" rx="1" fill="${theme.gold}"/>
    <text x="678" y="291" font-size="10.5" font-weight="700" class="mono muted" letter-spacing="1.2">FOLLOWERS</text>
    <text x="664" y="326" font-size="26" font-weight="700" class="serif">${data.followers}</text>
    <text x="664" y="350" font-size="11.5" class="mono muted">${esc(config.location)}</text>

    <!-- Col 4: Primary Craft -->
    <rect x="974" y="284" width="7" height="7" rx="1" fill="${theme.gold}"/>
    <text x="988" y="291" font-size="10.5" font-weight="700" class="mono muted" letter-spacing="1.2">PRIMARY CRAFT</text>
    <text x="974" y="326" font-size="24" font-weight="700" class="serif">${esc(primaryCraft)}</text>
    <text x="974" y="350" font-size="11.5" class="mono muted">Seal Monograph</text>
  `;

  return wrapSvg({
    width: 1280,
    height: 370,
    title: `${config.shortName} Monograph Hero`,
    fontCss,
    styles,
    body,
    theme
  });
}

function renderPill({ width, label, filled, theme, fontCss, dotColor }) {
  const bg = filled ? theme.coral : theme.card;
  const txtColor = filled ? '#14110F' : theme.text;
  const dot = filled ? '#14110F' : dotColor || theme.coral;
  const stroke = filled ? theme.coral : theme.border;

  const body = `
    <rect x="1" y="1" width="${width - 2}" height="42" rx="8" fill="${bg}" stroke="${stroke}" stroke-width="1.5"/>
    <rect x="16" y="18" width="8" height="8" rx="1.5" fill="${dot}"/>
    <text x="34" y="27" font-size="13.5" font-weight="700" class="mono" fill="${txtColor}">${esc(label)}</text>
  `;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${width}" height="44" viewBox="0 0 ${width} 44" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(label)}">
  <title>${esc(label)}</title>
  <style>${fontCss} .mono { font-family: 'JetBrains Mono', ui-monospace, monospace; }</style>
  ${body}
</svg>
`;
}

function renderSectionBar({ leftText, rightText, theme, fontCss }) {
  const body = `
    <rect x="14" y="17" width="16" height="16" rx="3" fill="none" stroke="${theme.coral}" stroke-width="1.5"/>
    <rect x="18" y="21" width="8" height="8" rx="1.5" fill="${theme.coral}"/>
    <text x="42" y="31" font-size="16" font-weight="700" class="serif" letter-spacing="0.5">${esc(leftText)}</text>
    <text x="1260" y="30" font-size="11.5" class="mono muted" text-anchor="end" letter-spacing="1">${esc(rightText)}</text>
  `;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="1280" height="50" viewBox="0 0 1280 50" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(leftText)}">
  <title>${esc(leftText)}</title>
  <style>
    ${fontCss}
    .mono { font-family: 'JetBrains Mono', ui-monospace, monospace; }
    .serif { font-family: Georgia, 'Times New Roman', Times, serif; }
    text { fill: ${theme.text}; }
    .muted { fill: ${theme.secondary}; }
  </style>
  <line x1="0" y1="49" x2="1280" y2="49" stroke="${theme.border}" stroke-width="1"/>
  ${body}
</svg>
`;
}

function renderRepoCard({ project, liveRepo, theme, fontCss }) {
  const accent = theme[project.accentKey] || theme.coral;
  const language = liveRepo?.language || project.language;
  const stars = liveRepo?.stars ?? project.stars ?? 0;
  const forks = liveRepo?.forks ?? project.forks ?? 0;
  const desc = liveRepo?.description || project.description;

  // Word-wrap description into 2 lines
  const words = desc.split(' ');
  let line1 = '';
  let line2 = '';
  for (const w of words) {
    if ((line1 + ' ' + w).trim().length <= 54) line1 = (line1 + ' ' + w).trim();
    else line2 = (line2 + ' ' + w).trim();
  }

  const body = `
    <!-- Colored top accent stripe -->
    <path d="M 10 2 H 620" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>

    <!-- Top-left folio & top-right square badge -->
    <text x="28" y="34" font-size="11.5" font-weight="700" class="mono" fill="${accent}" letter-spacing="1.2">${esc(project.folio)} · ${esc(language.toUpperCase())}</text>
    <rect x="582" y="20" width="20" height="20" rx="3" fill="none" stroke="${accent}" stroke-width="1.5"/>
    <rect x="588" y="26" width="8" height="8" rx="1.5" fill="${accent}"/>

    <!-- Repo title & description -->
    <text x="28" y="76" font-size="25" font-weight="700" class="serif">${esc(project.name)}</text>
    <text x="28" y="110" font-size="14" class="mono muted">${esc(line1)}</text>
    ${line2 ? `<text x="28" y="132" font-size="14" class="mono muted">${esc(line2)}</text>` : ''}

    <!-- Bottom divider & metadata -->
    <line x1="28" y1="166" x2="602" y2="166" stroke="${theme.border}" stroke-width="1"/>
    <text x="28" y="190" font-size="12" class="mono muted">${esc(language)} · ★ ${stars} · Forks ${forks} · OSS</text>
  `;

  return wrapSvg({
    width: 630,
    height: 210,
    title: `${project.folio}: ${project.name}`,
    fontCss,
    body,
    theme,
    radius: 10
  });
}

function renderSpaceShooterCard({ config, data, theme, fontCss }) {
  const weeks = data.calendar.weeks.slice(-46);
  const gridX = 86;
  const gridY = 64;
  const stepX = 24.4;
  const stepY = 20;
  const sq = 16;

  let grid = '';
  const activeCols = [];
  weeks.forEach((w, wi) => {
    let colActive = false;
    w.contributionDays.forEach((d, di) => {
      const x = (gridX + wi * stepX).toFixed(1);
      const y = (gridY + di * stepY).toFixed(1);
      const c = d.contributionCount;
      let fill = theme.squares[0];
      if (c >= 6) fill = theme.squares[4];
      else if (c >= 4) fill = theme.squares[3];
      else if (c >= 2) fill = theme.squares[2];
      else if (c >= 1) fill = theme.squares[1];
      if (c > 0) colActive = true;
      grid += `<rect x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.5" fill="${fill}"/>`;
    });
    if (colActive) activeCols.push(wi);
  });

  const targetCount = Math.min(16, Math.max(activeCols.length, 4));

  const styles = `
    @keyframes shipPatrol {
      0%, 100% { transform: translateX(120px); }
      25% { transform: translateX(460px); }
      50% { transform: translateX(880px); }
      75% { transform: translateX(620px); }
    }
    @keyframes laserShot {
      0%, 8% { opacity: 0; transform: translateY(0); }
      15% { opacity: 1; transform: translateY(-20px); }
      55% { opacity: 0.9; transform: translateY(-135px); }
      65%, 100% { opacity: 0; transform: translateY(-145px); }
    }
    .ship-group { animation: shipPatrol 14s ease-in-out infinite; }
    .laser { animation: laserShot 2.8s linear infinite; }
  `;

  const body = `
    <!-- Header -->
    <rect x="26" y="22" width="12" height="12" rx="2" fill="none" stroke="${theme.coral}" stroke-width="1.4"/>
    <rect x="29" y="25" width="6" height="6" rx="1" fill="${theme.coral}"/>
    <text x="48" y="33" font-size="12" font-weight="700" class="mono" letter-spacing="1.2">SPACE SHOOTER</text>
    <text x="1254" y="33" font-size="11" class="mono muted" text-anchor="end">@${esc(config.username)} · LIVE SVG</text>

    <!-- Weekday labels -->
    <text x="44" y="76" font-size="10.5" class="mono muted">MON</text>
    <text x="44" y="116" font-size="10.5" class="mono muted">WED</text>
    <text x="44" y="156" font-size="10.5" class="mono muted">FRI</text>

    <!-- Contribution grid -->
    ${grid}

    <!-- Subtle ground curve -->
    <path d="M 86 248 Q 360 232 640 248 T 1200 244" stroke="${theme.border}" stroke-width="1.5" fill="none"/>

    <!-- Animated Ship + Laser -->
    <g class="ship-group">
      <rect class="laser" x="14" y="210" width="4" height="12" rx="2" fill="${theme.coral}"/>
      <path d="M 16 218 L 28 242 L 20 240 L 16 245 L 12 240 L 4 242 Z" fill="${theme.text}"/>
      <rect x="13" y="232" width="6" height="5" rx="1" fill="${theme.coral}"/>
    </g>

    <!-- Bottom bar -->
    <rect x="26" y="276" width="8" height="8" rx="1.5" fill="${theme.coral}"/>
    <text x="42" y="284" font-size="10.5" class="mono muted" letter-spacing="1">GITSKINS GRAPHQL · INK &amp; SEAL · ${targetCount} TARGETS</text>

    <text x="1090" y="284" font-size="10.5" class="mono muted" text-anchor="end">SCORE ${data.calendar.totalContributions}</text>
    <text x="1142" y="284" font-size="10.5" class="mono muted" text-anchor="end">LESS</text>
    <rect x="1150" y="274" width="11" height="11" rx="2" fill="${theme.squares[0]}"/>
    <rect x="1164" y="274" width="11" height="11" rx="2" fill="${theme.squares[1]}"/>
    <rect x="1178" y="274" width="11" height="11" rx="2" fill="${theme.squares[2]}"/>
    <rect x="1192" y="274" width="11" height="11" rx="2" fill="${theme.squares[3]}"/>
    <rect x="1206" y="274" width="11" height="11" rx="2" fill="${theme.squares[4]}"/>
    <text x="1224" y="284" font-size="10.5" class="mono muted">MORE</text>
  `;

  return wrapSvg({
    width: 1280,
    height: 304,
    title: 'Contribution Activity - Space Shooter',
    fontCss,
    styles,
    body,
    theme,
    radius: 10
  });
}

function renderLinkCard({ link, idx, theme, fontCss }) {
  const accentKeys = ['coral', 'teal', 'gold', 'coral'];
  const dotColor = theme[accentKeys[idx % accentKeys.length]];
  const iconSvg = getIconSvg(link.slug, theme.text, 22);

  const body = `
    <g transform="translate(22, 30)">${iconSvg}</g>
    <text x="58" y="38" font-size="16" font-weight="700" class="serif">${esc(link.name)}</text>
    <text x="58" y="60" font-size="12" class="mono muted">${esc(link.handle)}</text>
    <rect x="272" y="16" width="10" height="10" rx="2" fill="${dotColor}"/>
  `;

  return wrapSvg({
    width: 300,
    height: 82,
    title: `Link: ${link.name}`,
    fontCss,
    body,
    theme,
    radius: 10
  });
}

function pictureHtml(baseName, alt, widthAttr) {
  return `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${baseName}-dark.svg"><source media="(prefers-color-scheme: light)" srcset="profile/cards/${baseName}-light.svg"><img alt="${esc(alt)}" src="profile/cards/${baseName}-dark.svg" width="${widthAttr}"></picture>`;
}

function buildReadme(config) {
  const firstRepo = config.projects[0];
  const projectLinks = config.projects.map(
    (p, i) => `<a href="${esc(p.url)}">${pictureHtml(`project-${i + 1}`, `${p.folio}: ${p.name}`, '49%')}</a>`
  );
  const linkBtns = config.links
    .map((l, i) => `<a href="${esc(l.url)}">${pictureHtml(`link-${i + 1}`, `${l.name} (${l.handle})`, '23%')}</a>`)
    .join(' ');

  return `<p align="center">
  ${pictureHtml('hero', `${config.shortName} - ${config.tagline}`, '100%')}
</p>

<p align="left">
  <a href="https://github.com/${esc(config.username)}">${pictureHtml('pill-1', `@${config.username}`, '15%')}</a>
  <a href="${esc(firstRepo.url)}">${pictureHtml('pill-2', firstRepo.name, '33%')}</a>
  <a href="https://github.com/${esc(config.username)}?tab=repositories">${pictureHtml('pill-3', 'Repositories', '22%')}</a>
</p>

<p align="center">
  ${pictureHtml('projects-heading', 'Selected Repositories', '100%')}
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
  ${pictureHtml('activity-heading', 'Contribution Activity', '100%')}
</p>

<p align="center">
  ${pictureHtml('shooter', 'Space Shooter Contribution Activity', '100%')}
</p>

<p align="center">
  ${linkBtns}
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
        <img class="full" src="cards/hero-${mode}.svg" alt="Hero" />
        <div class="pills">
          <img src="cards/pill-1-${mode}.svg" alt="User Pill" />
          <img src="cards/pill-2-${mode}.svg" alt="Featured Repo Pill" />
          <img src="cards/pill-3-${mode}.svg" alt="Repos Count Pill" />
        </div>
        <img class="full" src="cards/projects-heading-${mode}.svg" alt="Selected Repositories" />
        <div class="pair">${projectGrid}</div>
        <img class="full" src="cards/activity-heading-${mode}.svg" alt="Contribution Activity" />
        <img class="full" src="cards/shooter-${mode}.svg" alt="Space Shooter" />
        <div class="links-row">${linksRow}</div>
      </div>
    `;
  };

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(config.shortName)} — Monograph Profile Preview</title>
  <style>
    body { margin: 0; font-family: system-ui, sans-serif; background: #0d0e11; color: #f5efe6; padding: 24px; }
    .readme-frame { max-width: 896px; margin: 0 auto 32px; padding: 28px; border-radius: 12px; display: flex; flex-direction: column; gap: 14px; }
    .readme-frame.dark { background: #101113; border: 1px solid #262320; }
    .readme-frame.light { background: #ffffff; border: 1px solid #d0d7de; }
    img.full { width: 100%; height: auto; display: block; }
    .pills { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    .pills img { height: 34px; width: auto; }
    .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .pair img, .pair a img { width: 100%; height: auto; display: block; }
    .links-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
    .links-row img { width: 100%; height: auto; display: block; }
  </style>
</head>
<body>
  ${renderSet('dark')}
  ${renderSet('light')}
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

  const [regBuf, boldBuf, avatarUri] = await Promise.all([
    fs.readFile(FONT_REG_PATH),
    fs.readFile(FONT_BOLD_PATH),
    buildAvatarDataUri(config)
  ]);

  const allText = [
    config.username,
    config.shortName,
    config.displayName,
    config.location,
    config.tagline,
    config.stackLine,
    config.sealLabel,
    ...config.projects.map((p) => `${p.folio} ${p.name} ${p.description} ${p.language}`),
    ...config.links.map((l) => `${l.name} ${l.handle}`),
    ...data.languages.map((l) => l.name),
    'MONOGRAPH SCROLL PUBLIC REPOS TOTAL STARS FOLLOWERS PRIMARY CRAFT SELECTED REPOSITORIES VERIFIED REPOS CONTRIBUTION ACTIVITY SPACE SHOOTER LIVE SVG GITSKINS GRAPHQL INK SEAL TARGETS SCORE LESS MORE'
  ].join(' ');

  const fontCss = await buildFontCss(regBuf, boldBuf, allText);

  // Clean old SVG cards first so no stale files remain
  await fs.mkdir(CARDS_DIR, { recursive: true });
  const existing = await fs.readdir(CARDS_DIR);
  await Promise.all(existing.filter((f) => f.endsWith('.svg')).map((f) => fs.unlink(path.join(CARDS_DIR, f))));

  const firstProject = config.projects[0];
  const firstStars = data.repoMap?.[firstProject.name]?.stars ?? firstProject.stars ?? 0;
  const pill2Label = `${firstProject.name} ★ ${firstStars}`;
  const pill3Label = `${data.stats.repos} Repositories`;

  const writes = [];
  for (const mode of ['light', 'dark']) {
    const theme = config.colors[mode];
    const files = {
      [`hero-${mode}.svg`]: renderHeroCard({ config, data, theme, avatarUri, fontCss }),
      [`pill-1-${mode}.svg`]: renderPill({ width: 146, label: `@${config.username}`, filled: true, theme, fontCss }),
      [`pill-2-${mode}.svg`]: renderPill({
        width: Math.max(220, pill2Label.length * 9.2 + 54),
        label: pill2Label,
        filled: false,
        theme,
        fontCss,
        dotColor: theme.coral
      }),
      [`pill-3-${mode}.svg`]: renderPill({ width: 205, label: pill3Label, filled: false, theme, fontCss, dotColor: theme.coral }),
      [`projects-heading-${mode}.svg`]: renderSectionBar({
        leftText: 'SELECTED REPOSITORIES',
        rightText: '04 VERIFIED REPOS',
        theme,
        fontCss
      }),
      [`activity-heading-${mode}.svg`]: renderSectionBar({
        leftText: 'CONTRIBUTION ACTIVITY',
        rightText: `@${config.username}`,
        theme,
        fontCss
      }),
      [`shooter-${mode}.svg`]: renderSpaceShooterCard({ config, data, theme, fontCss })
    };

    config.projects.forEach((project, idx) => {
      const liveRepo = data.repoMap?.[project.name];
      files[`project-${idx + 1}-${mode}.svg`] = renderRepoCard({ project, liveRepo, theme, fontCss });
    });

    config.links.forEach((link, idx) => {
      files[`link-${idx + 1}-${mode}.svg`] = renderLinkCard({ link, idx, theme, fontCss });
    });

    for (const [name, content] of Object.entries(files)) {
      writes.push(fs.writeFile(path.join(CARDS_DIR, name), content, 'utf8'));
    }
  }

  writes.push(fs.writeFile(README_PATH, buildReadme(config), 'utf8'));
  writes.push(fs.writeFile(PREVIEW_PATH, buildPreviewHtml(config), 'utf8'));
  await Promise.all(writes);

  console.log(`Rendered ${Object.keys(config.projects).length * 2 + Object.keys(config.links).length * 2 + 14} SVG cards to profile/cards/, updated README.md, and wrote profile/preview.html.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
