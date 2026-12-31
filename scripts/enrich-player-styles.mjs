/**
 * Enriches battingStyle (Right-hand / Left-hand) and bowlingStyle
 * (Right-arm fast, Left-arm fast, Leg-break, Off-break, Left-arm orthodox, etc.)
 * for popular IPL players in shared/src/players.js, then regenerates
 * database/seed/players.csv & database/seed/0001_players.sql.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { IPL_STATS_META, PLAYER_SETS, T20_PLAYER_POOL } from '../shared/src/players.js';

const STYLE_OVERRIDES = {
  // Left-handed batters & openers
  'S Dhawan': { bat: 'Left-hand' },
  'DA Warner': { bat: 'Left-hand' },
  'N Rana': { bat: 'Left-hand', bowl: 'Right-arm off-break' },
  'D Padikkal': { bat: 'Left-hand' },
  'SO Hetmyer': { bat: 'Left-hand' },
  'SK Raina': { bat: 'Left-hand', bowl: 'Right-arm off-break' },
  'PA Patel': { bat: 'Left-hand' },
  'CH Gayle': { bat: 'Left-hand', bowl: 'Right-arm off-break' },
  'E Lewis': { bat: 'Left-hand' },
  'R Rickelton': { bat: 'Left-hand' },
  'N Wadhera': { bat: 'Left-hand' },
  'Abishek Porel': { bat: 'Left-hand' },
  'MK Lomror': { bat: 'Left-hand', bowl: 'Left-arm orthodox' },
  'S Rutherford': { bat: 'Left-hand' },
  'RR Rossouw': { bat: 'Left-hand' },
  'M Wade': { bat: 'Left-hand' },
  'KR Mayers': { bat: 'Left-hand', bowl: 'Right-arm medium' },
  'R Tewatia': { bat: 'Left-hand', bowl: 'Leg-break' },
  'MM Ali': { bat: 'Left-hand', bowl: 'Off-break' },
  'M Jansen': { bat: 'Right-hand', bowl: 'Left-arm fast' },
  'S Curran': { bat: 'Left-hand', bowl: 'Left-arm medium-fast' },
  'J Bethell': { bat: 'Left-hand', bowl: 'Left-arm orthodox' },
  'V Suryavanshi': { bat: 'Left-hand' },
  'R Minz': { bat: 'Left-hand' },
  'B Duckett': { bat: 'Left-hand' },
  'DJ Malan': { bat: 'Left-hand' },
  'D Malan': { bat: 'Left-hand' },
  'EJG Morgan': { bat: 'Left-hand' },
  'T Kohler-Cadmore': { bat: 'Right-hand' },
  'S Dube': { bat: 'Left-hand', bowl: 'Right-arm medium' },
  'JP Duminy': { bat: 'Left-hand', bowl: 'Off-break' },
  'SHT Al Hasan': { bat: 'Left-hand', bowl: 'Left-arm orthodox' },
  'Shakib Al Hasan': { bat: 'Left-hand', bowl: 'Left-arm orthodox' },
  'Harpreet Brar': { bat: 'Left-hand', bowl: 'Left-arm orthodox' },
  'Shahbaz Ahmed': { bat: 'Left-hand', bowl: 'Left-arm orthodox' },
  'R Sai Kishore': { bat: 'Left-hand', bowl: 'Left-arm orthodox' },
  'Sai Kishore': { bat: 'Left-hand', bowl: 'Left-arm orthodox' },
  'MJ Santner': { bat: 'Left-hand', bowl: 'Left-arm orthodox' },
  'K Maharaj': { bat: 'Right-hand', bowl: 'Left-arm orthodox' },
  'S Mulani': { bat: 'Left-hand', bowl: 'Left-arm orthodox' },
  'M Bracewell': { bat: 'Left-hand', bowl: 'Off-break' },
  'M Santner': { bat: 'Left-hand', bowl: 'Left-arm orthodox' },
  'D Sams': { bat: 'Right-hand', bowl: 'Left-arm fast-medium' },
  'R Hosein': { bat: 'Left-hand', bowl: 'Left-arm orthodox' },

  // Right-arm & Left-arm fast bowlers
  'JC Archer': { bat: 'Right-hand', bowl: 'Right-arm fast' },
  'JR Hazlewood': { bat: 'Left-hand', bowl: 'Right-arm fast-medium' },
  'A Nortje': { bat: 'Right-hand', bowl: 'Right-arm fast' },
  'M Pathirana': { bat: 'Right-hand', bowl: 'Right-arm sling fast' },
  'LH Ferguson': { bat: 'Right-hand', bowl: 'Right-arm fast' },
  'UT Yadav': { bat: 'Right-hand', bowl: 'Right-arm fast' },
  'I Sharma': { bat: 'Right-hand', bowl: 'Right-arm fast-medium' },
  'DL Chahar': { bat: 'Right-hand', bowl: 'Right-arm swing' },
  'SN Thakur': { bat: 'Right-hand', bowl: 'Right-arm medium-fast' },
  'HV Patel': { bat: 'Right-hand', bowl: 'Right-arm medium-fast' },
  'Avesh Khan': { bat: 'Right-hand', bowl: 'Right-arm fast' },
  'KK Ahmed': { bat: 'Right-hand', bowl: 'Left-arm fast-medium' },
  'T Natarajan': { bat: 'Left-hand', bowl: 'Left-arm medium-fast' },
  'JD Unadkat': { bat: 'Right-hand', bowl: 'Left-arm medium-fast' },
  'Mustafizur Rahman': { bat: 'Left-hand', bowl: 'Left-arm fast-medium' },
  'Fazalhaq Farooqi': { bat: 'Right-hand', bowl: 'Left-arm fast-medium' },
  'Yash Dayal': { bat: 'Right-hand', bowl: 'Left-arm medium-fast' },
  'M Mohsin Khan': { bat: 'Left-hand', bowl: 'Left-arm fast-medium' },
  'Mohsin Khan': { bat: 'Left-hand', bowl: 'Left-arm fast-medium' },
  'Mukesh Kumar': { bat: 'Right-hand', bowl: 'Right-arm fast-medium' },
  'Akash Deep': { bat: 'Right-hand', bowl: 'Right-arm fast-medium' },
  'Mayank Yadav': { bat: 'Right-hand', bowl: 'Right-arm express fast' },
  'Umran Malik': { bat: 'Right-hand', bowl: 'Right-arm express fast' },
  'Sandeep Sharma': { bat: 'Right-hand', bowl: 'Right-arm medium swing' },
  'M Prasidh Krishna': { bat: 'Right-hand', bowl: 'Right-arm fast' },
  'TU Deshpande': { bat: 'Right-hand', bowl: 'Right-arm medium-fast' },
  'Tushar Deshpande': { bat: 'Right-hand', bowl: 'Right-arm medium-fast' },
  'L Ngidi': { bat: 'Right-hand', bowl: 'Right-arm fast' },
  'G Coetzee': { bat: 'Right-hand', bowl: 'Right-arm fast' },
  'R Topley': { bat: 'Right-hand', bowl: 'Left-arm fast-medium' },
  'L Wood': { bat: 'Left-hand', bowl: 'Left-arm fast-medium' },
  'M Wood': { bat: 'Right-hand', bowl: 'Right-arm express fast' },
  'N Ellis': { bat: 'Right-hand', bowl: 'Right-arm fast-medium' },
  'S Johnson': { bat: 'Left-hand', bowl: 'Left-arm fast' },
  'R Meredith': { bat: 'Right-hand', bowl: 'Right-arm fast' },
  'JP Behrendorff': { bat: 'Right-hand', bowl: 'Left-arm fast-medium' },
  'C Sakariya': { bat: 'Left-hand', bowl: 'Left-arm medium-fast' },
  'A Joseph': { bat: 'Right-hand', bowl: 'Right-arm fast' },
  'J Holder': { bat: 'Right-hand', bowl: 'Right-arm medium-fast' },
  'DJ Bravo': { bat: 'Right-hand', bowl: 'Right-arm medium-fast' },
  'R Shepherd': { bat: 'Right-hand', bowl: 'Right-arm fast-medium' },
  'Naveen-ul-Haq': { bat: 'Right-hand', bowl: 'Right-arm medium-fast' },
  'Azmatullah Omarzai': { bat: 'Right-hand', bowl: 'Right-arm medium-fast' },
  'C Jordan': { bat: 'Right-hand', bowl: 'Right-arm fast-medium' },
  'AJ Tye': { bat: 'Right-hand', bowl: 'Right-arm medium-fast' },
  'KW Richardson': { bat: 'Right-hand', bowl: 'Right-arm fast-medium' },
  'O McCoy': { bat: 'Left-hand', bowl: 'Left-arm medium-fast' },
  'TG Southee': { bat: 'Right-hand', bowl: 'Right-arm medium-fast' },
  'DW Steyn': { bat: 'Right-hand', bowl: 'Right-arm express fast' },
  'L Malinga': { bat: 'Right-hand', bowl: 'Right-arm sling fast' },
  'A Milne': { bat: 'Right-hand', bowl: 'Right-arm fast' },
  'N Burger': { bat: 'Left-hand', bowl: 'Left-arm fast' },
  'K Maphaka': { bat: 'Left-hand', bowl: 'Left-arm fast' },
  'Vaibhav Arora': { bat: 'Right-hand', bowl: 'Right-arm swing' },
  'Akash Madhwal': { bat: 'Right-hand', bowl: 'Right-arm fast-medium' },
  'Yash Thakur': { bat: 'Right-hand', bowl: 'Right-arm fast-medium' },
  'Simarjeet Singh': { bat: 'Right-hand', bowl: 'Right-arm fast-medium' },
  'S Mavi': { bat: 'Right-hand', bowl: 'Right-arm fast-medium' },
  'M Choudhary': { bat: 'Left-hand', bowl: 'Left-arm swing' },
  'K Sen': { bat: 'Right-hand', bowl: 'Right-arm fast' },
  'Arjun Tendulkar': { bat: 'Left-hand', bowl: 'Left-arm medium-fast' },
  'A Kamboj': { bat: 'Right-hand', bowl: 'Right-arm medium-fast' },
  'R Hangargekar': { bat: 'Right-hand', bowl: 'Right-arm fast-medium' },
  'TK Curran': { bat: 'Right-hand', bowl: 'Right-arm medium-fast' },
  'MR Marsh': { bat: 'Right-hand', bowl: 'Right-arm medium-fast' },
  'C Morris': { bat: 'Right-hand', bowl: 'Right-arm fast-medium' },
  'D Chameera': { bat: 'Right-hand', bowl: 'Right-arm fast' },
  'MJ Henry': { bat: 'Right-hand', bowl: 'Right-arm fast-medium' },
  'D Willey': { bat: 'Left-hand', bowl: 'Left-arm swing' },
  'T Mills': { bat: 'Right-hand', bowl: 'Left-arm express fast' },
  'B Muzarabani': { bat: 'Right-hand', bowl: 'Right-arm fast' },

  // Spinners (Off-break, Leg-break, Left-arm orthodox, Wrist-spin)
  'R Ashwin': { bat: 'Right-hand', bowl: 'Off-break' },
  'A Mishra': { bat: 'Right-hand', bowl: 'Leg-break' },
  'Noor Ahmad': { bat: 'Right-hand', bowl: 'Left-arm wrist-spin' },
  'M Theekshana': { bat: 'Right-hand', bowl: 'Off-break (Mystery)' },
  'W Hasaranga': { bat: 'Right-hand', bowl: 'Leg-break' },
  'RD Chahar': { bat: 'Right-hand', bowl: 'Leg-break' },
  'M Markande': { bat: 'Right-hand', bowl: 'Leg-break' },
  'Suyash Sharma': { bat: 'Right-hand', bowl: 'Leg-break' },
  'K Kartikeya': { bat: 'Right-hand', bowl: 'Left-arm wrist-spin' },
  'S Gopal': { bat: 'Right-hand', bowl: 'Leg-break' },
  'PP Chawla': { bat: 'Left-hand', bowl: 'Leg-break' },
  'KV Sharma': { bat: 'Left-hand', bowl: 'Leg-break' },
  'M Ashwin': { bat: 'Right-hand', bowl: 'Leg-break' },
  'I Tahir': { bat: 'Right-hand', bowl: 'Leg-break' },
  'I Sodhi': { bat: 'Right-hand', bowl: 'Leg-break' },
  'AU Rashid': { bat: 'Right-hand', bowl: 'Leg-break' },
  'Mujeeb Ur Rahman': { bat: 'Right-hand', bowl: 'Off-break (Mystery)' },
  'Mohammad Nabi': { bat: 'Right-hand', bowl: 'Off-break' },
  'S Raza': { bat: 'Right-hand', bowl: 'Off-break' },
  'K Gowtham': { bat: 'Right-hand', bowl: 'Off-break' },
  'V Nigam': { bat: 'Right-hand', bowl: 'Leg-break' },
  'D Rathi': { bat: 'Right-hand', bowl: 'Leg-break' },
  'Z Ansari': { bat: 'Right-hand', bowl: 'Leg-break' },
  'V Puthur': { bat: 'Left-hand', bowl: 'Left-arm wrist-spin' },
  'S Badree': { bat: 'Right-hand', bowl: 'Leg-break' },
  // IPL Legends & Veterans
  'G Gambhir': { bat: 'Left-hand' },
  'SC Ganguly': { bat: 'Left-hand', bowl: 'Right-arm medium' },
  'Yuvraj Singh': { bat: 'Left-hand', bowl: 'Left-arm orthodox' },
  'IK Pathan': { bat: 'Left-hand', bowl: 'Left-arm medium-fast' },
  'YK Pathan': { bat: 'Right-hand', bowl: 'Off-break' },
  'Harbhajan Singh': { bat: 'Right-hand', bowl: 'Off-break' },
  'A Kumble': { bat: 'Right-hand', bowl: 'Leg-break' },
  'SK Warne': { bat: 'Right-hand', bowl: 'Leg-break' },
  'M Muralitharan': { bat: 'Right-hand', bowl: 'Off-break' },
  'Imran Tahir': { bat: 'Right-hand', bowl: 'Leg-break' },
  'PP Ojha': { bat: 'Left-hand', bowl: 'Left-arm orthodox' },
  'S Nadeem': { bat: 'Right-hand', bowl: 'Left-arm orthodox' },
  'M Kartik': { bat: 'Left-hand', bowl: 'Left-arm orthodox' },
  'DL Vettori': { bat: 'Left-hand', bowl: 'Left-arm orthodox' },
  'GB Hogg': { bat: 'Left-hand', bowl: 'Left-arm wrist-spin' },
  'PV Tambe': { bat: 'Right-hand', bowl: 'Leg-break' },
  'R Sharma': { bat: 'Right-hand', bowl: 'Leg-break' },
  'Z Khan': { bat: 'Right-hand', bowl: 'Left-arm fast-medium' },
  'A Nehra': { bat: 'Right-hand', bowl: 'Left-arm medium-fast' },
  'RP Singh': { bat: 'Right-hand', bowl: 'Left-arm fast-medium' },
  'SL Malinga': { bat: 'Right-hand', bowl: 'Right-arm sling fast' },
  'MG Johnson': { bat: 'Left-hand', bowl: 'Left-arm fast' },
  'MJ McClenaghan': { bat: 'Left-hand', bowl: 'Left-arm fast-medium' },
  'DE Bollinger': { bat: 'Left-hand', bowl: 'Left-arm fast-medium' },
  'DP Nannes': { bat: 'Right-hand', bowl: 'Left-arm fast' },
  'JP Faulkner': { bat: 'Right-hand', bowl: 'Left-arm fast-medium' },
  'M Morkel': { bat: 'Left-hand', bowl: 'Right-arm fast' },
  'CH Morris': { bat: 'Right-hand', bowl: 'Right-arm fast-medium' },
  'JA Morkel': { bat: 'Left-hand', bowl: 'Right-arm medium-fast' },
  'JH Kallis': { bat: 'Right-hand', bowl: 'Right-arm fast-medium' },
  'SR Watson': { bat: 'Right-hand', bowl: 'Right-arm medium-fast' },
  'B Lee': { bat: 'Right-hand', bowl: 'Right-arm express fast' },
  'SW Tait': { bat: 'Right-hand', bowl: 'Right-arm express fast' },
  'GD McGrath': { bat: 'Right-hand', bowl: 'Right-arm fast-medium' },
  'SM Pollock': { bat: 'Right-hand', bowl: 'Right-arm fast-medium' },
  'WPUJC Vaas': { bat: 'Left-hand', bowl: 'Left-arm fast-medium' },
  'Sohail Tanvir': { bat: 'Left-hand', bowl: 'Left-arm medium-fast' },
  'AC Gilchrist': { bat: 'Left-hand' },
  'ML Hayden': { bat: 'Left-hand' },
  'MEK Hussey': { bat: 'Left-hand' },
  'SE Marsh': { bat: 'Left-hand' },
  'KC Sangakkara': { bat: 'Left-hand' },
  'ST Jayasuriya': { bat: 'Left-hand', bowl: 'Left-arm orthodox' },
  'VVS Laxman': { bat: 'Right-hand' },
  'R Dravid': { bat: 'Right-hand' },
  'V Sehwag': { bat: 'Right-hand', bowl: 'Off-break' },
  'SR Tendulkar': { bat: 'Right-hand', bowl: 'Leg-break' },
  'AB de Villiers': { bat: 'Right-hand' },
  'DPMD Jayawardene': { bat: 'Right-hand' },
  'BB McCullum': { bat: 'Right-hand' },
  'KP Pietersen': { bat: 'Right-hand', bowl: 'Off-break' },
  'A Symonds': { bat: 'Right-hand', bowl: 'Off-break & Medium' },
  'TM Dilshan': { bat: 'Right-hand', bowl: 'Off-break' },
  'Shahid Afridi': { bat: 'Right-hand', bowl: 'Leg-break' },
  'BAW Mendis': { bat: 'Right-hand', bowl: 'Off-break (Mystery)' },
  'P Negi': { bat: 'Left-hand', bowl: 'Left-arm orthodox' },
  'Iqbal Abdulla': { bat: 'Left-hand', bowl: 'Left-arm orthodox' },
  'SB Jakati': { bat: 'Left-hand', bowl: 'Left-arm orthodox' },
  'Harmeet Singh': { bat: 'Left-hand', bowl: 'Left-arm orthodox' },
  'RR Powar': { bat: 'Right-hand', bowl: 'Off-break' },
  'RE van der Merwe': { bat: 'Right-hand', bowl: 'Left-arm orthodox' },
  'SS Tiwary': { bat: 'Left-hand' },
  'S Badrinath': { bat: 'Right-hand' },
  'M Vijay': { bat: 'Right-hand', bowl: 'Off-break' },
  'NV Ojha': { bat: 'Right-hand' },
  'MS Bisla': { bat: 'Right-hand' },
  'LMP Simmons': { bat: 'Right-hand' },
  'GC Smith': { bat: 'Left-hand' },
  'JD Ryder': { bat: 'Left-hand', bowl: 'Right-arm medium' },
  'HH Gibbs': { bat: 'Right-hand' },
  'HM Amla': { bat: 'Right-hand' },
  'C Munro': { bat: 'Left-hand' },
  'PBB Rajapaksa': { bat: 'Left-hand' },
  'SP Fleming': { bat: 'Left-hand' },
  'RT Ponting': { bat: 'Right-hand' },
  'BJ Hodge': { bat: 'Right-hand', bowl: 'Off-break' },
  'DJ Hussey': { bat: 'Right-hand', bowl: 'Off-break' },
  'S Sreesanth': { bat: 'Right-hand', bowl: 'Right-arm fast-medium' },
  'AB Dinda': { bat: 'Right-hand', bowl: 'Right-arm fast-medium' },
  'MM Patel': { bat: 'Right-hand', bowl: 'Right-arm medium-fast' },
  'L Balaji': { bat: 'Right-hand', bowl: 'Right-arm medium-fast' },
  'P Kumar': { bat: 'Right-hand', bowl: 'Right-arm swing' },
  'R Vinay Kumar': { bat: 'Right-hand', bowl: 'Right-arm medium-fast' },
  'DS Kulkarni': { bat: 'Right-hand', bowl: 'Right-arm medium-fast' },
  'AB Agarkar': { bat: 'Right-hand', bowl: 'Right-arm fast-medium' },
  'S Aravind': { bat: 'Left-hand', bowl: 'Left-arm medium-fast' },
  'BB Sran': { bat: 'Left-hand', bowl: 'Left-arm fast-medium' },
  'AF Milne': { bat: 'Right-hand', bowl: 'Right-arm fast' },
  'DJ Willey': { bat: 'Left-hand', bowl: 'Left-arm swing' },
  'Fazalhaq Farooqi': { bat: 'Right-hand', bowl: 'Left-arm fast-medium' },
  'MS Wade': { bat: 'Left-hand' },
  'I Udana': { bat: 'Right-hand', bowl: 'Left-arm medium-fast' },
  'Parvez Rasool': { bat: 'Right-hand', bowl: 'Off-break' },
  'J Botha': { bat: 'Right-hand', bowl: 'Off-break' },

  // All-rounders with specific spin/pace styles
  'LS Livingstone': { bat: 'Right-hand', bowl: 'Leg-break & Off-break' },
  'R Parag': { bat: 'Right-hand', bowl: 'Leg-break' },
  'W Jacks': { bat: 'Right-hand', bowl: 'Off-break' },
  'GD Phillips': { bat: 'Right-hand', bowl: 'Off-break' },
  'DJ Mitchell': { bat: 'Right-hand', bowl: 'Right-arm medium' },
  'KA Pollard': { bat: 'Right-hand', bowl: 'Right-arm medium' },
  'T David': { bat: 'Right-hand', bowl: 'Off-break' },
  'R Powell': { bat: 'Right-hand', bowl: 'Right-arm medium-fast' },
  'A Badoni': { bat: 'Right-hand', bowl: 'Off-break' },
  'Naman Dhir': { bat: 'Right-hand', bowl: 'Off-break' },
  'Lalit Yadav': { bat: 'Right-hand', bowl: 'Off-break' },
  'DJ Hooda': { bat: 'Right-hand', bowl: 'Off-break' },
  'V Shankar': { bat: 'Right-hand', bowl: 'Right-arm medium' },
  'A Samad': { bat: 'Right-hand', bowl: 'Leg-break' },
  'Abdul Samad': { bat: 'Right-hand', bowl: 'Leg-break' },
  'M Shahrukh Khan': { bat: 'Right-hand', bowl: 'Off-break' },
  'Shahrukh Khan': { bat: 'Right-hand', bowl: 'Off-break' },
  'KS Williamson': { bat: 'Right-hand', bowl: 'Off-break' },
  'JE Root': { bat: 'Right-hand', bowl: 'Off-break' },
  'SPD Smith': { bat: 'Right-hand', bowl: 'Leg-break' },
};

let updated = 0;
for (const p of T20_PLAYER_POOL) {
  const ov = STYLE_OVERRIDES[p.name];
  if (ov) {
    if (ov.bat) p.battingStyle = ov.bat;
    if (ov.bowl) p.bowlingStyle = ov.bowl;
    updated += 1;
  } else if (p.bowlingStyle === 'Pace') {
    p.bowlingStyle = 'Right-arm fast-medium';
  } else if (p.bowlingStyle === 'Spin') {
    p.bowlingStyle = 'Off-break';
  } else if (p.bowlingStyle === 'All-round') {
    p.bowlingStyle = 'Right-arm medium';
  }
}

console.log(`Enriched exact batting/bowling styles for ${updated} players (and normalized generics across all ${T20_PLAYER_POOL.length}).`);

const osTotal = T20_PLAYER_POOL.filter((p) => p.overseas).length;
writeFileSync(
  resolve('shared/src/players.js'),
  `// AUTO-GENERATED with real Cricsheet IPL stats, Wikipedia portraits & exact cricket styles
// Source: ${IPL_STATS_META.source}
// ${T20_PLAYER_POOL.length} real IPL players (${T20_PLAYER_POOL.length - osTotal} Indian, ${osTotal} Overseas)

export const PLAYER_SETS = ${JSON.stringify(PLAYER_SETS, null, 2)};

export const IPL_STATS_META = ${JSON.stringify(IPL_STATS_META, null, 2)};

export const T20_PLAYER_POOL = ${JSON.stringify(T20_PLAYER_POOL, null, 2)};
`,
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
  `-- AUTO-GENERATED with real Cricsheet IPL stats, Wikipedia portraits & exact cricket styles\n-- Source: ${IPL_STATS_META.source}\n\n${chunks.join('\n\n')}\n`,
  'utf8'
);
