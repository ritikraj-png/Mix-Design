// RDC mix design engine — IS 10262:2019 (Sections 2, 3, 4) with IS 456:2000 durability checks
(function (g) {
  const num = v => { const x = parseFloat(v); return isFinite(x) ? x : NaN; };
  const has = v => v !== '' && v != null && isFinite(parseFloat(v));
  const msaOf = s => num(String(s).replace(/[^\d.]/g, '')) || 20;
  const near = (tbl, m) => { const k = Object.keys(tbl).map(Number).sort((a, b) => Math.abs(a - m) - Math.abs(b - m))[0]; return tbl[k]; };

  // Table 1 & Table 2
  function sdX(fck) {
    if (fck <= 15) return [3.5, 5];
    if (fck <= 25) return [4, 5.5];
    if (fck <= 60) return [5, 6.5];
    return [6, 8];
  }
  // Table 3 (normal) / Table 6 (M65+) entrapped air %
  const AIR = { 10: 1.5, 12.5: 1.25, 20: 1.0, 40: 0.8 };
  const AIR_HS = { 10: 1.0, 12.5: 0.8, 20: 0.5 };
  // Table 4 (normal) / Table 7 (M65+) water for 50 mm slump, kg/m3
  const WATER = { 10: 208, 12.5: 197, 20: 186, 40: 165 };
  const WATER_HS = { 10: 200, 12.5: 195, 20: 186 };
  // Table 5 (w/c 0.50) and Table 10 (w/cm 0.30): CA volume per unit total aggregate, zones IV..I
  const CA5 = { 10: { IV: .54, III: .52, II: .50, I: .48 }, 20: { IV: .66, III: .64, II: .62, I: .60 }, 40: { IV: .73, III: .72, II: .71, I: .69 } };
  const CA10 = { 10: { III: .56, II: .54, I: .52 }, 12.5: { III: .58, II: .56, I: .54 }, 20: { III: .68, II: .66, I: .64 } };
  // Cl. 5.3 water reduction for aggregate shape, kg
  const SHAPE = { angular: 0, subangular: 10, gravelcrushed: 15, rounded: 20 };
  // Fig. 1 — 28-day strength (N/mm2) vs free w/c, digitised at 0.05 steps from 0.25 to 0.65
  const FIG1 = {
    1: [60, 51, 43, 36, 30.5, 25.5, 21, 18, 15],
    2: [66, 57, 49, 42, 35.5, 30.5, 26, 21.8, 18.6],
    3: [74.5, 65, 57, 49.5, 43, 38, 33.5, 29, 25]
  };
  function fig1wc(ft, curve) {
    const s = FIG1[curve] || FIG1[2];
    if (ft >= s[0]) return 0.25;
    for (let i = 0; i < s.length - 1; i++) if (ft <= s[i] && ft >= s[i + 1]) return 0.25 + 0.05 * (i + (s[i] - ft) / (s[i] - s[i + 1]));
    return 0.65;
  }
  // Table 8 — w/cm for high strength (target f'ck rows) by MSA
  const T8 = { 10: [[70, .36], [75, .34], [80, .32], [85, .30], [90, .28], [100, .26]], 12.5: [[70, .35], [75, .33], [80, .31], [85, .29], [90, .27], [100, .25]], 20: [[70, .33], [75, .31], [80, .29], [85, .27], [90, .26], [100, .24]] };
  function t8wc(ft, msa) {
    const t = near(T8, msa);
    if (ft <= t[0][0]) return t[0][1];
    for (let i = 0; i < t.length - 1; i++) if (ft <= t[i + 1][0]) return t[i][1] + (t[i + 1][1] - t[i][1]) * (ft - t[i][0]) / (t[i + 1][0] - t[i][0]);
    return t[t.length - 1][1];
  }
  // IS 456 Table 5 (RCC / PCC) and Table 6 MSA adjustment of min cement
  const EXPO = {
    rcc: { mild: [0.55, 300, 20], moderate: [0.50, 300, 25], severe: [0.45, 320, 30], 'very severe': [0.45, 340, 35], extreme: [0.40, 360, 40] },
    pcc: { mild: [0.60, 220, 0], moderate: [0.60, 240, 15], severe: [0.50, 250, 20], 'very severe': [0.45, 260, 20], extreme: [0.40, 280, 25] }
  };
  const MSA_ADJ = { 10: 40, 12.5: 40, 20: 0, 40: -30 };
  function limits(p) {
    const t = EXPO[p.member === 'pcc' ? 'pcc' : 'rcc'];
    const e = t[String(p.exposure || 'moderate').toLowerCase()] || t.moderate;
    const msa = msaOf(p.maxAgg);
    return { wc: e[0], cem: e[1] + (near(MSA_ADJ, msa) || 0), grade: e[2], cemBase: e[1], msaAdj: near(MSA_ADJ, msa) || 0 };
  }
  function curveOf(cementType) {
    const s = String(cementType || '');
    if (/ppc|psc|pozzol|slag/i.test(s)) return 2;
    if (/53/.test(s)) return 3;
    if (/43/.test(s)) return 2;
    if (/33/.test(s)) return 1;
    return 2;
  }

  function calc(p) {
    const r = {};
    const fck = num(p.grade) || 0;
    const msa = msaOf(p.maxAgg);
    const scc = !!p.scc;
    const hs = !scc && fck >= 65;            // Section 3
    r.msa = msa; r.hs = hs; r.scc = scc;
    r.hsGrade = fck >= 65;                    // high strength grade: w/cm per Table 8 for every concrete type
    // 4.2 target strength
    let [S, X] = sdX(fck);
    r.Stable = S;
    if (has(p.sdOwn)) S = num(p.sdOwn); else if (p.siteControl === 'fair') S += 1;
    r.S = S; r.X = X; r.ftA = fck + 1.65 * S; r.ftB = fck + X; r.ft = Math.max(r.ftA, r.ftB);
    // 5.2 / 6.2.3 air
    r.airCode = near(AIR, msa);               // Table 3 for all grades: 10 mm 1.5 %, 20 mm 1.0 %
    r.airPct = has(p.air) ? num(p.air) : r.airCode;
    r.air = r.airPct / 100;
    // 5.1 / 6.2.5 w/c
    r.curve = has(p.curve) ? num(p.curve) : curveOf(p.cementType);
    r.wcFig = r.hsGrade ? t8wc(r.ft, msa) : fig1wc(r.ft, r.curve);
    r.wcT8 = r.hsGrade ? t8wc(r.ft, msa) : null;
    r.lim = limits(p);
    r.wcSel = has(p.wc) ? num(p.wc) : Math.min(r.wcFig, r.lim.wc);
    // 5.3 / 6.2.4 water
    r.waterTable = near(hs ? WATER_HS : WATER, msa);
    r.baseWater = has(p.baseWater) ? num(p.baseWater) : r.waterTable;
    r.shapeRed = SHAPE[p.aggShape] || 0;
    const slump = num(p.slump) || 50;
    r.slumpInc = scc ? 0 : (slump - 50) / 25 * 3;   // ±3 % per 25 mm from 50 mm
    r.waterMax = (r.baseWater - r.shapeRed) * (1 + r.slumpInc / 100);
    r.waterRedPct = num(p.waterRedPct) || 0;
    r.waterCalc = r.waterMax * (1 - r.waterRedPct / 100);
    r.water = has(p.waterOverride) ? num(p.waterOverride) : r.waterCalc;
    // 5.4 cementitious
    r.binder0 = r.wcSel > 0 ? r.water / r.wcSel : 0;
    r.incPct = num(p.cmInc) || 0;
    r.binderCalc = r.binder0 * (1 + r.incPct / 100);
    r.binderMinApplied = r.binderCalc < r.lim.cem && p.applyMin !== false && p.applyMin !== 'false';
    r.binder = r.binderMinApplied ? r.lim.cem : r.binderCalc;
    r.wcm = r.binder ? r.water / r.binder : 0;
    r.flyPct = num(p.flyPct) || 0; r.msPct = num(p.msPct) || 0;
    r.fly = r.binder * r.flyPct / 100;
    r.ms = r.binder * r.msPct / 100;
    r.cement = r.binder - r.fly - r.ms;
    const ab = p.admixBase || 'cfm';
    r.admixOn = (ab.includes('c') ? r.cement : 0) + (ab.includes('f') ? r.fly : 0) + (ab.includes('m') ? r.ms : 0);
    r.admix = r.admixOn * (num(p.admixDose) || 0) / 100;
    const v = (m, sg) => sg > 0 ? m / (sg * 1000) : 0;
    r.vC = v(r.cement, num(p.sgC)); r.vF = v(r.fly, num(p.sgF)); r.vM = v(r.ms, num(p.sgM));
    r.vW = v(r.water, num(p.sgW) || 1); r.vA = v(r.admix, num(p.sgA));
    const s20 = (num(p.ca20) || 0) / 100, s10 = 1 - s20;
    r.sgCA = s20 * (num(p.sg20) || 0) + s10 * (num(p.sg10) || 0);   // weighted SG for combined CA
    if (scc) {
      // Section 4 / Annex E
      r.powder = num(p.powder) || 0;
      r.finesPct = num(p.finesPct) || 0;
      r.finesNeeded = r.powder - r.binder;
      r.fa = has(p.faFixed) ? num(p.faFixed) : (r.finesPct > 0 ? r.finesNeeded / (r.finesPct / 100) : 0);
      r.vFA = v(r.fa, num(p.sgFA));
      r.vCA = (1 - r.air) - (r.vC + r.vF + r.vM + r.vW + r.vA + r.vFA);
      r.ca20 = r.vCA * s20 * (num(p.sg20) || 0) * 1000;
      r.ca10 = r.vCA * s10 * (num(p.sg10) || 0) * 1000;
      r.vPowder = r.vC + r.vF + r.vM + v(Math.max(r.finesNeeded, 0), num(p.sgFA));
      r.wp = r.vPowder ? r.vW / r.vPowder : 0;          // 0.85 – 1.10 by volume (8.1 note)
      r.faShare = (r.fa + r.ca20 + r.ca10) ? r.fa / (r.fa + r.ca20 + r.ca10) * 100 : 0; // 48–60 % (8.3a)
    } else {
      // 5.5 / 6.2.7
      const zone = p.zone || 'II';
      r.zone = zone;
      r.caRef = hs ? 0.30 : 0.50;
      const tbl = hs ? CA10 : CA5;
      r.caTableCode = (near(tbl, msa) || {})[zone] ?? (near(tbl, msa) || {}).II;
      r.caTable = has(p.caTable) ? num(p.caTable) : r.caTableCode;
      r.caCorr = (r.caRef - r.wcm) / 0.05 * 0.01;
      r.caVol = r.caTable + r.caCorr;
      r.caRedPct = num(p.caRedPct) || 0;
      r.caAdopt = r.caVol * (1 - r.caRedPct / 100);
      r.faVol = 1 - r.caAdopt;
      // 5.7
      r.vAgg = (1 - r.air) - (r.vC + r.vF + r.vM + r.vW + r.vA);
      r.ca20 = r.vAgg * r.caAdopt * (num(p.sg20) || 0) * 1000 * s20;
      r.ca10 = r.vAgg * r.caAdopt * (num(p.sg10) || 0) * 1000 * s10;
      r.fa = r.vAgg * r.faVol * (num(p.sgFA) || 0) * 1000;
    }
    r.ca = r.ca20 + r.ca10;
    r.density = r.cement + r.fly + r.ms + r.water + r.fa + r.ca + r.admix;

    // A-11 / B-11 field moisture correction
    const absCA = num(p.absCA), absFA = num(p.absFA), mCA = num(p.mCA), mFA = num(p.mFA);
    const adj = (ssd, m, a) => {
      if (!isFinite(m) || !isFinite(a)) return ssd;
      return m >= a ? ssd * (1 + (m - a) / 100) : ssd * (1 + m / 100) / (1 + a / 100);
    };
    r.moist = isFinite(mCA) || isFinite(mFA);
    if (r.moist) {
      r.faB = adj(r.fa, mFA, absFA);
      r.ca20B = adj(r.ca20, mCA, absCA); r.ca10B = adj(r.ca10, mCA, absCA);
      r.waterB = r.water - (r.faB - r.fa) - (r.ca20B - r.ca20) - (r.ca10B - r.ca10);
    }
    // checks
    r.maxOPC = 450;
    return r;
  }
  // 5.8 trial mixes 2–4: same water, w/c ±10 %
  function trials(p) {
    const base = calc(p);
    const w = base.binder ? base.water / base.binder : base.wcSel;
    return [-10, 0, 10].map(d => {
      // trial 2 = base; 3 and 4 keep the same water and vary w/cm by ±10 % (SCC keeps the same fine aggregate)
      const q = Object.assign({}, p, { wc: w * (1 + d / 100), waterOverride: base.water, cmInc: 0, applyMin: false, faFixed: base.scc ? base.fa : '' });
      return { d, wc: q.wc, r: calc(q) };
    });
  }
  g.RDC = { calc, trials, sdX, limits, curveOf, fig1wc, t8wc, AIR, AIR_HS, WATER, WATER_HS, CA5, CA10, msaOf };
})(typeof window !== 'undefined' ? window : globalThis);

