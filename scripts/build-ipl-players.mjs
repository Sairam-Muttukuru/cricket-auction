/**
 * Build IPL Mega Auction player catalogue with REAL career stats computed
 * directly from Cricsheet.org open IPL ball-by-ball JSON match files.
 *
 * Usage:
 *   node scripts/build-ipl-players.mjs "<path-to-extracted-cricsheet-json-dir>" [--skip-photos]
 */

import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { T20_PLAYER_POOL, PLAYER_SETS } from '../shared/src/players.js';

const matchesDir = process.argv[2];
const skipPhotos = process.argv.includes('--skip-photos');

if (!matchesDir || !existsSync(matchesDir)) {
  console.error('Usage: node scripts/build-ipl-players.mjs <cricsheet-matches-dir> [--skip-photos]');
  process.exit(1);
}

// Explicit Cricsheet abbreviated-name mapping for our 60 IPL Mega Auction players
const CRICSHEET_ALIASES = {
  pl_virat_kohli: ['V Kohli'],
  pl_rohit_sharma: ['RG Sharma'],
  pl_jasprit_bumrah: ['JJ Bumrah'],
  pl_hardik_pandya: ['HH Pandya'],
  pl_rashid_khan: ['Rashid Khan'],
  pl_jos_buttler: ['JC Buttler'],
  pl_suryakumar_yadav: ['SA Yadav'],
  pl_pat_cummins: ['PJ Cummins'],
  pl_shubman_gill: ['Shubman Gill'],
  pl_yashasvi_jaiswal: ['YBK Jaiswal'],
  pl_shreyas_iyer: ['SS Iyer'],
  pl_ruturaj_gaikwad: ['RD Gaikwad'],
  pl_travis_head: ['TM Head'],
  pl_rinku_singh: ['RK Singh'],
  pl_tilak_varma: ['Tilak Varma', 'NT Varma'],
  pl_abhishek_sharma: ['Abhishek Sharma'],
  pl_aiden_markram: ['AK Markram'],
  pl_david_miller: ['DA Miller'],
  pl_devon_conway: ['DP Conway'],
  pl_sai_sudharsan: ['B Sai Sudharsan', 'Sai Sudharsan'],
  pl_rajat_patidar: ['RM Patidar'],
  pl_harry_brook: ['HC Brook'],
  pl_rishabh_pant: ['RR Pant'],
  pl_kl_rahul: ['KL Rahul'],
  pl_sanju_samson: ['SV Samson'],
  pl_nicholas_pooran: ['N Pooran'],
  pl_heinrich_klaasen: ['H Klaasen'],
  pl_ishan_kishan: ['Ishan Kishan'],
  pl_phil_salt: ['PD Salt'],
  pl_quinton_de_kock: ['Q de Kock'],
  pl_ms_dhoni: ['MS Dhoni'],
  pl_jitesh_sharma: ['JM Sharma'],
  pl_dhruv_jurel: ['Dhruv Jurel'],
  pl_ravindra_jadeja: ['RA Jadeja'],
  pl_sunil_narine: ['SP Narine'],
  pl_andre_russell: ['AD Russell'],
  pl_axar_patel: ['AR Patel'],
  pl_glenn_maxwell: ['GJ Maxwell'],
  pl_cameron_green: ['C Green'],
  pl_marcus_stoinis: ['MP Stoinis'],
  pl_sam_curran: ['SM Curran'],
  pl_shivam_dube: ['S Dube'],
  pl_rachin_ravindra: ['R Ravindra'],
  pl_venkatesh_iyer: ['VR Iyer'],
  pl_nitish_reddy: ['Nithish Kumar Reddy', 'Nitish Kumar Reddy', 'K Nitish Kumar Reddy'],
  pl_washington_sundar: ['Washington Sundar'],
  pl_krunal_pandya: ['KH Pandya'],
  pl_mitchell_starc: ['MA Starc'],
  pl_trent_boult: ['TA Boult'],
  pl_mohammed_shami: ['Mohammed Shami'],
  pl_arshdeep_singh: ['Arshdeep Singh'],
  pl_mohammed_siraj: ['Mohammed Siraj'],
  pl_kagiso_rabada: ['K Rabada'],
  pl_bhuvneshwar_kumar: ['B Kumar'],
  pl_harshit_rana: ['Harshit Rana'],
  pl_kuldeep_yadav: ['Kuldeep Yadav'],
  pl_yuzvendra_chahal: ['YS Chahal'],
  pl_varun_chakravarthy: ['CV Varun'],
  pl_ravi_bishnoi: ['Ravi Bishnoi'],
  pl_adam_zampa: ['A Zampa'],
};

