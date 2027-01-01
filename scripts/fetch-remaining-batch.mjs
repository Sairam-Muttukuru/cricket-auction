/**
 * Gentle batched Wikipedia + Wikimedia Commons portrait fetcher.
 * - Uses Wikipedia's batch `titles=A|B|C...` API (50 titles per HTTP call -> ~5 requests total, ZERO 429!)
 * - Strictly requires cricket context + surname match + SHA-256 dedupe
 * - Rejects group/minister/baton/logo/flag/SVG images
 * - Also clears the removed pl_m_kaif group photo
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { IPL_STATS_META, PLAYER_SETS, T20_PLAYER_POOL } from '../shared/src/players.js';

const photosDir = resolve('frontend/public/images/players');
mkdirSync(photosDir, { recursive: true });
const UA = 'CricketAuctionArena/1.0 (https://github.com/Sairam-Muttukuru/cricket-auction)';

// Clean out removed Kaif group photo
for (const p of T20_PLAYER_POOL) {
  if (p.id === 'pl_m_kaif' && p.photo && !existsSync(resolve('frontend/public', p.photo.replace(/^\/+/, '')))) {
    p.photo = null;
  }
}

const existingHashes = new Set();
for (const p of T20_PLAYER_POOL) {
  if (!p.photo) continue;
  const fp = resolve('frontend/public', p.photo.replace(/^\/+/, ''));
  if (existsSync(fp)) {
    existingHashes.add(createHash('sha256').update(readFileSync(fp)).digest('hex'));
  }
}

function norm(s) {
  return String(s || '').toLowerCase().replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function isBadTitle(t = '') {
  const s = t.toLowerCase();
  return [
    '.svg', 'logo', 'flag', 'icon', 'signature', 'stadium', 'ground', 'jersey', 'kit',
    'trophy', 'scorecard', 'diagram', 'chart', 'map', 'crest', 'emblem', 'seal',
    'minister', 'baton', 'group', 'squad', 'team ', ' with ', ' and ',
  ].some((k) => s.includes(k));
}

const ALT_TITLES = {
  'RP Singh': ['R. P. Singh', 'Rudra Pratap Singh'],
  'KS Bharat': ['Srikar Bharat'],
  'CM Gautam': ['C. M. Gautam'],
  'KP Appanna': ['K. P. Appanna'],
  'Ravi Teja': ['D. B. Ravi Teja'],
  'Gurkeerat Singh': ['Gurkeerat Singh Mann'],
  'Jimmy Neesham': ['James Neesham'],
  'Venugopal Rao': ['Yalaka Venugopal Rao'],
  'Vikram Raj Vir Singh': ['VRV Singh'],
  'Arun Karthik': ['K. B. Arun Karthik'],
  'Yo Mahesh': ['V. Yo Mahesh'],
  'Rusty Theron': ['Juan Theron'],
  'Allah Ghazanfar': ['AM Ghazanfar'],
};

const missing = T20_PLAYER_POOL.filter((p) => !p.photo);
console.log(`Batch-checking ${missing.length} missing players on English Wikipedia...`);

// Build title -> player list map
const titleToPlayers = new Map();
const addTitle = (title, player) => {
  if (!titleToPlayers.has(title)) titleToPlayers.set(title, []);
  titleToPlayers.get(title).push(player);
};

for (const p of missing) {
  addTitle(p.name, p);
  addTitle(`${p.name} (cricketer)`, p);
  for (const alt of ALT_TITLES[p.name] || []) addTitle(alt, p);
}

const allTitles = [...titleToPlayers.keys()];
const foundById = new Map();

for (let i = 0; i < allTitles.length; i += 40) {
  const chunk = allTitles.slice(i, i + 40);
  const url =
    `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(chunk.join('|'))}` +
    `&prop=pageimages|description|extracts&exintro=1&explaintext=1&exchars=260` +
    `&piprop=thumbnail|name&pithumbsize=420&redirects=1&format=json`;
  const r = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!r.ok) {
    console.log(`  Batch ${i / 40 + 1} HTTP ${r.status}`);
    continue;
  }
  const data = await r.json();
  const normalizedMap = new Map();
  for (const n of data?.query?.normalized || []) normalizedMap.set(n.to, n.from);
  const redirectMap = new Map();
  for (const red of data?.query?.redirects || []) redirectMap.set(red.to, red.from);

  for (const page of Object.values(data?.query?.pages || {})) {
    if (page.missing !== undefined || !page.thumbnail?.source) continue;
    const imgName = page.pageimage || '';
    if (isBadTitle(imgName) || isBadTitle(page.thumbnail.source)) continue;
    const blob = `${page.title || ''} ${page.description || ''} ${page.extract || ''}`.toLowerCase();
    if (!blob.includes('cricket')) continue;

    // Resolve back to original queried title(s)
    const queue = [page.title];
    const visited = new Set();
    while (queue.length) {
      const cur = queue.shift();
      if (visited.has(cur)) continue;
      visited.add(cur);
      const players = titleToPlayers.get(cur) || [];
      for (const p of players) {
        if (!foundById.has(p.id)) {
          const pTokens = norm(p.name).split(' ').filter((w) => w.length >= 2);
          const surname = pTokens[pTokens.length - 1] || '';
          if (surname && !norm(page.title).includes(surname) && !norm(page.extract).includes(surname)) continue;
          foundById.set(p.id, { player: p, url: page.thumbnail.source, source: `Wikipedia:${page.title}` });
        }
      }
      if (redirectMap.has(cur)) queue.push(redirectMap.get(cur));
      if (normalizedMap.has(cur)) queue.push(normalizedMap.get(cur));
    }
  }
  await new Promise((res) => setTimeout(res, 700));
}

console.log(`Wikipedia batch found ${foundById.size} verified cricketer portraits!`);

let downloaded = 0;
for (const { player, url, source } of foundById.values()) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10000) });
    if (!r.ok) {
      console.log(`  x ${player.name} HTTP ${r.status}`);
      continue;
    }
    const ct = r.headers.get('content-type') || '';
    if (!ct.startsWith('image/')) continue;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 2500 || buf.length > 900_000) continue;
    const hash = createHash('sha256').update(buf).digest('hex');
    if (existingHashes.has(hash)) {
      console.log(`  ↺ Skipped duplicate ${player.name}`);
      continue;
    }
    existingHashes.add(hash);
    const ext = ct.includes('png') ? 'png' : ct.includes('webp') ? 'webp' : 'jpg';
    const filename = `${player.id}.${ext}`;
    writeFileSync(join(photosDir, filename), buf);
    player.photo = `/images/players/${filename}`;
    downloaded++;
    console.log(`  ✓ ${player.name} <- ${source} (${(buf.length / 1024).toFixed(1)}KB)`);
  } catch (e) {
    console.log(`  x ${player.name}: ${e.message}`);
  }
  await new Promise((res) => setTimeout(res, 350));
}

// Persist updated players.js, players.csv, and 0001_players.sql
const totalWithPhoto = T20_PLAYER_POOL.filter((p) => Boolean(p.photo)).length;
const osTotal = T20_PLAYER_POOL.filter((p) => p.overseas).length;

writeFileSync(
  resolve('shared/src/players.js'),
  `// AUTO-GENERATED\n// Source: ${IPL_STATS_META.source}\n// ${T20_PLAYER_POOL.length} real IPL players (${T20_PLAYER_POOL.length - osTotal} Indian, ${osTotal} Overseas)\n\nexport const PLAYER_SETS = ${JSON.stringify(PLAYER_SETS, null, 2)};\n\nexport const IPL_STATS_META = ${JSON.stringify(IPL_STATS_META, null, 2)};\n\nexport const T20_PLAYER_POOL = ${JSON.stringify(T20_PLAYER_POOL, null, 2)};\n`,
  'utf8'
);

const csvCols = [
  'id', 'name', 'country', 'overseas', 'role', 'setId', 'battingStyle', 'bowlingStyle',
  'basePrice', 'matches', 'runs', 'average', 'strikeRate', 'highest', 'fifties', 'hundreds',
  'wickets', 'economy', 'bowlingAverage', 'bestBowling', 'photo', 'statsSource', 'statsUpdatedAt',
];
const escCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const csvLines = [csvCols.join(',')];
for (const p of T20_PLAYER_POOL) {
  csvLines.push([
    p.id, p.name, p.country, p.overseas ? 'true' : 'false', p.role, p.setId,
    p.battingStyle || '', p.bowlingStyle || '', p.basePrice,
    p.stats.matches, p.stats.runs, p.stats.average, p.stats.strikeRate,
    p.stats.highest, p.stats.fifties, p.stats.hundreds, p.stats.wickets,
    p.stats.economy, p.stats.bowlingAverage, p.stats.bestBowling || '',
    p.photo || '', IPL_STATS_META.source, IPL_STATS_META.updatedAt,
  ].map(escCsv).join(','));
}
writeFileSync(resolve('database/seed/players.csv'), csvLines.join('\n') + '\n', 'utf8');

const escSql = (v) => `'${String(v).replace(/'/g, "''")}'`;
const chunks = [];
for (let i = 0; i < T20_PLAYER_POOL.length; i += 60) {
  const slice = T20_PLAYER_POOL.slice(i, i + 60);
  const rows = slice.map((p) => {
    const batStyle = p.battingStyle === 'Left-hand' ? "'left_hand'" : "'right_hand'";
    const bowlStyle = p.bowlingStyle ? escSql(p.bowlingStyle) : 'NULL';
    const img = p.photo ? escSql(p.photo) : 'NULL';
    return `(${escSql(p.id)}, ${escSql(p.name)}, ${escSql(p.country)}, ${escSql(p.role)}, ${batStyle}, ${bowlStyle}, ${p.basePrice}, ${img}, ${escSql(JSON.stringify(p.stats))}, ${escSql(IPL_STATS_META.source)}, ${escSql(IPL_STATS_META.updatedAt)})`;
  });
  chunks.push(`INSERT OR REPLACE INTO players (id, name, country, primary_role, batting_style, bowling_style, base_price, image_ref, stats_json, stats_source, stats_updated_at) VALUES\n${rows.join(',\n')};`);
}
writeFileSync(
  resolve('database/seed/0001_players.sql'),
  `-- AUTO-GENERATED (${T20_PLAYER_POOL.length} real IPL players)\n-- Source: ${IPL_STATS_META.source}\n\n${chunks.join('\n\n')}\n`,
  'utf8'
);

console.log(`\nDownloaded +${downloaded} verified Wikipedia portraits.`);
console.log(`TOTAL WITH REAL PHOTO: ${totalWithPhoto}/${T20_PLAYER_POOL.length} (${T20_PLAYER_POOL.length - totalWithPhoto} using broadcast silhouette fallback)`);
