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

function getIconSvg(slug, color, size = 20) {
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
  const rand = seededRand(`monograph-${username}-2026`);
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
      // Sparse realistic activity with recent highlights like the screenshot
      const active = (w > 24 && rand() > 0.72) || (w === 51 && d === 2);
      const count = active ? Math.floor(rand() * 5) + 1 : 0;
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
      commits: 64,
      prs: 4,
      issues: 2,
      stars: 1,
      repos: 18
    },
    calendar: { totalContributions: total, weeks },
    languages: [
      { name: 'TypeScript', percent: 48 },
      { name: 'JavaScript', percent: 30 },
      { name: 'Python', percent: 22 }
    ],
    repoMap: {}
  };
}

async function buildFontCss(regBuf, boldBuf, textUsed) {
  const uniqueChars = Array.from(
    new Set((textUsed + ' 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.,:-/()[]·★;_@+&').split(''))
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

async function buildCircularAvatarBase64(config) {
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
    .resize(200, 200, { fit: 'cover' })
    .grayscale()
    .modulate({ brightness: 1.05 })
    .jpeg({ quality: 88 })
    .toBuffer();

  return `data:image/jpeg;base64,${buf.toString('base64')}`;
}

function wrapSvg({ width, height, title, fontCss, styles = '', body, theme, radius = 10 }) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(title)}">
  <title>${esc(title)}</title>
  <style>
    ${fontCss}
    * { box-sizing: border-box; }
    .mono { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; fill: ${theme.text}; }
    .serif { font-family: Georgia, 'Times New Roman', serif; fill: ${theme.text}; }
    .serif-italic { font-family: Georgia, 'Times New Roman', serif; font-style: italic; fill: ${theme.text}; }
    .muted { fill: ${theme.secondary}; }
    ${styles}
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { animation: none !important; transition: none !important; }
    }
  </style>
  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="${radius}" fill="${theme.card}" stroke="${theme.border}" stroke-width="1.5"/>
  ${body}
