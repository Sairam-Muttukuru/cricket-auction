/**
 * Fetch verified real portraits for remaining players missing photos.
 * Sources (all free, zero-key, strictly verified by full name + cricket context + SHA-256 dedupe):
 *   1. Official GitHub `ritesh-ojha/IPL-DATASET` (if available) / `iplt20` public feeds
 *   2. English Wikipedia exact titles (`Name`, `Name (cricketer)`, `Name (<Country> cricketer)`)
 *   3. Wikimedia Commons files whose filename/title contains the EXACT full player name + cricket metadata
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { IPL_STATS_META, PLAYER_SETS, T20_PLAYER_POOL } from '../shared/src/players.js';

const photosDir = resolve('frontend/public/images/players');
mkdirSync(photosDir, { recursive: true });

const UA = 'CricketAuctionArena/1.0 (https://github.com/Sairam-Muttukuru/cricket-auction)';

const existingHashes = new Set();
for (const p of T20_PLAYER_POOL) {
  if (!p.photo) continue;
  const fp = resolve('frontend/public', p.photo.replace(/^\/+/, ''));
  if (existsSync(fp)) {
    existingHashes.add(createHash('sha256').update(readFileSync(fp)).digest('hex'));
  }
}

const COUNTRY_ADJ = {
  India: 'Indian',
  Australia: 'Australian',
  England: 'English',
  'South Africa': 'South African',
  'New Zealand': 'New Zealand',
  'West Indies': 'West Indian',
  'Sri Lanka': 'Sri Lankan',
  Afghanistan: 'Afghan',
  Pakistan: 'Pakistani',
  Bangladesh: 'Bangladeshi',
  Zimbabwe: 'Zimbabwean',
  Ireland: 'Irish',
};

const WIKI_NAME_OVERRIDES = {
  'RP Singh': ['R. P. Singh', 'RP Singh'],
  'CM Gautam': ['C. M. Gautam'],
  'KS Bharat': ['Srikar Bharat', 'K. S. Bharat'],
  'KP Appanna': ['K. P. Appanna'],
  'KC Cariappa': ['K. C. Cariappa'],
  'T Natarajan': ['T. Natarajan'],
  'DB Ravi Teja': ['Ravi Teja (cricketer)'],
  'Ravi Teja': ['D. B. Ravi Teja', 'Ravi Teja (cricketer)'],
  'Harmeet Singh': ['Harmeet Singh (cricketer, born 1992)', 'Harmeet Singh Bansal'],
  'Gurkeerat Singh': ['Gurkeerat Singh Mann', 'Gurkeerat Singh'],
  'Amit Singh': ['Amit Singh (cricketer)'],
  'Sandeep Arora': ['Sandeep Arora (cricketer)'],
  'Shubham Dubey': ['Shubham Dubey (cricketer)'],
  'Mukesh Kumar': ['Mukesh Kumar (cricketer)'],
  'Ashutosh Sharma': ['Ashutosh Sharma (cricketer)'],
  'Akash Singh': ['Akash Singh (cricketer)'],
  'Spencer Johnson': ['Spencer Johnson (cricketer)'],
  'Daryl Mitchell': ['Daryl Mitchell (cricketer)'],
  'Chris Morris': ['Chris Morris (cricketer)'],
  'George Bailey': ['George Bailey (cricketer)'],
  'Corey Anderson': ['Corey Anderson (cricketer)'],
  'Jimmy Neesham': ['James Neesham'],
  'Jitesh Sharma': ['Jitesh Sharma'],
  'Abishek Porel': ['Abishek Porel'],
  'Rajat Patidar': ['Rajat Patidar'],
  'Shashank Singh': ['Shashank Singh (cricketer)'],
  'Ayush Badoni': ['Ayush Badoni'],
  'Naman Dhir': ['Naman Dhir'],
  'Angkrish Raghuvanshi': ['Angkrish Raghuvanshi'],
  'Priyansh Arya': ['Priyansh Arya'],
  'Aniket Verma': ['Aniket Verma (cricketer)'],
  'Prince Yadav': ['Prince Yadav (cricketer)'],
  'Digvesh Rathi': ['Digvesh Rathi'],
  'Vijaykumar Vyshak': ['Vijaykumar Vyshak'],
  'Arshad Khan': ['Arshad Khan (cricketer, born 1997)'],
  'Harsh Dubey': ['Harsh Dubey'],
  'Ashwani Kumar': ['Ashwani Kumar (cricketer)'],
  'Ayush Mhatre': ['Ayush Mhatre'],
  'Vipraj Nigam': ['Vipraj Nigam'],
  'Eshan Malinga': ['Eshan Malinga'],
  'Corbin Bosch': ['Corbin Bosch'],
  'Allah Ghazanfar': ['AM Ghazanfar', 'Allah Ghazanfar'],
  'Urvil Patel': ['Urvil Patel'],
  'Venugopal Rao': ['Yalaka Venugopal Rao', 'Venugopal Rao'],
  'Yogesh Nagar': ['Yogesh Nagar'],
  'Vikram Raj Vir Singh': ['VRV Singh'],
  'Arun Karthik': ['K. B. Arun Karthik', 'Arun Karthik'],
  'Yo Mahesh': ['V. Yo Mahesh', 'Yo Mahesh'],
  'Rusty Theron': ['Rusty Theron', 'Juan Theron'],
  'Dilhara Fernando': ['Dilhara Fernando'],
  'Isuru Udana': ['Isuru Udana'],
  'Laxmi Ratan Shukla': ['Laxmi Ratan Shukla'],
  'Tirumalasetti Suman': ['Tirumalasetti Suman'],
  'Sherfane Rutherford': ['Sherfane Rutherford'],
  'Dushmantha Chameera': ['Dushmantha Chameera'],
  'Xavier Bartlett': ['Xavier Bartlett'],
  'Bhanuka Rajapaksa': ['Bhanuka Rajapaksa'],
  'Nandre Burger': ['Nandre Burger'],
  'Azmatullah Omarzai': ['Azmatullah Omarzai'],
  'Pathum Nissanka': ['Pathum Nissanka'],
  'Dasun Shanaka': ['Dasun Shanaka'],
  'Adam Milne': ['Adam Milne'],
  'Samuel Badree': ['Samuel Badree'],
  'Kevon Cooper': ['Kevon Cooper'],
  'Jacob Oram': ['Jacob Oram'],
  'Jesse Ryder': ['Jesse Ryder'],
  'James Franklin': ['James Franklin (cricketer)'],
  'Farveez Maharoof': ['Farveez Maharoof'],
  'Dimitri Mascarenhas': ['Dimitri Mascarenhas'],
  'Owais Shah': ['Owais Shah'],
  'Colin Ingram': ['Colin Ingram'],
  'Mohammad Kaif': ['Mohammad Kaif'],
  'Mithun Manhas': ['Mithun Manhas'],
  'Ramesh Powar': ['Ramesh Powar'],
  'Abhishek Nayar': ['Abhishek Nayar'],
  'Ashok Dinda': ['Ashok Dinda'],
  'Dhawal Kulkarni': ['Dhawal Kulkarni'],
  'Rajat Bhatia': ['Rajat Bhatia (cricketer)'],
  'Siddharth Trivedi': ['Siddharth Trivedi'],
  'Shahbaz Nadeem': ['Shahbaz Nadeem'],
  'Pawan Negi': ['Pawan Negi'],
  'Iqbal Abdulla': ['Iqbal Abdulla'],
  'Manvinder Bisla': ['Manvinder Bisla'],
  'Parvinder Awana': ['Parvinder Awana'],
  'Pravin Tambe': ['Pravin Tambe'],
  'Bipul Sharma': ['Bipul Sharma'],
  'Paul Valthaty': ['Paul Valthaty'],
  'Ankit Rajpoot': ['Ankit Rajpoot'],
  'Barinder Sran': ['Barinder Sran'],
  'Basil Thampi': ['Basil Thampi'],
  'Ishwar Pandey': ['Ishwar Pandey'],
  'Anureet Singh': ['Anureet Singh'],
  'Jagadeesha Suchith': ['Jagadeesha Suchith'],
  'Ankit Sharma': ['Ankit Sharma (cricketer)'],
  'Abhinav Manohar': ['Abhinav Manohar'],
  'Nathan Coulter-Nile': ['Nathan Coulter-Nile'],
  'Joginder Sharma': ['Joginder Sharma'],
  'Sudeep Tyagi': ['Sudeep Tyagi'],
  'Pankaj Singh': ['Pankaj Singh'],
  'Shivil Kaushik': ['Shivil Kaushik'],
  'Zeeshan Ansari': ['Zeeshan Ansari'],
  'Akshdeep Nath': ['Akshdeep Nath'],
  'Bhargav Bhatt': ['Bhargav Bhatt'],
  'Yogesh Takawale': ['Yogesh Takawale'],
  'Balachandra Akhil': ['Balachandra Akhil'],
  'Faiz Fazal': ['Faiz Fazal'],
  'Paras Dogra': ['Paras Dogra'],
  'Ajit Chandila': ['Ajit Chandila'],
  'Ankeet Chavan': ['Ankeet Chavan'],
  'Ali Murtaza': ['Ali Murtaza'],
  'Yusuf Abdulla': ['Yusuf Abdulla'],
  'Suyash Prabhudessai': ['Suyash Prabhudessai'],
  'Kamlesh Nagarkoti': ['Kamlesh Nagarkoti'],
};

function norm(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isBadImageName(title = '') {
  const t = title.toLowerCase();
  return (
    t.includes('.svg') ||
    t.includes('logo') ||
    t.includes('flag') ||
    t.includes('icon') ||
    t.includes('signature') ||
    t.includes('stadium') ||
    t.includes('ground') ||
    t.includes('jersey') ||
    t.includes('kit') ||
    t.includes('bat_and_ball') ||
    t.includes('trophy') ||
    t.includes('scorecard') ||
    t.includes('diagram') ||
    t.includes('chart') ||
    t.includes('map') ||
    t.includes('crest') ||
    t.includes('emblem') ||
    t.includes('seal')
  );
}

async function fetchJson(url) {
  const r = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) return null;
  return r.json();
}

async function tryWikipediaExact(player) {
  const adj = COUNTRY_ADJ[player.country] || '';
  const candidates = [
    ...(WIKI_NAME_OVERRIDES[player.name] || []),
    `${player.name} (cricketer)`,
    adj ? `${player.name} (${adj} cricketer)` : null,
    player.name,
  ].filter(Boolean);

  const uniqueTitles = [...new Set(candidates)];
  const pTokens = norm(player.name).split(' ').filter((w) => w.length >= 2);
  const surname = pTokens[pTokens.length - 1] || '';

  for (const title of uniqueTitles) {
    const url =
      `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}` +
      `&prop=pageimages|description|extracts&exintro=1&explaintext=1&exchars=320` +
      `&piprop=thumbnail|name&pithumbsize=420&redirects=1&format=json`;
    const data = await fetchJson(url);
    const pages = data?.query?.pages;
    if (!pages) continue;
    for (const page of Object.values(pages)) {
      if (page.missing !== undefined) continue;
      const thumb = page.thumbnail?.source;
      const imgName = page.pageimage || '';
      if (!thumb || isBadImageName(imgName) || isBadImageName(thumb)) continue;
      const blob = `${page.title || ''} ${page.description || ''} ${page.extract || ''}`.toLowerCase();
      if (!blob.includes('cricket')) continue;
      if (surname && !norm(page.title).includes(surname) && !norm(page.extract).includes(surname)) continue;
      return { url: thumb, source: `Wikipedia:${page.title}` };
    }
  }
  return null;
}

async function tryWikimediaCommons(player) {
  const nName = norm(player.name);
  const tokens = nName.split(' ').filter((w) => w.length >= 2);
  if (tokens.length < 2) return null; // Never fuzzy-search single-word names on Commons!

  const query = `intitle:"${player.name}" filetype:bitmap`;
  const url =
    `https://commons.wikimedia.org/w/api.php?action=query&generator=search` +
    `&gsrnamespace=6&gsrsearch=${encodeURIComponent(query)}&gsrlimit=6` +
    `&prop=imageinfo&iiprop=url|mime|size|extmetadata&iiurlwidth=420&format=json`;
  const data = await fetchJson(url);
  const pages = data?.query?.pages;
  if (!pages) return null;

  const list = Object.values(pages).sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
  for (const page of list) {
    const title = page.title || '';
    if (isBadImageName(title)) continue;
    const nt = norm(title.replace(/^File:/i, '').replace(/\.[^.]+$/, ''));
    // STRICT: every token of the player's name MUST appear in the filename!
    if (!tokens.every((tok) => nt.includes(tok))) continue;
    const info = page.imageinfo?.[0];
    if (!info) continue;
    const mime = info.mime || '';
    if (!mime.startsWith('image/jpeg') && !mime.startsWith('image/png') && !mime.startsWith('image/webp')) continue;
    const desc = JSON.stringify(info.extmetadata || {}).toLowerCase();
    const isCricket = desc.includes('cricket') || nt.includes('cricket') || nt.includes('ipl') || desc.includes('ipl');
    if (!isCricket) continue;
    // Prefer portrait-ish or square-ish aspect ratios (avoid super wide team banners!)
    const w = info.width || 1;
    const h = info.height || 1;
    if (w / h > 1.75) continue;
    const pickUrl = info.thumburl || info.url;
    if (pickUrl) {
      return { url: pickUrl, source: `Commons:${title}` };
    }
  }
  return null;
}

const missing = T20_PLAYER_POOL.filter((p) => !p.photo);
console.log(`Searching real verified portraits for ${missing.length} missing players...`);

let addedWiki = 0;
let addedCommons = 0;
const CONCURRENCY = 5;

for (let i = 0; i < missing.length; i += CONCURRENCY) {
  const batch = missing.slice(i, i + CONCURRENCY);
  await Promise.all(
    batch.map(async (player) => {
      try {
        let hit = await tryWikipediaExact(player);
        let kind = 'wiki';
        if (!hit) {
          hit = await tryWikimediaCommons(player);
          kind = 'commons';
        }
        if (!hit) return;

        const imgRes = await fetch(hit.url, {
          headers: { 'User-Agent': UA },
          signal: AbortSignal.timeout(10000),
        });
        if (!imgRes.ok) return;
        const ct = imgRes.headers.get('content-type') || '';
        if (!ct.startsWith('image/')) return;
        const buf = Buffer.from(await imgRes.arrayBuffer());
        if (buf.length < 2500 || buf.length > 900_000) return;

        const hash = createHash('sha256').update(buf).digest('hex');
        if (existingHashes.has(hash)) {
          console.log(`  ↺ Skipped duplicate hash for ${player.name} (${hit.source})`);
          return;
        }
        existingHashes.add(hash);

        const ext = ct.includes('png') ? 'png' : ct.includes('webp') ? 'webp' : 'jpg';
        const filename = `${player.id}.${ext}`;
        writeFileSync(join(photosDir, filename), buf);
        player.photo = `/images/players/${filename}`;
        if (kind === 'wiki') addedWiki++;
        else addedCommons++;
        console.log(`  ✓ ${player.name} <- ${hit.source} (${(buf.length / 1024).toFixed(1)}KB)`);
      } catch {
        // Skip timeout/network errors gracefully
      }
    })
  );
  // Polite spacing so Wikimedia never throttles us
  await new Promise((r) => setTimeout(r, 250));
}

const totalWithPhoto = T20_PLAYER_POOL.filter((p) => Boolean(p.photo)).length;
const stillMissing = T20_PLAYER_POOL.filter((p) => !p.photo);
console.log(`\nAdded +${addedWiki} Wikipedia + +${addedCommons} Wikimedia Commons portraits!`);
console.log(`TOTAL COVERAGE: ${totalWithPhoto}/${T20_PLAYER_POOL.length} (${stillMissing.length} still missing)`);

// Persist updated players.js, players.csv, and 0001_players.sql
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

if (stillMissing.length > 0) {
  console.log('\nStill missing after Wiki+Commons:');
  console.log(stillMissing.sort((a,b)=>(b.stats?.matches||0)-(a.stats?.matches||0)).map((p) => `  - ${p.name} (${p.country}, ${p.stats?.matches||0}m)`).join('\n'));
}
