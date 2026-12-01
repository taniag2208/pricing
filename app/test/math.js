// Validación del motor analítico con datos simulados de parámetros conocidos.
global.window = global; require('../web/js/engine.js'); const TP = global.TP;
const r = TP.rng(42);
// 1) Hedónico: ln P = 11 + 0.10*a0 + 0.05*a1 + 0*a2 + ruido(0.08)
const cat = { id: 'c', attrs: [0, 1, 2].map((i) => ({ id: 'a' + i, name: 'A' + i, levels: ['1', '2', '3', '4', '5'] })) };
const pool = Array.from({ length: 120 }, (_, i) => { const lv = [1 + Math.floor(r() * 5), 1 + Math.floor(r() * 5), 1 + Math.floor(r() * 5)]; return { id: 'p' + i, lv, lvRaw: lv, list: Math.exp(11 + 0.1 * lv[0] + 0.05 * lv[1] + 0.08 * TP.gauss(r)) }; });
pool[5].list *= 4; // atípico
const m = TP.fitModel(cat, pool, ['a0', 'a1', 'a2']);
console.log('HEDÓNICO ok', m.ok, 'n', m.n, 'excluidos', m.excluded.length, 'R2cv', m.r2cv.toFixed(2), 'cobertura P10-P90 fuera de muestra', (m.coverage * 100).toFixed(0) + '%');
m.coef.forEach((c) => console.log('  ', c.attr.id, 'beta', c.b.toFixed(3), 'IC90', [Math.log(1 + c.lo).toFixed(3), Math.log(1 + c.hi).toFixed(3)].join('..'), 'sig', c.sig));
// 2) Conjoint: utilidades verdaderas por nivel (1,3,5): attr0 0/1/2, attr1 0/0.5/1, attr2 0/0/0, attr3 0/2/3; precio 0/-1/-2.5
const ccat = { attrs: [0, 1, 2, 3].map((i) => ({ id: 'a' + i, name: 'A' + i, levels: ['1', '2', '3', '4', '5'] })) };
const d = TP.conjointDesign(ccat, [100, 120, 140], 3);
const U = [[0, 1, 2], [0, 0.5, 1], [0, 0, 0], [0, 2, 3]], PU = [0, -1, -2.5];
const ratings = Array.from({ length: 60 }, () => d.profiles.map((p) => Math.max(0, Math.min(10, 5 + p.lv.reduce((s, l, j) => s + U[j][[1, 3, 5].indexOf(l)], 0) + PU[p.price] - 1.5 + 0.8 * TP.gauss(r)))));
const c = TP.conjointEstimate(d, ratings);
c.rows.forEach((x, j) => console.log('CONJOINT', x.attr.id, 'estimado', x.pw.map((v) => v.toFixed(2)).join(' '), '· verdadero (centrado)', U[j].map((v) => (v - TP.mean(U[j])).toFixed(2)).join(' ')));
console.log('CONJOINT precio estimado', c.pricePw.map((v) => v.toFixed(2)).join(' '), '· verdadero', PU.map((v) => (v - TP.mean(PU)).toFixed(2)).join(' '));
// 3) Van Westendorp con respuestas centradas en 100
const vw = TP.vwFromResponses(Array.from({ length: 200 }, () => { const b = 100 * Math.exp(0.15 * TP.gauss(r)); return [b * 0.6, b * 0.85, b * 1.2, b * 1.5]; }));
console.log('VW PMC', vw.pmc.toFixed(1), 'OPP', vw.opp.toFixed(1), 'IPP', vw.ipp.toFixed(1), 'PME', vw.pme.toFixed(1), '(orden esperado PMC<OPP<IPP<PME)');
// 4) DiD: tratado baja 10% de precio y vende +20% (elasticidad ≈ -1.73); control estable
const wk = {}; const days = Array.from({ length: 12 }, (_, i) => '2026-0' + (1 + Math.floor(i / 4)) + '-0' + (1 + (i % 4) * 2));
wk.t = Object.fromEntries(days.map((dd, i) => [dd, (i < 6 ? 100 : 120) * (1 + 0.05 * TP.gauss(r))]));
wk.c = Object.fromEntries(days.map((dd) => [dd, 80 * (1 + 0.05 * TP.gauss(r))]));
const did = TP.did(wk, { pid: 't', at: days[6], from: 100, to: 90 }, ['c']);
console.log('DiD elasticidad', did.e.toFixed(2), 'IC90', did.lo.toFixed(2) + '..' + did.hi.toFixed(2), '(verdadero ≈ ' + (Math.log(1.2) / Math.log(0.9)).toFixed(2) + ')');

