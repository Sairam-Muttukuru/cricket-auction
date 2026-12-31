/**
 * Fetches missing real player portraits from Wikipedia REST API for the
 * expanded 240-player IPL pool and updates shared/src/players.js,
 * database/seed/players.csv, and database/seed/0001_players.sql.
 *
 * Uses Wikipedia's open search API as fallback for abbreviated Cricsheet names
 * (e.g. "S Dhawan" -> "Shikhar Dhawan", "DA Warner" -> "David Warner").
 */

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { IPL_STATS_META, PLAYER_SETS, T20_PLAYER_POOL } from '../shared/src/players.js';

const photosDir = resolve('frontend/public/images/players');
mkdirSync(photosDir, { recursive: true });

// Direct Wikipedia article overrides for popular abbreviated Cricsheet names
const WIKI_OVERRIDES = {
  'S Dhawan': 'Shikhar_Dhawan',
  'AM Rahane': 'Ajinkya_Rahane',
  'AT Rayudu': 'Ambati_Rayudu',
  'DA Warner': 'David_Warner_(cricketer)',
  'MK Pandey': 'Manish_Pandey',
  'F du Plessis': 'Faf_du_Plessis',
  'MA Agarwal': 'Mayank_Agarwal',
  'N Rana': 'Nitish_Rana',
  'RA Tripathi': 'Rahul_Tripathi',
  'KS Williamson': 'Kane_Williamson',
  'D Padikkal': 'Devdutt_Padikkal',
  'PP Shaw': 'Prithvi_Shaw',
  'SO Hetmyer': 'Shimron_Hetmyer',
  'R Parag': 'Riyan_Parag',
  'V Shankar': 'Vijay_Shankar',
  'KK Nair': 'Karun_Nair',
  'KD Karthik': 'Dinesh_Karthik',
  'WP Saha': 'Wriddhiman_Saha',
  'RV Uthappa': 'Robin_Uthappa',
  'AB de Villiers': 'AB_de_Villiers',
  'JM Bairstow': 'Jonny_Bairstow',
  'N Jagadeesan': 'N._Jagadeesan',
  'R Ashwin': 'Ravichandran_Ashwin',
  'A Mishra': 'Amit_Mishra',
  'UT Yadav': 'Umesh_Yadav',
  'I Sharma': 'Ishant_Sharma',
  'DL Chahar': 'Deepak_Chahar',
  'SN Thakur': 'Shardul_Thakur',
  'HV Patel': 'Harshal_Patel',
  'KK Ahmed': 'Khaleel_Ahmed',
  'RD Chahar': 'Rahul_Chahar',
  'M Prasidh Krishna': 'Prasidh_Krishna',
  'JD Unadkat': 'Jaydev_Unadkat',
  'PP Chawla': 'Piyush_Chawla',
  'KV Sharma': 'Karn_Sharma',
  'DJ Hooda': 'Deepak_Hooda',
  'JR Hazlewood': 'Josh_Hazlewood',
  'JC Archer': 'Jofra_Archer',
  'LH Ferguson': 'Lockie_Ferguson',
  'LS Livingstone': 'Liam_Livingstone',
  'MM Ali': 'Moeen_Ali',
  'MR Marsh': 'Mitchell_Marsh',
  'DJ Mitchell': 'Daryl_Mitchell',
  'T David': 'Tim_David',
  'R Powell': 'Rovman_Powell',
  'R Shepherd': 'Romario_Shepherd',
  'J Holder': 'Jason_Holder',
  'A Joseph': 'Alzarri_Joseph',
  'KA Pollard': 'Kieron_Pollard',
  'DJ Bravo': 'Dwayne_Bravo',
  'CH Gayle': 'Chris_Gayle',
  'T Stubbs': 'Tristan_Stubbs',
  'D Brevis': 'Dewald_Brevis',
  'M Jansen': 'Marco_Jansen',
  'L Ngidi': 'Lungi_Ngidi',
  'G Coetzee': 'Gerald_Coetzee',
  'M Pathirana': 'Matheesha_Pathirana',
  'M Theekshana': 'Maheesh_Theekshana',
  'W Hasaranga': 'Wanindu_Hasaranga',
  'A Nortje': 'Anrich_Nortje',
  'MJ Santner': 'Mitchell_Santner',
  'AJ Finch': 'Aaron_Finch',
  'SPD Smith': 'Steve_Smith_(cricketer)',
  'CA Lynn': 'Chris_Lynn',
  'SK Raina': 'Suresh_Raina',
  'PA Patel': 'Parthiv_Patel',
  'TU Deshpande': 'Tushar_Deshpande',
  'MK Lomror': 'Mahipal_Lomror',
  'A Badoni': 'Ayush_Badoni',
  'N Wadhera': 'Nehal_Wadhera',
  'A Samad': 'Abdul_Samad_(cricketer)',
  'M Shahrukh Khan': 'Shahrukh_Khan_(cricketer)',
  'A Raghuvanshi': 'Angkrish_Raghuvanshi',
  'S Rutherford': 'Sherfane_Rutherford',
  'RR Rossouw': 'Rilee_Rossouw',
  'SM Billings': 'Sam_Billings',
  'KR Mayers': 'Kyle_Mayers',
  'J Fraser-McGurk': 'Jake_Fraser-McGurk',
  'M Wade': 'Matthew_Wade',
  'C Jordan': 'Chris_Jordan_(cricketer)',
  'AJ Tye': 'Andrew_Tye',
  'L Wood': 'Luke_Wood',
  'R Topley': 'Reece_Topley',
  'W Jacks': 'Will_Jacks',
  'M Wood': 'Mark_Wood_(cricketer)',
  'JJ Roy': 'Jason_Roy',
  'E Lewis': 'Evin_Lewis',
  'R Rickelton': 'Ryan_Rickelton',
  'J Inglis': 'Josh_Inglis',
  'S Hope': 'Shai_Hope',
  'M Bracewell': 'Michael_Bracewell_(cricketer)',
  'D Pretorius': 'Dwaine_Pretorius',
  'A Milne': 'Adam_Milne',
  'O McCoy': 'Odean_Smith',
  'TG Southee': 'Tim_Southee',
  'I Sodhi': 'Ish_Sodhi',
  'S Gopal': 'Shreyas_Gopal',
  'K Gowtham': 'Krishnappa_Gowtham',
  'M Ashwin': 'Murugan_Ashwin',
  'R Sai Kishore': 'R._Sai_Kishore',
  'K Kartikeya': 'Kumar_Kartikeya',
  'M Markande': 'Mayank_Markande',
  'PK Garg': 'Priyam_Garg',
  'S Baby': 'Sachin_Baby',
  'M Vohra': 'Manan_Vohra',
  'C Sakariya': 'Chetan_Sakariya',
  'S Mavi': 'Shivam_Mavi',
  'R Tewatia': 'Rahul_Tewatia',
  'Abishek Porel': 'Abhishek_Porel',
  'P Simran Singh': 'Prabhsimran_Singh',
  'Sandeep Sharma': 'Sandeep_Sharma_(cricketer)',
  'Umran Malik': 'Umran_Malik',
  'Yash Dayal': 'Yash_Dayal',
  'T Natarajan': 'T._Natarajan',
  'Avesh Khan': 'Avesh_Khan',
  'Mukesh Kumar': 'Mukesh_Kumar_(cricketer)',
  'Akash Deep': 'Akash_Deep',
  'Mayank Yadav': 'Mayank_Yadav',
  'Suyash Sharma': 'Suyash_Sharma',
  'Noor Ahmad': 'Noor_Ahmad',
  'Fazalhaq Farooqi': 'Fazalhaq_Farooqi',
  'Rahmanullah Gurbaz': 'Rahmanullah_Gurbaz',
  'Naveen-ul-Haq': 'Naveen-ul-Haq',
  'Mustafizur Rahman': 'Mustafizur_Rahman',
  'Shakib Al Hasan': 'Shakib_Al_Hasan',
  'Mohammad Nabi': 'Mohammad_Nabi',
  'Mujeeb Ur Rahman': 'Mujeeb_Ur_Rahman',
  'Rinku Singh': 'Rinku_Singh_(cricketer)',
  'Harshit Rana': 'Harshit_Rana',
  'Sai Sudharsan': 'Sai_Sudharsan',
  'Dhruv Jurel': 'Dhruv_Jurel',
  'Jitesh Sharma': 'Jitesh_Sharma',
  'Nitish Kumar Reddy': 'Nitish_Kumar_Reddy',
  'Abhishek Sharma': 'Abhishek_Sharma_(cricketer)',
  'Arshdeep Singh': 'Arshdeep_Singh_(cricketer)',
  'Rajat Patidar': 'Rajat_Patidar',
  'Tilak Varma': 'Tilak_Varma',
  'Yashasvi Jaiswal': 'Yashasvi_Jaiswal',
  'Ruturaj Gaikwad': 'Ruturaj_Gaikwad',
  'Venkatesh Iyer': 'Venkatesh_Iyer',
  'Varun Chakravarthy': 'Varun_Chakravarthy',
  'Ravi Bishnoi': 'Ravi_Bishnoi',
};