</svg>
`;
}

function renderHeroCard({ config, data, theme, avatarDataUri, fontCss }) {
  const reposCount = data.stats?.repos ?? 18;
  const starsCount = data.stats?.stars ?? 1;
  const followersCount = data.followers ?? 1;
  const primaryLang = data.languages?.[0]?.name || 'TypeScript';
  const stackLine = data.languages?.length
    ? data.languages.slice(0, 3).map((l) => l.name).join(' · ')
    : config.stackLine;

  const body = `
    <defs>
      <clipPath id="avatar-clip">
        <circle cx="995" cy="148" r="64"/>
      </clipPath>
    </defs>

    <!-- Subtle organic wave in bottom right of upper hero -->
    <path d="M 740 278 Q 860 220 980 250 T 1278 215 L 1278 278 Z" fill="${theme.surface}" opacity="0.55"/>

    <!-- Top monograph bar -->
    <text x="28" y="34" font-size="11" class="mono muted" letter-spacing="1.6">MONOGRAPH SCROLL · @${esc(config.username.toUpperCase())}</text>
    <text x="1252" y="34" font-size="11" class="mono muted" text-anchor="end">github.com/${esc(config.username)}</text>
    <line x1="1" y1="50" x2="1279" y2="50" stroke="${theme.border}" stroke-width="1.2"/>

    <!-- Left identity block -->
    <rect x="28" y="84" width="8" height="8" rx="1.5" fill="${theme.coral}"/>
    <text x="44" y="92" font-size="11" font-weight="700" class="mono muted" letter-spacing="1.5">${esc(config.displayName)} · ${esc(config.location)}</text>

    <text x="28" y="156" font-size="56" font-weight="700" class="serif" letter-spacing="-1">${esc(config.shortName)}<tspan fill="${theme.coral}">.</tspan></text>
    <text x="28" y="194" font-size="19" class="serif-italic" opacity="0.92">${esc(config.tagline)}</text>
    <text x="28" y="252" font-size="12" class="mono muted">STACK · <tspan fill="${theme.text}">${esc(stackLine)}</tspan></text>

    <!-- Right portrait + coral seal stamp -->
    <circle cx="995" cy="148" r="67" fill="none" stroke="${theme.coral}" stroke-width="1.5" stroke-opacity="0.7"/>
    <image href="${avatarDataUri}" x="931" y="84" width="128" height="128" clip-path="url(#avatar-clip)" preserveAspectRatio="xMidYMid slice"/>

    <!-- Coral Seal Stamp -->
    <rect x="1124" y="96" width="76" height="76" rx="6" fill="${theme.coral}"/>
    <rect x="1132" y="104" width="60" height="60" rx="3" fill="none" stroke="${theme.card}" stroke-width="2"/>
    <path d="M1146 118 H1178 M1162 118 V150 M1146 134 H1178 M1146 150 H1162" stroke="${theme.card}" stroke-width="2.6" stroke-linecap="round"/>
    <text x="1162" y="194" font-size="10" font-weight="700" class="mono" fill="${theme.coral}" text-anchor="middle" letter-spacing="1.5">${esc(config.sealLabel)}</text>

    <!-- Bottom 4-column stats strip -->
    <line x1="1" y1="278" x2="1279" y2="278" stroke="${theme.border}" stroke-width="1.2"/>
    <line x1="320" y1="278" x2="320" y2="379" stroke="${theme.border}" stroke-width="1.2"/>
    <line x1="640" y1="278" x2="640" y2="379" stroke="${theme.border}" stroke-width="1.2"/>
    <line x1="960" y1="278" x2="960" y2="379" stroke="${theme.border}" stroke-width="1.2"/>

    <!-- Col 1: PUBLIC REPOS -->
    <rect x="28" y="298" width="7" height="7" rx="1" fill="${theme.coral}"/>
    <text x="42" y="305" font-size="10" font-weight="700" class="mono muted" letter-spacing="1.2">PUBLIC REPOS</text>
    <text x="28" y="338" font-size="26" font-weight="700" class="serif">${reposCount}</text>
    <text x="28" y="360" font-size="11" class="mono muted">${esc(stackLine)}</text>

    <!-- Col 2: TOTAL STARS -->
    <rect x="348" y="298" width="7" height="7" rx="1" fill="${theme.teal}"/>
    <text x="362" y="305" font-size="10" font-weight="700" class="mono muted" letter-spacing="1.2">TOTAL STARS</text>
    <text x="348" y="338" font-size="26" font-weight="700" class="serif">${starsCount}</text>
    <text x="348" y="360" font-size="11" class="mono muted">Verified Open Source</text>

    <!-- Col 3: FOLLOWERS -->
    <rect x="668" y="298" width="7" height="7" rx="1" fill="${theme.gold}"/>
    <text x="682" y="305" font-size="10" font-weight="700" class="mono muted" letter-spacing="1.2">FOLLOWERS</text>
    <text x="668" y="338" font-size="26" font-weight="700" class="serif">${followersCount}</text>
    <text x="668" y="360" font-size="11" class="mono muted">${esc(config.location)}</text>

    <!-- Col 4: PRIMARY CRAFT -->
    <rect x="988" y="298" width="7" height="7" rx="1" fill="${theme.gold}"/>
    <text x="1002" y="305" font-size="10" font-weight="700" class="mono muted" letter-spacing="1.2">PRIMARY CRAFT</text>
    <text x="988" y="338" font-size="26" font-weight="700" class="serif">${esc(primaryLang)}</text>
    <text x="988" y="360" font-size="11" class="mono muted">Seal Monograph</text>
  `;

  return wrapSvg({
    width: 1280,
    height: 380,
    title: `${config.shortName} Monograph Profile`,
    fontCss,
    body,
    theme
  });
}

function renderPill({ width, label, accentColor, filled, theme, fontCss }) {
  const bg = filled ? accentColor : theme.card;
  const stroke = filled ? accentColor : theme.border;
  const textColor = filled ? theme.card : theme.text;
  const dot = filled ? '' : `<rect x="16" y="18" width="7" height="7" rx="1.5" fill="${accentColor}"/>`;
  const tx = filled ? width / 2 : 32;
  const anchor = filled ? 'middle' : 'start';

  const body = `
    <rect x="1" y="1" width="${width - 2}" height="42" rx="8" fill="${bg}" stroke="${stroke}" stroke-width="1.5"/>
    ${dot}
    <text x="${tx}" y="27" font-size="13" font-weight="700" class="mono" fill="${textColor}" text-anchor="${anchor}">${esc(label)}</text>
  `;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${width}" height="44" viewBox="0 0 ${width} 44" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(label)}">
  <title>${esc(label)}</title>
  <style>${fontCss} .mono { font-family: 'JetBrains Mono', ui-monospace, monospace; }</style>
  ${body}
</svg>`;
}