const near = (a, b, tol) => Math.abs(a - b) <= tol;
// 5) Homologación: el tamaño declarado en el nombre impide comparar productos de distinta talla
const hc = { attrs: [0, 1, 2].map((i) => ({ id: 'a' + i, name: 'A' + i })) };
const mkp = (name, lv) => ({ name, typ: 'Colchón', mat: 'Espuma', lv, lvRaw: lv });
const sKing = TP.similarity(hc, mkp('Colchón Nube King 200x200', [3, 3, 3]), mkp('Colchón Brisa Sencillo 100x190', [3, 3, 3]));
const sSame = TP.similarity(hc, mkp('Colchón Nube Queen 160x190', [3, 3, 3]), mkp('Colchón Brisa Queen 160 x 190 cm', [3, 4, 3]));
const vol = TP.sizeOf('Shampoo nutritivo 400 ml'), vol2 = TP.sizeOf('Shampoo nutritivo 1 L');
console.log('HOMOLOGACIÓN king vs sencillo', sKing.score.toFixed(2), sKing.why.join(' | '), '· queen vs queen', sSame.score.toFixed(2), '· volumen', vol.v, vol2.v);
// 6) Casos del backlog de pruebas (24/11): homologación por EAN, formato, medida, género, unidad y rango de precio;
//    una sola lista de comparables; redondeo que respeta el piso de margen.
function backlog() {
  const cat5 = { attrs: [0, 1, 2, 3, 4].map((i) => ({ id: 'a' + i, name: 'A' + i })) };
  const P = (name, list, extra) => ({ id: name, name, typ: 'T', mat: 'M', lv: [3, 3, 3, 3, 3], lvRaw: [3, 3, 3, 3, 3], list, hasDesc: true, matPublic: true, ...(extra || {}) });
  const r = [];
  const t = (name, ok, info) => { console.log((ok ? 'ok   ' : 'MAL  ') + name + (info ? ' · ' + info : '')); r.push(!!ok); };
  const s1 = TP.similarity(cat5, P('Barra de proteína Quest 60 g', 1), P('Ensure solución oral 237 ml', 1));
  t('barra de proteína ≠ solución oral', s1.excluded, s1.excluded);
  const s2 = TP.similarity(cat5, P('Malteada Quest tetrapak 325 ml', 1), P('Proteína Quest en polvo 900 g', 1));
  t('tetrapak 325 ml ≠ polvo 900 g', s2.excluded, s2.excluded);
  const s3 = TP.similarity(cat5, P('Colchón Comodísimos Queen', 1), P('Colchón Spring 1,00 m', 1));
  t('colchón Queen ≠ colchón 1,00 m', s3.excluded, s3.excluded);
  const s4 = TP.similarity(cat5, P('Tenis running hombre Pro', 1), P('Tenis running mujer Pro', 1));
  t('tenis hombre ≠ tenis mujer', s4.excluded, s4.excluded);
  const s5 = TP.similarity(cat5, P('Whey 900 g', 1), P('Whey 450 g', 1));
  t('misma proteína 900 g vs 450 g: comparable por precio por 100 g', !s5.excluded && s5.factor === 2 && s5.label !== 'Muy similar', 'factor ' + s5.factor);
  const s6 = TP.similarity(cat5, P('Producto X', 1, { ean: '7701234567890', typ: 'A' }), P('Otro nombre', 1, { ean: '7701234567890', typ: 'B' }));
  t('mismo EAN = mismo producto', s6.score === 1 && s6.ean);
  const few = P('Bolso Uno', 1, { lv: [3, 3, 3, 3, 3], lvRaw: [3, 3, 3, 3, 3] }), few2 = P('Bolso Dos', 1, { lv: [3, 3, 4, 4, 4], lvRaw: [3, 3, 4, 4, 4] });
  const s7 = TP.similarity(cat5, few, few2);
  t('2 de 5 atributos coinciden: no es «Muy similar»', s7.label !== 'Muy similar', s7.label + ' ' + s7.score.toFixed(2));
  // New Balance de $1,2 M frente a tenis de $168.000: fuera del rango de precio
  const own = P('Tenis urbano blanco', 168000);
  const pool = [150000, 160000, 175000, 182000, 190000, 1200000].map((v, i) => P('Tenis urbano blanco ' + ['A', 'B', 'C', 'D', 'E', 'NB'][i], v, { id: 'c' + i }));
  const comps = TP.comparablesFor(cat5, own, pool, {}, { limit: 5 });
  t('comparable con precio atípico descartado', !comps.some((c) => c.q.list === 1200000) && comps.dropped.some((x) => x.q.list === 1200000 && /fuera de rango|otra gama/.test(x.why)));
  // exclusión del usuario: recalcula
  const comps2 = TP.comparablesFor(cat5, own, pool, { [own.id + '>c0']: 'reject' }, { limit: 5 });
  t('comparable excluido por el usuario no se usa', !comps2.some((c) => c.q.id === 'c0') && comps2.dropped.some((x) => x.user));
  // una sola lista: conteo y mediana se reproducen con las filas visibles
  const mk = TP.MARKETS.CO, pol = { maxChange: 0.12, rounding: 'psico', minMargin: 0.55, useCost: true };
  const d = TP.diagnose(cat5, { ok: false }, own, comps, pol, mk);
  const rows = d.comps.map((c) => c.price).sort((a, b) => a - b);
  const handMed = rows.length % 2 ? rows[(rows.length - 1) / 2] : (rows[rows.length / 2 - 1] + rows[rows.length / 2]) / 2;
  t('mediana reproducible a mano con las filas visibles', d.nComps === d.comps.length && d.compMedian === handMed && Math.abs(d.gapComp - (own.list / handMed - 1)) < 1e-12, d.nComps + ' filas · mediana ' + handMed);
  // redondeo psicológico nunca bajo el piso de margen (55 %)
  let bad = 0, n = 0;
  for (let cost = 20000; cost < 400000; cost += 777) {
    const q = P('Prod ' + cost, cost * 1.9, { cost });
    const dd = TP.diagnose(cat5, { ok: false }, q, Object.assign([1, 2, 3, 4, 5, 6].map((k) => ({ q: P('c' + k, cost * 3), s: { score: 0.9 }, price: cost * (2.4 + k / 10) })), { dropped: [] }), pol, mk);
    if (dd.action !== 'keep') { n++; if ((dd.scenario - cost) / dd.scenario < 0.55 - 1e-9) bad++; }
    const f = TP.roundUp(cost / 0.45, mk, 'psico');
    if ((f - cost) / f < 0.55 - 1e-9) bad++;
  }
  t('ningún precio sugerido bajo el piso de margen tras redondear', bad === 0, n + ' escenarios, ' + bad + ' bajo el piso');
  // Empaques de varias unidades (Panamericana, 1/12): «x 6 unidades» frente a un bolígrafo suelto se compara por precio por unidad
  const pack = TP.similarity(cat5, P('Bolígrafo Faber Castell Trilux x 6 unidades', 11400), P('Bolígrafo Faber Castell Trilux azul', 1100));
  t('x 6 unidades frente a 1 unidad: precio del comparable × 6', pack.factor === 6 && !pack.excluded, 'precio usado ' + 1100 * pack.factor);
  const pack2 = TP.similarity(cat5, P('Colores Norma Jumbo x 12 unidades', 33500), P('Colores Prismacolor 24 colores', 60000));
  t('12 frente a 24 colores: factor 0,5', pack2.factor === 0.5);
  t('repuesto ≠ bolígrafo completo', TP.similarity(cat5, P('Repuesto Cross para bolígrafo negro medio', 89900), P('Bolígrafo Cross Classic', 90000)).excluded);
  const packs = TP.comparablesFor(cat5, P('Marcadores Azor x 8 unidades', 26800), [2900, 3100, 3300, 3500, 3700, 3900].map((v, i) => P('Marcador Azor ' + 'abcdef'[i], v, { id: 'm' + i })), {}, { limit: 10 });
  const dP = TP.diagnose(cat5, { ok: false }, P('Marcadores Azor x 8 unidades', 26800), packs, pol, mk);
  t('marcadores x 8 frente a marcadores sueltos: brecha por unidad', packs.length === 6 && Math.abs(dP.compMedian - 3400 * 8) < 1 && Math.abs(dP.gapComp) < 0.02, 'mediana ' + Math.round(dP.compMedian) + ' · brecha ' + TP.pct(dP.gapComp, 1));
  // Gama de precio (Panamericana, 1/12): bolígrafo Lamy de $139.000 frente a bolígrafos de metal de ~$1.000
  const lamy = P('Bolígrafo Lamy Logo en acero mate, tinta negra', 139000);
  const cheapPens = [900, 950, 1000, 1050, 1084, 1100, 1200, 1300, 1700, 1800].map((v, i) => P('Bolígrafo metal ' + i, v, { id: 'b' + i }));
  const dL = TP.diagnose(cat5, { ok: false }, lamy, TP.comparablesFor(cat5, lamy, cheapPens, {}, { limit: 10 }), pol, mk);
  t('Lamy sin comparables de su gama: sin banda ni sugerencia, con motivo', dL.nComps === 0 && dL.pos === 'na' && dL.action === 'keep' && /gama de precio/.test(dL.bandWhy), dL.bandWhy);
  const premPens = [95000, 110000, 120000, 150000, 160000, 180000].map((v, i) => P('Bolígrafo Parker metal ' + i, v, { id: 'p' + i }));
  const dL2 = TP.diagnose(cat5, { ok: false }, lamy, TP.comparablesFor(cat5, lamy, [...cheapPens, ...premPens], {}, { limit: 10 }), pol, mk);
  t('Lamy con bolígrafos de su gama: solo esos entran', dL2.nComps === 6 && dL2.comps.every((c) => c.price >= 95000), 'mediana ' + Math.round(dL2.compMedian) + ' · ' + TP.pct(dL2.gapComp));
  // Ficha de presentación de la IA: reglas generales para cualquier rubro (no listas de palabras por tienda)
  const F = (forma, extra) => ({ forma, parte: false, cont: null, pack: 1, medida: null, genero: null, ...(extra || {}) });
  const W = (name, list, pres, extra) => P(name, list, { pres, ...(extra || {}) });
  t('ficha: lápiz táctil ≠ bolígrafo', TP.similarity(cat5, W('Lápiz táctil plateado', 20000, F('lapiz tactil')), W('Bolígrafo plateado', 20000, F('boligrafo'))).excluded);
  t('ficha: bolígrafo = bolígrafo de gel', !TP.similarity(cat5, W('Bolígrafo Kilométrico', 1000, F('boligrafo')), W('Bolígrafo gel Pilot', 1200, F('boligrafo de gel'))).excluded);
  t('ficha: repuesto (parte) ≠ producto', TP.similarity(cat5, W('Mina 0.5', 3000, F('mina', { parte: true })), W('Portaminas 0.5', 3500, F('portamina'))).excluded);
  t('ficha: funda (accesorio) ≠ celular', TP.similarity(cat5, W('Funda Galaxy A15', 30000, F('celular', { parte: true })), W('Galaxy A15', 700000, F('celular'))).excluded);
  const sh = TP.similarity(cat5, W('Tenis running Pro', 250000, F('tenis', { genero: 'hombre' })), W('Tenis running Pro W', 250000, F('tenis', { genero: 'mujer' })));
  t('ficha: calzado hombre ≠ mujer', sh.excluded);
  t('ficha: camiseta talla M ≠ talla L', TP.similarity(cat5, W('Camiseta básica', 40000, F('camiseta', { medida: 'M' })), W('Camiseta básica', 40000, F('camiseta', { medida: 'L' }))).excluded);
  t('ficha: talla M = talla m', !TP.similarity(cat5, W('Camiseta básica', 40000, F('camiseta', { medida: 'M' })), W('Camiseta algodón', 42000, F('camiseta', { medida: 'talla m' }))).excluded);
  const pt = TP.similarity(cat5, W('Pintura blanca 1 galón', 90000, F('pintura', { cont: { v: 3.785, u: 'l' } })), W('Pintura blanca cuarto', 30000, F('pintura', { cont: { v: 946, u: 'ml' } })));
  t('ficha: pintura 1 galón frente a 1/4 galón → precio por 100 ml (factor 4)', !pt.excluded && Math.abs(pt.factor - 4) < 0.01, 'factor ' + pt.factor.toFixed(2));
  t('ficha: crema 50 ml ≠ crema 50 g (líquido frente a sólido)', TP.similarity(cat5, W('Crema facial', 50000, F('crema facial', { cont: { v: 50, u: 'ml' } })), W('Crema facial', 50000, F('crema facial', { cont: { v: 50, u: 'g' } }))).excluded);
  const pk = TP.similarity(cat5, W('Cuaderno x 5', 25000, F('cuaderno', { pack: 5, cont: { v: 100, u: 'hojas' } })), W('Cuaderno', 6000, F('cuaderno', { cont: { v: 100, u: 'hojas' } })));
  t('ficha: 5 cuadernos de 100 hojas frente a 1 → factor 5', !pk.excluded && pk.factor === 5);
  const pk2 = TP.similarity(cat5, W('Pañales etapa 3 x 50', 60000, F('panal', { pack: 50 })), W('Pañales etapa 3 x 30', 40000, F('panal', { pack: 30 })));
  t('ficha: pañales x 50 frente a x 30 → precio por unidad', !pk2.excluded && Math.abs(pk2.factor - 50 / 30) < 1e-9);
  t('ficha: colchón queen ≠ colchón 100x190', TP.similarity(cat5, W('Colchón Nube', 900000, F('colchon', { medida: 'queen' })), W('Colchón Brisa', 500000, F('colchon', { medida: '100x190' }))).excluded);
  t('sinónimos unificados por el mapa de formas: misma forma', TP.sameForma('zapatilla deportiva', 'zapatilla deportiva') && !TP.sameForma('tenis', 'sandalia'));
  // A) La banda de mercado sale de los comparables, con o sin modelo
  const six = Object.assign([100, 110, 120, 130, 140, 150].map((v, k) => ({ q: P('k' + k, v * 1000), s: { score: 0.9 }, price: v * 1000 })), { dropped: [] });
  const cheap = P('Mío barato', 90000);
  const dA = TP.diagnose(cat5, { ok: false }, cheap, six, pol, mk);
  t('sin modelo: banda P25–P75 de 6 comparables y sugerencia de subir', dA.compRange && dA.pos === 'below' && dA.action === 'up' && dA.evidence === 'solo comparables' && Math.round(dA.lo) === 112500 && Math.round(dA.hi) === 137500, 'banda ' + Math.round(dA.lo) + '–' + Math.round(dA.hi));
  const fakeModel = { ok: true, predict: () => ({ est: 80000, lo: 70000, hi: 85000 }) };
  const dB = TP.diagnose(cat5, fakeModel, cheap, six, pol, mk);
  t('con modelo que no coincide: misma banda, evidencia mixta', dB.lo === dA.lo && dB.pos === 'below' && dB.evidence === 'mixta' && dB.model.est === 80000);
  const dC = TP.diagnose(cat5, { ok: false }, cheap, Object.assign(six.slice(0, 4), { dropped: [] }), pol, mk);
  t('con 4 comparables: sin banda, con mediana de referencia y sin sugerencia', dC.pos === 'na' && dC.action === 'keep' && isFinite(dC.gapComp) && /necesita 5/.test(dC.bandWhy));
  return r;
}
const checks = [
  m.ok && near(m.coef[0].b, 0.1, 0.02) && near(m.coef[1].b, 0.05, 0.02) && !m.coef[2].sig && m.excluded.length >= 1,
  m.coverage > 0.65 && m.coverage < 0.92,
  c.rows.every((x, j) => x.pw.every((v, i) => near(v, U[j][i] - TP.mean(U[j]), 0.2))) && c.pricePw.every((v, i) => near(v, PU[i] - TP.mean(PU), 0.2)),
  vw.pmc < vw.opp && vw.opp < vw.ipp && vw.ipp < vw.pme,
  did.lo < Math.log(1.2) / Math.log(0.9) && did.hi > Math.log(1.2) / Math.log(0.9),
  !!sKing.excluded && !sSame.excluded && sSame.score >= 0.7 && vol.v === 400 && vol2.v === 1000,
  ...backlog(),
];
console.log(checks.every(Boolean) ? 'OK' : 'FALLÓ ' + JSON.stringify(checks));
process.exit(checks.every(Boolean) ? 0 : 1);