// ===== Form, design rules, calculation sheet and exports (needs the HTML of the page) =====
{
const $ = id => document.getElementById(id);
const MATS = ['C','F','M','A','W','20','10','FA'];
const ADMIN = [...MATS.flatMap(k => ['mat' + k, 'src' + k]),'sgC','sgF','sgM','sgA','sgW','sg20','sg10','sgFA','waCA','waFA','moist','cementType','maxAgg','ca20','zone','exposure','member','minCement','maxWC','placing','aggType','aggShape','siteControl','admixType','admixBase','slumpTol','retention','signName','signDesig'];
const NUMS = new Set(['sgC','sgF','sgM','sgA','sgW','sg20','sg10','sgFA','waFA','ca20','slumpTol']);
const DEF = {matC:'Ultratech OPC 53 Grade',srcC:'',matF:'',srcF:'Dadri',matM:'',srcM:'',matA:'',srcA:'',matW:'',srcW:'',mat20:'',src20:'Kotputli',mat10:'',src10:'Kotputli',matFA:'M/sand',srcFA:'Yamuna Nagar',sgC:3.14,sgF:2.21,sgM:2.2,sgA:1.1,sgW:1,sg20:2.77,sg10:2.71,sgFA:2.64,waCA:'0.34/0.41',waFA:1.32,moist:'Nil',cementType:'OPC 53 Cement Confirming to IS269',maxAgg:'20 mm',ca20:60,zone:'II',exposure:'Moderate',member:'rcc',minCement:'',maxWC:'',placing:'Pump',aggType:'Crushed Angular Aggregate & Crushed Sand',aggShape:'angular',siteControl:'good',admixType:'Superplasticizer',admixBase:'cfm',slumpTol:25,retention:'3 Hours',signName:'',signDesig:''};
// Sheet labels built from raw material + source
const BASE_LBL = {C:'Specific Gravity Of Cement', F:'Specific Gravity Of Fly ash', M:'Specific Gravity Of Microsilica', A:'Specific Gravity Of Chemical Admixture', W:'Specific Gravity Of Water', '20':'Specific Gravity Of Coarse Aggregate (20 mm)', '10':'Specific Gravity Of Coarse Aggregate (10 mm)', FA:'Specific Gravity Of Fine Aggregate'};
function lbl(k, s) { const m = String(s['mat' + k] || '').trim(), r = String(s['src' + k] || '').trim(); return BASE_LBL[k] + (m ? ` (${m})` : '') + (r ? ` (Source- ${r})` : ''); }
function labels(s) {
  const o = {}; ['C','F','M','20','10','FA'].forEach(k => o['lbl' + k] = lbl(k, s));
  o.lblA = lbl('A', s); o.lblW = lbl('W', s);
  o.admixName = s.matA || '';
  o.lblWaFA = 'Water Absorption of Fine Aggregate' + (s.matFA ? ` (${s.matFA})` : '');
  return o;
}
// Settings saved before raw material/source existed: pull them out of the old descriptions
function migrate(d) {
  if (!d || MATS.some(k => ('mat' + k) in d || ('src' + k) in d)) return d;
  const o = Object.assign({}, d);
  const split = s => { const g = [...String(s || '').matchAll(/\(([^()]*)\)/g)].map(x => x[1].trim()); const src = g.find(x => /^source/i.test(x)); return {src: src ? src.replace(/^source\s*-?\s*/i, '') : '', mat: g.filter(x => !/^source/i.test(x) && !/^\d+\s*mm$/i.test(x)).join(' ')}; };
  [['C','lblC'],['F','lblF'],['M','lblM'],['20','lbl20'],['10','lbl10'],['FA','lblFA']].forEach(([k, l]) => { if (d[l]) { const x = split(d[l]); o['mat' + k] = x.mat; o['src' + k] = x.src; } });
  if (d.admixName) o.matA = d.admixName;
  return o;
}

let S = Object.assign({}, DEF);       // admin settings in force
let canAdmin = false, db = null, settingsRef = null;
let LOGO = '';
fetch('logo.png').then(r => { if (!r.ok) throw 0; return r.blob(); }).then(b => new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b); })).then(u => { LOGO = u; if (last) render(); }).catch(() => {});
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fx = (v, d=1) => isFinite(v) ? (+v).toFixed(d) : '–';
const r0 = v => fx(v, 1);
const fd = v => isFinite(v) ? String(+(+v).toFixed(1)) : '–';
const has = v => v !== '' && v != null && isFinite(parseFloat(v));
const today = () => { const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
const msg = t => { $('msg').textContent = t; };

function sheet(p, r) {
  const g = +p.grade, scc = r.scc, conv = !scc, hs = r.hs;
  const hasMS = r.msPct > 0, hasF = r.flyPct > 0;
  const c20 = (+p.ca20) > 0, c10 = (+p.ca20) < 100;
  const L456 = r.lim;
  const maxWC = +p.maxWC || L456.wc;
  const sl = p.slump ? `${esc(p.slump)}${p.slumpTol ? '±' + esc(p.slumpTol) : ''}mm` : '';
  const shapeTxt = {angular:'crushed angular',subangular:'sub-angular',gravelcrushed:'gravel with some crushed particles',rounded:'rounded gravel'}[p.aggShape] || 'crushed angular';
  const stip = [
    ['Characteristic compressive strength required in the field at 28 days', `${g.toFixed(1)} N/mm2`, 'hl'],
    ['Type of cement', p.cementType], ['Maximum nominal size of aggregate', p.maxAgg + (g >= 80 ? ' (M80 and above, cl. 6.2.2)' : '')],
    ['Minimum cement content', p.minCement ? p.minCement + ' Kg/m3' : L456.cem + ' Kg/m3'],
    ['Maximum Water cement Ratio', maxWC.toFixed(3)],
    [scc ? 'Workability (Slump flow) at pouring' : 'Workability (Slump) at pouring', sl, 'red'],
    ...(p.retention ? [['Workability (time)', p.retention, 'red']] : []),
    ['Type of exposure', `${p.exposure} (${p.member === 'pcc' ? 'PCC' : 'RCC'})`], ['Method concrete placing', p.placing],
    ['Degree of site control', p.siteControl === 'fair' ? 'Fair' : 'Good'], ['Type of aggregate', p.aggType],
    ['Fine aggregate grading zone (IS 383)', 'Zone ' + (p.zone || 'II')],
    ...(g > 60 ? [] : [['Maximum cement (OPC) content', '450 Kg/m3']]),
    ['Chemical Admixture Type' + (p.admixName ? '- ' + p.admixName : ''), p.admixType]];
  const test = [[p.lblC, p.sgC], ...(hasF ? [[p.lblF, p.sgF]] : []), ...(hasMS ? [[p.lblM, p.sgM]] : []), [p.lblA || 'Specific Gravity Of Chemical Admixture', p.sgA], [p.lblW || 'Specific Gravity Of Water', p.sgW],
    ...(c20 ? [[p.lbl20, p.sg20]] : []), ...(c10 ? [[p.lbl10, p.sg10]] : []), [p.lblFA, p.sgFA],
    ['Water Absorption of Coarse Aggregate(10mm/20mm)', p.waCA], [p.lblWaFA, p.waFA], ['Free(surface) moisture- Fine aggregate & Coarse aggregate', p.moist]];
  const rows = (a, cls) => `<table class="st ${cls}">` + a.map((x, i) => `<tr><td>${i + 1})</td><td>${esc(x[0])}</td><td class="${x[2] || ''}">${esc(x[1])}</td></tr>`).join('') + '</table>';
  const sec = (l, inner) => `<div class="sec"><b>${l}</b><div>${inner}</div></div>`;
  const fr = (a, b) => `<span class="fr"><span>${a}</span><span>${b}</span></span>`;
  const R = (lbl, val) => `<p>${lbl}<b style="float:right;margin-right:22%">${val}</b></p>`;
  let L = 'c'.charCodeAt(0); const nx = () => String.fromCharCode(L++) + ')';
  const vol = (name, m, sg, v) => `<div class="calc"><span>${nx()}</span><span>Volume of ${name}</span><span>=</span><span>${fr('Mass of ' + name.toLowerCase(), 'specific gravity of ' + name.toLowerCase())}<span class="x">x</span>${fr('1', '1000')}</span>
    <span></span><span></span><span>=</span><span>${fr(fx(m, 1), esc(sg) + ' * 1000')}</span>
    <span></span><span></span><span>=</span><span class="v">${fx(v, 3)} m³</span></div>`;
  const admBase = {cfm:'cementitious material',cf:'cement + fly ash',cm:'cement + microsilica',c:'cement'}[p.admixBase] || 'cementitious material';
  const sandName = /river|natural/i.test(String(p.matFA || '') + ' ' + p.lblFA) ? 'R/Sand' : 'M/Sand';
  const nm = (k, def, size) => { const m = String(p['mat' + k] || '').trim(); if (!m) return def; return size && !m.includes(size) ? `${m} ${size}` : m; };
  const ssd = [[nm('C', 'CEMENT'), r.cement], ...(hasF ? [[nm('F', 'Fly Ash'), r.fly]] : []), ...(hasMS ? [[nm('M', 'Micro silica'), r.ms]] : []), [nm('W', 'WATER'), r.water], [nm('FA', sandName), r.fa],
    ...(c20 ? [[nm('20', 'Coarse Agg.20mm', '20mm'), r.ca20]] : []), ...(c10 ? [[nm('10', 'Coarse Agg.10mm', '10mm'), r.ca10]] : []), [nm('A', 'Admixture'), r.admix, 'adm']];
  const neg = [r.fa, r.ca20, r.ca10, r.cement].some(v => v < 0);
  const logo = LOGO ? `<img src="${LOGO}" alt="RDC – We Promise We Deliver">` : '<b>RDC</b>';
  const wcAdopted = r.wcSel;
  const sdSrc = has(p.sdOwn) ? 'established from site records (cl. 4.2.1)' : `from Table 2${p.siteControl === 'fair' ? ' (+1 for fair site control)' : ''}`;
  const tA = 'Table 3', tW = hs ? 'Table 7' : 'Table 4', tCA = hs ? 'Table 10' : 'Table 5';

  return `<div class="pg">
<div class="top">${logo}<div class="ttl">CONCRETE MIX DESIGN CALCULATION</div><div class="std">IS 10262 : 2019<br>IS 456 : 2000</div></div>
<div class="prj"><p><span>Project&nbsp;&nbsp;&nbsp;:</span>&nbsp;&nbsp;&nbsp;&nbsp;${esc(p.project)}</p><p><span>Address&nbsp;:</span> ${esc(p.address)}</p>${p.date ? `<p><span>Date&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;:</span> ${esc(p.date.split('-').reverse().join('-'))}</p>` : ''}</div>
${sec('A)', `<div class="hd">DESIGN STIPULATIONS <i>M- <span class="hl red">${esc(g)}${p.ctype === 'ff' ? ' FF' : scc ? ' SCC' : ''}</span></i></div>`)}
${rows(stip, '')}
${sec('B)', '<div class="hd">TEST DATA FOR MATERIALS</div>')}
${rows(test, 'b')}
${sec('C)', `<div class="box"><u>Target Mean Strength Of Concrete (cl. 4.2) :</u>
  <div class="eq"><span>a)</span><span>f′ck = fck + 1.65 S<br>&nbsp;&nbsp;&nbsp;&nbsp;= ${g} + 1.65 × ${fd(r.S)} = ${fx(r.ftA)} N/mm2</span><small>S = <b>${fd(r.S)}</b> N/mm² ${sdSrc}</small></div>
  <div class="eq"><span>b)</span><span>f′ck = fck + X<br>&nbsp;&nbsp;&nbsp;&nbsp;= ${g} + ${r.X} = ${fx(r.ftB)} N/mm2</span><small>X = <b>${r.X}</b> from Table 1 for M${g}</small></div>
  <p class="ctr">Higher Value is to be adopted, therefore target strength will be <span class="hl">${fx(r.ft)} N/mm2</span></p></div>`)}
${sec('D)', `<div class="box"><u>Approximate air content (cl. 5.2) :</u>
  <p>From ${tA}, entrapped air for ${esc(p.maxAgg)} nominal maximum size of aggregate = ${fd(r.airCode)}%${has(p.air) && +p.air !== r.airCode ? `; adopted from site data (≥ 5 results) = <b>${fd(r.airPct)}%</b>` : ''} &nbsp;→ <b>${fx(r.air, 3)} m³</b></p></div>`)}
${sec('E)', `<div class="box"><u>Selection of water-cementitious ratio (${r.hsGrade ? 'cl. 6.2.5' : 'cl. 5.1'}) :</u>
  <p>${r.hsGrade ? `High strength concrete (M65 and above, Section 3). From Table 8, w/cm for target strength ${fx(r.ft)} N/mm² and ${esc(p.maxAgg)} aggregate = <b>${fx(r.wcFig, 3)}</b>` : `From Fig. 1 (Curve ${r.curve}), free w/c for target strength ${fx(r.ft)} N/mm² = <b>${fx(r.wcFig, 3)}</b>`}.</p>
  <p>From Table 5 of IS 456:2000, maximum w/c for ${esc(p.exposure)} exposure (${p.member === 'pcc' ? 'plain' : 'reinforced'} concrete) = <b>${L456.wc.toFixed(3)}</b>${+p.maxWC && +p.maxWC !== L456.wc ? `; project specification = <b>${(+p.maxWC).toFixed(3)}</b>` : ''}.</p>
  <p style="font-size:14px">${p.backCalc ? `From the given quantities, W / (C + FA + MS) = ${fx(r.water, 1)} / ${fx(r.water / wcAdopted, 1)}, so` : has(p.wc) ? 'On the basis of trials' : 'Lower of the two'} here we take W/C ratio &nbsp;<span class="red">${fx(wcAdopted, 3)}</span>&nbsp; which is ${wcAdopted <= maxWC ? 'less than' : '<span class="warn">MORE than</span>'} ${maxWC.toFixed(3)}, hence ${wcAdopted <= maxWC ? 'O.K.' : '<span class="warn">NOT O.K.</span>'}</p>
  ${r.hsGrade ? `<p style="font-size:14px">Check with Table 8 (IS 10262:2019): adopted w/cm <span class="red">${fx(r.wcm, 3)}</span> ${r.wcm <= r.wcT8 + 0.0005 ? '≤' : '>'} ${fx(r.wcT8, 3)}, hence ${r.wcm <= r.wcT8 + 0.0005 ? 'O.K.' : '<span class="warn">NOT O.K. — reduce w/cm</span>'}</p>` : ''}</div>`)}
${sec('F)', `<div class="box"><u>Selection Of Water content (${hs ? 'cl. 6.2.4' : scc ? 'cl. 8.3' : 'cl. 5.3'}) :</u>
  ${conv ? `<p>From ${tW} (IS 10262:2019), water content for ${esc(p.maxAgg)} aggregate = ${fd(r.baseWater)} kg/m³ (for 50 mm slump, angular aggregate)${has(p.baseWater) && +p.baseWater !== r.waterTable ? ` [table value ${r.waterTable}]` : ''}</p>
  ${r.shapeRed ? `<p>Reduction for ${shapeTxt} aggregate = ${r.shapeRed} kg → ${fd(r.baseWater - r.shapeRed)} kg/m³</p>` : ''}
  <p>Water increases by 3% for every 25 mm slump above 50 mm; for ${esc(p.slump)} mm slump = ${fx(r.slumpInc, 1)}%</p>
  <p>Estimated water content = ${fd(r.baseWater - r.shapeRed)} + ${fx(r.slumpInc, 1)}% = <b>${fx(r.waterMax)} kg/m³</b></p>
  <p>As ${hs ? 'PCE superplasticizer' : 'superplasticizer'} is used, water content may be reduced (${hs ? '30% and above' : '20–30% and above'}, cl. ${hs ? '6.2.4' : '5.3'}).</p>` :
  `${p.ctype === 'ff' ? '<p>Free flow concrete is proportioned on the SCC powder-content method (Section 4).</p>' : ''}`}
  ${p.backCalc && scc ? `<p>Given water content = <b>${fx(r.water, 1)} kg/m³</b></p>` : p.backCalc ? `<p>Given water content = <b>${fx(r.water, 1)} kg/m³</b>, i.e. water reduction by admixture ${r.waterMax > r.water ? 'of about' : 'of'} &nbsp;<span class="red">${fx(Math.max(0, (1 - r.water / r.waterMax) * 100), 1)}%</span> over the estimated ${fx(r.waterMax)} kg/m³${r.water > r.waterMax ? ' <span class="warn">(given water is more than the estimate)</span>' : ''}</p>` : `<p>Based on trials with ${conv ? 'superplasticizers' : 'chemical admixture'} actual water reduction was around &nbsp;<span class="red">${fd(r.waterRedPct)}%</span> → ${fx(r.waterCalc)} kg/m³</p>`}
  <p>So arrived Water Content (Kg/m3) = &nbsp;<span class="hl"><b>${fx(r.water, 1)} Kg/Cum</b> (I.e. Adopted water content)</span>${p.backCalc ? ' (given)' : has(p.waterOverride) ? ' (adopted from trials)' : ''}</p></div>`)}
${sec('G)', `<div class="box"><u>Selection Of cementitious content (${hs ? 'cl. 6.2.6' : 'cl. 5.4'}) :</u>
  ${R('Arrived water content is', '= ' + fx(r.water) + ' kg/m³')}
  ${R('Water/cement ratio', '= <span class="hl red">' + fx(wcAdopted, 3) + '</span>')}
  ${R('Cementitious content = ' + fx(r.water) + ' / ' + fx(wcAdopted, 3), '= ' + fx(r.binder0) + ' kg/m³')}
  ${r.incPct ? R(`Increased by ${fd(r.incPct)}% for mineral admixture (cl. 5.4.1)`, '= ' + fx(r.binderCalc) + ' kg/m³') : ''}
  ${r.binderMinApplied ? R(`Raised to IS 456 minimum (${L456.cemBase}${L456.msaAdj ? (L456.msaAdj > 0 ? ' + ' : ' − ') + Math.abs(L456.msaAdj) : ''} kg/m³)`, '= ' + fx(r.binder) + ' kg/m³') : ''}
  ${R(`Minimum cementitious content as per IS 456 Table 5${L456.msaAdj ? ' & Table 6' : ''} = ${L456.cem} kg/m³; ${fx(r.binder, 1)} ${r.binder >= L456.cem ? '≥' : '<'} ${L456.cem}`, r.binder >= L456.cem ? 'O.K.' : '<span class="warn">NOT O.K.</span>')}
  ${(r.incPct || r.binderMinApplied) ? R('Revised water-cementitious ratio (w/cm)', '= <span class="red">' + fx(r.wcm, 3) + '</span>') : ''}
  ${hasF ? `<p>Fly ash @ <span class="red">${fx(r.flyPct, 1)}%</span> of total cementitious ${p.ctype === 'scc' ? '(25–50% generally adopted for SCC, E-7.1)' : hs ? '(Table 9: 15–30%)' : ''}<b style="float:right;margin-right:22%">= ${fx(r.fly)} kg/m³</b></p>` : ''}
  ${hasMS ? `<p>Micro silica @ <span class="red">${fx(r.msPct, 1)}%</span> of total cementitious ${hs ? '(Table 9: 5–10%)' : ''}<b style="float:right;margin-right:22%">= ${fx(r.ms)} kg/m³</b></p>` : ''}
  ${g > 60 ? R('Cement (OPC) content', `= ${fx(r.cement)} kg/m³`) : R(`Cement (OPC) content; maximum 450 kg/m³ (IS 456 cl. 8.2.4.2)`, `= ${fx(r.cement)} kg/m³ ${r.cement <= 450 ? 'O.K.' : '<span class="warn">> 450</span>'}`)}
  <p><b>Hence</b></p>
  <table class="mini"><tr><td>Cement</td><td>${fx(r.cement, 1)}</td></tr>${hasF ? `<tr><td>Flyash</td><td>${fx(r.fly, 1)}</td></tr>` : ''}${hasMS ? `<tr><td>Microsilica</td><td>${fx(r.ms, 1)}</td></tr>` : ''}<tr><td>Water</td><td>${fx(r.water, 1)}</td></tr></table></div>`)}
<p class="pn">Page No- 1/2</p>
</div>
<div class="pg">
${conv ? sec('H)', `<div class="box"><u>PROPORTION OF VOLUME OF COARSE AND FINE AGGREGATE (${hs ? 'cl. 6.2.7' : 'cl. 5.5'}) :</u>
  <p>From ${tCA} (IS 10262:2019), volume of coarse aggregate for ${esc(p.maxAgg)} aggregate and fine aggregate Zone ${esc(r.zone)} at w/cm ${r.caRef.toFixed(3)} = ${String(+(+r.caTable).toFixed(3))}${has(p.caTable) && +p.caTable !== r.caTableCode ? ` [table value ${r.caTableCode}]` : ''}</p>
  <p>Actual w/cm is ${fx(r.wcm, 3)}; ${r.caCorr >= 0 ? 'increase' : 'decrease'} of 0.01 per 0.05 change → ${r.caCorr >= 0 ? '+' : '−'}${fx(Math.abs(r.caCorr), 3)}</p>
  <p>Corrected volume of coarse aggregate = ${String(+(+r.caTable).toFixed(3))} ${r.caCorr >= 0 ? '+' : '−'} ${fx(Math.abs(r.caCorr), 3)} = <b>${fx(r.caVol, 3)}</b></p>
  ${r.caRedPct ? `<p class="red">For pumpable concrete reduced by ${fd(r.caRedPct)}% (cl. ${hs ? '6.2.7, up to 5%' : '5.5.2, up to 10%'}) = &nbsp;<span class="hl">${fx(r.caAdopt, 3)}</span></p>` : ''}</div>`)
  + sec('I)', `<div class="box"><b>Volume of fine aggregate content</b> = 1 − ${fx(r.caAdopt, 3)} = <span class="hl"><b>${fx(r.faVol, 3)}</b></span></div>`) :
  sec('H)', `<div class="box"><u>Selection of powder content and fine aggregate content (E-7.3) :</u>
  <p>Powder content (fines &lt; 0.125 mm), generally 400–600 kg/m³ (cl. 8.3 a) = <b>${esc(p.powder)} kg/m³</b></p>
  <p>Fines required to be contributed by fine aggregate = Total powder content − Cementitious content</p>
  <p class="ctr">= ${esc(p.powder)} − ${fx(r.binder, 1)} = ${fx(r.finesNeeded, 1)} kg/m³</p>
  <p>Fine aggregate has <span class="red">${esc(p.finesPct)}%</span> material &lt; 0.125 mm &nbsp;→&nbsp; Fine aggregate content = ${fx(r.finesNeeded, 1)} / ${esc(p.finesPct)}% = <span class="hl"><b>${fx(r.fa, 1)} kg/m³</b></span></p></div>`)}
<div class="box">
<u>Mix Calculations (${hs ? 'cl. 6.2.8' : scc ? 'E-7.4' : 'cl. 5.7'})</u>
<div class="calc"><span>a)</span><span>Total volume</span><span>=</span><span class="v">1 m³</span></div>
<div class="calc"><span>b)</span><span>Volume of entrapped air in wet concrete</span><span>=</span><span class="v">${fx(r.air, 3)} m³</span></div>
${vol('Cement', r.cement, p.sgC, r.vC)}${hasF ? vol('Fly Ash', r.fly, p.sgF, r.vF) : ''}${hasMS ? vol('Micro Silica', r.ms, p.sgM, r.vM) : ''}${vol('Water', r.water, p.sgW, r.vW)}
<div class="calc"><span>${nx()}</span><span>Volume of chemical admixture (superplasticizer) (@${fx(p.admixDose, 1)}% by mass of ${admBase})</span><span>=</span><span>${fr('Mass of chemical admixture', 'specific gravity of admixture')}<span class="x">x</span>${fr('1', '1000')}</span>
  <span></span><span></span><span>=</span><span>${fr(fx(r.admix, 1), esc(p.sgA) + ' * 1000')}</span><span></span><span></span><span>=</span><span class="v">${fx(r.vA, 3)} m³</span></div>
${conv ? (() => { const gL = nx(); return `<div class="calc"><span>${gL}</span><span>Volume of all in aggregate</span><span>=</span><span class="v">[(a − b) − (sum of volumes above)] &nbsp;= &nbsp;${fx(r.vAgg, 3)} m³</span></div>
<p><b>Mass of coarse aggregate</b> = ${gL.replace(')', '')} × volume of CA × specific gravity of CA × 1000${c20 && c10 ? ' × fraction' : ''}</p>
${c20 ? `<div class="calc"><span></span><b>20mm</b><span>=</span><span>${fx(r.vAgg, 3)} X ${fx(r.caAdopt, 3)} X ${esc(p.sg20)} X 1000 X ${fx(p.ca20 / 100, 2)} = <b>${fx(r.ca20, 1)} Kg/m3</b></span></div>` : ''}
${c10 ? `<div class="calc"><span></span><b>10mm</b><span>=</span><span>${fx(r.vAgg, 3)} X ${fx(r.caAdopt, 3)} X ${esc(p.sg10)} X 1000 X ${fx(1 - p.ca20 / 100, 2)} = <b>${fx(r.ca10, 1)} Kg/m3</b></span></div>` : ''}
<div class="calc"><span></span><b>Mass of Fine aggregate</b><span>=</span><span>${fx(r.vAgg, 3)} X ${fx(r.faVol, 3)} X ${esc(p.sgFA)} X 1000 = <b>${fx(r.fa, 1)} Kg/m3</b></span></div>`; })() :
`${vol('Fine Aggregate', r.fa, p.sgFA, r.vFA)}
<div class="calc"><span>${nx()}</span><span>Volume of Coarse aggregate, Vca</span><span>=</span><span>(1 − air) − (Vol of water + cementitious + admixture + fine aggregate) = <b>${fx(r.vCA, 3)} m³</b></span></div>
${c20 ? `<div class="calc"><span></span><b>20mm</b><span>=</span><span>${fx(r.vCA, 3)} X ${esc(p.sg20)} X 1000 X ${fx(p.ca20 / 100, 2)} = <b>${fx(r.ca20, 1)} Kg/m3</b></span></div>` : ''}
${c10 ? `<div class="calc"><span></span><b>10mm</b><span>=</span><span>${fx(r.vCA, 3)} X ${esc(p.sg10)} X 1000${c20 ? ' X ' + fx(1 - p.ca20 / 100, 2) : ''} = <b>${fx(r.ca10, 1)} Kg/m3</b></span></div>` : ''}
`}
${neg ? '<p class="warn">A quantity has come out negative — check the inputs.</p>' : ''}
</div>
<div class="two">
<div><p style="margin:12px 0 0"><b>Mix Proportion in SSD Condition (Trial No. 1)</b></p>
<table class="ssd"><tr><th>Material</th><th>By Wt.</th></tr>${ssd.map(x => `<tr><td>${esc(x[0])}</td><td>${x[2] === 'adm' ? fx(x[1], 1) : fx(x[1], 0)} kg</td></tr>`).join('')}<tr><td>Density</td><td>${fx(r.density, 0)} Kg/m3</td></tr><tr><td>w/cm</td><td>${fx(r.wcm, 3)}</td></tr></table></div>
${r.moist ? `<div><p style="margin:12px 0 0"><b>Adjusted for field moisture (A-11/B-11)</b></p>
<table class="ssd"><tr><th>Material</th><th>Batch Wt.</th></tr><tr><td>WATER (to be added)</td><td>${fx(r.waterB, 1)} kg</td></tr><tr><td>${sandName} (${+p.mFA >= +p.absFA ? 'wet' : 'dry'})</td><td>${fx(r.faB, 1)} kg</td></tr>${c20 ? `<tr><td>Coarse Agg.20mm</td><td>${fx(r.ca20B, 1)} kg</td></tr>` : ''}${c10 ? `<tr><td>Coarse Agg.10mm</td><td>${fx(r.ca10B, 1)} kg</td></tr>` : ''}<tr><td colspan="2" style="font-weight:400;font-size:10.5px">FA ${esc(p.mFA || 0)}% moisture / ${esc(p.absFA || 0)}% abs.; CA ${esc(p.mCA || 0)}% / ${esc(p.absCA || 0)}%</td></tr></table></div>` : ''}
</div>

<div class="notes"><b>Notes :</b><ol>
<li>The above mix proportion are based on concrete performance observed at the time of submission of this certificate of Mix Design.</li>
<li>The proportions &amp; the quantities of constituent materials may change in future based on the performance, observations and/or routine revisions in mix design.</li>
<li>The above concrete mixes are designed to conform with acceptance criteria for compressive strength of concrete as per IS 456-2000 (Amendment no.3, August 2007).</li>
<li>The sampling and testing of concrete specimens shall be as per guidelines of IS 4926-2003, IS 1199-1959 (Reaffirmed 1999) &amp; IS 516-1959 (Reaffirmed 1999).</li>
<li>The actual dosage of chemical admixture will be finalized upon the base of trial mix, before the supply.</li>
</ol></div>
<div class="foot"><div class="sign"><p>For M/s RDC Concrete</p><p>${esc(p.signName)}</p><p style="margin-top:2px">${esc(p.signDesig)}</p></div>${LOGO ? `<img src="${LOGO}" alt="">` : ''}</div>
<p class="pn">Page No- 2/2</p></div>`;
}