function renderSectionBar({ leftText, rightText, theme, fontCss }) {
  const body = `
    <rect x="16" y="16" width="16" height="16" rx="2.5" fill="none" stroke="${theme.coral}" stroke-width="1.5"/>
    <rect x="20" y="20" width="8" height="8" rx="1" fill="${theme.coral}"/>
    <text x="44" y="29" font-size="16" font-weight="700" class="serif" letter-spacing="0.5">${esc(leftText)}</text>
    <text x="1264" y="28" font-size="11" class="mono muted" text-anchor="end" letter-spacing="1.2">${esc(rightText)}</text>
    <line x1="16" y1="44" x2="1264" y2="44" stroke="${theme.border}" stroke-width="1.2"/>
  `;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="1280" height="48" viewBox="0 0 1280 48" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(leftText)}">
  <title>${esc(leftText)}</title>
  <style>
    ${fontCss}
    .mono { font-family: 'JetBrains Mono', ui-monospace, monospace; fill: ${theme.text}; }
    .serif { font-family: Georgia, 'Times New Roman', serif; fill: ${theme.text}; }
    .muted { fill: ${theme.secondary}; }
  </style>
  ${body}
</svg>`;
}

function renderFolioCard({ project, data, theme, fontCss }) {
  const accent = theme[project.accentKey] || theme.coral;
  const live = data.repoMap?.[project.name];
  const stars = live?.stars ?? project.stars ?? 0;
  const forks = live?.forks ?? project.forks ?? 0;
  const lang = live?.language || project.language;
  const desc = live?.description || project.description;

  // Wrap description into max 2 lines
  const words = desc.split(' ');
  let l1 = '';
  let l2 = '';
  for (const w of words) {
    if ((l1 + ' ' + w).trim().length <= 58) l1 = (l1 + ' ' + w).trim();
    else l2 = (l2 + ' ' + w).trim();
  }

  const body = `
    <!-- Colored top accent stripe -->
    <path d="M 10 1.5 H 620" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>

    <!-- Top-right folio seal icon -->
    <rect x="582" y="22" width="20" height="20" rx="3" fill="none" stroke="${accent}" stroke-width="1.5"/>
    <rect x="588" y="28" width="8" height="8" rx="1" fill="${accent}"/>

    <text x="28" y="36" font-size="11" font-weight="700" class="mono muted" letter-spacing="1.4">${esc(project.folio)} · ${esc(lang.toUpperCase())}</text>
    <text x="28" y="76" font-size="25" font-weight="700" class="serif">${esc(project.name)}</text>
    <text x="28" y="112" font-size="13" class="mono muted">${esc(l1)}</text>
    ${l2 ? `<text x="28" y="132" font-size="13" class="mono muted">${esc(l2)}</text>` : ''}

    <line x1="28" y1="168" x2="602" y2="168" stroke="${theme.border}" stroke-width="1"/>
    <text x="28" y="192" font-size="12" class="mono muted">${esc(lang)} · ★ ${stars} · Forks ${forks} · OSS</text>
  `;

  return wrapSvg({
    width: 630,
    height: 214,
    title: `${project.folio}: ${project.name}`,
    fontCss,
    body,
    theme,
    radius: 8
  });
}

function renderShooterCard({ config, data, theme, fontCss }) {
  const weeks = data.calendar.weeks.slice(-53);
  const gridX = 76;
  const gridY = 64;
  const step = 21.6;
  const size = 16.5;

  let cells = '';
  let activeTargets = 0;

  weeks.forEach((w, wi) => {
    w.contributionDays.forEach((d, di) => {
      const x = (gridX + wi * step).toFixed(1);
      const y = (gridY + di * step).toFixed(1);
      const c = d.contributionCount;
      let fill = theme.squares[0];
      if (c >= 5) fill = theme.squares[4];
      else if (c >= 3) fill = theme.squares[3];
      else if (c >= 2) fill = theme.squares[2];
      else if (c >= 1) fill = theme.squares[1];
      if (c > 0) activeTargets++;

      const delay = ((wi * 0.04 + di * 0.02) % 3).toFixed(2);
      if (c >= 3) {
        cells += `<rect class="hit-cell" x="${x}" y="${y}" width="${size}" height="${size}" rx="2.5" fill="${fill}" style="animation-delay:${delay}s"/>`;
      } else {
        cells += `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="2.5" fill="${fill}"/>`;
      }
    });
  });

  const styles = `
    @keyframes shipPatrol {
      0%, 100% { transform: translateX(140px); }
      50% { transform: translateX(1040px); }
    }
    @keyframes boltFire {
      0%, 15% { opacity: 0; transform: translateY(0); }
      25% { opacity: 1; transform: translateY(-20px); }
      60% { opacity: 1; transform: translateY(-150px); }
      70%, 100% { opacity: 0; transform: translateY(-180px); }
    }
    @keyframes targetPulse {
      0%, 40%, 100% { opacity: 1; }
      55% { opacity: 0.25; }
    }
    .ship { animation: shipPatrol 11s ease-in-out infinite; }
    .bolt { animation: boltFire 1.8s linear infinite; }
    .hit-cell { animation: targetPulse 4s ease-in-out infinite; }
  `;

  const body = `
    <rect x="28" y="22" width="14" height="14" rx="2" fill="none" stroke="${theme.coral}" stroke-width="1.3"/>
    <rect x="32" y="26" width="6" height="6" rx="1" fill="${theme.coral}"/>
    <text x="50" y="34" font-size="11" font-weight="700" class="mono muted" letter-spacing="1.4">SPACE SHOOTER</text>
    <text x="1252" y="34" font-size="11" class="mono muted" text-anchor="end">@${esc(config.username)} · LIVE SVG</text>

    <!-- Day labels -->
    <text x="40" y="96" font-size="10" class="mono muted">MON</text>
    <text x="40" y="139" font-size="10" class="mono muted">WED</text>
    <text x="40" y="182" font-size="10" class="mono muted">FRI</text>

    ${cells}

    <!-- Subtle ground horizon line -->
    <path d="M 28 262 Q 340 248 640 264 T 1252 254" stroke="${theme.border}" stroke-width="1.2" fill="none"/>

    <!-- Animated Spaceship & Coral Laser Bolt -->
    <g class="ship">
      <rect class="bolt" x="-2" y="218" width="4" height="14" rx="2" fill="${theme.coral}"/>
      <path d="M 0 228 L -10 250 L -26 256 L -12 260 L 12 260 L 26 256 L 10 250 Z" fill="${theme.text}"/>
      <rect x="-3" y="242" width="6" height="6" rx="1" fill="${theme.coral}"/>
    </g>

    <!-- Footer bar -->
    <rect x="28" y="286" width="8" height="8" rx="1.5" fill="${theme.coral}"/>
    <text x="44" y="294" font-size="10" class="mono muted" letter-spacing="1.2">GITSKINS GRAPHQL · INK &amp; SEAL · ${activeTargets} TARGETS</text>

    <text x="1095" y="294" font-size="10" font-weight="700" class="mono" text-anchor="end">SCORE ${data.calendar.totalContributions}</text>
    <text x="1142" y="294" font-size="10" class="mono muted" text-anchor="end">LESS</text>
    <rect x="1150" y="285" width="10" height="10" rx="2" fill="${theme.squares[0]}"/>
    <rect x="1164" y="285" width="10" height="10" rx="2" fill="${theme.squares[1]}"/>
    <rect x="1178" y="285" width="10" height="10" rx="2" fill="${theme.squares[2]}"/>
    <rect x="1192" y="285" width="10" height="10" rx="2" fill="${theme.squares[3]}"/>
    <rect x="1206" y="285" width="10" height="10" rx="2" fill="${theme.squares[4]}"/>
    <text x="1224" y="294" font-size="10" class="mono muted">MORE</text>
  `;

  return wrapSvg({
    width: 1280,
    height: 316,
    title: 'Contribution Activity - Space Shooter',
    fontCss,
    styles,
    body,
    theme,
    radius: 8
  });
}

function renderLinkCard({ link, idx, theme, fontCss }) {
  const accents = [theme.coral, theme.teal, theme.gold, theme.coral];
  const color = accents[idx % accents.length];
  const iconSvg = getIconSvg(link.slug, color, 22);

  const body = `
    <g transform="translate(22, 31)">${iconSvg}</g>
    <text x="58" y="38" font-size="15" font-weight="700" class="serif">${esc(link.name)}</text>
    <text x="58" y="58" font-size="11" class="mono muted">${esc(link.handle)}</text>
    <rect x="272" y="16" width="8" height="8" rx="1.5" fill="${color}"/>
  `;

  return wrapSvg({
    width: 300,
    height: 84,
    title: `Link: ${link.name}`,
    fontCss,
    body,
    theme,
    radius: 8
  });
}

function pictureHtml(baseName, alt, widthAttr) {
  return `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${baseName}-dark.svg"><source media="(prefers-color-scheme: light)" srcset="profile/cards/${baseName}-light.svg"><img alt="${esc(alt)}" src="profile/cards/${baseName}-dark.svg" width="${widthAttr}"></picture>`;
}

