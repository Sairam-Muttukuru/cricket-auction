/**
 * Expands the IPL Mega Auction pool from 60 -> ~240 REAL IPL players
 * using Cricsheet.org's 1,243 official IPL ball-by-ball JSON match files.
 *
 * - Keeps all 60 existing curated players (preserving exact names, styles & photos).
 * - Automatically selects the top ~180 additional active IPL players (prioritizing
 *   2022-2026 seasons + total matches) with exact computed career stats.
 * - Maps full names, nationalities (Indian vs Overseas), roles, sets & base prices.
 * - Outputs:
 *     database/seed/players.csv
 *     shared/src/players.js
 *     database/seed/0001_players.sql
 *
 * Usage:
 *   node scripts/expand-ipl-pool.mjs "<cricsheet-matches-dir>"
 */

import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { T20_PLAYER_POOL } from '../shared/src/players.js';

const matchesDir = process.argv[2];
if (!matchesDir || !existsSync(matchesDir)) {
  console.error('Usage: node scripts/expand-ipl-pool.mjs <cricsheet-matches-dir>');
  process.exit(1);
}

const TARGET_TOTAL_PLAYERS = 9999; // Include ALL players matching MIN_IPL_MATCHES
const MIN_IPL_MATCHES = 10;

const PLAYER_SETS = [
  { id: 'marquee', name: 'Marquee Set', shortName: 'Marquee' },
  { id: 'batters', name: 'Batters Set', shortName: 'Batters' },
  { id: 'wicketkeepers', name: 'Wicketkeepers Set', shortName: 'Keepers' },
  { id: 'all_rounders', name: 'All-Rounders Set', shortName: 'All-Rounders' },
  { id: 'pace_bowlers', name: 'Pace Bowlers Set', shortName: 'Pacers' },
  { id: 'spin_bowlers', name: 'Spin Bowlers Set', shortName: 'Spinners' },
];

// Exact aliases for our original 60 curated players
const CURATED_ALIASES = {
  pl_virat_kohli: 'V Kohli',
  pl_rohit_sharma: 'RG Sharma',
  pl_jasprit_bumrah: 'JJ Bumrah',
  pl_hardik_pandya: 'HH Pandya',
  pl_rashid_khan: 'Rashid Khan',
  pl_jos_buttler: 'JC Buttler',
  pl_suryakumar_yadav: 'SA Yadav',
  pl_pat_cummins: 'PJ Cummins',
  pl_shubman_gill: 'Shubman Gill',
  pl_yashasvi_jaiswal: 'YBK Jaiswal',
  pl_shreyas_iyer: 'SS Iyer',
  pl_ruturaj_gaikwad: 'RD Gaikwad',
  pl_travis_head: 'TM Head',
  pl_rinku_singh: 'RK Singh',
  pl_tilak_varma: 'Tilak Varma',
  pl_abhishek_sharma: 'Abhishek Sharma',
  pl_aiden_markram: 'AK Markram',
  pl_david_miller: 'DA Miller',
  pl_devon_conway: 'DP Conway',
  pl_sai_sudharsan: 'B Sai Sudharsan',
  pl_rajat_patidar: 'RM Patidar',
  pl_harry_brook: 'HC Brook',
  pl_rishabh_pant: 'RR Pant',
  pl_kl_rahul: 'KL Rahul',
  pl_sanju_samson: 'SV Samson',
  pl_nicholas_pooran: 'N Pooran',
  pl_heinrich_klaasen: 'H Klaasen',
  pl_ishan_kishan: 'Ishan Kishan',
  pl_phil_salt: 'PD Salt',
  pl_quinton_de_kock: 'Q de Kock',
  pl_ms_dhoni: 'MS Dhoni',
  pl_jitesh_sharma: 'JM Sharma',
  pl_dhruv_jurel: 'Dhruv Jurel',
  pl_ravindra_jadeja: 'RA Jadeja',
  pl_sunil_narine: 'SP Narine',
  pl_andre_russell: 'AD Russell',
  pl_axar_patel: 'AR Patel',
  pl_glenn_maxwell: 'GJ Maxwell',
  pl_cameron_green: 'C Green',
  pl_marcus_stoinis: 'MP Stoinis',
  pl_sam_curran: 'SM Curran',
  pl_shivam_dube: 'S Dube',
  pl_rachin_ravindra: 'R Ravindra',
  pl_venkatesh_iyer: 'VR Iyer',
  pl_nitish_reddy: 'Nithish Kumar Reddy',
  pl_washington_sundar: 'Washington Sundar',
  pl_krunal_pandya: 'KH Pandya',
  pl_mitchell_starc: 'MA Starc',
  pl_trent_boult: 'TA Boult',
  pl_mohammed_shami: 'Mohammed Shami',
  pl_arshdeep_singh: 'Arshdeep Singh',
  pl_mohammed_siraj: 'Mohammed Siraj',
  pl_kagiso_rabada: 'K Rabada',
  pl_bhuvneshwar_kumar: 'B Kumar',
  pl_harshit_rana: 'Harshit Rana',
  pl_kuldeep_yadav: 'Kuldeep Yadav',
  pl_yuzvendra_chahal: 'YS Chahal',
  pl_varun_chakravarthy: 'CV Varun',
  pl_ravi_bishnoi: 'Ravi Bishnoi',
  pl_adam_zampa: 'A Zampa',
};