// ---------- step 1 ----------
const COMMON = ['project','address','grade','slump','qC','qF','qM','qW','qA'];
const ALL = [...COMMON, 'qCR', 'qP', 'qFi', 'q20'];
const ctype = () => $('tF').checked ? 'ff' : $('tS').checked ? 'scc' : 'conv';
const INPUTS_NOW = () => ctype() === 'conv' ? [...COMMON, 'qCR'] : [...COMMON, 'qP', 'qFi', 'q20'];
const TYPE_NAME = {conv: 'Conventional', ff: 'Free flow', scc: 'SCC'};
const RANGE = {grade:[7.5,80],qC:[0,700],qF:[0,300],qM:[0,80],qW:[100,250],qA:[0,20],qCR:[0,10],qP:[300,800],qFi:[0.5,20],q20:[0,100]};
function slumpRange() { return ctype() === 'conv' ? [25, 250] : [400, 850]; }
function readInputs() { const o = {mode: 'b', ctype: ctype()}; INPUTS_NOW().forEach(k => o[k] = $(k).value.trim()); return o; }
function putInputs(c) {
  ALL.forEach(k => $(k).value = c?.[k] ?? '');
  { const B = ['qC', 'qF', 'qM'].reduce((s, k) => s + (parseFloat(c?.[k]) || 0), 0); pAuto = !c?.qP || Math.abs(parseFloat(c.qP) - (B + 20)) < 0.05; $('pHint').textContent = pAuto ? P_AUTO : P_EDIT; }
  autoPowder();
  const t = c?.ctype || (c?.mode === 'b' ? 'conv' : 'conv');
  if (c && c.mode !== 'b' && c.wc) { // design saved before quantity entry: carry over what maps
    $('qCR').value = c.caRedPct ?? '';
  }
  $({conv: 'tC', ff: 'tF', scc: 'tS'}[t]).checked = true; setType(false);
}
function validate() {
  let first = null;
  document.querySelectorAll('.q .err').forEach(e => e.remove());
  INPUTS_NOW().forEach(k => {
    const e = $(k), v = e.value.trim(); let err = '';
    const rg = k === 'slump' ? slumpRange() : RANGE[k];
    if (k === 'grade' && ctype() === 'conv' && parseFloat(v) > 60) err = 'Conventional concrete: M60 maximum';
    else if (k === 'grade' && ctype() === 'ff' && parseFloat(v) < 20) err = 'Free flow: M20 minimum';
    else if (k === 'grade' && ctype() === 'scc' && parseFloat(v) < 25) err = 'SCC: M25 minimum';
    else if (v === '') err = 'Required';
    else if (k === 'q20' && +v > 0 && parseFloat($('grade').value) >= 80) err = 'Not allowed for M80 and above — use 10 mm only (IS 10262 cl. 6.2.2)';
    else if (rg) { const n = parseFloat(v), [a, b] = rg; if (!isFinite(n)) err = 'Enter a number'; else if (n < a || n > b) err = `Between ${a} and ${b}`; }
    e.setAttribute('aria-invalid', err ? 'true' : 'false');
    if (err) { const s = document.createElement('span'); s.className = 'err'; s.textContent = err; e.closest('label').appendChild(s); first = first || e; }
  });
  if (first) first.focus();
  return !first;
}
// Back-calculation: known kg/m3 quantities -> w/cm, % fly ash, % silica, dosage
function back(inp) {
  const n = k => parseFloat(inp[k]) || 0;
  const C = n('qC'), F = n('qF'), M = n('qM'), W = n('qW'), A = n('qA');
  const B = C + F + M; if (!(B > 0)) return null;
  const base = S.admixBase || 'cfm';
  const on = (base.includes('c') ? C : 0) + (base.includes('f') ? F : 0) + (base.includes('m') ? M : 0);
  return {B, wc: W / B, flyPct: F / B * 100, msPct: M / B * 100, admixDose: on ? A / on * 100 : 0, water: W, caRedPct: n('qCR'), powder: n('qP'), finesPct: n('qFi'), ca20: n('q20')};
}
function build(inp) {
  const fixed = {cmInc: '', curve: '', sdOwn: '', absCA: '', absFA: '', mCA: '', mFA: '', baseWater: '', air: '', caTable: ''};
  if (inp.mode === 'b') {
    const b = back(inp) || {};
    const t = inp.ctype || 'conv', flow = t !== 'conv';
    const q = {wc: b.wc, flyPct: b.flyPct, msPct: b.msPct, admixDose: b.admixDose, waterRedPct: 0, waterOverride: b.water, applyMin: false, backCalc: true, ctype: t, date: inp.date || today()};
    if (flow) Object.assign(q, {scc: true, powder: b.powder, finesPct: b.finesPct, ca20: b.ca20, maxAgg: b.ca20 > 0 ? (S.maxAgg === '10 mm' ? '20 mm' : S.maxAgg) : '10 mm', caRedPct: 0, slumpTol: 50});
    else Object.assign(q, {scc: false, caRedPct: b.caRedPct, powder: '', finesPct: ''});
    if (!flow && S.maxAgg === '10 mm') q.ca20 = 0;   // 10 mm maximum size: no 20 mm in the mix
    if (+inp.grade >= 80) Object.assign(q, {ca20: 0, maxAgg: '10 mm'});   // IS 10262 cl. 6.2.2
    if (+inp.grade <= 15) Object.assign(q, {exposure: 'Mild', member: 'pcc', minCement: '', maxWC: ''});   // M7.5–M15: mild exposure, plain concrete (IS 456 Table 5)
    return Object.assign({}, S, labels(S), inp, fixed, q);
  }
  // designs saved before quantity entry existed
  return Object.assign({}, S, labels(S), inp, fixed, {scc: false, date: inp.date || today(), waterOverride: '', applyMin: true, powder: '', finesPct: ''});
}
let last = null, cur = null;
function show(step) { document.body.className = 's' + step; window.scrollTo(0, 0); }
function render() {
  if (!cur) return;
  const p = build(cur); const r = RDC.calc(p);
  $('paper').innerHTML = sheet(p, r);
  const k = $('kpi').children;
  [[fx(r.ft, 1), ' N/mm²'], [r0(r.binder), ' kg/m³'], [r0(r.water), ' kg/m³'], [r0(r.density), ' kg/m³']].forEach((x, i) => k[i].querySelector('b').textContent = x[0] + x[1]);
  const L = r.lim, maxWC = +p.maxWC || L.wc, minC = Math.max(+p.minCement || 0, L.cem), t = p.ctype || 'conv';
  const ch = [
    [r.wcSel <= maxWC, `w/c ${fx(r.wcSel, 3)} ≤ ${fx(maxWC, 3)} (IS 456)`, `w/c ${fx(r.wcSel, 3)} exceeds ${fx(maxWC, 3)} (IS 456)`],
    ...(r.hsGrade ? [[r.wcm <= r.wcT8 + 0.0005, `w/cm ${fx(r.wcm, 3)} ≤ ${fx(r.wcT8, 3)} (Table 8, high strength)`, `w/cm ${fx(r.wcm, 3)} above Table 8 value ${fx(r.wcT8, 3)} (high strength)`]] : []),
    ...(+p.grade >= 80 ? [[+p.ca20 === 0, '10 mm aggregate only (M80+)', '20 mm not allowed for M80+']] : []),
    [r.binder >= minC, `Cementitious ${r0(r.binder)} ≥ ${minC} kg`, `Cementitious ${r0(r.binder)} below ${minC} kg`],
    [+p.grade >= L.grade, `Grade OK for ${p.exposure}`, `IS 456 asks min. M${L.grade} for ${p.exposure}`],
    ...(+p.grade > 60 ? [] : [[r.cement <= 450, `OPC ${r0(r.cement)} ≤ 450 kg`, `OPC ${r0(r.cement)} kg > 450`]]),
    [r.flyPct <= (t === 'conv' ? (r.hs ? 30 : 35) : 50), null, `Fly ash ${fx(r.flyPct, 1)}% over ${t === 'conv' ? (r.hs ? 30 : 35) : 50}%`],
    [r.msPct <= 10, null, `Silica ${fx(r.msPct, 1)}% over 10%`],
    ...(t === 'conv' ? [[(r.caRedPct || 0) <= (r.hs ? 5 : 10), null, `CA reduction ${r.caRedPct}% over ${r.hs ? 5 : 10}%`]] : [
      [r.finesNeeded > 0, `Fines from sand ${fx(r.finesNeeded, 1)} kg`, `Powder ${r.powder} kg is not more than cementitious ${r0(r.binder)} kg`],
      ...(t === 'scc' ? [
        [r.powder >= 400 && r.powder <= 600, `Powder ${r.powder} kg`, `Powder ${r.powder} kg outside 400–600`],
        [r.water >= 150 && r.water <= 210, null, `Water ${r0(r.water)} kg outside 150–210`]] : [])]),
    [![r.fa, r.ca20, r.ca10, r.cement].some(v => v < 0), null, 'Negative quantity — check inputs'],
    [r.density >= 2250 && r.density <= 2600, `Density ${r0(r.density)}`, `Density ${r0(r.density)} unusual`]
  ].filter(c => !(c[0] && !c[1]));
  $('checks').innerHTML = ch.map(c => `<li class="${c[0] ? 'ok' : 'bad'}">${c[0] ? '✓ ' : '✗ '}${esc(c[0] ? c[1] : c[2])}</li>`).join('');
  last = {p, r};
}
$('f').addEventListener('submit', e => {
  e.preventDefault();
  const ge = $('goErr'); ge.hidden = true;
  const stop = (title, items) => { ge.innerHTML = esc(title) + (items && items.length ? '<ul>' + items.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' : ''); ge.hidden = false; msg(title); ge.scrollIntoView({block: 'nearest'}); };
  if (!validate()) {
    const bad = [...document.querySelectorAll('.q .err')].map(e => { const l = e.closest('label'); const name = (l.querySelector('span[id]') || l.childNodes[1] || {}).textContent || ''; return `${String(name).trim() || 'Field'}: ${e.textContent}`; });
    stop('Sheet not made — please correct:', bad); document.querySelector('.q [aria-invalid=true]')?.focus(); return;
  }
  cur = readInputs(); cur.date = today();
  const b = back(cur);
  if (b && (b.wc < 0.2 || b.wc > 1.0)) { stop(`Sheet not made — the quantities give w/cm ${fx(b.wc, 3)}, outside 0.20–1.00. Check cement, fly ash, microsilica and water.`); cur = null; return; }
  render(); show(2); msg('');
  try { localStorage.setItem('rdcStipInputs', JSON.stringify(cur)); } catch (e) {}
});
function setType(user) {
  const t = ctype(); $('f').dataset.t = t; if (typeof markMode === 'function') markMode();
  $('slLbl').textContent = t === 'conv' ? 'Slump requirement' : 'Slump flow requirement';
  $('grade').max = t === 'conv' ? 60 : 80; $('grade').min = t === 'scc' ? 25 : t === 'ff' ? 20 : 7.5; $('gHint').textContent = t === 'conv' ? 'fck, N/mm² — M7.5 to M60; M7.5–M15 use Mild exposure' : t === 'ff' ? 'fck, N/mm² — M20 to M80 for free flow' : 'fck, N/mm² — M25 to M80 for SCC';
  $('slHint').textContent = t === 'conv' ? 'At placing' : t === 'ff' ? 'Spread, e.g. 550–650 mm' : 'Spread: SF1 550–650, SF2 660–750, SF3 760–850 mm';
  $('slump').placeholder = t === 'conv' ? 'e.g. 150' : t === 'ff' ? 'e.g. 600' : 'e.g. 700';
  if (user && !$('q20').value) $('q20').value = t === 'scc' ? 0 : t === 'ff' ? 20 : '';
  $('s20').textContent = t === 'scc' ? 'SCC normally uses 10 mm only (0)' : 'Rest is 10 mm; your FF designs used 20–25%';
  if (parseFloat($('grade').value) >= 80) { $('q20').value = 0; $('q20').readOnly = true; $('s20').textContent = 'M80 and above: 10 mm aggregate only (IS 10262 cl. 6.2.2)'; }
  document.querySelectorAll('.q .err').forEach(e => e.remove());
  bcPreview();
  if (typeof lockConv === 'function') lockConv();
}
function bcPreview() {
  const i = readInputs(), b = back(i);
  if (!b || !(parseFloat($('qW').value) > 0)) { $('bcOut').textContent = ''; return; }
  let s = `Cementitious ${fx(b.B, 1)} kg · w/cm ${fx(b.wc, 3)} · fly ash ${fx(b.flyPct, 1)}% · silica ${fx(b.msPct, 1)}% · admixture ${fx(b.admixDose, 1)}%`;
  if (i.ctype !== 'conv' && b.powder > 0 && b.finesPct > 0) { const fines = b.powder - b.B; s += ` · fines from sand ${fx(fines, 1)} kg → sand ${fx(fines / (b.finesPct / 100), 1)} kg`; }
  $('bcOut').textContent = s;
}
['tC', 'tF', 'tS'].forEach(id => $(id).addEventListener('change', () => setType(true)));
function markMode() { document.querySelectorAll('.mode label').forEach(l => { const i = l.querySelector('input'); l.classList.toggle('on', !!(i && i.checked)); }); }
document.querySelectorAll('.mode input').forEach(i => { i.addEventListener('change', markMode); i.addEventListener('focus', () => i.closest('label').classList.add('kf')); i.addEventListener('blur', () => i.closest('label').classList.remove('kf')); });
function lock20() {
  const hi = parseFloat($('grade').value) >= 80, e = $('q20');
  if (hi) { if (+e.value > 0 || e.value === '') e.value = 0; e.readOnly = true; $('s20').textContent = 'M80 and above: 10 mm aggregate only (IS 10262 cl. 6.2.2)'; }
  else if (e.readOnly) { e.readOnly = false; setType(false); }
}
const CONV_LOCK = ['slump','qC','qF','qM','qW','qA','qCR'];
function lockConv() {
  const g = parseFloat($('grade').value), t = ctype();
  const why = !isFinite(g) ? '' : t === 'conv' && g > 60 ? 'conv' : t === 'ff' && g < 20 ? 'ff' : t === 'scc' && g < 25 ? 'scc' : '';
  const lockFields = why === 'conv';
  CONV_LOCK.forEach(k => { $(k).readOnly = lockFields; $(k).setAttribute('aria-disabled', lockFields ? 'true' : 'false'); });
  if (t !== 'conv') lock20();
  $('lockNote').hidden = !why;
  $('lockNote').querySelectorAll('[data-n]').forEach(p => p.hidden = p.dataset.n !== why);
  document.querySelector('#f button[type=submit]').disabled = !!why;
  $('bcOut').hidden = !!why;
}
document.querySelectorAll('.lk').forEach(b => b.addEventListener('click', () => { $(b.dataset.t).checked = true; setType(true); }));
$('grade').addEventListener('input', lockConv);
$('grade').addEventListener('input', lock20);
// Powder content: auto = total cementitious + 20 kg; the user may type their own value
let pAuto = true;
const P_AUTO = 'Auto: total cementitious + 20 kg — you can change it', P_EDIT = 'Changed by you — clear the box to return to cementitious + 20 kg';
function autoPowder() {
  if (!pAuto) return;
  const B = ['qC', 'qF', 'qM'].reduce((s, k) => s + (parseFloat($(k).value) || 0), 0);
  $('qP').value = B > 0 ? +(B + 20).toFixed(1) : '';
  $('pHint').textContent = P_AUTO;
}
$('qP').addEventListener('input', () => { pAuto = $('qP').value.trim() === ''; $('pHint').textContent = pAuto ? P_AUTO : P_EDIT; });
$('qP').addEventListener('blur', () => { if (pAuto && $('qP').value.trim() === '') { autoPowder(); bcPreview(); } });
['qC', 'qF', 'qM'].forEach(k => $(k).addEventListener('input', () => { autoPowder(); bcPreview(); }));
$('f').addEventListener('input', bcPreview);
$('f').addEventListener('input', e => { $('goErr').hidden = true; if (e.target.getAttribute('aria-invalid') === 'true') { e.target.setAttribute('aria-invalid', 'false'); e.target.closest('label').querySelector('.err')?.remove(); } });
$('bEdit').addEventListener('click', () => { if (cur) putInputs(cur); show(1); });
$('bNew').addEventListener('click', () => { const t = ctype(); putInputs({mode: 'b', ctype: t}); cur = null; show(1); $('project').focus(); msg(''); });
$('bClear').addEventListener('click', () => { INPUTS_NOW().forEach(k => { $(k).value = ''; $(k).setAttribute('aria-invalid', 'false'); }); pAuto = true; $('pHint').textContent = P_AUTO; document.querySelectorAll('.q .err').forEach(e => e.remove()); bcPreview(); });

// ---------- saved designs (this browser) ----------
function savedList() { try { return JSON.parse(localStorage.getItem('rdcStipSaved2') || '[]'); } catch (e) { return []; } }
function fillSaved() { const s = $('saved'); s.length = 1; savedList().forEach((x, i) => s.add(new Option(x.name, i))); }
$('saved').addEventListener('change', e => {
  const x = savedList()[e.target.value]; e.target.value = ''; if (!x) return;
  cur = x.inp; putInputs(cur); render(); show(2); msg(`Opened "${x.name}".`);
});
$('bSave').addEventListener('click', () => {
  if (!cur) return;
  const name = `M${cur.grade}${cur.ctype && cur.ctype !== 'conv' ? ' ' + TYPE_NAME[cur.ctype] : ''} · ${cur.project} · ${cur.date}`;
  try { const l = savedList().filter(x => x.name !== name); l.unshift({name, inp: cur}); localStorage.setItem('rdcStipSaved2', JSON.stringify(l.slice(0, 80))); fillSaved(); msg(`Saved "${name}" in this browser.`); }
  catch (e) { msg('This browser would not save — use Download Excel to keep a copy.'); }
});

// ---------- admin ----------
function matList() {
  const rows = [['Cement','C'],['Fly ash','F'],['Microsilica','M'],['Admixture','A'],['Water','W'],['20 mm aggregate','20'],['10 mm aggregate','10'],['Fine aggregate','FA']];
  $('matList').innerHTML = rows.map(([n, k]) => { const m = [S['mat' + k], S['src' + k]].filter(Boolean).join(', '); return `<dt>${esc(n)}${m ? `<small>${esc(m)}</small>` : ''}</dt><dd>SG ${esc(S['sg' + k])}</dd>`; }).join('') +
    `<dt>Cement type</dt><dd>${esc(S.cementType)}</dd><dt>Aggregate</dt><dd>${esc(S.maxAgg)}, ${esc(S.maxAgg === '10 mm' ? 0 : S.ca20)}% 20 mm</dd><dt>Exposure</dt><dd>${esc(S.exposure)}</dd>`;
}
function applySettings(d, src) {
  S = Object.assign({}, DEF);
  d = migrate(d);
  if (d) ADMIN.forEach(k => { if (d[k] !== undefined && d[k] !== null) S[k] = d[k]; });
  $('admSrc').textContent = src;
  matList(); if (cur) render();
}
function fillAdmin() { ADMIN.forEach(k => { const e = $('a_' + k); if (e) e.value = S[k] ?? ''; }); }
function readAdmin() {
  const o = {}; ADMIN.forEach(k => { const e = $('a_' + k); if (!e) return; let v = e.value.trim(); if (NUMS.has(k) && v !== '') v = parseFloat(v); o[k] = v; }); return o;
}
$('bAdmin').addEventListener('click', () => { fillAdmin(); $('admNote').textContent = settingsRef ? 'Saved for everyone who opens this page.' : 'Saved in this browser only.'; $('dlg').showModal(); });
$('bAdmX').addEventListener('click', () => $('dlg').close());
$('bAdmReset').addEventListener('click', () => { S = Object.assign({}, DEF); fillAdmin(); });
$('bAdmSave').addEventListener('click', async () => {
  const d = readAdmin();
  for (const k of ['sgC','sgF','sgM','sgA','sgW','sg20','sg10','sgFA']) if (!(d[k] > 0.5 && d[k] < 5)) { $('a_' + k).focus(); $('admNote').textContent = 'Each specific gravity must be a number between 0.5 and 5.'; return; }
  const btn = $('bAdmSave'); btn.disabled = true;
  try {
    if (settingsRef) { await settingsRef.set(Object.assign({}, d, {updated: Date.now()})); applySettings(d, 'Set by admin — shared with everyone.'); }
    else { localStorage.setItem('rdcAdmin', JSON.stringify(d)); applySettings(d, 'Set by admin in this browser.'); }
    $('dlg').close(); msg('Material data saved.');
  } catch (e) { $('admNote').textContent = 'Could not save — you may not have edit rights on this page.'; }
  btn.disabled = false;
});

// ---------- exports ----------
const fname = ext => (`Mix design M${last.p.grade} ${last.p.project || ''}`).replace(/[^\w .-]+/g, ' ').replace(/\s+/g, ' ').trim() + ext;
function ssdRows() {
  const {p, r} = last;
  const sand = /river|natural/i.test(String(p.matFA || '') + ' ' + p.lblFA) ? 'R/Sand' : 'M/Sand';
  const nm = (k, def, size) => { const m = String(p['mat' + k] || '').trim(); if (!m) return def; return size && !m.includes(size) ? `${m} ${size}` : m; };
  return [[nm('C', 'Cement'), r.cement], ...(r.flyPct > 0 ? [[nm('F', 'Fly Ash'), r.fly]] : []), ...(r.msPct > 0 ? [[nm('M', 'Micro silica'), r.ms]] : []), [nm('W', 'Water'), r.water], [nm('FA', sand), r.fa],
    ...(+p.ca20 > 0 ? [[nm('20', 'Coarse Agg. 20mm', '20mm'), r.ca20]] : []), ...(+p.ca20 < 100 ? [[nm('10', 'Coarse Agg. 10mm', '10mm'), r.ca10]] : []), [nm('A', 'Admixture'), r.admix, 'adm'], ['Density', r.density]];
}
$('bCopy').addEventListener('click', async () => {
  if (!last) return;
  const t = 'Material\tBy Wt. (kg/m3)\n' + ssdRows().map(x => x[0] + '\t' + (x[2] === 'adm' ? fx(x[1], 1) : fx(x[1], 0))).join('\n');
  try { await navigator.clipboard.writeText(t); msg('SSD table copied — paste into Excel.'); } catch (e) { msg('Copy was blocked by the browser.'); }
});
let dl = null, deskApp = null;
async function save(filename, data) {
  if (dl) { try { await dl.save({filename, data}); msg('Saved ' + filename); } catch (e) { msg('Download was cancelled.'); } return; }
  const file = new File([data], filename, {type: data.type});
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({files: [file]})) {
    try { await navigator.share({files: [file], title: filename}); msg('Shared ' + filename); return; }
    catch (e) { if (e.name === 'AbortError') { msg('Share cancelled.'); return; } }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000); msg('Downloaded ' + filename);
}
// ---------- PDF (A4, one or more pages per sheet page) ----------
const loadScript = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
let pdfLibs = null;
function getPdfLibs() {
  if (!pdfLibs) pdfLibs = Promise.all([
    window.html2canvas ? 1 : loadScript('vendor/html2canvas.min.js'),
    window.jspdf ? 1 : loadScript('vendor/jspdf.umd.min.js')
  ]).catch(e => { pdfLibs = null; throw e; });
  return pdfLibs;
}
async function buildPdf() {
  await getPdfLibs();
  const holder = document.createElement('div');
  holder.style.cssText = 'position:fixed;left:-12000px;top:0;width:860px;background:#fff';
  const copy = $('paper').cloneNode(true);
  copy.classList.add('pdf'); copy.style.zoom = ''; copy.style.maxWidth = '820px'; copy.style.boxShadow = 'none';
  holder.appendChild(copy); document.body.appendChild(holder);
  try {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    const W = 210, H = 297, M = 8, cw = W - 2 * M, ch = H - 2 * M;
    let first = true;
    const put = (canvas, sy, sh, scale) => {   // scale: canvas px -> mm
      const part = document.createElement('canvas'); part.width = canvas.width; part.height = sh;
      part.getContext('2d').drawImage(canvas, 0, sy, canvas.width, sh, 0, 0, canvas.width, sh);
      if (!first) pdf.addPage(); first = false;
      const w = canvas.width * scale;
      pdf.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', M + (cw - w) / 2, M, w, sh * scale);
    };
    for (const pg of copy.querySelectorAll('.pg')) {
      pg.style.margin = '0';
      const cv = await html2canvas(pg, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false });
      const k = cv.width / pg.offsetWidth;            // canvas px per CSS px
      const fitW = cw / cv.width;                     // mm per canvas px at full width
      const pageHpx = ch / fitW;                      // canvas px that fill one A4 page at full width
      if (cv.height <= pageHpx * 1.18) { put(cv, 0, cv.height, Math.min(fitW, ch / cv.height)); continue; }
      // taller: break only between the sheet's own blocks, never through a table or box
      const cuts = [...pg.children].map(el => Math.round((el.offsetTop + el.offsetHeight) * k)).filter(y => y > 0).sort((x, y) => x - y);
      let y = 0;
      while (y < cv.height - 1) {
        const limit = y + pageHpx;
        let end = cv.height <= limit ? cv.height : Math.max(...cuts.filter(c => c > y + 40 && c <= limit), 0);
        if (!end || end <= y) end = Math.min(cv.height, Math.floor(limit));   // a single block taller than a page
        put(cv, y, end - y, fitW);
        y = end;
      }
    }
    return pdf;
  } finally { holder.remove(); }
}
$('bPdf').addEventListener('click', async () => {
  if (!last) return;
  const btn = $('bPdf'); btn.disabled = true; const t0 = btn.textContent; btn.textContent = 'Making PDF…'; msg('Making PDF…');
  try {
    const pdf = await buildPdf();
    const blob = pdf.output('blob');
    await save(fname('.pdf'), blob);
  } catch (e) { msg('Could not make the PDF — check your internet connection and try again.'); }
  btn.disabled = false; btn.textContent = t0;
});
$('bPrint').addEventListener('click', () => {
  if (!last) return;
  if (deskApp && deskApp.window && deskApp.window.print) { deskApp.window.print().then(ok => msg(ok ? 'Sent to printer.' : 'Print cancelled.'), e => msg('Could not open print — click in the window and try again, or use Download PDF.')); return; }
  msg('Opening print… If no print window appears (some phones and apps block it), use Download PDF and print that file.');
  try { window.print(); } catch (e) {}
});

