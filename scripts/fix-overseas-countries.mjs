import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { IPL_STATS_META, PLAYER_SETS, T20_PLAYER_POOL } from '../shared/src/players.js';

const FIX = {
  pl_th_david: 'Australia',
  pl_se_rutherford: 'West Indies',
  pl_sw_billings: 'England',
  pl_jp_inglis: 'Australia',
  pl_c_connolly: 'Australia',
  pl_sm_katich: 'Australia',
  pl_rd_rickelton: 'South Africa',
  pl_ba_stokes: 'England',
  pl_wg_jacks: 'England',
  pl_jo_holder: 'West Indies',
  pl_pwh_de_silva: 'Sri Lanka',
  pl_wd_parnell: 'South Africa',
  pl_cj_jordan: 'England',
  pl_e_malinga: 'Sri Lanka',
  pl_as_joseph: 'West Indies',
  pl_rp_meredith: 'Australia',
  pl_nt_ellis: 'Australia',
  pl_pvd_chameera: 'Sri Lanka',
  pl_d_wiese: 'Namibia',
  pl_ka_jamieson: 'New Zealand',
  pl_dr_sams: 'Australia',
  pl_am_ghazanfar: 'Afghanistan',
  pl_ya_abdulla: 'South Africa',
  pl_jds_neesham: 'New Zealand',
  pl_j_little: 'Ireland',
  pl_xc_bartlett: 'Australia',
  pl_ts_mills: 'England',
  pl_sh_johnson: 'Australia',
};

let fixed = 0;
for (const p of T20_PLAYER_POOL) {
  if (FIX[p.id] && (p.country !== FIX[p.id] || !p.overseas)) {
    console.log(`  FIX: ${p.name} (${p.country} -> ${FIX[p.id]}, OS)`);
    p.country = FIX[p.id];
    p.overseas = true;
    fixed++;
  }
}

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

console.log(`Fixed ${fixed} overseas player countries! Indian: ${T20_PLAYER_POOL.length - osTotal}, Overseas: ${osTotal}`);
