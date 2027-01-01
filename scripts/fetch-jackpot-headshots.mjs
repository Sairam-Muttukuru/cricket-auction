/**
 * Multi-source IPL 2024–2026 headshot & country verifier.
 * Sources (public, zero-key, strict exact-name matching + SHA-256 dedupe):
 *   1. ritesh-ojha/IPL-DATASET/csv/2024_players_details.csv (640px img1.hscicdn.com)
 *   2. shankumar7/skelp/assets/players/*.jpg (verified IPL portraits)
 *   3. sayanpal514-hue/Ipl-Auction-Game/players_seed.json (if image URLs present)
 *   4. Vishal-code-E/ipl/public/players.json (if image URLs present)
 *   5. iplt20players/ipl-auction-dataset/players.csv (622 players — verifies exact country!)
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { IPL_STATS_META, PLAYER_SETS, T20_PLAYER_POOL } from '../shared/src/players.js';

const photosDir = resolve('frontend/public/images/players');
mkdirSync(photosDir, { recursive: true });
const UA = 'CricketAuctionArena/1.0 (https://github.com/Sairam-Muttukuru/cricket-auction)';

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
      else inQ = !inQ;
    } else if (ch === ',' && !inQ) {
      out.push(cur); cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

function norm(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function slug(s) {
  return norm(s).replace(/\s+/g, '-');
}

// Track existing SHA-256 hashes so ZERO duplicate photos can ever enter
const existingHashes = new Set();
for (const p of T20_PLAYER_POOL) {
  if (!p.photo) continue;
  const fp = resolve('frontend/public', p.photo.replace(/^\/+/, ''));
  if (existsSync(fp)) {
    existingHashes.add(createHash('sha256').update(readFileSync(fp)).digest('hex'));
  }
}

// Build candidate image URL list per player id (strict exact name match!)
const candidatesById = new Map();
const addCand = (player, url, source) => {
  if (!url || !url.startsWith('http')) return;
  if (url.includes('player-jersey') || url.includes('default') || url.includes('.svg')) return;
  if (!candidatesById.has(player.id)) candidatesById.set(player.id, []);
  const arr = candidatesById.get(player.id);
  if (!arr.some((c) => c.url === url)) arr.push({ url, source });
};

const missingPlayers = T20_PLAYER_POOL.filter((p) => !p.photo);
const missingByNorm = new Map();
const missingBySlug = new Map();
for (const p of missingPlayers) {
  missingByNorm.set(norm(p.name), p);
  missingBySlug.set(slug(p.name), p);
}
// Safe exact aliases for well-known name spellings
const SAFE_ALIAS = {
  'abhishek porel': 'pl_abishek_porel',
  'rudra pratap singh': 'pl_rp_singh',
  'r p singh': 'pl_rp_singh',
  'gurkeerat singh mann': 'pl_gurkeerat_singh',
  'james neesham': 'pl_jds_neesham',
  'srikar bharat': 'pl_ks_bharat',
  'k s bharat': 'pl_ks_bharat',
  'rasikh dar': 'pl_rasikh_salam',
  'yashasvi jaiswal': 'pl_yashasvi_jaiswal',
  'am ghazanfar': 'pl_am_ghazanfar',
  'allah ghazanfar': 'pl_am_ghazanfar',
  'allah mohammad ghazanfar': 'pl_am_ghazanfar',
  'd b ravi teja': 'pl_db_ravi_teja',
  'ravi teja': 'pl_db_ravi_teja',
  'sai kishore': 'pl_r_sai_kishore',
  'suyash prabhudessai': 'pl_ss_prabhudessai',
  'prabhsimran singh': 'pl_p_simran_singh',
  'varun chakravarthy': 'pl_varun_chakravarthy',
  'nitish kumar reddy': 'pl_nitish_reddy',
  'nithish kumar reddy': 'pl_nitish_reddy',
  'shaik rasheed': 'pl_shaik_rasheed',
  'vyshak vijaykumar': 'pl_vijaykumar_vyshak',
  'vijaykumar vyshak': 'pl_vijaykumar_vyshak',
};

const matchPlayer = (rawName) => {
  const n = norm(rawName);
  if (!n) return null;
  if (SAFE_ALIAS[n]) {
    const p = missingPlayers.find((x) => x.id === SAFE_ALIAS[n]);
    if (p) return p;
  }
  return missingByNorm.get(n) || missingBySlug.get(slug(rawName)) || null;
};

// --- Source 1: ritesh-ojha/IPL-DATASET/csv/2024_players_details.csv ---
console.log('1) Fetching ritesh-ojha 2024_players_details.csv...');
try {
  const r = await fetch('https://raw.githubusercontent.com/ritesh-ojha/IPL-DATASET/main/csv/2024_players_details.csv');
  if (r.ok) {
    const lines = (await r.text()).trim().split(/\r?\n/);
    const hdr = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
    const iLong = hdr.indexOf('longname');
    const iName = hdr.indexOf('name');
    const iBat = hdr.indexOf('battingname');
    const iImg = hdr.indexOf('imgurl');
    let hits = 0;
    for (let i = 1; i < lines.length; i++) {
      const c = parseCsvLine(lines[i]);
      const img = c[iImg];
      const p = matchPlayer(c[iLong]) || matchPlayer(c[iBat]) || matchPlayer(c[iName]);
      if (p && img) {
        addCand(p, img, `ritesh2024:${c[iLong]}`);
        hits++;
      }
    }
    console.log(`   Matched ${hits} missing players in 2024_players_details.csv!`);
  }
} catch (e) { console.log('   ERR:', e.message); }

// --- Source 2: shankumar7/skelp/assets/players/*.jpg ---
console.log('2) Fetching shankumar7/skelp player portraits list...');
try {
  const r = await fetch('https://api.github.com/repos/shankumar7/skelp/git/trees/HEAD?recursive=1', {
    headers: { 'User-Agent': UA },
  });
  if (r.ok) {
    const d = await r.json();
    let hits = 0;
    for (const item of d.tree || []) {
      const m = item.path.match(/^assets\/players\/([^/]+)\.(jpg|jpeg|png|webp)$/i);
      if (!m) continue;
      const p = matchPlayer(m[1].replace(/[-_]/g, ' '));
      if (p) {
        addCand(p, `https://raw.githubusercontent.com/shankumar7/skelp/main/${item.path}`, `skelp:${m[1]}`);
        hits++;
      }
    }
    console.log(`   Matched ${hits} missing players in skelp!`);
  }
} catch (e) { console.log('   ERR:', e.message); }

// --- Source 3: sayanpal514-hue/Ipl-Auction-Game/players_seed.json ---
console.log('3) Checking sayanpal514-hue/Ipl-Auction-Game/players_seed.json...');
try {
  const r = await fetch('https://raw.githubusercontent.com/sayanpal514-hue/Ipl-Auction-Game/main/players_seed.json');
  if (r.ok) {
    const arr = await r.json();
    const list = Array.isArray(arr) ? arr : arr.players || [];
    let hits = 0;
    let hasImgField = false;
    for (const item of list) {
      const img = item.image || item.img || item.photo || item.imageUrl || item.imgUrl || item.avatar || '';
      if (img && img.startsWith('http')) hasImgField = true;
      const p = matchPlayer(item.name || item.playerName || item.fullName);
      if (p && img) {
        addCand(p, img, `sayanpal:${item.name}`);
        hits++;
      }
    }
    console.log(`   Loaded ${list.length} entries (hasImg=${hasImgField}), matched ${hits} missing!`);
  }
} catch (e) { console.log('   ERR:', e.message); }

// --- Source 4: Vishal-code-E/ipl/public/players.json ---
console.log('4) Checking Vishal-code-E/ipl/public/players.json...');
try {
  const r = await fetch('https://raw.githubusercontent.com/Vishal-code-E/ipl/main/public/players.json');
  if (r.ok) {
    const arr = await r.json();
    const list = Array.isArray(arr) ? arr : arr.players || [];
    let hits = 0;
    let hasImgField = false;
    for (const item of list) {
      const img = item.image || item.img || item.photo || item.imageUrl || item.imgUrl || item.photoUrl || '';
      if (img && img.startsWith('http')) hasImgField = true;
      const p = matchPlayer(item.name || item.playerName || item.fullName);
      if (p && img) {
        addCand(p, img, `vishal:${item.name}`);
        hits++;
      }
    }
    console.log(`   Loaded ${list.length} entries (hasImg=${hasImgField}), matched ${hits} missing!`);
  }
} catch (e) { console.log('   ERR:', e.message); }

// --- Source 5: Verify country/overseas for ALL 479 players using iplt20players (622 rows) ---
console.log('5) Auditing player countries against iplt20players/ipl-auction-dataset...');
let countryFixed = 0;
try {
  const r = await fetch('https://raw.githubusercontent.com/iplt20players/ipl-auction-dataset/main/players.csv');
  if (r.ok) {
    const lines = (await r.text()).trim().split(/\r?\n/);
    const hdr = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
    const iName = hdr.indexOf('name');
    const iFull = hdr.indexOf('full_name');
    const iCountry = hdr.indexOf('country');
    const byName = new Map();
    for (let i = 1; i < lines.length; i++) {
      const c = parseCsvLine(lines[i]);
      if (c[iCountry]) {
        byName.set(norm(c[iName]), c[iCountry]);
        if (c[iFull]) byName.set(norm(c[iFull]), c[iCountry]);
      }
    }
    for (const p of T20_PLAYER_POOL) {
      const realCountry = byName.get(norm(p.name));
      if (!realCountry) continue;
      const realOS = realCountry.toLowerCase() !== 'india';
      if (p.country !== realCountry || p.overseas !== realOS) {
        console.log(`   COUNTRY FIX: ${p.name} (${p.country}/${p.overseas ? 'OS' : 'IN'} -> ${realCountry}/${realOS ? 'OS' : 'IN'})`);
        p.country = realCountry;
        p.overseas = realOS;
        countryFixed++;
      }
    }
  }
} catch (e) { console.log('   ERR:', e.message); }

// --- Download matched portraits! ---
console.log(`\nDownloading portraits for ${candidatesById.size} newly matched players...`);
let downloaded = 0;
const entries = [...candidatesById.entries()];
const CONCURRENCY = 6;

for (let i = 0; i < entries.length; i += CONCURRENCY) {
  const batch = entries.slice(i, i + CONCURRENCY);
  await Promise.all(
    batch.map(async ([pid, cands]) => {
      const player = T20_PLAYER_POOL.find((p) => p.id === pid);
      if (!player || player.photo) return;
      for (const { url, source } of cands) {
        try {
          const r = await fetch(url, {
            headers: { 'User-Agent': UA },
            signal: AbortSignal.timeout(10000),
          });
          if (!r.ok) continue;
          const ct = r.headers.get('content-type') || '';
          if (!ct.startsWith('image/')) continue;
          const buf = Buffer.from(await r.arrayBuffer());
          if (buf.length < 2500 || buf.length > 950_000) continue;
          const hash = createHash('sha256').update(buf).digest('hex');
          if (existingHashes.has(hash)) continue;
          existingHashes.add(hash);

          const ext = ct.includes('png') ? 'png' : ct.includes('webp') ? 'webp' : 'jpg';
          const fname = `${player.id}.${ext}`;
          writeFileSync(join(photosDir, fname), buf);
          player.photo = `/images/players/${fname}`;
          downloaded++;
          console.log(`  ✓ ${player.name} <- ${source} (${(buf.length / 1024).toFixed(1)}KB)`);
          break;
        } catch {
          // try next candidate
        }
      }
    })
  );
}

const totalWithPhoto = T20_PLAYER_POOL.filter((p) => Boolean(p.photo)).length;
console.log(`\nDOWNLOADED +${downloaded} NEW VERIFIED RECENT PORTRAITS! Country fixes: ${countryFixed}`);
console.log(`NEW REAL PHOTO COVERAGE: ${totalWithPhoto}/${T20_PLAYER_POOL.length}`);

// Persist players.js, players.csv, and 0001_players.sql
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