// Known overseas players (country != India) so Indian vs Overseas stays accurate!
const KNOWN_OVERSEAS = {
  'DA Warner': 'Australia',
  'F du Plessis': 'South Africa',
  'JC Archer': 'England',
  'JR Hazlewood': 'Australia',
  'A Nortje': 'South Africa',
  'M Pathirana': 'Sri Lanka',
  'Noor Ahmad': 'Afghanistan',
  'M Theekshana': 'Sri Lanka',
  'W Hasaranga': 'Sri Lanka',
  'LH Ferguson': 'New Zealand',
  'JM Bairstow': 'England',
  'LS Livingstone': 'England',
  'MM Ali': 'England',
  'DJ Mitchell': 'New Zealand',
  'MR Marsh': 'Australia',
  'T David': 'Australia',
  'R Shepherd': 'West Indies',
  'SO Hetmyer': 'West Indies',
  'R Powell': 'West Indies',
  'J Holder': 'West Indies',
  'A Joseph': 'West Indies',
  'KA Pollard': 'West Indies',
  'DJ Bravo': 'West Indies',
  'CH Gayle': 'West Indies',
  'AB de Villiers': 'South Africa',
  'T Stubbs': 'South Africa',
  'D Brevis': 'South Africa',
  'M Jansen': 'South Africa',
  'L Ngidi': 'South Africa',
  'G Coetzee': 'South Africa',
  'K Maharaj': 'South Africa',
  'RR Rossouw': 'South Africa',
  'KR Mayers': 'West Indies',
  'S Rutherford': 'West Indies',
  'J Fraser-McGurk': 'Australia',
  'M Wade': 'Australia',
  'MP Breetzke': 'South Africa',
  'MW Short': 'Australia',
  'M Ellis': 'Australia',
  'S Johnson': 'Australia',
  'R Meredith': 'Australia',
  'JP Behrendorff': 'Australia',
  'N Ellis': 'Australia',
  'C Bosch': 'South Africa',
  'Fazalhaq Farooqi': 'Afghanistan',
  'Rahmanullah Gurbaz': 'Afghanistan',
  'Azmatullah Omarzai': 'Afghanistan',
  'Naveen-ul-Haq': 'Afghanistan',
  'Mujeeb Ur Rahman': 'Afghanistan',
  'Mohammad Nabi': 'Afghanistan',
  'B Muzarabani': 'Zimbabwe',
  'S Raza': 'Zimbabwe',
  'Mustafizur Rahman': 'Bangladesh',
  'Shakib Al Hasan': 'Bangladesh',
  'Liton Das': 'Bangladesh',
  'KS Williamson': 'New Zealand',
  'MJ Santner': 'New Zealand',
  'TG Southee': 'New Zealand',
  'GD Phillips': 'New Zealand',
  'FH Allen': 'New Zealand',
  'B Stokes': 'England',
  'C Woakes': 'England',
  'M Wood': 'England',
  'R Topley': 'England',
  'W Jacks': 'England',
  'J Bethell': 'England',
  'JJ Roy': 'England',
  'SM Billings': 'England',
  'A Hales': 'England',
  'AU Rashid': 'England',
  'S Curran': 'England',
  'TK Curran': 'England',
  'C Sakariya': 'India',
  'JE Root': 'England',
  'SPD Smith': 'Australia',
  'AM Rahane': 'India',
  'S Dhawan': 'India',
  'A Mishra': 'India',
  'R Ashwin': 'India',
  'UT Yadav': 'India',
  'I Sharma': 'India',
  'RA Tripathi': 'India',
  'N Rana': 'India',
  'MK Pandey': 'India',
  'MA Agarwal': 'India',
  'PP Shaw': 'India',
  'D Padikkal': 'India',
  'PK Garg': 'India',
  'DP Paddikal': 'India',
  'V Shankar': 'India',
  'RD Chahar': 'India',
  'DL Chahar': 'India',
  'SN Thakur': 'India',
  'HV Patel': 'India',
  'Avesh Khan': 'India',
  'KK Ahmed': 'India',
  'M Prasidh Krishna': 'India',
  'T Natarajan': 'India',
  'Sandeep Sharma': 'India',
  'M Markande': 'India',
  'R Parag': 'India',
  'Suyash Sharma': 'India',
  'Yash Dayal': 'India',
  'Yash Thakur': 'India',
  'M Mohsin Khan': 'India',
  'Mohsin Khan': 'India',
  'Mayank Yadav': 'India',
  'Akash Deep': 'India',
  'Mukesh Kumar': 'India',
  'Khaleel Ahmed': 'India',
  'Tushar Deshpande': 'India',
  'TU Deshpande': 'India',
  'Simarjeet Singh': 'India',
  'Harpreet Brar': 'India',
  'Prabhsimran Singh': 'India',
  'P Simran Singh': 'India',
  'Ashutosh Sharma': 'India',
  'Shashank Singh': 'India',
  'Nehal Wadhera': 'India',
  'N Wadhera': 'India',
  'Ayush Badoni': 'India',
  'A Badoni': 'India',
  'Shahbaz Ahmed': 'India',
  'R Tewatia': 'India',
  'Abhinav Manohar': 'India',
  'Shahrukh Khan': 'India',
  'M Shahrukh Khan': 'India',
  'Sameer Rizvi': 'India',
  'Angkrish Raghuvanshi': 'India',
  'A Raghuvanshi': 'India',
  'Naman Dhir': 'India',
  'Anuj Rawat': 'India',
  'Mahipal Lomror': 'India',
  'MK Lomror': 'India',
  'Lalit Yadav': 'India',
  'Abishek Porel': 'India',
  'Abdul Samad': 'India',
  'A Samad': 'India',
  'Umran Malik': 'India',
  'S Kartik': 'India',
  'D Karthik': 'India',
  'KD Karthik': 'India',
  'WP Saha': 'India',
  'SV Samson': 'India',
  'AT Rayudu': 'India',
  'SK Raina': 'India',
  'RV Uthappa': 'India',
  'YS Chahal': 'India',
  'R Sai Kishore': 'India',
  'Sai Kishore': 'India',
  'JD Unadkat': 'India',
  'K Kartikeya': 'India',
  'Akash Madhwal': 'India',
  'Arjun Tendulkar': 'India',
  'Vaibhav Arora': 'India',
  'Ramandeep Singh': 'India',
  'R Hangargekar': 'India',
  'S Gopal': 'India',
  'PP Chawla': 'India',
  'KV Sharma': 'India',
  'DJ Hooda': 'India',
  'K Yadav': 'India',
  'M Ashwin': 'India',
  'Mandeep Singh': 'India',
  'KS Bharat': 'India',
  'A Taide': 'India',
  'A Manohar': 'India',
  'Vijay Shankar': 'India',
  'D Hooda': 'India',
  'P Chawla': 'India',
  'J Sharma': 'India',
  'A Kamboj': 'India',
  'R Chahar': 'India',
  'D Chahar': 'India',
  'H Patel': 'India',
  'L Ferguson': 'New Zealand',
  'M Stoinis': 'Australia',
  'N Pooran': 'West Indies',
  'T Boult': 'New Zealand',
  'D Miller': 'South Africa',
  'K Pandya': 'India',
  'A Markram': 'South Africa',
  'R Ravindra': 'New Zealand',
  'T Head': 'Australia',
  'P Salt': 'England',
  'J Buttler': 'England',
  'P Cummins': 'Australia',
  'M Starc': 'Australia',
  'J Hazlewood': 'Australia',
  'L Wood': 'England',
  'R Rickelton': 'South Africa',
  'T Kohler-Cadmore': 'England',
  'S Hope': 'West Indies',
  'D Pretorius': 'South Africa',
  'M Bracewell': 'New Zealand',
  'A Milne': 'New Zealand',
  'J Neesham': 'New Zealand',
  'D Sams': 'Australia',
  'AJ Tye': 'Australia',
  'KW Richardson': 'Australia',
  'JA Richardson': 'Australia',
  'P Pretorius': 'South Africa',
  'R Gleeson': 'England',
  'C Jordan': 'England',
  'J Overton': 'England',
  'S Abbott': 'Australia',
  'J Inglis': 'Australia',
  'R Minz': 'India',
  'V Puthur': 'India',
  'D Ferreira': 'South Africa',
  'K Mendis': 'Sri Lanka',
  'D Shanaka': 'Sri Lanka',
  'D Chameera': 'Sri Lanka',
  'C Asalanka': 'Sri Lanka',
  'M Shanaka': 'Sri Lanka',
  'R Bopara': 'England',
  'T Banton': 'England',
  'D Malan': 'England',
  'EJG Morgan': 'England',
  'P Nissanka': 'Sri Lanka',
  'S Samarawickrama': 'Sri Lanka',
  'K Perera': 'Sri Lanka',
  'A Matthews': 'Sri Lanka',
  'L Malinga': 'Sri Lanka',
  'C Morris': 'South Africa',
  'I Tahir': 'South Africa',
  'DW Steyn': 'South Africa',
  'M Morkel': 'South Africa',
  'JP Duminy': 'South Africa',
  'AJ Finch': 'Australia',
  'SR Watson': 'Australia',
  'MC Henriques': 'Australia',
  'DT Christian': 'Australia',
  'NM Coulter-Nile': 'Australia',
  'GJ Bailey': 'Australia',
  'CA Lynn': 'Australia',
  'MG Johnson': 'Australia',
  'BB McCullum': 'New Zealand',
  'DR Smith': 'West Indies',
  'S Badree': 'West Indies',
  'CR Brathwaite': 'West Indies',
  'E Lewis': 'West Indies',
  'R Hosein': 'West Indies',
  'O McCoy': 'West Indies',
  'K Paul': 'West Indies',
  'F Allen': 'New Zealand',
  'T Seifert': 'New Zealand',
  'C Munro': 'New Zealand',
  'MJ Henry': 'New Zealand',
  'I Sodhi': 'New Zealand',
  'MJ McClenaghan': 'New Zealand',
  'S Bairstow': 'England',
  'R Jacks': 'England',
  'B Duckett': 'England',
  'D Willey': 'England',
  'G Atkinson': 'England',
  'T Mills': 'England',
  'R Hendricks': 'South Africa',
  'A Finch': 'Australia',
  'L Sipamla': 'South Africa',
  'K Maphaka': 'South Africa',
  'W O\'Rourke': 'New Zealand',
  'N Burger': 'South Africa',
  'M Starc': 'Australia',
  'M Santner': 'New Zealand',
  'L Wood': 'England',
  'R Tripathi': 'India',
  'V Iyer': 'India',
  'K Nair': 'India',
  'KK Nair': 'India',
  'M Vohra': 'India',
  'D Hooda': 'India',
  'P Dubey': 'India',
  'G Periyaswamy': 'India',
  'S Rasheed': 'India',
  'P Arya': 'India',
  'V Suryavanshi': 'India',
  'A Mhatre': 'India',
  'R Minz': 'India',
  'V Nigam': 'India',
  'D Rathi': 'India',
  'Z Ansari': 'India',
  'K Sen': 'India',
  'M Choudhary': 'India',
  'C Sakariya': 'India',
  'R Salam': 'India',
  'R Singh': 'India',
  'A Sharma': 'India',
  'S Khan': 'India',
  'A Tendulkar': 'India',
  'N Sindhu': 'India',
  'S Baby': 'India',
  'S Mulani': 'India',
  'S Dube': 'India',
  'A Madhwal': 'India',
  'H Brar': 'India',
  'V Arora': 'India',
  'P Krishna': 'India',
  'D Jurel': 'India',
  'J Jurel': 'India',
  'R Patidar': 'India',
  'K Sharma': 'India',
  'S Thakur': 'India',
  'S Sharma': 'India',
  'B Kumar': 'India',
  'A Deep': 'India',
  'S Ahmed': 'India',
  'A Rawat': 'India',
  'M Yadav': 'India',
  'M Kumar': 'India',
  'A Khan': 'India',
  'R Bishnoi': 'India',
  'P Singh': 'India',
  'A Badoni': 'India',
  'R Parag': 'India',
  'M Lomror': 'India',
  'K Ahmed': 'India',
  'L Yadav': 'India',
  'A Porel': 'India',
  'T Varma': 'India',
  'Y Dayal': 'India',
  'Y Thakur': 'India',
  'H Rana': 'India',
  'S Singh': 'India',
  'N Reddy': 'India',
  'S Rizvi': 'India',
  'N Dhir': 'India',
  'A Kamboj': 'India',
  'R Tewatia': 'India',
  'S Iyer': 'India',
  'R Gaikwad': 'India',
  'S Gill': 'India',
  'Y Jaiswal': 'India',
  'S Yadav': 'India',
  'R Sharma': 'India',
  'V Kohli': 'India',
  'J Bumrah': 'India',
  'H Pandya': 'India',
  'R Pant': 'India',
  'I Kishan': 'India',
  'R Jadeja': 'India',
  'A Patel': 'India',
  'W Sundar': 'India',
  'M Shami': 'India',
  'M Siraj': 'India',
  'K Yadav': 'India',
  'S Yadav': 'India',
  'V Chakravarthy': 'India',
  'D Padikkal': 'India',
  'P Shaw': 'India',
  'M Pandey': 'India',
  'M Agarwal': 'India',
  'S Dhawan': 'India',
  'U Yadav': 'India',
  'I Sharma': 'India',
  'A Mishra': 'India',
  'R Ashwin': 'India',
  'A Rahane': 'India',
  'R Uthappa': 'India',
  'W Saha': 'India',
  'D Karthik': 'India',
  'P Chawla': 'India',
  'J Unadkat': 'India',
  'S Gopal': 'India',
  'K Gowtham': 'India',
  'S Mavi': 'India',
  'K Nagarkoti': 'India',
  'R Tripathi': 'India',
  'V Shankar': 'India',
  'T Natarajan': 'India',
  'K Kartikeya': 'India',
  'M Markande': 'India',
  'S Sharma': 'India',
  'Sandeep Sharma': 'India',
  'Lalit Yadav': 'India',
  'D Pretorius': 'South Africa',
  // Legends & veteran IPL stars (10+ matches)
  'SK Raina': 'India',
  'AB de Villiers': 'South Africa',
  'YK Pathan': 'India',
  'Harbhajan Singh': 'India',
  'G Gambhir': 'India',
  'SR Watson': 'Australia',
  'CH Gayle': 'West Indies',
  'PA Patel': 'India',
  'Yuvraj Singh': 'India',
  'SL Malinga': 'Sri Lanka',
  'NV Ojha': 'India',
  'BB McCullum': 'New Zealand',
  'R Vinay Kumar': 'India',
  'IK Pathan': 'India',
  'Z Khan': 'India',
  'JH Kallis': 'South Africa',
  'DW Steyn': 'South Africa',
  'DR Smith': 'West Indies',
  'JA Morkel': 'South Africa',
  'R Dravid': 'India',
  'A Nehra': 'India',
  'EJG Morgan': 'England',
  'JP Duminy': 'South Africa',
  'RP Singh': 'India',
  'CH Morris': 'South Africa',
  'AC Gilchrist': 'Australia',
  'DPMD Jayawardene': 'Sri Lanka',
  'SR Tendulkar': 'India',
  'SE Marsh': 'Australia',
  'Shakib Al Hasan': 'Bangladesh',
  'KC Sangakkara': 'Sri Lanka',
  'M Morkel': 'South Africa',
  'M Muralitharan': 'Sri Lanka',
  'BJ Hodge': 'Australia',
  'DJ Hussey': 'Australia',
  'MC Henriques': 'Australia',
  'JP Faulkner': 'Australia',
  'Imran Tahir': 'South Africa',
  'SC Ganguly': 'India',
  'MEK Hussey': 'Australia',
  'MJ McClenaghan': 'New Zealand',
  'SK Warne': 'Australia',
  'LRPL Taylor': 'New Zealand',
  'MG Johnson': 'Australia',
  'TM Dilshan': 'Sri Lanka',
  'DT Christian': 'Australia',
  'AD Mathews': 'Sri Lanka',
  'CL White': 'Australia',
  'CA Lynn': 'Australia',
  'A Kumble': 'India',
  'GJ Bailey': 'Australia',
  'A Symonds': 'Australia',
  'B Lee': 'Australia',
  'RJ Harris': 'Australia',
  'NLTC Perera': 'Sri Lanka',
  'HH Gibbs': 'South Africa',
  'KP Pietersen': 'England',
  'DL Vettori': 'New Zealand',
  'J Botha': 'South Africa',
  'ML Hayden': 'Australia',
  'MV Boucher': 'South Africa',
  'CJ Anderson': 'New Zealand',
  'ST Jayasuriya': 'Sri Lanka',
  'LMP Simmons': 'West Indies',
  'GC Smith': 'South Africa',
  'JD Ryder': 'New Zealand',
  'DP Nannes': 'Australia',
  'RN ten Doeschate': 'Netherlands',
  'DE Bollinger': 'Australia',
  'C de Grandhomme': 'New Zealand',
  'KK Cooper': 'West Indies',
  'RS Bopara': 'England',
  'OA Shah': 'England',
  'Azhar Mahmood': 'Pakistan',
  'DJG Sammy': 'West Indies',
  'BCJ Cutting': 'Australia',
  'CR Woakes': 'England',
  'JR Hopes': 'Australia',
  'RE van der Merwe': 'South Africa',
  'SW Tait': 'Australia',
  'GB Hogg': 'Australia',
  'MF Maharoof': 'Sri Lanka',
  'JEC Franklin': 'New Zealand',
  'JDP Oram': 'New Zealand',
  'R McLaren': 'South Africa',
  'LA Pomersbach': 'Australia',
  'BW Hilfenhaus': 'Australia',
  'HM Amla': 'South Africa',
  'CR Brathwaite': 'West Indies',
  'MN Samuels': 'West Indies',
  'CA Ingram': 'South Africa',
  'KW Richardson': 'Australia',
  'MS Wade': 'Australia',
  'AC Thomas': 'South Africa',
  'GD Phillips': 'New Zealand',
  'GD McGrath': 'Australia',
  'MJ Guptill': 'New Zealand',
  'C Munro': 'New Zealand',
  'TK Curran': 'England',
  'PBB Rajapaksa': 'Sri Lanka',
  'KR Mayers': 'West Indies',
  'SM Pollock': 'South Africa',
  'WPUJC Vaas': 'Sri Lanka',
  'AD Mascarenhas': 'England',
  'S Badree': 'West Indies',
  'SB Styris': 'New Zealand',
  'MJ Lumb': 'England',
  'R Rampaul': 'West Indies',
  'AF Milne': 'New Zealand',
  'DJ Willey': 'England',
  'FH Allen': 'New Zealand',
  'Sohail Tanvir': 'Pakistan',
  'JL Pattinson': 'Australia',
  'I Udana': 'Sri Lanka',
  'MD Shanaka': 'Sri Lanka',
  'P Nissanka': 'Sri Lanka',
  'RT Ponting': 'Australia',
  'Shahid Afridi': 'Pakistan',
  'CRD Fernando': 'Sri Lanka',
  'SP Fleming': 'New Zealand',
  'BAW Mendis': 'Sri Lanka',
  'AB McDonald': 'Australia',
  'J Theron': 'South Africa',
};

