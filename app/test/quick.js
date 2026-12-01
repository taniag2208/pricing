// Prueba del análisis rápido público: link → análisis → vista de invitado, topes y permisos.
const { spawn } = require('child_process');
const path = require('path'); const fs = require('fs'); const os = require('os');
const { chromium } = require('playwright');
const mocks = require('./mocks');
const OUT = process.env.SHOTS || path.join(os.tmpdir(), 'tita-quick'); fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const EP = (await import('embedded-postgres')).default;
  const out = []; const log = [];
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'pgq-')); fs.chmodSync(parent, 0o777);
  const pg = new EP({ databaseDir: path.join(parent, 'd'), user: 't', password: 't', port: 54333, persistent: false, onLog: () => {}, onError: () => {} });
  await pg.initialise(); await pg.start(); await pg.createDatabase('t');
  const stores = [await mocks.store(4101, 'Propia', 40, -0.08, 0.2), await mocks.store(4102, 'Alfa', 45, 0.05, 0.4), await mocks.store(4103, 'Beta', 40, -0.05, -0.3), await mocks.store(4104, 'Gama', 38, 0.1, 0.8), await mocks.store(4107, 'Extranjera', 40, -6.5, 0)];
  const api = await mocks.anthropic(4199, log);
  const bare = require('http').createServer((req, res) => { res.setHeader('Content-Type', 'text/html'); res.end('<html><body><h1>Tienda</h1><a href="/nosotros">Nosotros</a></body></html>'); }); await new Promise((r) => bare.listen(4106, r));
  const slow = require('http').createServer(() => { /* nunca responde */ }); await new Promise((r) => slow.listen(4109, r));
  const selp = require('http').createServer((req, res) => { res.setHeader('Content-Type', 'text/html'); res.end('<html lang="es"><body><p>Selecciona tu país</p><a href="http://127.0.0.1:4101/">Colombia</a> <a href="http://127.0.0.1:4102/">México</a></body></html>'); }); await new Promise((r) => selp.listen(4108, r));
  const srv = spawn(process.execPath, ['server/index.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: '4310', DATABASE_URL: 'postgres://t:t@localhost:54333/t', ANTHROPIC_API_KEY: 'test', ANTHROPIC_BASE_URL: 'http://127.0.0.1:4199', SESSION_SECRET: 'z'.repeat(40), REFRESH_CRON: 'off', ALLOW_PRIVATE_NETWORK: '1', LOG_SILENT: '1', CRAWLER_DELAY_MS: '10', QUICK_PER_IP_DAY: '5', QUICK_COMP_TIMEOUT_MS: '4000' } });
  srv.stderr.on('data', (d) => process.stdout.write('[srv!] ' + d));
  await sleep(2500);
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => out.push('PAGEERR ' + e.message));
  const step = async (n, fn) => { try { await fn(); } catch (e) { out.push('STEP ' + n + ': ' + e.message.split('\n')[0]); await page.screenshot({ path: path.join(OUT, 'fail-' + n.replace(/\W+/g, '_') + '.png') }).catch(() => {}); } };
  await page.goto('http://localhost:4310/');
  await step('landing', () => page.waitForSelector('text=Descubre oportunidades de rentabilidad'));
  await page.screenshot({ path: path.join(OUT, 'q1-landing.png') });
  await step('submit', async () => { await page.fill('#q-url', 'http://127.0.0.1:4101'); await page.click('button:has-text("Analizar")'); await page.waitForSelector('text=Analizando'); });
  await sleep(1500); await page.screenshot({ path: path.join(OUT, 'q2-progress.png') });
  await step('confirm', async () => { await page.waitForSelector('text=Confirma tu mercado', { timeout: 60000 }); await page.screenshot({ path: path.join(OUT, 'q2b-confirm.png') }); out.push('confirmación: ' + (await page.locator('.cand li').count()) + ' candidatos · sin verificar: ' + (await page.locator('.cand li:has-text("No respondió")').count()) + ' · marcados: ' + (await page.locator('.cand input:checked').count())); await page.click('button:has-text("Analizar con")'); });
  await step('done', () => page.waitForSelector('text=¿Qué está pasando con tus precios?', { timeout: 90000 }));
  // Guía: se abre sola la primera vez, recorre los pasos y no vuelve a abrirse
  await step('tour overview', async () => {
    await page.waitForSelector('.tour-card', { timeout: 8000 });
    await page.screenshot({ path: path.join(OUT, 'q3a-tour.png') });
    const titles = [];
    for (let i = 0; i < 12; i++) { titles.push(await page.locator('#tour-t').innerText()); const last = await page.locator('.tour-card button:has-text("Entendido")').count(); await page.click('.tour-card .btn.primary'); if (last) break; }
    out.push('guía overview: ' + titles.length + ' pasos · ' + titles.join(' | '));
    if (await page.locator('.tour-card').count()) throw new Error('la guía no se cerró');
    const helps = await page.locator('.help-btn, button[aria-label^="Qué significa"]').count();
    out.push('ayudas «?» en overview: ' + helps);
  });
  await page.screenshot({ path: path.join(OUT, 'q3-overview.png') });
  out.push('aviso referencias: ' + (await page.locator('text=no entraron al análisis de precios').count()) + ' · pendientes: ' + (await page.locator('text=quedaron como referencia pendiente').count()) + ' · motivo escala: ' + (await page.locator('text=precios en otra escala o moneda').count()));
  out.push('guest nav: ' + (await page.locator('.side nav').innerText().catch(() => '')).replace(/\n+/g, ' | '));
  // Prueba de aceptación 2 y 3: misma cifra en Copiloto, Overview y Pricing Advisor; mediana reproducible con las filas visibles
  await step('consistency', async () => {
    const r = await page.evaluate(() => {
      const A = TP.app, E = A.lastE;
      const rank = A.copilotTools(E, { go: () => {} }).find((t) => t.name === 'ranking_brecha').execute({ direccion: 'debajo', limite: 25 });
      const d = E.allDiag.find((x) => x.p.name === rank[0].producto);
      const withPres = E.D.products.filter((x) => x.pres).length, forms = [...new Set(E.D.products.map((x) => x.pres && x.pres.forma))];
      return { withPres, total: E.D.products.length, forms, n: rank.length, top: rank[0], diagGap: Math.round(d.gapComp * 1000) / 1000, nComps: d.nComps, cat: d.cat.id, id: d.p.id, below: E.allDiag.filter((x) => x.gapComp < 0).length };
    });
    out.push('fichas de presentación: ' + r.withPres + '/' + r.total + ' · formas unificadas: ' + r.forms.join(', '));
    out.push('copiloto ranking debajo: ' + r.n + ' (pantalla: ' + r.below + ') · ' + r.top.producto + ' ' + r.top.brecha_vs_mediana + ' vs ficha ' + r.diagGap + ' · ' + r.top.comparables + ' comparables');
    if (r.top.brecha_vs_mediana !== r.diagGap || r.top.comparables !== r.nComps) throw new Error('Copiloto y ficha no coinciden');
    await page.evaluate(({ cat, id }) => { location.hash = '#advisor'; }, r);
    await page.click('.side >> text=Pricing Advisor');
    if (await page.locator('.tour-card').count()) await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    if (await page.locator('.tour-card').count()) await page.keyboard.press('Escape');
    await page.click('.advgrid tbody tr:has-text("' + r.top.producto + '")');
    await page.waitForSelector('.decision');
    const rows = await page.locator('.cp-num li').evaluateAll((ls) => ls.map((l) => { const b = l.querySelectorAll('b')[1]; return Number(b.textContent.replace(/[^0-9]/g, '')); }));
    const sorted = [...rows].sort((a, b) => a - b); const med = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
    const medTxt = await page.locator('p:has-text("Mediana =")').innerText();
    const shown = Number((medTxt.match(/:\s*\$([\d.]+)/) || [])[1].replace(/\./g, ''));
    const head = await page.locator('h3:has-text("Comparables usados")').innerText();
    out.push('ficha: ' + head + ' · filas ' + rows.length + ' · mediana a mano ' + med + ' · mostrada ' + shown + ' · ' + medTxt.split('Brecha')[1].split('.')[0]);
    if (Math.abs(med - shown) > 1 || !head.includes('(' + rows.length + ')')) throw new Error('la mediana o el conteo no se reproducen con las filas visibles');
  });
  await step('market', async () => { await page.click('.side >> text=Market Intelligence'); await page.waitForSelector('.tour-card', { timeout: 8000 }); out.push('guía market abierta: ' + (await page.locator('#tour-t').innerText())); await page.keyboard.press('Escape'); await page.waitForTimeout(300); if (await page.locator('.tour-card').count()) throw new Error('Esc no cerró la guía'); });
  await page.screenshot({ path: path.join(OUT, 'q4-market.png') });
  const checks = await page.evaluate(async () => {
    const me = await (await fetch('/api/me')).json();
    const org = me.org.id;
    const w = await fetch('/api/orgs/' + org + '/docs/cats/x', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: '{"a":1}' });
    const a = await fetch('/api/orgs/' + org + '/docs/approvals/x', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: '{"a":1}' });
    const j = await fetch('/api/orgs/' + org + '/ai/json', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"prompt":"x","kind":"image"}' });
    const adm = await fetch('/api/admin/orgs'); const other = await fetch('/api/orgs/otra/docs');
    return { guest: me.user.guest, codes: [w.status, a.status, j.status, adm.status, other.status] };
  });
  out.push('guest checks: ' + JSON.stringify(checks));
  const tok = await page.evaluate(() => Object.entries(localStorage).find(([k]) => k.startsWith('tita-quick-'))?.[1]);
  const p2 = await (await b.newContext()).newPage();
  await step('shared link', async () => { await p2.goto('http://localhost:4310/?analisis=' + tok); await p2.waitForSelector('text=¿Qué está pasando con tus precios?', { timeout: 20000 }); });
  // Sin competidores legibles: segunda búsqueda y luego se piden al usuario
  mocks.anthropic.noComps = true;
  const p3 = await (await b.newContext()).newPage(); p3.setDefaultTimeout(20000);
  await step('no comps', async () => {
    await p3.goto('http://localhost:4310/'); await p3.fill('#q-url', 'http://127.0.0.1:4104'); await p3.click('button:has-text("Analizar")');
    await p3.waitForSelector('text=Confirma tu mercado', { timeout: 60000 });
    const reg = await p3.locator('li:has-text("catálogo verificado") input[type=checkbox]').count();
    out.push('sugeridas por el registro: ' + reg);
    for (let i = 0; i < reg; i++) await p3.locator('li:has-text("catálogo verificado") input[type=checkbox]').nth(i).uncheck();
    out.push('candidatos sin verificar desmarcados: ' + (await p3.locator('li:has-text("No respondió") input:not(:checked)').count()));
    // el usuario insiste en los dominios que no respondieron: fallan y quedan como referencia pendiente con su motivo
    const dead = p3.locator('li:has-text("No respondió") input[type=checkbox]');
    for (let i = 0; i < (await dead.count()); i++) await dead.nth(i).check();
    await p3.click('button:has-text("Analizar con")');
    await p3.waitForSelector('text=¿Quiénes son tus competidores?', { timeout: 60000 });
    await p3.screenshot({ path: path.join(OUT, 'q5-askcomps.png') });
    out.push('motivos visibles: ' + (await p3.locator('text=no pudimos leer').count()));
    await p3.fill('#qc-u', 'http://127.0.0.1:4102\nhttp://127.0.0.1:4103'); await p3.click('button:has-text("Continuar con estos competidores")');
    await p3.waitForSelector('text=¿Qué está pasando con tus precios?', { timeout: 90000 });
  });
  // Tienda sin catálogo legible: se pide el archivo y el análisis sigue
  mocks.anthropic.noComps = false;
  const p4 = await (await b.newContext()).newPage(); p4.setDefaultTimeout(20000);
  await step('own file', async () => {
    await p4.goto('http://localhost:4310/'); await p4.fill('#q-url', 'http://127.0.0.1:4106'); await p4.click('button:has-text("Analizar")');
    await p4.waitForSelector('text=Necesitamos tu ayuda con el catálogo', { timeout: 60000 });
    await p4.screenshot({ path: path.join(OUT, 'q6-askown.png') });
    const csv = 'nombre,precio,categoria\n' + Array.from({ length: 20 }, (_, i) => 'Tote Archivo ' + i + ',' + (150000 + i * 9000) + ',Bolsos').join('\n');
    await p4.setInputFiles('input[type=file]', { name: 'catalogo.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
    await p4.waitForSelector('text=Confirma tu mercado', { timeout: 60000 });
    await p4.click('button:has-text("Analizar con")');
    await p4.waitForSelector('text=¿Qué está pasando con tus precios?', { timeout: 90000 });
  });
  // Página para elegir país: el usuario elige el sitio y el análisis sigue sin consumir otro análisis
  const p5 = await (await b.newContext()).newPage(); p5.setDefaultTimeout(20000);
  await step('country selector', async () => {
    await p5.goto('http://localhost:4310/'); await p5.fill('#q-url', 'http://127.0.0.1:4108'); await p5.click('button:has-text("Analizar")');
    await p5.waitForSelector('text=Elige el país de la tienda', { timeout: 60000 });
    await p5.screenshot({ path: path.join(OUT, 'q7-country.png') });
    await p5.click('button.chip:has-text("Colombia")');
    await p5.waitForSelector('text=Confirma tu mercado', { timeout: 60000 });
    await p5.click('button:has-text("Analizar con")');
    await p5.waitForSelector('text=¿Qué está pasando con tus precios?', { timeout: 90000 });
  });
  out.push('no-comps searches: ' + log.filter((l) => l.search === 'nocomps').length);
  const lim = await page.evaluate(async () => { const r = []; for (let i = 0; i < 2; i++) { const x = await fetch('/api/quick', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: 'http://127.0.0.1:4102' }) }); r.push(x.status); } return r; });
  out.push('rate limit (5/día, 4 usados): ' + lim.join(','));
  out.push('claude calls: ' + log.length + ' · web_search: ' + log.filter((l) => l.tools && l.tools > 0).length);
  console.log(out.join('\n'));
  await b.close(); srv.kill(); stores.forEach((s) => s.close()); api.close(); bare.close(); slow.close(); selp.close(); await pg.stop(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