let xlsxP = null;
function getXLSX() { if (!xlsxP) xlsxP = new Promise((ok, no) => { if (window.XLSX) return ok(XLSX); const s = document.createElement('script'); s.src = 'vendor/xlsx.full.min.js'; s.onload = () => ok(window.XLSX); s.onerror = no; document.head.appendChild(s); }); return xlsxP; }
$('bXlsx').addEventListener('click', async () => {
  if (!last) return;
  msg('Building Excel file…');
  let X; try { X = await getXLSX(); } catch (e) { xlsxP = null; msg('Could not load the Excel library — try again.'); return; }
  const tmp = document.createElement('div'); tmp.innerHTML = $('paper').innerHTML;
  const aoa = [];
  tmp.querySelectorAll('.ttl,.prj p,.sec>b,.hd,.st tr,.box>u,.box>p,.eq,.calc,.mini tr,.box>b,.pn').forEach(el => {
    if (el.tagName === 'TR') aoa.push([...el.cells].map(c => { const t = c.textContent.trim(); return t !== '' && !isNaN(t) ? +t : t; }));
    else if (el.matches('.sec>b')) aoa.push([el.textContent.trim()]);
    else aoa.push(['', el.textContent.replace(/\s+/g, ' ').trim()]);
  });
  aoa.push([], ['', 'Mix Proportion in SSD Condition'], ['', 'Material', 'By Wt. (kg/m3)']);
  ssdRows().forEach(x => aoa.push(['', x[0], +(+x[1]).toFixed(x[2] === 'adm' ? 1 : 0)]));
  const ws = X.utils.aoa_to_sheet(aoa); ws['!cols'] = [{wch: 5}, {wch: 80}, {wch: 22}];
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'M' + last.p.grade);
  const out = X.write(wb, {bookType: 'xlsx', type: 'array'});
  save(fname('.xlsx'), new Blob([out], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
});

// ---------- boot ----------
let localAdm = null; try { localAdm = JSON.parse(localStorage.getItem('rdcAdmin') || 'null'); } catch (e) {}
applySettings(localAdm, localAdm ? 'Set by admin in this browser.' : 'Default RDC material data.');
fillSaved();
try { const c = JSON.parse(localStorage.getItem('rdcStipInputs') || 'null'); if (c && c.mode === 'b') putInputs(c); else setType(true); } catch (e) { setType(true); }
(async () => {
  const use = n => window.claude?.use?.(n).catch?.(() => null) ?? Promise.resolve(null);
  use('downloads').then(d => { dl = d; });
  use('desktop').then(async d => {
    if (!d) return;
    if (d.window) {            // running inside the installed app
      deskApp = d;
      try {
        const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
        g.fillStyle = '#00b519'; g.fillRect(0, 0, 256, 256);
        g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = 'bold 100px Arial, sans-serif'; g.fillText('RDC', 128, 108);
        g.font = 'bold 30px Arial, sans-serif'; g.fillText('MIX DESIGN', 128, 186);
        d.app.dock.setIcon(c.toDataURL('image/png')).catch(() => {});
      } catch (e) {}
      return;
    }
    const b = $('bApp');
    const offer = async st => {
      if (st === 'opened' || st === 'cancelled') return;
      const open = st === 'installed' && d.install.open;
      if (open || st === 'available') { b.textContent = open ? 'Open app' : 'Install as app'; b.hidden = false; }
      else b.hidden = true;
    };
    b.addEventListener('click', () => {
      const open = b.textContent === 'Open app';
      d.install[open ? 'open' : 'request']().then(st => { if (st === 'installed' && !open) msg('Installing — the app will appear with your other apps.'); offer(st); }, () => {});
    });
    try { offer(await d.install.state()); } catch (e) {}
  });
  const user = await use('user');
  try { canAdmin = !!(user && await user.canEdit()); } catch (e) { canAdmin = false; }
  db = await use('db');
  if (db) {
    settingsRef = db.doc('settings/main');
    let done = false; const t = setTimeout(() => { if (!done) $('admSrc').textContent = 'Could not load shared material data — using ' + (localAdm ? 'this browser’s copy.' : 'defaults.'); }, 10000);
    settingsRef.onSnapshot(snap => { done = true; clearTimeout(t); if (snap.exists) applySettings(snap.data(), 'Set by admin — shared with everyone.'); }, () => { done = true; clearTimeout(t); });
  }
  $('bAdmin').hidden = !(canAdmin || (!db && !user));
})();
}