// Optional Wikipedia title overrides for accurate portrait lookup
const WIKI_TITLES = {
  pl_rinku_singh: 'Rinku_Singh_(cricketer)',
  pl_abhishek_sharma: 'Abhishek_Sharma_(cricketer)',
  pl_nitish_reddy: 'Nitish_Kumar_Reddy',
  pl_harshit_rana: 'Harshit_Rana',
  pl_dhruv_jurel: 'Dhruv_Jurel',
  pl_jitesh_sharma: 'Jitesh_Sharma',
  pl_sai_sudharsan: 'Sai_Sudharsan',
  pl_rajat_patidar: 'Rajat_Patidar',
  pl_tilak_varma: 'Tilak_Varma',
  pl_yashasvi_jaiswal: 'Yashasvi_Jaiswal',
  pl_ruturaj_gaikwad: 'Ruturaj_Gaikwad',
  pl_venkatesh_iyer: 'Venkatesh_Iyer',
  pl_varun_chakravarthy: 'Varun_Chakravarthy',
  pl_ravi_bishnoi: 'Ravi_Bishnoi',
  pl_arshdeep_singh: 'Arshdeep_Singh_(cricketer)',
};

const BOWLER_CREDITED_WICKETS = new Set([
  'bowled',
  'caught',
  'caught and bowled',
  'lbw',
  'stumped',
  'hit wicket',
]);

function makeStats() {
  return {
    matches: new Set(),
    seasons: new Set(),
    runs: 0,
    ballsFaced: 0,
    outs: 0,
    highest: 0,
    fifties: 0,
    hundreds: 0,
    fours: 0,
    sixes: 0,
    ballsBowled: 0,
    runsConceded: 0,
    wickets: 0,
    bestWkts: 0,
    bestRuns: 999,
  };
}

// Build reverse lookup map: cricsheetName -> playerId
const aliasToId = new Map();
for (const [playerId, aliases] of Object.entries(CRICSHEET_ALIASES)) {
  for (const a of aliases) aliasToId.set(a.toLowerCase(), playerId);
}

console.log(`Reading Cricsheet IPL match JSON files from ${matchesDir} ...`);
const files = readdirSync(matchesDir).filter((f) => f.endsWith('.json'));
console.log(`Found ${files.length} IPL match files.`);

const statsMap = new Map(T20_PLAYER_POOL.map((p) => [p.id, makeStats()]));
let latestDate = '';

for (const file of files) {
  const match = JSON.parse(readFileSync(join(matchesDir, file), 'utf8'));
  const info = match.info || {};
  const matchDate = info.dates?.[0] || '';
  if (matchDate > latestDate) latestDate = matchDate;
  const season = String(info.season || matchDate.slice(0, 4) || '');
  const matchId = file;

  // Track players appearing in squad playing XI
  for (const list of Object.values(info.players || {})) {
    for (const rawName of list) {
      const pid = aliasToId.get(rawName.toLowerCase());
      if (pid) {
        const s = statsMap.get(pid);
        s.matches.add(matchId);
        if (season) s.seasons.add(season);
      }
    }
  }

  // Per-match batting/bowling accumulators for 50s/100s/HS/best bowling
  const matchBat = new Map();
  const matchBowl = new Map();

  for (const inning of match.innings || []) {
    for (const over of inning.overs || []) {
      for (const d of over.deliveries || []) {
        const batId = aliasToId.get((d.batter || '').toLowerCase());
        const bowlId = aliasToId.get((d.bowler || '').toLowerCase());
        const extras = d.extras || {};
        const batRuns = d.runs?.batter ?? 0;
        const totalRuns = d.runs?.total ?? 0;
        const isWide = Boolean(extras.wides);
        const isNoBall = Boolean(extras.noballs);
        const isLegalForBowler = !isWide && !isNoBall;
        const isByeOrLegBye = Boolean(extras.byes) || Boolean(extras.legbyes);

        if (batId) {
          const s = statsMap.get(batId);
          s.runs += batRuns;
          if (!isWide) s.ballsFaced += 1;
          if (batRuns === 4 && !d.runs?.non_boundary) s.fours += 1;
          if (batRuns === 6 && !d.runs?.non_boundary) s.sixes += 1;
          s.matches.add(matchId);
          matchBat.set(batId, (matchBat.get(batId) || 0) + batRuns);
        }

        if (bowlId) {
          const s = statsMap.get(bowlId);
          if (isLegalForBowler) s.ballsBowled += 1;
          // Bowler conceded runs exclude byes/legbyes/penalties
          const conceded = isByeOrLegBye ? 0 : totalRuns - (extras.penalty || 0);
          s.runsConceded += conceded;
          s.matches.add(matchId);

          const prev = matchBowl.get(bowlId) || { w: 0, r: 0 };
          prev.r += conceded;
          matchBowl.set(bowlId, prev);
        }

        for (const w of d.wickets || []) {
          const outId = aliasToId.get((w.player_out || '').toLowerCase());
          if (outId) statsMap.get(outId).outs += 1;
          if (bowlId && BOWLER_CREDITED_WICKETS.has(w.kind)) {
            statsMap.get(bowlId).wickets += 1;
            const prev = matchBowl.get(bowlId) || { w: 0, r: 0 };
            prev.w += 1;
            matchBowl.set(bowlId, prev);
          }
        }
      }
    }
  }

  for (const [pid, r] of matchBat.entries()) {
    const s = statsMap.get(pid);
    if (r > s.highest) s.highest = r;
    if (r >= 100) s.hundreds += 1;
    else if (r >= 50) s.fifties += 1;
  }

  for (const [pid, fig] of matchBowl.entries()) {
    const s = statsMap.get(pid);
    if (fig.w > s.bestWkts || (fig.w === s.bestWkts && fig.w > 0 && fig.r < s.bestRuns)) {
      s.bestWkts = fig.w;
      s.bestRuns = fig.r;
    }
  }
}