const HEADERS = { 'User-Agent': 'CricketAuctionArena/1.0 (https://example.com)' };

async function tryWikiSummary(title) {
  const res = await fetch(
    `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
    { headers: HEADERS }
  );
  if (!res.ok) return null;
  const data = await res.json();
  // Guard against wrong non-cricketer articles when auto-searching
  const desc = `${data.description || ''} ${data.extract || ''}`.toLowerCase();
  if (!desc.includes('cricket')) return null;
  const thumb = data?.thumbnail?.source;
  if (!thumb || /\.svg/i.test(thumb)) return null;
  return thumb;
}

async function resolveImageUrl(player) {
  const direct = WIKI_OVERRIDES[player.name];
  if (direct) {
    const thumb = await tryWikiSummary(direct);
    if (thumb) return thumb;
  }

  // Fallback: direct page title
  const directByName = await tryWikiSummary(player.name.replace(/\s+/g, '_'));
  if (directByName) return directByName;

  // Fallback: Wikipedia search scoped to "cricketer"
  try {
    const sRes = await fetch(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        `${player.name} cricketer`
      )}&srlimit=1&format=json`,
      { headers: HEADERS }
    );
    if (sRes.ok) {
      const sData = await sRes.json();
      const hit = sData?.query?.search?.[0]?.title;
      if (hit) {
        return await tryWikiSummary(hit.replace(/\s+/g, '_'));
      }
    }
  } catch {
    // ignore
  }
  return null;
}

