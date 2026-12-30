// Smoke test: the game loads without errors and the simulation runs 60 in-game days in every preset.
// Run with `npm test`. CI runs it on every pull request; a failure blocks the merge.
const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|fonts\.g/.test(m.text())) errors.push(m.text()); });

  await page.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
  await page.waitForTimeout(3000);

  const result = await page.evaluate(() => {
    const out = {};
    for (const preset of Object.keys(PRESETS)) {
      const f = { name: 'CI ' + preset, founder: 'Bot', pitch: 'test', problem: 'test', customer: 'test', industry: 'saas', preset, profile: 'player' };
      newProject(f, { ...PRESETS[preset].cfg, mentor: false }, preset);
      let n = 0; while (S.day < 60 && !S.over && n++ < 200000) simStep(.25);
      out[preset] = { day: Math.floor(S.day), cash: Math.round(S.cash), finite: Number.isFinite(S.cash) };
    }
    return out;
  });

  // Test my idea: the same inputs must give the same futures, and a price change must not change what customers would pay.
  const compare = await page.evaluate(() => {
    const f = { industry: 'saas', aud: 'b2b', price: 39, q_scale: 'local', q_pain: 'costly', profile: 'founder', seed: 12345 }, luck = Math.random;
    const a = { idea: 'CI', model: 'saas:b2b', price: 39, q_scale: 'local', q_pain: 'costly', f }; quickRun(a);
    const same = quickVariant(a, {}), up = quickVariant(a, { price: 59 }), absurd = quickVariant(a, { price: 3900 });
    // A fresh run, not only a comparison: typing a far higher price must hurt, in every kind of business.
    const fresh = (m, x) => { const [industry, aud] = m.split(':'), price = geo(benchOf(m).wtp) * x, q = { idea: 'CI', model: m, price, f: { industry, aud, price, profile: 'founder', seed: 777 } }; quickRun(q); return q.s; };
    const freshPrice = ['saas:b2c', 'saas:b2b', 'food:b2c'].every(m => { const t = fresh(m, 1), x = fresh(m, 6); return x.p50 < t.p50 && x.black <= t.black; });
    return { freshPrice, zeroDelta: JSON.stringify(a.s) === JSON.stringify(same.s), sameCustomers: JSON.stringify(a.wtp) === JSON.stringify(up.wtp),
      absurdPriceFails: absurd.s.black < .2 && absurd.s.p50 < a.s.p50, luckRestored: Math.random === luck };
  });

  // The city and the story: every event option and place must work and leave valid numbers, and the pure simulation stays untouched.
  const city = await page.evaluate(() => {
    const start = p => { newProject({ name: 'CI', founder: 'Bot', industry: 'saas', profile: 'player' }, { ...PRESETS[p].cfg, mentor: false }, p); modalQ = []; };
    const okNums = () => [S.cash, S.buzz, S.pipeline, S.devProg, ...S.staff.map(e => e.morale), ...DKEYS.flatMap(k => [S.city.d[k].you, S.city.d[k].riv])].every(Number.isFinite) && DKEYS.every(k => S.city.d[k].you + S.city.d[k].riv <= 100.001);
    start('casual'); let options = true, places = true;
    for (const k in CITY_EV) { const e = { k, dist: CITY_EV[k].dist || CITY_EV[k].at || 'main' }; for (const o of CITY_EV[k].o) options &&= typeof o.f(e) === 'string' && okNums(); if (CITY_EV[k].miss) options &&= typeof CITY_EV[k].miss(e) === 'string' && okNums(); }
    for (const k in PLACES) if (PLACES[k].f) places &&= typeof PLACES[k].f() === 'string' && okNums();
    start('casual'); S.version = 1; S.customers = 12; S.staff.push(teamMember('sales', 3, false)); storyCheck();
    const chapter = S.story.ch === 1 && modalQ.length > 0; modalQ = [];
    S.story.ch = STORY.length; storyFinale(); modalQ[0].buttons[0].f(); const ending = S.story.end === 'free'; modalQ = [];
    start('founder'); const founderUntouched = !S.story && !S.city && cityLead() === 1;
    document.getElementById('modal').hidden = true; tset.hidden = true; hideTitle(); toggleCity(true); const map = !gl || cityOn; if (gl) cityFrame(.016, performance.now()); toggleCity(false);
    // Weather must drift: compare every half hour of a whole year.
    start('casual'); let calm = true, rainy = 0, snowy = 0; for (let t = 1; t < 361; t += 1 / 18) { const a = wxAt(t), b = wxAt(t + 1 / 18); if (Math.abs(a.cloud - b.cloud) > .2 || Math.abs(a.fall - b.fall) > .2 || Math.abs(a.temp - b.temp) > 1) calm = false; if (a.fall > .35) a.temp < 1.5 ? snowy++ : rainy++; }
    const weather = calm && rainy > 200 && rainy < 3000 && snowy > 10; console.log('rain', rainy, 'snow', snowy);
    // Team tasks: every one can be finished at a desk; a next step is always offered; every lot is on dry land and off the road.
    start('casual'); S.story.ch = 1; S.version = 1; S.customers = 20; let tasks = true;
    for (const k in TASKS) { post(TASKS[k].ask); S.feed[0].idea = k; giveTask(k, S.staff[0].id, true); let n = 0; while (taskOf(S.staff[0]) && n++ < 400) taskWork(S.staff[0], 1); tasks &&= n < 400 && !S.feed.some(p => p.idea === k) && [S.quality, S.sat, S.buzz, S.coverage, S.pipeline].every(Number.isFinite); }
    start('casual'); S.cfg.mentor = true; const next = [0, 1, 2, 3, 4].every(c => { S.story.ch = c; const n = nextStep(); return n && n.t && typeof n.go === 'function'; });
    S.city.ev.push({ k: 'dog', dist: 'maple', until: S.day + 3, x: 0, z: 0 }); modalQ = []; document.getElementById('modal').hidden = true; tipCheck(); const docTells = MT.go != null && mentorHolds(); mentorHide();
    const PLN = cityPlan(), lotsOk = PLN.lots.length > 30 && PLN.lots.every(l => inPoly(PLN.coast, l.x, l.z) && PLN.roadD(l.x, l.z) > 1);
    // Properties: locked until the story gets there, and every level of player can rent, buy, let, sell, and still have finite books.
    const press = i => { const b = document.querySelectorAll('#mbtns .btn')[i]; if (b && !b.disabled) b.click(); modalQ = []; document.getElementById('modal').hidden = true; };
    const props = ['casual', 'student', 'founder'].every(k => {
      start(k); modalQ = []; const shut = !rentOpen() && !buyOpen(); if (S.story) S.story.ch = 3; S.stage = 3; S.cash = 3e6; S.price = 40; S.customers = 900; S.quality = 60; S.netHist = Array(30).fill(9000); const w = town(), hq = hqProp(0), [a, b] = w.p.filter(p => p.hq == null && p.k === 'main');
      buyDlg(hq.i); press(0); const mine = hq.o === 'own' && rentNow() === 0 && (propLv() === 0) === !hq.mg; propAct('visit', a.i); modalQ = []; const l0 = leadsPerDay(); rentDlg(a.i); press(0); const lease = a.o === 'rent' && leadsPerDay() > l0;
      propAct('visit', b.i); modalQ = []; buyDlg(b.i); press(0); propAct('use', b.i, 'let'); const debt = hq.mg && hq.mg.bal; for (let d = 0; d < 90; d++) { S.min = 1080; S.cash = Math.max(S.cash, 1e6); endDay(); modalQ = []; }
      const pays = !debt || hq.mg.bal < debt, c0 = S.cash, had = b.o === 'own' ? pValue(b) - (b.mg ? b.mg.bal : 0) : 0; if (had) sellNow(b, pValue(b)); const sells = !had || (S.cash > c0 && !b.o); return shut && mine && lease && had > 0 && pays && sells && [S.cash, valuation(), leadsPerDay(), conv()].every(Number.isFinite); });
    start('founder'); S.version = 1; S.idea.src.wtp = 'test'; modalQ = []; stageCheck(); const stages = S.stage === 1 && STAGES.every(q => q.g.length === q.go.length); modalQ = []; document.getElementById('modal').hidden = true;
    return { props, stages, tasks, next, docTells, lotsOk, weather, options, places, chapter, ending, founderUntouched, map };
  });

  await browser.close();
  console.log(result, compare, city);
  const bad = Object.entries(result).filter(([, r]) => !r.finite);
  if (errors.length) console.error('Page errors:\n' + errors.join('\n'));
  if (bad.length) console.error('Non-numeric cash in: ' + bad.map(b => b[0]).join(', '));
  const broken = Object.entries({ ...compare, ...city }).filter(([, ok]) => !ok).map(c => c[0]);
  if (broken.length) console.error('Broken: ' + broken.join(', '));
  process.exit(errors.length || bad.length || broken.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