const statsUpdatedAt = latestDate || new Date().toISOString().slice(0, 10);
const statsSource = `Cricsheet IPL ball-by-ball (${files.length} matches, thru ${statsUpdatedAt})`;

// Optional Wikipedia portrait fetcher for players without local photos
const photosDir = resolve('frontend/public/images/players');
if (!skipPhotos) {
  mkdirSync(photosDir, { recursive: true });
}

async function fetchPortraitIfNeeded(player) {
  if (player.photo) return player.photo; // already has curated /images/*.jpg
  const localPath = join(photosDir, `${player.id}.jpg`);
  const publicPath = `/images/players/${player.id}.jpg`;
  if (existsSync(localPath)) return publicPath;
  if (skipPhotos) return null;

  const wikiTitle = WIKI_TITLES[player.id] || player.name.replace(/\s+/g, '_');
  try {
    const apiRes = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wikiTitle)}`,
      { headers: { 'User-Agent': 'CricketAuctionArena/1.0 (https://example.com)' } }
    );
    if (!apiRes.ok) return null;
    const summary = await apiRes.json();
    const thumbUrl = summary?.thumbnail?.source;
    if (!thumbUrl) return null;
    // Skip SVGs / placeholders
    if (/\.svg/i.test(thumbUrl)) return null;

    const imgRes = await fetch(thumbUrl, {
      headers: { 'User-Agent': 'CricketAuctionArena/1.0 (https://example.com)' },
    });
    if (!imgRes.ok) return null;
    const buf = Buffer.from(await imgRes.arrayBuffer());
    if (buf.length < 4000) return null;
    writeFileSync(localPath, buf);
    return publicPath;
  } catch {
    return null;
  }
}

const enriched = [];
let matchedCount = 0;
let photoCount = 0;

for (const player of T20_PLAYER_POOL) {
  const s = statsMap.get(player.id);
  const matches = s.matches.size;
  if (matches > 0) matchedCount += 1;
  else console.warn(`WARN: No Cricsheet IPL match found for ${player.name}`);

  const average = s.outs > 0 ? Number((s.runs / s.outs).toFixed(1)) : s.runs > 0 ? s.runs : 0;
  const strikeRate = s.ballsFaced > 0 ? Number(((s.runs / s.ballsFaced) * 100).toFixed(1)) : 0;
  const economy =
    s.ballsBowled > 0 ? Number((s.runsConceded / (s.ballsBowled / 6)).toFixed(2)) : 0;
  const bowlAvg = s.wickets > 0 ? Number((s.runsConceded / s.wickets).toFixed(1)) : 0;
  const bestBowling = s.bestWkts > 0 ? `${s.bestWkts}/${s.bestRuns}` : null;

  const photo = await fetchPortraitIfNeeded(player);
  if (photo) photoCount += 1;

  enriched.push({
    ...player,
    overseas: player.country !== 'India',
    ...(photo ? { photo } : {}),
    stats: {
      matches,
      runs: s.runs,
      average,
      strikeRate,
      highest: s.highest,
      fifties: s.fifties,
      hundreds: s.hundreds,
      fours: s.fours,
      sixes: s.sixes,
      wickets: s.wickets,
      economy,
      bowlingAverage: bowlAvg,
      bestBowling,
      seasons: s.seasons.size,
      source: 'Cricsheet IPL',
      updatedAt: statsUpdatedAt,
    },
  });
}

console.log(`Matched stats: ${matchedCount}/${T20_PLAYER_POOL.length} players | Photos ready: ${photoCount}/${T20_PLAYER_POOL.length}`);

// 1. Write master editable CSV
const csvCols = [
  'id',
  'name',
  'country',
  'overseas',
  'role',
  'setId',
  'battingStyle',
  'bowlingStyle',
  'basePrice',
  'matches',
  'runs',
  'average',
  'strikeRate',
  'highest',
  'fifties',
  'hundreds',
  'wickets',
  'economy',
  'bowlingAverage',
  'bestBowling',
  'photo',
  'statsSource',
  'statsUpdatedAt',
];

const escCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const csvLines = [csvCols.join(',')];
for (const p of enriched) {
  csvLines.push(
    [
      p.id,
      p.name,
      p.country,
      p.overseas ? 'true' : 'false',
      p.role,
      p.setId,
      p.battingStyle || '',
      p.bowlingStyle || '',
      p.basePrice,
      p.stats.matches,
      p.stats.runs,
      p.stats.average,
      p.stats.strikeRate,
      p.stats.highest,
      p.stats.fifties,
      p.stats.hundreds,
      p.stats.wickets,
      p.stats.economy,
      p.stats.bowlingAverage,
      p.stats.bestBowling || '',
      p.photo || '',
      statsSource,
      statsUpdatedAt,
    ]
      .map(escCsv)
      .join(',')
  );
}
writeFileSync(resolve('database/seed/players.csv'), csvLines.join('\n') + '\n', 'utf8');

// 2. Write shared/src/players.js (used live by AuctionRoomDO & frontend)
const jsOut = `// AUTO-GENERATED by scripts/build-ipl-players.mjs
// Source: ${statsSource}
// Edit database/seed/players.csv and re-run the script to update stats or add players.