const CONCURRENCY = 6;
let fetched = 0;
let alreadyHad = 0;

const targets = T20_PLAYER_POOL.filter((p) => {
  if (p.photo) {
    alreadyHad += 1;
    return false;
  }
  const existing = join(photosDir, `${p.id}.jpg`);
  if (existsSync(existing)) {
    p.photo = `/images/players/${p.id}.jpg`;
    alreadyHad += 1;
    return false;
  }
  return true;
});

console.log(`Already have ${alreadyHad} photos; attempting ${targets.length} missing players...`);

for (let i = 0; i < targets.length; i += CONCURRENCY) {
  const batch = targets.slice(i, i + CONCURRENCY);
  await Promise.all(
    batch.map(async (p) => {
      try {
        const url = await resolveImageUrl(p);
        if (!url) return;
        const imgRes = await fetch(url, { headers: HEADERS });
        if (!imgRes.ok) return;
        const buf = Buffer.from(await imgRes.arrayBuffer());
        if (buf.length < 3500) return;
        writeFileSync(join(photosDir, `${p.id}.jpg`), buf);
        p.photo = `/images/players/${p.id}.jpg`;
        fetched += 1;
      } catch {
        // skip silently
      }
    })
  );
  process.stdout.write(`Progress: ${Math.min(i + CONCURRENCY, targets.length)}/${targets.length} (fetched +${fetched})\r`);
}

console.log(`\nDone! Fetched +${fetched} new photos. Total with photos: ${alreadyHad + fetched}/${T20_PLAYER_POOL.length}`);

// Regenerate shared/src/players.js
const osTotal = T20_PLAYER_POOL.filter((p) => p.overseas).length;
const jsOut = `// AUTO-GENERATED by scripts/expand-ipl-pool.mjs & scripts/fetch-missing-photos.mjs
// Source: ${IPL_STATS_META.source}
// ${T20_PLAYER_POOL.length} real IPL players (${T20_PLAYER_POOL.length - osTotal} Indian, ${osTotal} Overseas)

export const PLAYER_SETS = ${JSON.stringify(PLAYER_SETS, null, 2)};

export const IPL_STATS_META = ${JSON.stringify(IPL_STATS_META, null, 2)};

export const T20_PLAYER_POOL = ${JSON.stringify(T20_PLAYER_POOL, null, 2)};
`;
writeFileSync(resolve('shared/src/players.js'), jsOut, 'utf8');

// Regenerate database/seed/players.csv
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

// Regenerate database/seed/0001_players.sql (batched by 60)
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
  `-- AUTO-GENERATED by scripts/expand-ipl-pool.mjs & scripts/fetch-missing-photos.mjs\n-- Source: ${IPL_STATS_META.source}\n\n${chunks.join('\n\n')}\n`,
  'utf8'
);