function buildReadme(config) {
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
  <a href="${esc(config.projects[0].url)}">${pictureHtml('pill-2', config.projects[0].name, '33%')}</a>
  <a href="https://github.com/${esc(config.username)}?tab=repositories">${pictureHtml('pill-3', 'Repositories', '21%')}</a>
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
  ${pictureHtml('shooter', 'Contribution Activity Space Shooter', '100%')}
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
          <img src="cards/pill-1-${mode}.svg" style="height:36px;width:auto" />
          <img src="cards/pill-2-${mode}.svg" style="height:36px;width:auto" />
          <img src="cards/pill-3-${mode}.svg" style="height:36px;width:auto" />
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
  <title>${esc(config.shortName)} — Monograph Preview</title>
  <style>
    body { margin: 0; font-family: system-ui, sans-serif; background: #0d0e11; color: #f5efe6; padding: 24px; }
    .readme-frame { max-width: 896px; margin: 0 auto 32px; padding: 28px; border-radius: 12px; display: flex; flex-direction: column; gap: 14px; }
    .readme-frame.dark { background: #0d0e11; border: 1px solid #26221e; }
    .readme-frame.light { background: #ffffff; border: 1px solid #d0d7de; }
    img.full { width: 100%; height: auto; display: block; }
    .pills { display: flex; gap: 10px; flex-wrap: wrap; }
    .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .pair img { width: 100%; height: auto; display: block; }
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

  const [regBuf, boldBuf, avatarDataUri] = await Promise.all([
    fs.readFile(FONT_REG_PATH),
    fs.readFile(FONT_BOLD_PATH),
    buildCircularAvatarBase64(config)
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
    'MONOGRAPH SCROLL SELECTED REPOSITORIES CONTRIBUTION ACTIVITY SPACE SHOOTER PUBLIC REPOS TOTAL STARS FOLLOWERS PRIMARY CRAFT'
  ].join(' ');

  const fontCss = await buildFontCss(regBuf, boldBuf, allText);
  await fs.mkdir(CARDS_DIR, { recursive: true });

  // Clean old unused SVG files so profile/cards only contains the active cards
  const existing = await fs.readdir(CARDS_DIR);
  await Promise.all(existing.filter((f) => f.endsWith('.svg')).map((f) => fs.unlink(path.join(CARDS_DIR, f))));

  const reposCount = data.stats?.repos ?? 18;
  const firstRepoStars = data.repoMap?.[config.projects[0].name]?.stars ?? config.projects[0].stars ?? 0;

  const writes = [];
  for (const mode of ['light', 'dark']) {
    const theme = config.colors[mode];
    const files = {
      [`hero-${mode}.svg`]: renderHeroCard({ config, data, theme, avatarDataUri, fontCss }),
      [`pill-1-${mode}.svg`]: renderPill({ width: 150, label: `@${config.username}`, accentColor: theme.coral, filled: true, theme, fontCss }),
      [`pill-2-${mode}.svg`]: renderPill({ width: 320, label: `${config.projects[0].name} ★ ${firstRepoStars}`, accentColor: theme.coral, filled: false, theme, fontCss }),
      [`pill-3-${mode}.svg`]: renderPill({ width: 205, label: `${reposCount} Repositories`, accentColor: theme.coral, filled: false, theme, fontCss }),
      [`projects-heading-${mode}.svg`]: renderSectionBar({ leftText: 'SELECTED REPOSITORIES', rightText: '04 VERIFIED REPOS', theme, fontCss }),
      [`activity-heading-${mode}.svg`]: renderSectionBar({ leftText: 'CONTRIBUTION ACTIVITY', rightText: `@${config.username}`, theme, fontCss }),
      [`shooter-${mode}.svg`]: renderShooterCard({ config, data, theme, fontCss })
    };

    config.projects.forEach((project, idx) => {
      files[`project-${idx + 1}-${mode}.svg`] = renderFolioCard({ project, data, theme, fontCss });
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

  console.log(`Rendered ${writes.length - 2} SVG cards to profile/cards/, updated README.md, and wrote profile/preview.html.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