export const PLAYER_SETS = ${JSON.stringify(PLAYER_SETS, null, 2)};

export const IPL_STATS_META = {
  source: ${JSON.stringify(statsSource)},
  updatedAt: ${JSON.stringify(statsUpdatedAt)},
  matchCount: ${files.length},
};

export const T20_PLAYER_POOL = ${JSON.stringify(enriched, null, 2)};
`;
writeFileSync(resolve('shared/src/players.js'), jsOut, 'utf8');

// 3. Write database/seed/0001_players.sql (for Cloudflare D1)
const escSql = (v) => `'${String(v).replace(/'/g, "''")}'`;
const sqlRows = enriched.map((p) => {
  const batStyle = p.battingStyle === 'Left-hand' ? "'left_hand'" : "'right_hand'";
  const bowlStyle = p.bowlingStyle ? escSql(p.bowlingStyle) : 'NULL';
  const img = p.photo ? escSql(p.photo) : 'NULL';
  return `(${escSql(p.id)}, ${escSql(p.name)}, ${escSql(p.country)}, ${escSql(p.role)}, ${batStyle}, ${bowlStyle}, ${p.basePrice}, ${img}, ${escSql(JSON.stringify(p.stats))}, ${escSql(statsSource)}, ${escSql(statsUpdatedAt)})`;
});

const sqlOut = `-- AUTO-GENERATED by scripts/build-ipl-players.mjs
-- Source: ${statsSource}

INSERT OR REPLACE INTO players (id, name, country, primary_role, batting_style, bowling_style, base_price, image_ref, stats_json, stats_source, stats_updated_at) VALUES
${sqlRows.join(',\n')};
`;
writeFileSync(resolve('database/seed/0001_players.sql'), sqlOut, 'utf8');

console.log('Generated database/seed/players.csv, shared/src/players.js, and database/seed/0001_players.sql!');