const KNOWN_WICKETKEEPERS = new Set([
  'KD Karthik', 'WP Saha', 'JM Bairstow', 'M Wade', 'Rahmanullah Gurbaz',
  'Prabhsimran Singh', 'P Simran Singh', 'Abishek Porel', 'Anuj Rawat',
  'R Rickelton', 'J Inglis', 'K Mendis', 'KS Bharat', 'Liton Das',
  'T Seifert', 'SM Billings', 'B McCullum', 'AB de Villiers', 'N Jagadeesan',
  'SP Jackson', 'V Vinod', 'R Minz', 'D Ferreira', 'S Hope', 'T Banton',
  'K Perera', 'S Samarawickrama', 'MS Bisla', 'NV Ojha', 'PA Patel', 'RV Uthappa',
  'AC Gilchrist', 'KC Sangakkara', 'MV Boucher', 'SP Goswami', 'DH Yagnik',
  'AP Tare', 'MS Wade', 'CM Gautam', 'KB Arun Karthik', 'YV Takawale',
  'PR Shah', 'M Rawat', 'Urvil Patel', 'GD Phillips', 'FH Allen',
]);

const KNOWN_SPINNERS = new Set([
  'R Ashwin', 'A Mishra', 'Noor Ahmad', 'M Theekshana', 'W Hasaranga',
  'K Maharaj', 'Mujeeb Ur Rahman', 'Mohammad Nabi', 'Shakib Al Hasan',
  'MJ Santner', 'AU Rashid', 'RD Chahar', 'M Markande', 'Suyash Sharma',
  'Harpreet Brar', 'Shahbaz Ahmed', 'R Sai Kishore', 'Sai Kishore',
  'K Kartikeya', 'S Gopal', 'PP Chawla', 'KV Sharma', 'M Ashwin',
  'I Tahir', 'I Sodhi', 'R Hosein', 'Z Ansari', 'V Nigam', 'D Rathi',
  'S Badree', 'M Bracewell', 'K Gowtham', 'S Mulani', 'V Puthur',
  // Legends & veteran spinners
  'Harbhajan Singh', 'M Muralitharan', 'SK Warne', 'A Kumble', 'PP Ojha',
  'Imran Tahir', 'M Kartik', 'S Nadeem', 'R Sharma', 'Iqbal Abdulla',
  'DL Vettori', 'J Botha', 'P Negi', 'Bipul Sharma', 'PV Tambe',
  'SB Jakati', 'Harmeet Singh', 'RR Powar', 'RE van der Merwe', 'GB Hogg',
  'AG Murtaza', 'A Chandila', 'KC Cariappa', 'Parvez Rasool', 'S Kaushik',
  'BAW Mendis', 'Shahid Afridi', 'KP Appanna', 'AA Chavan', 'J Syed Mohammad',
  'Zeeshan Ansari', 'MN Samuels', 'BA Bhatt', 'Ankit Sharma',
]);

const BOWLER_CREDITED_WICKETS = new Set([
  'bowled', 'caught', 'caught and bowled', 'lbw', 'stumped', 'hit wicket',
]);

function makeStats(name) {
  return {
    name,
    matches: new Set(),
    seasons: new Set(),
    lastSeason: 0,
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
    stumpings: 0,
  };
}

function slugifyId(name) {
  return 'pl_' + name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

console.log(`Scanning Cricsheet IPL matches in ${matchesDir}...`);
const files = readdirSync(matchesDir).filter((f) => f.endsWith('.json'));
const allStats = new Map();
let latestDate = '';

const getOrCreate = (name) => {
  let s = allStats.get(name);
  if (!s) {
    s = makeStats(name);
    allStats.set(name, s);
  }
  return s;
};

for (const file of files) {
  const match = JSON.parse(readFileSync(join(matchesDir, file), 'utf8'));
  const info = match.info || {};
  const matchDate = info.dates?.[0] || '';
  if (matchDate > latestDate) latestDate = matchDate;
  const seasonStr = String(info.season || matchDate.slice(0, 4) || '');
  const seasonNum = parseInt(seasonStr.slice(0, 4), 10) || 0;

  for (const list of Object.values(info.players || {})) {
    for (const rawName of list) {
      const s = getOrCreate(rawName);
      s.matches.add(file);
      if (seasonStr) s.seasons.add(seasonStr);
      if (seasonNum > s.lastSeason) s.lastSeason = seasonNum;
    }
  }

  const matchBat = new Map();
  const matchBowl = new Map();

  for (const inning of match.innings || []) {
    for (const over of inning.overs || []) {
      for (const d of over.deliveries || []) {
        const batName = d.batter;
        const bowlName = d.bowler;
        const extras = d.extras || {};
        const batRuns = d.runs?.batter ?? 0;
        const totalRuns = d.runs?.total ?? 0;
        const isWide = Boolean(extras.wides);
        const isNoBall = Boolean(extras.noballs);
        const isByeOrLegBye = Boolean(extras.byes) || Boolean(extras.legbyes);

        if (batName) {
          const s = getOrCreate(batName);
          s.runs += batRuns;
          if (!isWide) s.ballsFaced += 1;
          if (batRuns === 4 && !d.runs?.non_boundary) s.fours += 1;
          if (batRuns === 6 && !d.runs?.non_boundary) s.sixes += 1;
          s.matches.add(file);
          matchBat.set(batName, (matchBat.get(batName) || 0) + batRuns);
        }

        if (bowlName) {
          const s = getOrCreate(bowlName);
          if (!isWide && !isNoBall) s.ballsBowled += 1;
          const conceded = isByeOrLegBye ? 0 : totalRuns - (extras.penalty || 0);
          s.runsConceded += conceded;
          s.matches.add(file);
          const prev = matchBowl.get(bowlName) || { w: 0, r: 0 };
          prev.r += conceded;
          matchBowl.set(bowlName, prev);
        }

        for (const w of d.wickets || []) {
          if (w.player_out) getOrCreate(w.player_out).outs += 1;
          if (w.kind === 'stumped' && Array.isArray(w.fielders)) {
            for (const f of w.fielders) {
              if (f.name) getOrCreate(f.name).stumpings += 1;
            }
          }
          if (bowlName && BOWLER_CREDITED_WICKETS.has(w.kind)) {
            getOrCreate(bowlName).wickets += 1;
            const prev = matchBowl.get(bowlName) || { w: 0, r: 0 };
            prev.w += 1;
            matchBowl.set(bowlName, prev);
          }
        }
      }
    }
  }

  for (const [n, r] of matchBat.entries()) {
    const s = getOrCreate(n);
    if (r > s.highest) s.highest = r;
    if (r >= 100) s.hundreds += 1;
    else if (r >= 50) s.fifties += 1;
  }

  for (const [n, fig] of matchBowl.entries()) {
    const s = getOrCreate(n);
    if (fig.w > s.bestWkts || (fig.w === s.bestWkts && fig.w > 0 && fig.r < s.bestRuns)) {
      s.bestWkts = fig.w;
      s.bestRuns = fig.r;
    }
  }
}

const statsUpdatedAt = latestDate || new Date().toISOString().slice(0, 10);
const statsSource = `Cricsheet IPL ball-by-ball (${files.length} matches, thru ${statsUpdatedAt})`;

// Keep all existing players already in T20_PLAYER_POOL (preserving curated names, styles & photos)!
const usedCricsheetNames = new Set(Object.values(CURATED_ALIASES));
for (const existing of T20_PLAYER_POOL) {
  usedCricsheetNames.add(existing.name);
}
// Exclude known alternate spellings of already-included players
usedCricsheetNames.add('NT Varma');
usedCricsheetNames.add('Sai Sudharsan');
usedCricsheetNames.add('Nitish Kumar Reddy');
usedCricsheetNames.add('K Nitish Kumar Reddy');
usedCricsheetNames.add('MD Choudhary'); // Mukesh Choudhary (already in pool)
usedCricsheetNames.add('N Saini'); // Navdeep Saini (already in pool)

const finalPool = T20_PLAYER_POOL.map((p) => ({
  ...p,
  overseas: p.country !== 'India',
}));

// Pick ALL additional IPL players with >= MIN_IPL_MATCHES ranked by recency + matches + impact!
const remaining = Array.from(allStats.values())
  .filter((s) => !usedCricsheetNames.has(s.name) && s.matches.size >= MIN_IPL_MATCHES)
  .sort((a, b) => {
    const aActive = a.lastSeason >= 2022 ? 1 : 0;
    const bActive = b.lastSeason >= 2022 ? 1 : 0;
    if (aActive !== bActive) return bActive - aActive;
    const aScore = a.matches.size * 2 + a.runs / 80 + a.wickets * 1.5;
    const bScore = b.matches.size * 2 + b.runs / 80 + b.wickets * 1.5;
    return bScore - aScore;
  });

const needed = Math.max(0, TARGET_TOTAL_PLAYERS - finalPool.length);
const pickedExtras = remaining.slice(0, needed);

const usedIds = new Set(finalPool.map((p) => p.id));

function classifyRole(s) {
  if (KNOWN_WICKETKEEPERS.has(s.name) || s.stumpings >= 3) return 'wicketkeeper';
  const ballsPerMatch = s.ballsBowled / Math.max(1, s.matches.size);
  const runsPerMatch = s.runs / Math.max(1, s.matches.size);
  if (ballsPerMatch >= 8 && runsPerMatch >= 10) return 'all_rounder';
  if (ballsPerMatch >= 10 || (s.wickets >= 10 && runsPerMatch < 14)) {
    return KNOWN_SPINNERS.has(s.name) ? 'spin_bowler' : 'pace_bowler';
  }
  if (runsPerMatch >= 10 && ballsPerMatch >= 4 && s.wickets >= 8) return 'all_rounder';
  return 'batter';
}

function roleToSetId(role) {
  if (role === 'wicketkeeper') return 'wicketkeepers';
  if (role === 'all_rounder') return 'all_rounders';
  if (role === 'pace_bowler') return 'pace_bowlers';
  if (role === 'spin_bowler') return 'spin_bowlers';
  return 'batters';
}

function pickBasePrice(s) {
  const m = s.matches.size;
  if (m >= 100 || s.runs >= 2500 || s.wickets >= 90) return 15_000_000; // ₹1.5 Cr
  if (m >= 55 || s.runs >= 1200 || s.wickets >= 50) return 10_000_000;  // ₹1 Cr
  if (m >= 30 || s.runs >= 600 || s.wickets >= 25) return 5_000_000;    // ₹50 L
  if (m >= 15) return 3_000_000;                                        // ₹30 L
  return 2_000_000;                                                     // ₹20 L
}

for (const s of pickedExtras) {
  let id = slugifyId(s.name);
  if (usedIds.has(id)) id = `${id}_${s.matches.size}`;
  usedIds.add(id);

  const country = KNOWN_OVERSEAS[s.name] || 'India';
  const overseas = country !== 'India';
  const role = classifyRole(s);
  const setId = roleToSetId(role);
  const average = s.outs > 0 ? Number((s.runs / s.outs).toFixed(1)) : s.runs;
  const strikeRate = s.ballsFaced > 0 ? Number(((s.runs / s.ballsFaced) * 100).toFixed(1)) : 0;
  const economy = s.ballsBowled > 0 ? Number((s.runsConceded / (s.ballsBowled / 6)).toFixed(2)) : 0;
  const bowlingAverage = s.wickets > 0 ? Number((s.runsConceded / s.wickets).toFixed(1)) : 0;
  const bestBowling = s.bestWkts > 0 ? `${s.bestWkts}/${s.bestRuns}` : null;

  finalPool.push({
    id,
    name: s.name,
    country,
    overseas,
    role,
    setId,
    battingStyle: 'Right-hand',
    bowlingStyle:
      role === 'spin_bowler'
        ? 'Spin'
        : role === 'pace_bowler'
        ? 'Pace'
        : role === 'all_rounder'
        ? 'All-round'
        : null,
    basePrice: pickBasePrice(s),
    stats: {
      matches: s.matches.size,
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
      bowlingAverage,
      bestBowling,
      seasons: s.seasons.size,
      source: 'Cricsheet IPL',
      updatedAt: statsUpdatedAt,
    },
  });
}

// Sort cleanly by set order then base price descending
const setOrder = new Map(PLAYER_SETS.map((s, i) => [s.id, i]));
finalPool.sort((a, b) => {
  const sa = setOrder.get(a.setId) ?? 99;
  const sb = setOrder.get(b.setId) ?? 99;
  if (sa !== sb) return sa - sb;
  return b.basePrice - a.basePrice || (b.stats?.matches || 0) - (a.stats?.matches || 0);
});

const roleCounts = {};
let osTotal = 0;
for (const p of finalPool) {
  roleCounts[p.role] = (roleCounts[p.role] || 0) + 1;
  if (p.overseas) osTotal += 1;
}
console.log(`FINAL POOL: ${finalPool.length} real IPL players (${finalPool.length - osTotal} Indian, ${osTotal} Overseas)`);
console.log('ROLES:', roleCounts);

// 1. Write master CSV
const csvCols = [
  'id', 'name', 'country', 'overseas', 'role', 'setId', 'battingStyle', 'bowlingStyle',
  'basePrice', 'matches', 'runs', 'average', 'strikeRate', 'highest', 'fifties', 'hundreds',
  'wickets', 'economy', 'bowlingAverage', 'bestBowling', 'photo', 'statsSource', 'statsUpdatedAt',
];
const escCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const csvLines = [csvCols.join(',')];
for (const p of finalPool) {
  csvLines.push([
    p.id, p.name, p.country, p.overseas ? 'true' : 'false', p.role, p.setId,
    p.battingStyle || '', p.bowlingStyle || '', p.basePrice,
    p.stats.matches, p.stats.runs, p.stats.average, p.stats.strikeRate,
    p.stats.highest, p.stats.fifties, p.stats.hundreds, p.stats.wickets,
    p.stats.economy, p.stats.bowlingAverage, p.stats.bestBowling || '',
    p.photo || '', statsSource, statsUpdatedAt,
  ].map(escCsv).join(','));
}
writeFileSync(resolve('database/seed/players.csv'), csvLines.join('\n') + '\n', 'utf8');

// 2. Write shared/src/players.js
const jsOut = `// AUTO-GENERATED by scripts/expand-ipl-pool.mjs
// Source: ${statsSource}
// ${finalPool.length} real IPL players (${finalPool.length - osTotal} Indian, ${osTotal} Overseas)

export const PLAYER_SETS = ${JSON.stringify(PLAYER_SETS, null, 2)};

export const IPL_STATS_META = {
  source: ${JSON.stringify(statsSource)},
  updatedAt: ${JSON.stringify(statsUpdatedAt)},
  matchCount: ${files.length},
  totalPlayers: ${finalPool.length},
};

export const T20_PLAYER_POOL = ${JSON.stringify(finalPool, null, 2)};
`;
writeFileSync(resolve('shared/src/players.js'), jsOut, 'utf8');

// 3. Write database/seed/0001_players.sql (batched cleanly for D1 Console execution too!)
const escSql = (v) => `'${String(v).replace(/'/g, "''")}'`;
const chunks = [];
for (let i = 0; i < finalPool.length; i += 60) {
  const slice = finalPool.slice(i, i + 60);
  const rows = slice.map((p) => {
    const batStyle = p.battingStyle === 'Left-hand' ? "'left_hand'" : "'right_hand'";
    const bowlStyle = p.bowlingStyle ? escSql(p.bowlingStyle) : 'NULL';
    const img = p.photo ? escSql(p.photo) : 'NULL';
    return `(${escSql(p.id)}, ${escSql(p.name)}, ${escSql(p.country)}, ${escSql(p.role)}, ${batStyle}, ${bowlStyle}, ${p.basePrice}, ${img}, ${escSql(JSON.stringify(p.stats))}, ${escSql(statsSource)}, ${escSql(statsUpdatedAt)})`;
  });
  chunks.push(`INSERT OR REPLACE INTO players (id, name, country, primary_role, batting_style, bowling_style, base_price, image_ref, stats_json, stats_source, stats_updated_at) VALUES\n${rows.join(',\n')};`);
}

const sqlOut = `-- AUTO-GENERATED by scripts/expand-ipl-pool.mjs
-- Source: ${statsSource}
-- Total players: ${finalPool.length} (${finalPool.length - osTotal} Indian, ${osTotal} Overseas)

${chunks.join('\n\n')}
`;
writeFileSync(resolve('database/seed/0001_players.sql'), sqlOut, 'utf8');
console.log('Updated database/seed/players.csv, shared/src/players.js, and database/seed/0001_players.sql!');
