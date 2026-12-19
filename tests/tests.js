// ── Test harness: runs inside the real page, results into <pre id="testout"> ──
(async function () {
  const L = [];
  let pass = 0, fail = 0;
  function ok(name, cond, extra) {
    if (cond) { pass++; L.push('  ok   ' + name); }
    else { fail++; L.push('  FAIL ' + name + (extra ? '  → ' + extra : '')); }
  }
  function eq(name, got, want) {
    const g = JSON.stringify(got), w = JSON.stringify(want);
    ok(name, g === w, 'got ' + g + ' want ' + w);
  }
  function sec(t) { L.push(''); L.push('── ' + t + ' ──'); }

  const TODAY = new Date().toISOString().split('T')[0];

  // One throw anywhere below used to lose every result collected so far: the
  // harness is async, so it surfaced as an unhandled rejection and the page
  // simply never wrote its <pre>. A run that dies must still report what it
  // had, and name where it stopped.
  try {

  // ══════════════════ number / date helpers ══════════════════
  sec('ppNum / ppDate');
  eq('ppNum plain', ppNum('245.50'), 245.5);
  eq('ppNum commas', ppNum('1,500'), 1500);
  eq('ppNum baht sign', ppNum('฿1,234.5'), 1234.5);
  eq('ppNum spaces', ppNum(' 42 '), 42);
  eq('ppNum text → null', ppNum('ADVANC'), null);
  eq('ppNum empty → null', ppNum(''), null);
  eq('ppNum date-like → null', ppNum('2026-08-12'), null);
  eq('ppNum zero', ppNum('0'), 0);

  eq('ppDate iso', ppDate('2026-08-12'), '2026-08-12');
  eq('ppDate dd/mm/yyyy', ppDate('12/08/2026'), '2026-08-12');
  eq('ppDate dd-mm-yyyy', ppDate('1-2-2026'), '2026-02-01');
  eq('ppDate Thai BE year', ppDate('12/08/2569'), '2026-08-12');
  eq('ppDate Thai BE iso', ppDate('2569-08-12'), '2026-08-12');
  eq('ppDate bad month', ppDate('2026-13-01'), null);
  eq('ppDate not a date', ppDate('500'), null);
  eq('ppDate junk', ppDate('ADVANC'), null);

  eq('ppStripThousands single', ppStripThousands('1,500'), '1500');
  eq('ppStripThousands double', ppStripThousands('1,234,567'), '1234567');
  eq('ppStripThousands in pipe row', ppStripThousands('A | 1,500 | 2'), 'A | 1500 | 2');
  eq('ppStripThousands baht', ppStripThousands('฿1,234.50'), '฿1234.50');
  // Commas that are field delimiters must survive — "1500,245.5" is two fields,
  // not a badly grouped number.
  eq('ppStripThousands keeps csv delims', ppStripThousands('ADVANC,1500,245.5,251'), 'ADVANC,1500,245.5,251');
  eq('ppStripThousands ambiguous csv left alone', ppStripThousands('A,1,500,2'), 'A,1,500,2');

  // ══════════════════ splitting ══════════════════
  sec('ppSplit');
  eq('split pipe', ppSplit('A | 1 | 2'), ['A', '1', '2']);
  eq('split tab', ppSplit('A\t1\t2'), ['A', '1', '2']);
  eq('split comma', ppSplit('A,1,2'), ['A', '1', '2']);
  eq('split spaces', ppSplit('A   1  2'), ['A', '1', '2']);
  eq('split single space', ppSplit('A 1 2'), ['A', '1', '2']);
  eq('split markdown row', ppSplit('| A | 1 | 2 |'), ['A', '1', '2']);

  // ══════════════════ parser ══════════════════
  sec('parsePortfolioPaste — happy paths');
  let r = parsePortfolioPaste('ADVANC | 500 | 245.50 | 251.00');
  eq('one full row', r.rows, [{ ticker: 'ADVANC', shares: 500, avg_cost: 245.5, price: 251, date: null }]);
  eq('no errors', r.errors, []);

  r = parsePortfolioPaste('ADVANC | 500 | 245.50');
  eq('price omitted → null', r.rows[0].price, null);

  r = parsePortfolioPaste('#วันที่ 2026-08-01\nADVANC | 500 | 245.5\nBDMS | 1000 | 22.5 | 24.1');
  eq('default date directive', r.defaultDate, '2026-08-01');
  eq('two rows parsed', r.rows.length, 2);
  eq('second row price', r.rows[1].price, 24.1);

  r = parsePortfolioPaste('ADVANC | 500 | 245.5 | 251 | 2026-07-01');
  eq('per-row date', r.rows[0].date, '2026-07-01');
  eq('per-row date does not eat price', r.rows[0].price, 251);

  r = parsePortfolioPaste('ADVANC\t1,500\t245.50\t251.00');
  eq('tab + thousands', r.rows[0].shares, 1500);

  r = parsePortfolioPaste('ADVANC,1500,245.5,251');
  eq('csv', r.rows[0], { ticker: 'ADVANC', shares: 1500, avg_cost: 245.5, price: 251, date: null });

  r = parsePortfolioPaste('advanc | 500 | 245.5');
  eq('ticker uppercased', r.rows[0].ticker, 'ADVANC');

  r = parsePortfolioPaste('MSFT80 | 100 | 80.5 | 92');
  eq('DR ticker accepted', r.rows[0].ticker, 'MSFT80');

  sec('parsePortfolioPaste — messy input Claude might emit');
  r = parsePortfolioPaste('```\nADVANC | 500 | 245.5\n```');
  eq('code fences stripped', r.rows.length, 1);

  r = parsePortfolioPaste('| หุ้น | จำนวน | ต้นทุน |\n|---|---|---|\n| ADVANC | 500 | 245.5 |');
  eq('markdown table rows', r.rows.length, 1);
  eq('markdown table no errors', r.errors, []);

  r = parsePortfolioPaste('ticker | shares | cost\nADVANC | 500 | 245.5');
  eq('english header skipped', r.rows.length, 1);
  eq('english header silent', r.errors, []);

  r = parsePortfolioPaste('\n\n  ADVANC | 500 | 245.5  \n\n');
  eq('blank lines ignored', r.rows.length, 1);

  r = parsePortfolioPaste('2026-08-05\nADVANC | 500 | 245.5');
  eq('bare date line sets default', r.defaultDate, '2026-08-05');
  eq('bare date line not a row', r.rows.length, 1);

  r = parsePortfolioPaste('# ราคาจากรูป ณ 12/08/2569\nADVANC | 500 | 245.5');
  eq('BE date inside comment', r.defaultDate, '2026-08-12');

  r = parsePortfolioPaste('ADVANC | 500 | 245.5\nADVANC | 700 | 250');
  eq('duplicate ticker → last wins', r.rows.length, 1);
  eq('duplicate value', r.rows[0].shares, 700);
  ok('duplicate warned', r.errors.length === 1 && /ซ้ำ/.test(r.errors[0]), JSON.stringify(r.errors));

  sec('parsePortfolioPaste — bad input');
  r = parsePortfolioPaste('ADVANC | 500');
  eq('missing cost → no row', r.rows.length, 0);
  ok('missing cost errors', r.errors.length === 1, JSON.stringify(r.errors));

  r = parsePortfolioPaste('ADVANC');
  eq('lone ticker → no row', r.rows.length, 0);
  ok('lone ticker errors', r.errors.length === 1);

  r = parsePortfolioPaste('ชื่อหุ้นยาวมากเกินไป | 500 | 245.5');
  eq('non-ascii ticker rejected', r.rows.length, 0);
  ok('non-ascii ticker errors', r.errors.length === 1, JSON.stringify(r.errors));

  r = parsePortfolioPaste('ADVANC | -500 | 245.5');
  eq('negative rejected', r.rows.length, 0);

  eq('empty input', parsePortfolioPaste('').rows, []);
  eq('whitespace input', parsePortfolioPaste('   \n  ').rows, []);

  sec('parsePortfolioPaste — JSON fallback');
  r = parsePortfolioPaste('[{"ticker":"ADVANC","shares":500,"avg_cost":245.5,"price":251}]');
  eq('json array', r.rows[0], { ticker: 'ADVANC', shares: 500, avg_cost: 245.5, price: 251, date: null });

  r = parsePortfolioPaste('{"date":"2026-08-01","stocks":[{"symbol":"BDMS","qty":1000,"cost":22.5}]}');
  eq('json stocks + aliases', r.rows[0], { ticker: 'BDMS', shares: 1000, avg_cost: 22.5, price: null, date: null });
  eq('json top-level date', r.defaultDate, '2026-08-01');

  r = parsePortfolioPaste('{ not json at all');
  eq('bad json falls back to lines', r.rows.length, 0);
  ok('bad json reports error', r.errors.length > 0);

  // ══════════════════ sorting ══════════════════
  sec('sorting');
  S.registry = {
    portfolio_name: 'T', last_updated: TODAY, stocks: [
      // ticker, shares, avg_cost, current_price → cost / value / pl
      { ticker: 'BBB', shares: 100, avg_cost: 10, current_price: 12, thesis_score: 82 }, // cost 1000 val 1200 pl +200
      { ticker: 'AAA', shares: 100, avg_cost: 50, current_price: 45, thesis_score: 55 }, // cost 5000 val 4500 pl -500
      { ticker: 'CCC', shares: 200, avg_cost: 20, current_price: 30, thesis_score: 70 }, // cost 4000 val 6000 pl +2000
      { ticker: 'ZZZ', shares: 0, avg_cost: 0, thesis_score: 91 }                        // watch only → 0 across the board
    ]
  };
  S.kb = { score_history: {}, catalyst_log: {}, guidance_tracker: {}, evidence_clips: [], value_history: [] };

  const tickersBy = (key, dir) => { S.plSort = { key, dir }; return sortedStockRows().map(s => s.ticker); };
  // The list is now the ONLY place stocks appear, so watch-only ones must be in it.
  eq('includes watch-only', tickersBy('value', 'desc').includes('ZZZ'), true);
  eq('lists every stock', tickersBy('value', 'desc').length, 4);
  eq('value desc', tickersBy('value', 'desc'), ['CCC', 'AAA', 'BBB', 'ZZZ']);
  eq('value asc', tickersBy('value', 'asc'), ['ZZZ', 'BBB', 'AAA', 'CCC']);
  eq('cost desc', tickersBy('cost', 'desc'), ['AAA', 'CCC', 'BBB', 'ZZZ']);
  eq('cost asc', tickersBy('cost', 'asc'), ['ZZZ', 'BBB', 'CCC', 'AAA']);
  eq('pl desc', tickersBy('pl', 'desc'), ['CCC', 'BBB', 'ZZZ', 'AAA']);
  eq('pl asc', tickersBy('pl', 'asc'), ['AAA', 'ZZZ', 'BBB', 'CCC']);
  eq('score desc', tickersBy('score', 'desc'), ['ZZZ', 'BBB', 'CCC', 'AAA']);
  eq('score asc', tickersBy('score', 'asc'), ['AAA', 'CCC', 'BBB', 'ZZZ']);
  eq('ticker asc', tickersBy('ticker', 'asc'), ['AAA', 'BBB', 'CCC', 'ZZZ']);
  eq('ticker desc', tickersBy('ticker', 'desc'), ['ZZZ', 'CCC', 'BBB', 'AAA']);

  eq('stats value', plRowStats(S.registry.stocks[0]).value, 1200);
  eq('stats pl', plRowStats(S.registry.stocks[1]).pl, -500);
  eq('stats pct', Math.round(plRowStats(S.registry.stocks[2]).pct), 50);
  eq('stats score', plRowStats(S.registry.stocks[3]).score, 91);
  eq('no price → value falls back to cost', plRowStats({ shares: 10, avg_cost: 5 }).value, 50);
  eq('watch-only stats are zero, not NaN', plRowStats({ ticker: 'W' }), { cost: 0, hasP: false, value: 0, pl: 0, pct: 0, score: 0 });

  // tie-break stability
  S.registry.stocks = [
    { ticker: 'DDD', shares: 10, avg_cost: 10, current_price: 10, thesis_score: 70 },
    { ticker: 'AAA', shares: 10, avg_cost: 10, current_price: 10, thesis_score: 70 }
  ];
  eq('ties break alphabetically', tickersBy('value', 'desc'), ['AAA', 'DDD']);
  eq('score ties break alphabetically', tickersBy('score', 'desc'), ['AAA', 'DDD']);

  sec('setPlSort toggle');
  S.plSort = { key: 'value', dir: 'desc' };
  setPlSort('value'); eq('same key flips to asc', S.plSort, { key: 'value', dir: 'asc' });
  setPlSort('value'); eq('flips back to desc', S.plSort, { key: 'value', dir: 'desc' });
  setPlSort('ticker'); eq('ticker defaults asc', S.plSort, { key: 'ticker', dir: 'asc' });
  setPlSort('pl'); eq('money defaults desc', S.plSort, { key: 'pl', dir: 'desc' });
  setPlSort('cost'); eq('cost defaults desc', S.plSort, { key: 'cost', dir: 'desc' });
  setPlSort('score'); eq('score defaults desc', S.plSort, { key: 'score', dir: 'desc' });
  setPlSort('cost');
  ok('sort persisted to localStorage',
    JSON.parse(localStorage.getItem('lt_portfolio_v1') || '{}').plSort?.key === 'cost');

  // ══════════════════ apply (offline) ══════════════════
  sec('applyPastePort');
  S.offline = true; S.accessToken = null;
  S.registry = {
    portfolio_name: 'T', last_updated: TODAY,
    stocks: [{ ticker: 'BDMS', company: 'Bangkok Dusit', sector: 'Healthcare', avg_cost: 22.5, shares: 1000, thesis_score: 75, thesis_status: '🟢', catalysts: [], thesis_breakers: [] }]
  };
  S.kb = { score_history: { BDMS: [{ date: '2026-01-01', score: 75, delta: 0, reason: 'baseline' }] }, catalyst_log: { BDMS: [] }, guidance_tracker: { BDMS: [] }, evidence_clips: [], value_history: [] };

  document.getElementById('pastePortText').value =
    '#วันที่ 2026-08-10\nBDMS | 1200 | 23.10 | 24.50\nADVANC | 500 | 245.50 | 251.00';
  previewPastePort();
  eq('preview parsed 2', S.pasteParsed.rows.length, 2);
  ok('apply button enabled', document.getElementById('pastePortApply').disabled === false);
  ok('preview shows both tickers', /BDMS/.test(document.getElementById('pastePortPreview').innerHTML) &&
     /ADVANC/.test(document.getElementById('pastePortPreview').innerHTML));
  ok('preview marks new vs updated',
     /pp-tag new/.test(document.getElementById('pastePortPreview').innerHTML) &&
     /pp-tag upd/.test(document.getElementById('pastePortPreview').innerHTML));

  applyPastePort();

  const bdms = S.registry.stocks.find(s => s.ticker === 'BDMS');
  const adv = S.registry.stocks.find(s => s.ticker === 'ADVANC');
  eq('existing shares updated', bdms.shares, 1200);
  eq('existing cost updated', bdms.avg_cost, 23.1);
  eq('existing price updated', bdms.current_price, 24.5);
  eq('existing position_date', bdms.position_date, '2026-08-10');
  ok('past date → noon timestamp', bdms.price_updated === '2026-08-10T12:00:00.000Z', bdms.price_updated);
  eq('existing company preserved', bdms.company, 'Bangkok Dusit');
  eq('existing sector preserved', bdms.sector, 'Healthcare');
  eq('existing score preserved', bdms.thesis_score, 75);
  eq('existing score_history untouched', S.kb.score_history.BDMS.length, 1);

  ok('new stock created', !!adv);
  eq('new stock shares', adv.shares, 500);
  eq('new stock cost', adv.avg_cost, 245.5);
  eq('new stock price', adv.current_price, 251);
  eq('new stock default score', adv.thesis_score, 70);
  eq('new stock has arrays', [Array.isArray(adv.catalysts), Array.isArray(adv.thesis_breakers)], [true, true]);
  eq('new stock kb score_history seeded', S.kb.score_history.ADVANC.length, 1);
  eq('new stock kb catalyst_log seeded', S.kb.catalyst_log.ADVANC, []);
  eq('modal closed', document.getElementById('pastePortModal').classList.contains('hidden'), true);

  // value snapshot backfilled at the pasted date
  const vh = S.kb.value_history;
  eq('snapshot recorded', vh.length, 1);
  eq('snapshot at pasted date', vh[0].date, '2026-08-10');
  // 1200*24.5 + 500*251 = 29400 + 125500 = 154900 ; cost 1200*23.1 + 500*245.5 = 27720 + 122750 = 150470
  eq('snapshot value', vh[0].value, 154900);
  eq('snapshot cost', vh[0].cost, 150470);

  sec('recordValueSnapshotFor');
  S.kb.value_history = [{ date: '2026-08-01', value: 1, cost: 1 }, { date: '2026-08-20', value: 3, cost: 3 }];
  recordValueSnapshotFor('2026-08-10');
  eq('inserted in date order', S.kb.value_history.map(e => e.date), ['2026-08-01', '2026-08-10', '2026-08-20']);
  recordValueSnapshotFor('2026-08-10');
  eq('same date upserts, no dupe', S.kb.value_history.length, 3);

  sec('applyPastePort — no price given');
  S.registry = { portfolio_name: 'T', last_updated: TODAY, stocks: [] };
  S.kb = { score_history: {}, catalyst_log: {}, guidance_tracker: {}, evidence_clips: [], value_history: [] };
  document.getElementById('pastePortText').value = 'HANA | 2000 | 38';
  previewPastePort();
  applyPastePort();
  const hana = S.registry.stocks.find(s => s.ticker === 'HANA');
  eq('shares set', hana.shares, 2000);
  eq('cost set', hana.avg_cost, 38);
  eq('no current_price invented', hana.current_price, undefined);
  eq('date defaults to today', hana.position_date, TODAY);
  eq('unpriced → no snapshot', S.kb.value_history.length, 0);

  sec('applyPastePort — price does not clobber on later paste without price');
  S.registry.stocks[0].current_price = 40;
  S.registry.stocks[0].price_updated = '2026-08-01T00:00:00.000Z';
  document.getElementById('pastePortText').value = 'HANA | 2500 | 39';
  previewPastePort();
  applyPastePort();
  eq('shares re-updated', S.registry.stocks[0].shares, 2500);
  eq('old price kept', S.registry.stocks[0].current_price, 40);

  sec('prompt template');
  S.registry.stocks = [{ ticker: 'HANA', shares: 1, avg_cost: 1 }, { ticker: 'BDMS', shares: 1, avg_cost: 1 }];
  const prompt = buildPastePortPrompt();
  ok('prompt names the format', /TICKER \| จำนวนหุ้น \| ต้นทุนเฉลี่ยต่อหุ้น \| ราคาตลาดต่อหุ้น/.test(prompt));
  ok('prompt carries today', prompt.includes(TODAY));
  ok('prompt lists owned tickers', /HANA, BDMS/.test(prompt));
  ok('prompt forbids commas', /ห้ามมีคอมมา/.test(prompt));
  // The template Claude is told to emit must round-trip through our own parser.
  const sample = '#วันที่ ' + TODAY + '\nHANA | 2000 | 38.00 | 35.75\nBDMS | 1000 | 22.50 | 24.10';
  const rt = parsePortfolioPaste(sample);
  eq('template round-trips: rows', rt.rows.length, 2);
  eq('template round-trips: no errors', rt.errors, []);
  eq('template round-trips: date', rt.defaultDate, TODAY);

  sec('render smoke test — the unified row list');
  S.registry = {
    portfolio_name: 'T', last_updated: TODAY, stocks: [
      { ticker: 'AAA', company: 'Alpha Co', sector: 'Tech', shares: 100, avg_cost: 10, current_price: 12, thesis_score: 78, thesis_status: '🟢', notes: 'a note', catalysts: [{ event: 'launch', status: 'in_progress' }], thesis_breakers: [] },
      { ticker: 'BBB', company: 'Beta Co', sector: 'Bank', shares: 50, avg_cost: 20, current_price: 18, thesis_score: 64, thesis_status: '🟡', notes: '', catalysts: [], thesis_breakers: [] },
      { ticker: 'WWW', company: 'Watch Co', sector: 'Food', shares: 0, avg_cost: 0, thesis_score: 70, thesis_status: '🟡', notes: '', catalysts: [], thesis_breakers: [] }
    ]
  };
  S.kb = {
    score_history: { AAA: [{ date: '2026-01-01', score: 70, delta: 0, reason: 'x' }, { date: '2026-02-01', score: 74, delta: 4, reason: 'x' }, { date: '2026-03-01', score: 78, delta: 4, reason: 'x' }] },
    catalyst_log: {}, guidance_tracker: {}, evidence_clips: [], value_history: []
  };
  S.plSort = { key: 'ticker', dir: 'asc' };
  S.stGroup = 'none';   // this section is about the row itself; grouping has its own
  try {
    renderMoneyDashboard();
    const rowsEl = document.getElementById('plRows');
    const rows = () => [...document.getElementById('plRows').querySelectorAll('.st-row')];
    ok('a row per stock incl. watch-only', rows().length === 3, rows().length);
    eq('rows in ticker order', rows().map(r => r.dataset.ticker), ['AAA', 'BBB', 'WWW']);

    // ── everything the old card showed must survive in the row ──
    const aaa = rows()[0];
    ok('row shows score', /\b78\b/.test(aaa.querySelector('.st-score').textContent));
    ok('score is colour-coded', aaa.querySelector('.st-score').classList.contains('g'));
    ok('row shows status emoji', aaa.querySelector('.st-emoji').textContent.length > 0);
    ok('row shows company + sector', /Alpha Co · Tech/.test(aaa.querySelector('.st-sub').textContent));
    ok('row has a sparkline canvas', !!aaa.querySelector('canvas[id="spark_AAA"]'));
    ok('row still carries the trend chip', /Up|Down|Stable/.test(aaa.querySelector('.chips').textContent));
    ok('row still carries the delta chip', /Δ/.test(aaa.querySelector('.chips').textContent));
    ok('row still carries notes', /a note/.test(aaa.querySelector('.c-notes').textContent));
    ok('row still carries catalysts', /launch/.test(aaa.querySelector('.cat-strip').textContent));
    ok('row has 4 actions (expand + the three edits)',
       aaa.querySelectorAll('.st-acts .st-act').length === 4, aaa.querySelectorAll('.st-acts .st-act').length);

    // ── the detail band is closed until asked for ──
    const meta = r => r.querySelector('.st-meta');
    const expBtn = r => r.querySelector('.st-acts .st-act.exp');
    ok('every row starts collapsed',
       rows().every(r => meta(r).classList.contains('hidden')));
    ok('but the quick look is untouched',
       !aaa.querySelector('.st-id').classList.contains('hidden') &&
       !aaa.querySelector('.st-money').classList.contains('hidden'));
    ok('the collapsed row still carries its detail in the DOM',
       /a note/.test(meta(aaa).textContent));
    eq('the toggle reads "open"', expBtn(aaa).textContent, '▾');

    expBtn(aaa).click();
    ok('one tap opens that row', !meta(rows()[0]).classList.contains('hidden'));
    eq('…and the toggle flips', expBtn(rows()[0]).textContent, '▴');
    ok('…and only that row', meta(rows()[1]).classList.contains('hidden'));
    ok('the open row is remembered in state, not just the DOM', !!S.stRowOpen.AAA);

    // a re-render is what actually kills DOM-only state — prove it survives
    renderStockRows();
    ok('an open row survives a re-render', !meta(rows()[0]).classList.contains('hidden'));
    ok('a closed row survives a re-render', meta(rows()[1]).classList.contains('hidden'));

    expBtn(rows()[0]).click();
    ok('tapping again closes it', meta(rows()[0]).classList.contains('hidden'));
    ok('…and forgets it rather than storing false', !('AAA' in S.stRowOpen));

    // opening detail must still be what a row-body tap does
    aaa.click();
    ok('tapping the row still opens the detail modal',
       !document.getElementById('detailModal').classList.contains('hidden'));
    closeM('detailModal');

    // the all-toggle
    const allBtn = document.getElementById('stRowBtn');
    ok('the list offers one control for every row', !!allBtn);
    ok('…labelled to open while anything is closed', /กาง/.test(allBtn.textContent));
    allBtn.click();
    ok('it opens every row', rows().every(r => !meta(r).classList.contains('hidden')));
    ok('…and re-labels itself to close', /ย่อ/.test(document.getElementById('stRowBtn').textContent));
    document.getElementById('stRowBtn').click();
    ok('and closes every row again', rows().every(r => meta(r).classList.contains('hidden')));
    ok('…leaving nothing behind in state', Object.keys(S.stRowOpen).length === 0);

    // ── money columns ──
    ok('row shows value', /฿1,200/.test(aaa.querySelector('.st-money').textContent), aaa.querySelector('.st-money').textContent);
    ok('row shows baht P/L', /\+฿200/.test(aaa.querySelector('.st-money').textContent));
    ok('row shows percent', /20\.00%/.test(aaa.querySelector('.st-money').textContent));
    ok('row shows qty and cost', /100 × ฿12 · ทุน ฿1,000/.test(aaa.querySelector('.st-qty').textContent), aaa.querySelector('.st-qty').textContent);
    ok('watch-only row says Watch only', /Watch only/.test(rows()[2].querySelector('.st-money').textContent));
    ok('watch-only row has no fake value', !/฿/.test(rows()[2].querySelector('.st-money').textContent));

    // ── the old card grid is gone ──
    ok('#stockGrid removed from the page', document.getElementById('stockGrid') === null);
    ok('no .card elements left', document.querySelectorAll('.card').length === 0);

    // ── hero + charts kept ──
    ok('hero still rendered', !!document.querySelector('.md-hero'));
    ok('value chart canvas kept', !!document.getElementById('valueChart'));
    ok('allocation chart canvas kept', !!document.getElementById('allocChart'));
    ok('list header counts stocks', /หุ้นทั้งหมด \(3\)/.test(document.getElementById('moneyDash').textContent),
       document.querySelector('.md-card-t')?.textContent);

    const bar = document.getElementById('plSortBar');
    ok('6 sort chips', bar.querySelectorAll('.sort-chip').length === 6, bar.querySelectorAll('.sort-chip').length);
    ok('one of them sorts by XD', !!bar.querySelector('[data-key="xd"]'));
    ok('active chip marked', bar.querySelectorAll('.sort-chip.on').length === 1);
    ok('active chip shows direction', /↑/.test(bar.querySelector('.sort-chip.on').textContent));

    // clicking a chip re-sorts the DOM
    bar.querySelector('[data-key="value"]').click();
    eq('click chip re-sorts by value desc', rows().map(r => r.dataset.ticker), ['AAA', 'BBB', 'WWW']);
    document.getElementById('plSortBar').querySelector('[data-key="value"]').click();
    eq('second click flips to asc', rows().map(r => r.dataset.ticker), ['WWW', 'BBB', 'AAA']);
    document.getElementById('plSortBar').querySelector('[data-key="score"]').click();
    // scores: AAA 78, WWW 70, BBB 64
    eq('score sort works from the UI', rows().map(r => r.dataset.ticker), ['AAA', 'WWW', 'BBB']);

    // ── sorting by XD, from the UI ──
    {
      const prevXd = S.xd;
      // BBB is days away, AAA months away, WWW has nothing announced or guessed
      S.xd = { fetched_at: TODAY + 'T00:00:00Z', items: {
        BBB: { xd: '2099-01-02', dps: 1, conf: 'confirmed' },
        AAA: { xd: '2099-06-30', dps: 2, conf: 'estimated' },
        WWW: { conf: 'none', note: 'ไม่พบข้อมูลวัน XD' }
      } };
      document.getElementById('plSortBar').querySelector('[data-key="xd"]').click();
      eq('XD sort puts the nearest date first, unknowns last',
         rows().map(r => r.dataset.ticker), ['BBB', 'AAA', 'WWW']);
      eq('XD defaults to soonest-first, not biggest-first', S.plSort.dir, 'asc');
      ok('the chip shows the direction',
         /↑/.test(document.getElementById('plSortBar').querySelector('.sort-chip.on').textContent));

      document.getElementById('plSortBar').querySelector('[data-key="xd"]').click();
      eq('flipping reverses the dated rows', rows().slice(0, 2).map(r => r.dataset.ticker), ['AAA', 'BBB']);
      eq('…but a stock with no XD is still last, never promoted to the top',
         rows()[2].dataset.ticker, 'WWW');

      // a date that has already gone by must not hold a row near the top
      S.xd.items.BBB.xd = '2020-01-02';
      S.plSort = { key: 'xd', dir: 'asc' }; renderStockRows();
      eq('a past XD drops to the unknown pile',
         rows().map(r => r.dataset.ticker), ['AAA', 'BBB', 'WWW']);

      S.xd = prevXd;
    }

    // ── row actions ──
    S.plSort = { key: 'ticker', dir: 'asc' }; renderStockRows();
    rows()[1].querySelector('.st-act.edit').click();
    ok('✏️ opens details modal', !document.getElementById('editDetailsModal').classList.contains('hidden'));
    eq('details modal prefilled ticker', document.getElementById('edTicker').value, 'BBB');
    eq('details modal prefilled shares', document.getElementById('edShares').value, '50');
    eq('details modal prefilled cost', document.getElementById('edAvgCost').value, '20');
    closeM('editDetailsModal');

    rows()[0].querySelector('.st-act.score').click();
    ok('★ opens the score modal', !document.getElementById('editModal').classList.contains('hidden'));
    ok('★ score modal targets that ticker', /AAA/.test(document.getElementById('editTitle').textContent),
       document.getElementById('editTitle').textContent);
    closeM('editModal');

    // clicking the row body (not a button) opens the detail view
    rows()[0].click();
    ok('row click opens detail modal', !document.getElementById('detailModal').classList.contains('hidden'));
    ok('detail modal is for that ticker', /AAA/.test(document.getElementById('detailTitle').textContent));
    closeM('detailModal');

    // action buttons must not also trigger the row's openDetail
    rows()[1].querySelector('.st-act.edit').click();
    ok('action click does not open detail too', document.getElementById('detailModal').classList.contains('hidden'));
    closeM('editDetailsModal');
  } catch (e) {
    fail++; L.push('  FAIL render smoke threw → ' + e.message + '\n' + e.stack);
  }

  sec('watch-only portfolio still lists stocks');
  try {
    S.registry = { portfolio_name: 'T', last_updated: TODAY, stocks: [
      { ticker: 'WWW', company: 'Watch Co', sector: '—', shares: 0, avg_cost: 0, thesis_score: 70, catalysts: [], thesis_breakers: [] }
    ] };
    renderMoneyDashboard();
    ok('no hero when nothing is held', !document.querySelector('.md-hero'));
    ok('but the row still renders', document.querySelectorAll('.st-row').length === 1);
    ok('and it explains how to get the charts', /Shares \+ Avg Cost/.test(document.getElementById('moneyDash').textContent));
  } catch (e) { fail++; L.push('  FAIL watch-only render threw → ' + e.message); }

  sec('empty portfolio does not crash');
  try {
    S.registry = { portfolio_name: 'T', last_updated: TODAY, stocks: [] };
    renderMoneyDashboard();
    ok('empty renders placeholder', /ยังไม่มีหุ้น/.test(document.getElementById('moneyDash').innerHTML));
  } catch (e) { fail++; L.push('  FAIL empty portfolio threw → ' + e.message); }

  sec('layout: nothing pushes the page sideways');
  try {
    // Seed a realistic list, then check the document itself does not scroll
    // horizontally. The nav button strip scrolls on its own instead.
    S.registry = {
      portfolio_name: 'T', last_updated: TODAY, stocks: [
        { ticker: 'ADVANC', company: 'Advanced Info Service', sector: 'Telecom', shares: 500, avg_cost: 245.5, current_price: 251, thesis_score: 78, notes: 'ประเมินว่ากระแสเงินสดยังแข็งแรงและปันผลสม่ำเสมอ', catalysts: [{ event: '5G subscriber growth', status: 'in_progress' }], thesis_breakers: [] },
        { ticker: 'BDMS', company: 'Bangkok Dusit Medical Services', sector: 'Healthcare', shares: 1000, avg_cost: 22.5, current_price: 24.1, thesis_score: 75, notes: '', catalysts: [], thesis_breakers: [] }
      ]
    };
    S.kb = { score_history: {}, catalyst_log: {}, guidance_tracker: {}, evidence_clips: [], value_history: [] };
    document.getElementById('dashboard').classList.remove('hidden');
    renderMoneyDashboard();
    const de = document.documentElement;
    ok('document does not scroll horizontally', de.scrollWidth <= de.clientWidth + 1,
       'scrollWidth ' + de.scrollWidth + ' vs clientWidth ' + de.clientWidth);
    const wide = [...document.querySelectorAll('#moneyDash *')]
      .filter(e => e.getBoundingClientRect().width > de.clientWidth + 1)
      .map(e => e.className);
    ok('no element in the list is wider than the viewport', wide.length === 0, wide.join(' | '));
  } catch (e) { fail++; L.push('  FAIL layout check threw → ' + e.message); }


  // ══════════════════ XD watch ══════════════════
  sec('xdSymbolFor / xdDaysUntil');
  eq('SET ticker gets .BK', xdSymbolFor('BDMS'), { sym: 'BDMS.BK', isDR: false });
  eq('DR maps to underlying', xdSymbolFor('XIAOMI80'), { sym: '1810.HK', isDR: true });
  eq('DR MSFT80 -> MSFT', xdSymbolFor('MSFT80'), { sym: 'MSFT', isDR: true });
  eq('symbol with dot passes through', xdSymbolFor('MC.PA'), { sym: 'MC.PA', isDR: false });
  eq('days ahead', xdDaysUntil('2026-08-26', '2026-08-19'), 7);
  eq('days today', xdDaysUntil('2026-08-19', '2026-08-19'), 0);
  eq('days past is negative', xdDaysUntil('2026-03-09', '2026-08-19'), -163);
  eq('days null date', xdDaysUntil(null, '2026-08-19'), null);
  eq('days garbage date', xdDaysUntil('not-a-date', '2026-08-19'), null);

  sec('xdProjectNext');
  eq('empty history', xdProjectNext([], '2026-08-19'), null);
  eq('annual payer rolls to next year',
     xdProjectNext(['2024-03-09', '2025-03-10', '2026-03-09'], '2026-08-19').date, '2027-03-09');
  {
    // twice-yearly payer: Sep slot is nearer than the Mar slot
    const p = xdProjectNext(['2025-03-12', '2025-09-09', '2026-03-10'], '2026-08-19');
    eq('twice-yearly picks the nearer slot', p.date, '2026-09-09');
    eq('basis cites the matching slot', p.basis, ['2025-09-09']);
  }
  eq('slot later this year is kept, not pushed a year',
     xdProjectNext(['2025-12-01'], '2026-08-19').date, '2026-12-01');
  eq('slot already passed this year rolls forward',
     xdProjectNext(['2026-03-09'], '2026-08-19').date, '2027-03-09');

  sec('xdEstCash — DR must never produce a baht figure');
  eq('plain stock multiplies out', xdEstCash(0.45, 6500, false), 2925);
  eq('DR returns null', xdEstCash(0.91, 63000, true), null);
  eq('no dps', xdEstCash(null, 6500, false), null);
  eq('zero shares', xdEstCash(0.45, 0, false), null);

  sec('buildXdRows');
  {
    const stocks = [
      { ticker: 'CPF', shares: 6500 }, { ticker: 'M', shares: 8700 },
      { ticker: 'CPN', shares: 1000 }, { ticker: 'XIAOMI80', shares: 14554 },
      { ticker: 'NOSHARES', shares: 0 }
    ];
    const items = {
      CPF: { xd: '2026-08-31', dps: 0.45, conf: 'confirmed', pay: '2026-09-11' },
      M:   { xd: '2026-08-26', dps: 0.40, conf: 'confirmed' },
      CPN: { xd: '2026-03-09', dps: 2.40, conf: 'estimated' },   // already past
      XIAOMI80: { xd: '2026-09-01', dps: 0.5, conf: 'estimated', isDR: true, sym: '1810.HK' },
      NOSHARES: { xd: '2026-08-20', dps: 1, conf: 'confirmed' }
    };
    const r = buildXdRows(stocks, items, '2026-08-19');
    eq('upcoming sorted by nearest', r.up.map(x => x.ticker), ['M', 'CPF', 'XIAOMI80']);
    eq('past XD moved out of upcoming', r.none.map(x => x.ticker), ['CPN']);
    eq('zero-share holding excluded entirely',
       r.up.concat(r.none).some(x => x.ticker === 'NOSHARES'), false);
    eq('cash uses share count', r.up[0].cash, 3480);
    eq('CPF cash', r.up[1].cash, 2925);
    eq('DR row carries no cash', r.up[2].cash, null);
    eq('DR row shows no per-share baht', r.up[2].dps, null);
    eq('total excludes the DR', r.total, 6405);
    eq('days computed', r.up[0].days, 7);
  }
  {
    const r = buildXdRows([{ ticker: 'AAA', shares: 100 }], {}, '2026-08-19');
    eq('missing item degrades to none bucket', r.none.map(x => x.ticker), ['AAA']);
    eq('missing item total is zero', r.total, 0);
  }
  eq('no stocks at all', buildXdRows([], {}, '2026-08-19').total, 0);

  // ══════════════════ TradingView source ══════════════════
  // Yahoo's v10/quoteSummary answers null for every symbol now, so the
  // "ยืนยันแล้ว" tier had gone dead and everything fell through to a guess.
  // TradingView's scanner replaces it: announced ex-date, baht per share and
  // payment date, one POST for the whole portfolio, no CORS proxy.
  sec('tvSymbolFor');
  eq('SET ticker', tvSymbolFor('M'), 'SET:M');
  eq('lowercase is normalised', tvSymbolFor('advanc'), 'SET:ADVANC');
  eq('DR is still a SET symbol', tvSymbolFor('LVMH01'), 'SET:LVMH01');
  eq('foreign symbol is not TV-scannable', tvSymbolFor('MC.PA'), null);
  eq('FX symbol is not TV-scannable', tvSymbolFor('THB=X'), null);
  eq('already-qualified symbol', tvSymbolFor('SET:M'), null);
  eq('empty', tvSymbolFor(''), null);

  sec('tvDate — TV stamps corporate actions at midday UTC');
  eq('M ex-date', tvDate(1787745540), '2026-08-26');
  eq('M payment date', tvDate(1789127940), '2026-09-11');
  eq('null passes through', tvDate(null), null);
  eq('zero is not a date', tvDate(0), null);

  sec('tvQuoteFrom');
  eq('price + previous close from change_abs',
     tvQuoteFrom({ close: 21.8, change_abs: -0.5 }), { price: 21.8, prev: 22.3 });
  eq('flat day', tvQuoteFrom({ close: 46.75, change_abs: 0 }), { price: 46.75, prev: 46.75 });
  eq('missing change_abs still gives a price',
     tvQuoteFrom({ close: 10 }), { price: 10, prev: 10 });
  eq('no close → no quote', tvQuoteFrom({ close: null, change_abs: 1 }), null);
  eq('undefined row', tvQuoteFrom(undefined), null);

  sec('xdFromTvRow');
  {
    // the real M row that exposed the bug
    const mRow = {
      dividend_ex_date_upcoming: 1787745540, dividend_amount_upcoming: 0.400000006,
      dividend_payment_date_upcoming: 1789127940,
      dividend_ex_date_recent: 1778500740, dividend_amount_recent: 0.5
    };
    const it = xdFromTvRow('M', mRow, '2026-08-21');
    eq('M ex-date matches the SET announcement', it.xd, '2026-08-26');
    eq('M dps matches the SET announcement', Math.round(it.dps * 100) / 100, 0.4);
    eq('M payment date', it.pay, '2026-09-11');
    eq('M is confirmed, not a guess', it.conf, 'confirmed');
    eq('M is not a DR', it.isDR, false);
    eq('source is tagged', it.src, 'tv');
    eq('an announced XD already past is not "upcoming"',
       xdFromTvRow('M', mRow, '2026-08-27'), null);
    eq('nothing announced → no row',
       xdFromTvRow('PTT', { dividend_ex_date_upcoming: null, dividend_amount_upcoming: null }, TODAY), null);
    eq('absent row → no row', xdFromTvRow('PTT', undefined, TODAY), null);
  }
  {
    // a DR's own announcement is in baht per DR unit — usable, unlike the
    // underlying's foreign dividend
    const it = xdFromTvRow('LVMH01', {
      dividend_ex_date_upcoming: 1796126340, dividend_amount_upcoming: 0.0953999981,
      dividend_payment_date_upcoming: 1798677540
    }, '2026-08-21');
    eq('DR ex-date', it.xd, '2026-12-01');
    eq('DR is flagged as a DR', it.isDR, true);
    eq('DR figure is the native baht one', it.native, true);
    ok('DR row explains where the number came from', /DR/.test(it.note));
  }

  sec('xdEstCash — native DR baht IS usable, the underlying is not');
  eq('DR with its own baht figure multiplies out', xdEstCash(0.0954, 63000, true, true), 0.0954 * 63000);
  eq('DR falling back to the underlying stays null', xdEstCash(0.91, 63000, true, false), null);
  eq('plain stock unaffected by the new flag', xdEstCash(0.45, 6500, false, false), 2925);

  sec('buildXdRows — native DR now contributes cash');
  {
    const r = buildXdRows(
      [{ ticker: 'LVMH01', shares: 1000 }],
      { LVMH01: { xd: '2026-12-01', dps: 0.1, conf: 'confirmed', isDR: true, native: true } },
      '2026-08-21');
    eq('native DR shows baht per unit', r.up[0].dps, 0.1);
    eq('native DR cash', r.up[0].cash, 100);
    eq('native DR counts in the total', r.total, 100);
  }
  {
    const r = buildXdRows(
      [{ ticker: 'XIAOMI80', shares: 1000 }],
      { XIAOMI80: { xd: '2026-12-01', dps: 0.1, conf: 'estimated', isDR: true } },
      '2026-08-21');
    eq('non-native DR still shows no baht', r.up[0].dps, null);
    eq('non-native DR still contributes no cash', r.up[0].cash, null);
  }

  // ══════════════════ the M regression ══════════════════
  // A slot drifts a few days year to year. Keying on the raw mm-dd made the
  // 2023 date a slot of its own, and 23 Aug sorted ahead of the real 26 Aug.
  sec('xdProjectNext — drifting slots are ONE slot');
  eq('day of year', xdDayOfYear('2026-01-01'), 0);
  eq('day of year, later', xdDayOfYear('2026-08-26'), 237);
  eq('day of year, bad input', xdDayOfYear('nonsense'), null);
  eq('slot gap is direct', xdSlotGap(10, 20), 10);
  eq('slot gap wraps the year end', xdSlotGap(2, 362), 5);
  eq('make date', xdMakeDate(2027, '03-09'), '2027-03-09');
  eq('make date rolls 29 Feb in a common year', xdMakeDate(2027, '02-29'), '2027-03-01');
  {
    // M's actual ex-date history from Yahoo, and the day the user reported it
    const M_HISTORY = ['2020-08-24', '2021-05-10', '2022-05-10', '2022-08-23',
                       '2023-05-09', '2023-08-23', '2024-05-09', '2024-08-26',
                       '2025-05-07', '2025-08-26', '2026-05-11'];
    const p = xdProjectNext(M_HISTORY, '2026-08-21');
    eq('M projects onto the recent Aug slot, not the 2023 one', p.date, '2026-08-26');
    ok('basis cites the whole drifting slot', p.basis.indexOf('2025-08-26') >= 0);
    ok('basis does not present a lone stale year', p.basis.length > 1);
  }
  {
    const p = xdProjectNext(['2024-08-23', '2025-08-26', '2026-05-11'], '2026-08-21');
    eq('two Aug dates 3 days apart collapse into one slot', p.slot.length, 2);
  }
  eq('slots more than a month apart stay separate',
     xdProjectNext(['2025-03-12', '2025-09-09', '2026-03-10'], '2026-08-19').slot.length, 1);
  {
    const p = xdProjectNext(['2024-12-28', '2025-01-03', '2026-01-02'], '2026-08-21');
    eq('a slot straddling new year is not split', p.slot.length, 3);
    eq('and projects from its newest date', p.date, '2027-01-02');
  }
  {
    // PTT's real second-half history: Aug 28 → Oct 4 is a 37-day spread, and a
    // narrower window made the stale 2024-08-28 a slot of its own and let it win
    const PTT_HISTORY = ['2021-09-29', '2022-03-03', '2022-09-28', '2023-03-02',
                         '2023-10-04', '2024-02-29', '2024-08-28', '2025-03-06',
                         '2025-10-01', '2026-03-05'];
    const p = xdProjectNext(PTT_HISTORY, '2026-08-21');
    eq('PTT projects onto the drifted autumn slot, not the stale August one',
       p.date, '2026-10-01');
    ok('the August outlier is inside that slot, not beside it',
       p.slot.indexOf('2024-08-28') >= 0);
  }
  {
    // …but a quarterly payer's rounds are ~91 days apart and must stay separate
    const q = xdProjectNext(['2025-11-14', '2026-02-13', '2026-05-15', '2026-08-14'], '2026-08-21');
    eq('quarterly rounds are not merged', q.slot.length, 1);
    eq('quarterly picks the next round', q.date, '2026-11-14');
  }

  sec('xdSlotDps — a special dividend must not become the forecast');
  eq('median odd', xdMedian([1, 5, 3]), 3);
  ok('median even', Math.abs(xdMedian([4.61, 5.74]) - 5.175) < 1e-9);
  eq('median ignores nulls and zeros', xdMedian([0, null, 2, 4]), 3);
  eq('median of nothing', xdMedian([]), null);
  {
    // ADVANC's February slot, 27.41 being the one-off
    eq('the special is dropped, the latest ordinary one is used',
       xdSlotDps([4.24, 4.61, 5.74, 27.41]), 5.74);
    eq('a steadily growing slot just takes the latest',
       xdSlotDps([4.24, 4.61, 5.74, 6.89]), 6.89);
    eq('a single payment is its own estimate', xdSlotDps([0.5]), 0.5);
    eq('nothing usable', xdSlotDps([0, null]), null);
    eq('all specials (nothing survives the filter) still returns the latest',
       xdSlotDps([10, 30]), 30);
  }

  sec('xdShortDate / xdRowBadge — the chip next to the score');
  eq('this year drops the year', xdShortDate('2026-08-26', '2026-08-21'), '26 ส.ค.');
  eq('another year keeps a พ.ศ. year so it cannot be misread',
     xdShortDate('2027-02-27', '2026-08-21'), '27 ก.พ. 70');
  eq('january', xdShortDate('2026-01-05', '2026-08-21'), '5 ม.ค.');
  eq('december', xdShortDate('2026-12-01', '2026-08-21'), '1 ธ.ค.');
  eq('garbage in, nothing invented', xdShortDate('', '2026-08-21'), '');
  {
    const prevXd = S.xd;
    S.xd = { fetched_at: '2026-08-21T00:00:00Z', items: {
      AAA: { xd: '2026-08-26', dps: 0.4, pay: '2026-09-11', conf: 'confirmed' },
      BBB: { xd: '2026-10-01', dps: 0.9, conf: 'estimated' },
      SOON: { xd: '2026-08-23', dps: 1, conf: 'confirmed' },
      GONE: { xd: '2026-08-01', dps: 1, conf: 'confirmed' },   // already past
      NONE: { conf: 'none', note: 'ไม่พบข้อมูลวัน XD' }
    } };
    const badge = tk => xdRowBadge(tk, '2026-08-21');
    ok('confirmed prints the date plainly', /XD 26 ส\.ค\./.test(badge('AAA')), badge('AAA'));
    ok('confirmed is not marked as a guess', !/~/.test(badge('AAA')));
    ok('confirmed carries the announced amount in the tooltip',
       /0\.4 บาท\/หุ้น/.test(badge('AAA')) && /ยืนยันแล้ว/.test(badge('AAA')));
    ok('an estimate is prefixed with ~', /XD ~1 ต\.ค\./.test(badge('BBB')), badge('BBB'));
    ok('an estimate is muted, never urgent-coloured',
       /est/.test(badge('BBB')) && !/soon/.test(badge('BBB')));
    ok('within 7 days is highlighted', /soon/.test(badge('SOON')), badge('SOON'));
    eq('a date already past shows nothing', badge('GONE'), '');
    eq('a holding with no XD shows nothing', badge('NONE'), '');
    eq('a ticker not in the cache shows nothing', badge('NOSUCH'), '');
    S.xd = prevXd;
  }

  // ══════════════════ sorting the list by XD ══════════════════
  sec('xdSortDays / xdSortCmp');
  {
    const prevXd = S.xd;
    S.xd = { fetched_at: '2026-08-21T00:00:00Z', items: {
      SOON:  { xd: '2026-08-23', conf: 'confirmed' },   // 2 days
      MID:   { xd: '2026-10-01', conf: 'estimated' },   // 41 days
      FAR:   { xd: '2027-02-27', conf: 'estimated' },   // 190 days
      PAST:  { xd: '2026-08-01', conf: 'confirmed' },   // already gone
      EMPTY: { conf: 'none' }
    } };
    eq('days to a near date', xdSortDays('SOON', '2026-08-21'), 2);
    eq('days to a far date', xdSortDays('FAR', '2026-08-21'), 190);
    eq('a date already past is not a sort position', xdSortDays('PAST', '2026-08-21'), null);
    eq('no xd at all', xdSortDays('EMPTY', '2026-08-21'), null);
    eq('ticker not in the cache', xdSortDays('NOSUCH', '2026-08-21'), null);
    eq('today counts as 0, not missing', xdSortDays('PAST', '2026-08-01'), 0);
    S.xd = prevXd;
  }
  eq('nearer date wins ascending', xdSortCmp(2, 41, 1) < 0, true);
  eq('…and loses descending', xdSortCmp(2, 41, -1) > 0, true);
  eq('no-date sorts last ascending', xdSortCmp(null, 41, 1) > 0, true);
  eq('no-date STILL sorts last descending', xdSortCmp(null, 41, -1) > 0, true);
  eq('…from the other side too', xdSortCmp(41, null, -1) < 0, true);
  eq('two no-dates tie so the caller can break it', xdSortCmp(null, null, 1), 0);
  eq('equal days tie', xdSortCmp(5, 5, 1), 0);

  sec('renderXD');
  {
    const prevReg = S.registry, prevXd = S.xd;
    S.registry = { stocks: [{ ticker: 'CPF', shares: 6500 }, { ticker: 'MSFT80', shares: 63000 }] };
    S.xd = { fetched_at: '2026-08-19T10:00:00.000Z', items: {
      CPF: { xd: '2099-08-31', dps: 0.45, conf: 'confirmed' },
      MSFT80: { xd: '2099-08-20', conf: 'confirmed', isDR: true, sym: 'MSFT',
                note: 'อ้างอิง MSFT' }
    } };
    renderXD();
    const h = document.getElementById('xdContent').innerHTML;
    ok('renders the ticker', h.indexOf('CPF') !== -1);
    ok('renders the confirmed badge', h.indexOf('ยืนยันแล้ว') !== -1);
    ok('renders a baht total', h.indexOf('฿2,925') !== -1);
    ok('DR row renders without a baht amount', h.indexOf('฿28,530') === -1);
    ok('DR caveat is shown', h.indexOf('หุ้นแม่') !== -1);
    S.xd = null;
    renderXD();
    ok('empty state when never fetched',
       document.getElementById('xdContent').innerHTML.indexOf('ยังไม่ได้ดึงข้อมูล') !== -1);
    S.registry = prevReg; S.xd = prevXd;
  }

  // ══════════════════ XD strategy: tick, fees, tax, calc, screen ══════════════════
  sec('xdTickSize / xdSnap');
  eq('under 2 baht', xdTickSize(1.99), 0.01);
  eq('2–5', xdTickSize(2), 0.02);
  eq('5–10', xdTickSize(9.5), 0.05);
  eq('10–25', xdTickSize(23.8), 0.10);
  eq('25–100', xdTickSize(25), 0.25);
  eq('100–200', xdTickSize(105), 0.50);
  eq('200–400', xdTickSize(200), 1);
  eq('400 and up', xdTickSize(500), 2);
  // A tick-snapped price must be enterable, so it must survive the float
  // division that produced it — 9.1087/0.05 floors to 9.100000000000001 raw.
  eq('snap down lands on a real price', xdSnap(9.1087, 0.05, 'down'), 9.1);
  eq('snap up lands on a real price', xdSnap(9.1087, 0.05, 'up'), 9.15);
  eq('a price already on a tick does not move down', xdSnap(9.1, 0.05, 'down'), 9.1);
  eq('a price already on a tick does not move up', xdSnap(9.1, 0.05, 'up'), 9.1);
  eq('never more than 2 decimals', xdSnap(23.777, 0.1, 'down'), 23.7);

  sec('commRate — the fee is per leg, on the price');
  ok('0.15% base becomes 0.168% with fees + VAT',
     Math.abs(commRate(0.15) - 0.00168) < 1e-6, String(commRate(0.15)));
  ok('0.20% base becomes 0.2215%',
     Math.abs(commRate(0.20) - 0.0022149) < 1e-6, String(commRate(0.20)));
  ok('zero commission still carries the exchange fees',
     commRate(0) > 0, String(commRate(0)));

  sec('divTaxEffPct — 10% final is not always the cheapest');
  eq('final mode ignores the bracket', divTaxEffPct('final', 35, 20), 10);
  eq('filing at the 20% bracket costs nothing', divTaxEffPct('file', 20, 20), 0);
  eq('filing at 10% is a refund', divTaxEffPct('file', 10, 20), -12.5);
  eq('filing at 25% still beats the 10% final', divTaxEffPct('file', 25, 20), 6.25);
  eq('30% is where the final withholding wins', divTaxEffPct('file', 30, 20), 12.5);
  eq('filing at 35%', divTaxEffPct('file', 35, 20), 18.75);
  // A blank corporate rate falls back to the ordinary 20% rather than quietly
  // dropping the credit — which would overstate the tax and make selling look
  // better than it is. For a genuinely tax-free dividend (BOI), set the tax
  // itself to zero, not the corporate rate.
  eq('a blank corporate rate falls back to the ordinary 20%', divTaxEffPct('file', 30, 0), 12.5);
  eq('…and so does an out-of-range one', divTaxEffPct('file', 30, 100), 12.5);

  sec('xdCalc — the split that decides it');
  {
    // The worked example from the standalone calculator:
    // 1,000 × 23.80, dividend 0.45, buy back 22.40, 0.15% commission, 10% tax.
    const c = xdCalc({ shares: 1000, price: 23.80, dps: 0.45, buyback: 22.40,
                       commPct: 0.15, divTaxPct: 10 });
    ok('theoretical ex-price is P0 − D', Math.abs(c.px - 23.35) < 1e-9, String(c.px));
    ok('total gain matches the round trip',
       Math.abs(c.gain - 917.39) < 0.01, String(c.gain));
    // The whole point: at the TEXTBOOK price this trade loses money, so the
    // "certain" half must be negative. Q·D·(T−C) would say +44.24 instead.
    ok('the certain half is negative here',
       Math.abs(c.certain - (-34.21)) < 0.01, String(c.certain));
    ok('the bet half carries the rest',
       Math.abs(c.bet - 951.60) < 0.01, String(c.bet));
    ok('certain + bet reconstructs the gain exactly',
       Math.abs((c.certain + c.bet) - c.gain) < 1e-6,
       c.certain + ' + ' + c.bet + ' vs ' + c.gain);
    ok('buying back at the theoretical price gives exactly the certain half',
       Math.abs(xdCalc({ shares: 1000, price: 23.80, dps: 0.45, buyback: 23.35,
                         commPct: 0.15, divTaxPct: 10 }).gain - c.certain) < 1e-6);
    // Break-evens: at each one, the alternative ties with holding.
    ok('the buyback break-even ties with the dividend',
       Math.abs(xdCalc({ shares: 1000, price: 23.80, dps: 0.45, buyback: c.beBuyRaw,
                         commPct: 0.15, divTaxPct: 10 }).gain) < 1e-6);
    eq('…snapped down onto a tick', c.beBuy, 23.3);
    ok('selling at the sell break-even ties with holding', (function () {
      const q = 1000, C = commRate(0.15);
      const net = q * c.beSellRaw * (1 - C);
      return Math.abs(net - c.holdVal) < 1e-6;
    })());
    eq('…snapped up onto a tick', c.beSell, 23.8);
    eq('buffer is measured in ticks', c.bufferTicks, 9);
    eq('the sell ladder brackets the break-even', c.sellRows.length, 5);
    eq('the middle rung IS the break-even', c.sellRows[2].be, true);
    eq('the buy ladder runs deeper below', c.buyRows.length, 7);
    ok('a target far outside the ladder window is simply not marked',
       !c.buyRows.some(function (r) { return r.target; }));
  }
  {
    // M, the shape that passes the screen: 4.21% in one round.
    const c = xdCalc({ shares: 4000, price: 9.50, dps: 0.40, buyback: 9.05,
                       commPct: 0.15, divTaxPct: 10 });
    ok('a high-yield round makes the certain half positive',
       Math.abs(c.certain - 35.02) < 0.01, String(c.certain));
    ok('and the total still reconciles',
       Math.abs((c.certain + c.bet) - c.gain) < 1e-6);
    eq('tick comes from the price band', c.tick, 0.05);
    eq('break-even buyback', c.beBuy, 9.1);
    ok('a target inside the ladder window is flagged on its rung',
       c.buyRows.filter(function (r) { return r.target; })
        .every(function (r) { return r.price === 9.05; }) &&
       c.buyRows.some(function (r) { return r.target; }));
  }
  {
    // Filing at a low bracket makes the dividend worth MORE than face value,
    // so no buyback price can beat holding on the certain half.
    const c = xdCalc({ shares: 1000, price: 20, dps: 1, buyback: 19,
                       commPct: 0.15, divTaxPct: -12.5 });
    ok('a negative dividend tax can never make selling certain',
       c.certain < 0, String(c.certain));
  }
  eq('no shares → no answer', xdCalc({ shares: 0, price: 10, dps: 1 }), null);
  eq('no price → no answer', xdCalc({ shares: 100, price: 0, dps: 1 }), null);
  ok('no buyback target is still a valid calculation', (function () {
    const c = xdCalc({ shares: 100, price: 10, dps: 0.5, commPct: 0.15, divTaxPct: 10 });
    return c && c.gain === null && c.bet === null && c.certain != null && c.beBuy > 0;
  })());

  sec('xdScreen — the zero-input verdict');
  {
    const cfg = { C: commRate(0.15), divTaxPct: 10 };
    const go = xdScreen({ shares: 4000, price: 9.5, dps: 0.4, conf: 'confirmed' }, cfg);
    eq('a 4.21% round clears the bar', go.state, 'go');
    ok('…because it beats the threshold', go.yieldPct > go.threshPct,
       go.yieldPct + ' vs ' + go.threshPct);
    ok('the threshold is 2C/T = 3.36%', Math.abs(go.threshPct - 3.36) < 0.01,
       String(go.threshPct));
    const hold = xdScreen({ shares: 1000, price: 24.65, dps: 0.35, conf: 'confirmed' }, cfg);
    eq('a 1.42% round does not', hold.state, 'hold');
    ok('and its certain half is negative', hold.certain < 0, String(hold.certain));
    // A guess is not a small answer, it is no answer — it must never be graded
    // on the same scale as an announcement, in EITHER direction.
    eq('an estimated row is never graded',
       xdScreen({ shares: 4000, price: 9.5, dps: 0.4, conf: 'estimated' }, cfg).state,
       'unannounced');
    eq('…not even when it would fail',
       xdScreen({ shares: 1000, price: 24.65, dps: 0.35, conf: 'estimated' }, cfg).state,
       'unannounced');
    // A DR with no baht figure of its own must not read as 0% and get graded.
    eq('no dps → no data', xdScreen({ shares: 100, price: 10, dps: null, conf: 'confirmed' }, cfg).state, 'nodata');
    eq('no price → no data', xdScreen({ shares: 100, price: 0, dps: 1, conf: 'confirmed' }, cfg).state, 'nodata');
    eq('no dps → no tax figure either',
       xdScreen({ shares: 100, price: 10, dps: null, conf: 'confirmed' }, cfg).divTax, null);
    const neg = xdScreen({ shares: 1000, price: 20, dps: 1, conf: 'confirmed' },
                         { C: commRate(0.15), divTaxPct: -12.5 });
    eq('a refunded dividend can never say "go"', neg.state, 'hold');
    eq('…and has no threshold to show', neg.threshPct, null);
    ok('…and the tax column shows the refund as negative', neg.divTax < 0, String(neg.divTax));
  }

  sec('xdSettings — what the app calculates with');
  {
    const prev = S.assetReg;
    S.assetReg = { settings: {} };
    eq('commission defaults to 0.15%', xdSettings().commPct, 0.15);
    eq('dividend tax defaults to the 10% withholding', xdSettings().divTaxPct, 10);
    eq('mode defaults to final', xdSettings().mode, 'final');
    S.assetReg = { settings: { comm_pct: 0.25, div_tax_mode: 'file', tax_bracket: 10, corp_tax: 20 } };
    eq('a saved commission is used', xdSettings().commPct, 0.25);
    eq('filing mode is honoured', xdSettings().divTaxPct, -12.5);
    S.assetReg = { settings: { comm_pct: 0 } };
    eq('a zero commission falls back to the default rather than being free',
       xdSettings().commPct, 0.15);
    S.assetReg = prev;
  }

  sec('buildXdRows — screening + plans');
  {
    const prevReg = S.registry, prevPlans = S.xdPlans, prevAsset = S.assetReg;
    S.assetReg = { settings: {} };
    S.xdPlans = {};
    const stocks = [
      { ticker: 'M', shares: 4000, current_price: 9.5 },
      { ticker: 'BDMS', shares: 1000, current_price: 24.65 },
      { ticker: 'LVMH01', shares: 500, current_price: 40 }
    ];
    const items = {
      M: { xd: '2099-09-04', dps: 0.40, conf: 'confirmed' },
      BDMS: { xd: '2099-09-08', dps: 0.35, conf: 'confirmed' },
      LVMH01: { xd: '2099-09-15', dps: 3, conf: 'estimated', isDR: true, native: false }
    };
    let r = buildXdRows(stocks, items, '2099-09-01');
    eq('rows carry the market price', r.up[0].price, 9.5);
    eq('the high-yield round is flagged', r.up[0].scr.state, 'go');
    eq('the low-yield one is not', r.up[1].scr.state, 'hold');
    eq('a DR with no baht figure of its own has nothing to screen',
       r.up[2].scr.state, 'nodata');
    ok('the dividend tax total is real money',
       Math.abs(r.tax - (4000 * 0.4 * 0.1 + 1000 * 0.35 * 0.1)) < 1e-9, String(r.tax));
    eq('with no plans the two totals agree', r.total, r.totalAll);

    // A row you have planned to sell out of will not pay you.
    S.xdPlans = { M: { ticker: 'M', sell: 9.5, buyback: 9.05, dps: 0.4, shares: 4000, xd: '2099-09-04' } };
    r = buildXdRows(stocks, items, '2099-09-01');
    ok('the plan is attached to its row', !!r.up[0].plan);
    eq('a planned row drops out of the expected total', r.total, 350);
    eq('…but the untouched total still shows what it gives up', r.totalAll, 1950);
    eq('…and its tax stops counting too', r.tax, 35);
    S.registry = prevReg; S.xdPlans = prevPlans; S.assetReg = prevAsset;
  }

  sec('renderXD — screening column');
  {
    const prevReg = S.registry, prevXd = S.xd, prevPlans = S.xdPlans,
          prevAsset = S.assetReg, prevXdc = S.xdc;
    S.assetReg = { settings: {} };
    S.xdPlans = {}; S.xdc = null;
    S.registry = { stocks: [
      { ticker: 'M', shares: 4000, current_price: 9.5 },
      { ticker: 'BDMS', shares: 1000, current_price: 24.65 }
    ] };
    S.xd = { fetched_at: '2026-08-19T10:00:00.000Z', items: {
      M: { xd: '2099-09-04', dps: 0.40, conf: 'confirmed' },
      BDMS: { xd: '2099-09-08', dps: 0.35, conf: 'confirmed' }
    } };
    renderXD();
    let h = document.getElementById('xdContent').innerHTML;
    ok('the yield column is printed', h.indexOf('4.21%') !== -1);
    ok('a passing row says so', h.indexOf('คิดต่อได้') !== -1);
    ok('a failing row says hold', h.indexOf('ถือดีกว่า') !== -1);
    ok('the confirmed badge survived the new columns', h.indexOf('ยืนยันแล้ว') !== -1);
    ok('the threshold is spelled out in the caption', h.indexOf('3.36%') !== -1);
    ok('every row offers the calculator', h.indexOf('openXdCalc') !== -1);

    // A planned row is struck out of the total and says why.
    S.xdPlans = { M: { ticker: 'M', sell: 9.5, buyback: 9.05, dps: 0.4, shares: 4000, xd: '2099-09-04' } };
    renderXD();
    h = document.getElementById('xdContent').innerHTML;
    ok('the plan is shown on the row', h.indexOf('📌 แผน') !== -1);
    ok('and the total explains what it excludes', h.indexOf('ไม่รวมตัวที่ตั้งแผนขาย') !== -1);

    S.xdPlans = {};
    S.xd.items.BDMS.conf = 'estimated';
    renderXD();
    // Scoped to the row itself: the footnote text mentions every pill name, so
    // searching the whole panel would pass no matter what the row rendered.
    const bdmsPills = [].slice.call(document.querySelectorAll('#xdContent tbody tr'))
      .filter(function (tr) { return tr.textContent.indexOf('BDMS') === 0; })
      .map(function (tr) { return tr.querySelector('.xd-pills').textContent.trim(); })[0];
    eq('an estimated row carries the คาดการณ์ badge and no verdict beside it',
       bdmsPills, 'คาดการณ์');

    S.registry = prevReg; S.xd = prevXd; S.xdPlans = prevPlans;
    S.assetReg = prevAsset; S.xdc = prevXdc;
  }

  sec('XD Calculator screen — the standalone layout, prefilled');
  {
    const prevReg = S.registry, prevXd = S.xd, prevPlans = S.xdPlans,
          prevAsset = S.assetReg, prevXdc = S.xdc;
    S.assetReg = { settings: {} };
    S.xdPlans = {}; S.xdc = null;
    S.registry = { stocks: [
      { ticker: 'M', shares: 4000, current_price: 9.5 },
      { ticker: 'BDMS', shares: 1000, current_price: 24.65 }
    ] };
    S.xd = { fetched_at: '2026-08-19T10:00:00.000Z', items: {
      M: { xd: '2099-09-04', pay: '2099-09-12', dps: 0.40, conf: 'confirmed' },
      BDMS: { xd: '2099-09-08', dps: 0.35, conf: 'estimated' }
    } };
    try { localStorage.removeItem(XDC_KEY); } catch (e) {}

    openXdCalc('M');
    ok('the screen opens',
       !document.getElementById('xdCalcModal').classList.contains('hidden'));
    eq('…titled for the stock it was opened from',
       document.getElementById('xdcTitle').textContent, '🧮 XD Calculator — M');

    // Every block of the standalone file has to be here, in order.
    const screen = document.getElementById('xdCalcModal').textContent;
    ['ข้อมูลนำเข้า', 'ค่าธรรมเนียม & ภาษี', 'คุ้มทุนซื้อคืน', 'คุ้มทุนราคาขาย',
     'ขายขาด — ไล่ราคาขาย', 'ขาย + ซื้อคืน — ไล่ราคาซื้อคืน', 'แยกที่มาของกำไร',
     'เกือบแน่นอน', 'เดิมพันราคา', 'ไม่ใช่คำแนะนำการลงทุน'].forEach(function (block) {
      ok('the screen has the "' + block + '" block', screen.indexOf(block) !== -1);
    });
    ok('the broker preset is offered', !!document.getElementById('xdcPre'));
    eq('…seeded from the saved rate', document.getElementById('xdcPre').value, '0.15');

    // Prefilled from the portfolio, not from thin air.
    eq('shares come from the holding', document.getElementById('xdc_shares').value, '4000');
    eq('price comes from the market', document.getElementById('xdc_price').value, '9.5');
    eq('dividend comes from the announcement', document.getElementById('xdc_dps').value, '0.4');
    eq('the buyback seeds one tick below break-even',
       document.getElementById('xdc_buyback').value, '9.05');
    eq('commission seeds from the saved rate', document.getElementById('xdc_comm').value, '0.15');
    eq('tax seeds from the saved mode', document.getElementById('xdc_tax').value, '10');
    ok('the ex-date is shown so you know which round this is',
       document.getElementById('xdcForm').textContent.indexOf('2099-09-04') !== -1);
    ok('the verdict is rendered',
       document.getElementById('xdcResult').textContent.indexOf('ดีกว่าถือปันผล 235.35') !== -1);
    ok('both break-even tiles carry their raw price too',
       document.getElementById('xdcResult').innerHTML.indexOf('9.1087') !== -1);

    // Typing must not replace the field being typed into.
    const before = document.getElementById('xdc_buyback');
    xdcSet('buyback', '8.90');
    ok('the input element survives a recalculation',
       document.getElementById('xdc_buyback') === before);
    ok('…and the result still updated',
       document.getElementById('xdcResult').textContent.indexOf('8.90') !== -1);

    // Fee and tax are per-scenario: changing them here must not touch the
    // settings the XD table and the trade book run on.
    // A BOI dividend is the reason this field is editable at all: tax 0 turns
    // the certain half from +35.02 into −124.98, which is the whole answer.
    ok('at 10% the certain half is positive',
       document.getElementById('xdcResult').textContent.indexOf('+35.02') !== -1);
    xdcSet('tax', '0');
    eq('a one-off tax change does not write back to the settings',
       xdSettings().divTaxPct, 10);
    ok('…but this screen really recalculates with it',
       document.getElementById('xdcResult').textContent.indexOf('−124.98') !== -1,
       document.getElementById('xdcResult').textContent.slice(0, 200));
    xdcSet('tax', '10');
    xdcPreset('0.25');
    eq('picking a preset fills the commission box',
       document.getElementById('xdc_comm').value, '0.25');
    eq('…and the calculation actually uses it',
       document.getElementById('xdcCeff').textContent, '0.275%');
    eq('…without touching the saved rate', xdSettings().commPct, 0.15);
    xdcSet('comm', '0.15');
    eq('typing a commission by hand also reaches the calculation',
       document.getElementById('xdcCeff').textContent, '0.168%');

    // Switching stock starts that sheet from the portfolio, not from the
    // numbers left in it from last time.
    xdcSet('shares', '111');
    xdcPick('BDMS');
    xdcPick('M');
    eq('coming back to a stock re-reads the portfolio, not the old sheet',
       document.getElementById('xdc_shares').value, '4000');
    xdcPick('BDMS');
    eq('the picker switches stock', document.getElementById('xdc_shares').value, '1000');
    eq('…with that stock\'s price', document.getElementById('xdc_price').value, '24.65');
    eq('…and the title follows',
       document.getElementById('xdcTitle').textContent, '🧮 XD Calculator — BDMS');
    ok('an estimated round is labelled as not yet announced',
       document.getElementById('xdcForm').textContent.indexOf('คาดการณ์') !== -1);
    ok('…and cannot be turned into a plan',
       document.getElementById('xdcResult').innerHTML.indexOf('xdSavePlan') === -1);

    // Manual mode: no stock, your own numbers, remembered across reloads.
    xdcPick(XDC_MANUAL);
    eq('manual mode drops the stock from the title',
       document.getElementById('xdcTitle').textContent, '🧮 XD Calculator');
    xdcSet('shares', '2500');
    xdcSet('price', '23.80');
    xdcSet('dps', '0.45');
    xdcSet('buyback', '22.40');
    ok('manual numbers are remembered for next time',
       JSON.parse(localStorage.getItem(XDC_KEY) || '{}').shares === '2500');
    S.xdc = null;                       // as if the app had been reloaded
    xdcLoadManual();
    eq('…and come back', xdcValues(XDC_MANUAL).shares, 2500);
    eq('…all of them', xdcValues(XDC_MANUAL).buyback, 22.4);

    // The nav button opens the same screen with no stock attached.
    S.xdc = null;
    openXdCalc();
    eq('the navbar entry lands in manual mode',
       document.getElementById('xdcTitle').textContent, '🧮 XD Calculator');
    ok('…still restoring what you last typed',
       document.getElementById('xdc_shares').value === '2500');

    // Opening from a row again re-reads the live portfolio rather than
    // reusing whatever was in that sheet before.
    openXdCalc('M');
    xdcSet('price', '1.23');
    eq('a typed price holds while the screen is open',
       xdcValues('M').price, 1.23);
    S.registry.stocks[0].current_price = 9.75;
    openXdCalc('M');
    eq('but reopening from a row refreshes it from the portfolio',
       document.getElementById('xdc_price').value, '9.75');

    closeM('xdCalcModal');
    try { localStorage.removeItem(XDC_KEY); } catch (e) {}
    S.registry = prevReg; S.xd = prevXd; S.xdPlans = prevPlans;
    S.assetReg = prevAsset; S.xdc = prevXdc;
  }

  sec('plans — saving, the alert it creates, and surviving a reload');
  {
    const prevReg = S.registry, prevXd = S.xd, prevPlans = S.xdPlans, prevAlerts = S.alerts,
          prevAsset = S.assetReg, prevXdc = S.xdc,
          prevOffline = S.offline;
    S.offline = true;                      // keep every save local to this page
    S.assetReg = { settings: {} };
    S.alerts = { version: 1, rules: [] };
    S.xdPlans = {}; S.xdc = null;
    S.registry = { stocks: [{ ticker: 'M', shares: 4000, current_price: 9.5 }] };
    S.xd = { fetched_at: '2026-08-29T00:00:00.000Z',
             items: { M: { xd: '2099-09-04', dps: 0.4, conf: 'confirmed' } } };

    openXdCalc('M');
    await xdSavePlan('M');
    const pl = xdPlanFor('M');
    ok('the plan is stored under the ticker', !!pl);
    eq('…with the sell price from the panel', (pl || {}).sell, 9.5);
    eq('…and the buyback target', (pl || {}).buyback, 9.05);
    eq('…and the ex-date it belongs to', (pl || {}).xd, '2099-09-04');
    eq('an alert is created for the buyback price', S.alerts.rules.length, 1);
    eq('…of the right kind', S.alerts.rules[0].type, 'price_below');
    eq('…at the target', S.alerts.rules[0].value, 9.05);
    ok('…tagged as belonging to an XD plan', S.alerts.rules[0].xdPlan === true);

    // Re-planning at a new target must MOVE the alert, not stack another one.
    xdcSet('buyback', '8.90');
    await xdSavePlan('M');
    eq('re-planning does not stack a second alert', S.alerts.rules.length, 1);
    eq('…it moves the existing one', S.alerts.rules[0].value, 8.9);
    eq('…and the plan follows', (xdPlanFor('M') || {}).buyback, 8.9);

    // A rule you made yourself for the same stock is not the plan's rule.
    S.alerts.rules.push({ id: 'mine', ticker: 'M', type: 'price_below', value: 7, enabled: true });
    xdcSet('buyback', '9.00');
    await xdSavePlan('M');
    eq('a hand-made rule for the same stock is left alone', S.alerts.rules.length, 2);
    eq('…and keeps its own value',
       (S.alerts.rules.find(function (r) { return r.id === 'mine'; }) || {}).value, 7);

    // The plan rides in the same cache as the XD items, so a reload keeps it.
    xdSaveCache();
    const prevMem = S.xd;
    S.xd = null; S.xdPlans = null;
    xdLoadCache();
    eq('a reload restores the plan', (xdPlanFor('M') || {}).buyback, 9);
    eq('…and the XD items with it', ((S.xd || {}).items || {}).M.xd, '2099-09-04');
    S.xd = prevMem;

    // Refetching XD data must not wipe the plans stored beside it.
    xdSaveCache();
    ok('a refetch keeps the plans in the cache',
       ((JSON.parse(localStorage.getItem(XD_KEY) || '{}').plans || {}).M || {}).buyback === 9);

    xdClearPlan('M');
    eq('clearing removes the plan', xdPlanFor('M'), null);
    ok('…and says the alert is still yours to delete',
       S.alerts.rules.some(function (r) { return r.xdPlan; }));

    try { localStorage.removeItem(XD_KEY); } catch (e) {}
    S.registry = prevReg; S.xd = prevXd; S.xdPlans = prevPlans; S.alerts = prevAlerts;
    closeM('xdCalcModal');
    S.assetReg = prevAsset; S.xdc = prevXdc; S.offline = prevOffline;
  }

  sec('fee & tax settings — the form round-trip');
  {
    const prevAsset = S.assetReg, prevOffline = S.offline, prevOpen = S.xdSetOpen,
          prevReg = S.registry, prevXd = S.xd;
    S.offline = true;
    S.assetReg = { version: 1, assets: [], snapshots: [], settings: {} };
    S.registry = { stocks: [] };
    S.xd = { fetched_at: null, items: {} };
    S.xdSetOpen = true;
    renderXD();
    ok('the settings form is rendered when opened',
       !!document.getElementById('xdSetComm'));
    document.getElementById('xdSetComm').value = '0.25';
    document.getElementById('xdSetMode').value = 'file';
    xdSetModeChange();
    ok('the bracket field appears in filing mode',
       !document.getElementById('xdSetBracketGroup').classList.contains('hidden'));
    document.getElementById('xdSetBracket').value = '10';
    document.getElementById('xdSetCorp').value = '20';
    xdSetModeChange();
    ok('the preview shows the refund before you save',
       document.getElementById('xdSetPreview').innerHTML.indexOf('-12.50%') !== -1 ||
       document.getElementById('xdSetPreview').innerHTML.indexOf('−12.50%') !== -1,
       document.getElementById('xdSetPreview').innerHTML);
    await xdSaveSettingsForm();
    eq('the commission is persisted', S.assetReg.settings.comm_pct, 0.25);
    eq('the mode is persisted', S.assetReg.settings.div_tax_mode, 'file');
    eq('the bracket is persisted', S.assetReg.settings.tax_bracket, 10);
    eq('and the app now calculates with a negative dividend tax',
       xdSettings().divTaxPct, -12.5);
    // The same field feeds the year report's tax credit, so it must not fork.
    eq('the corporate rate is the one the year report uses',
       S.assetReg.settings.corp_tax, 20);
    S.assetReg = prevAsset; S.offline = prevOffline; S.xdSetOpen = prevOpen;
    S.registry = prevReg; S.xd = prevXd;
  }

  sec('xd_repurchase alert — a plan left hanging after the ex-date');
  {
    const prevAlerts = S.alerts, prevPlans = S.xdPlans, prevLog = S.tradeLog, prevReg = S.registry;
    S.registry = { stocks: [{ ticker: 'M', shares: 0, current_price: 9 }] };
    const past = new Date(Date.now() - 10 * 86400000).toISOString().split('T')[0];
    S.xdPlans = { M: { ticker: 'M', sell: 9.5, buyback: 9.05, xd: past } };
    S.tradeLog = { trades: [] };
    S.alerts = { rules: [{ id: 'r1', ticker: '', type: 'xd_repurchase', value: 3, enabled: true }] };
    let res = evalAlertRules();
    eq('an unbought plan past its ex-date fires', res[0].hit, true);
    ok('and names the stock', res[0].detail.indexOf('M') !== -1, res[0].detail);

    S.tradeLog = { trades: [{ id: 't1', date: past, ticker: 'M', type: 'buy', qty: 4000, price: 9.05 }] };
    eq('a recorded buy back clears it', evalAlertRules()[0].hit, false);

    // A buy from BEFORE the ex-date is not the repurchase.
    S.tradeLog = { trades: [{ id: 't2', date: '2000-01-01', ticker: 'M', type: 'buy', qty: 4000, price: 9.05 }] };
    eq('an old buy does not count as the repurchase', evalAlertRules()[0].hit, true);

    // Inside the grace period it stays quiet.
    S.alerts.rules[0].value = 30;
    eq('inside the grace window it stays quiet', evalAlertRules()[0].hit, false);

    S.alerts.rules[0].value = 3;
    S.xdPlans = {};
    eq('no plans, nothing to chase', evalAlertRules()[0].hit, false);
    S.alerts = prevAlerts; S.xdPlans = prevPlans; S.tradeLog = prevLog; S.registry = prevReg;
  }

  sec('trade form — the commission fills itself in');
  {
    const prevLog = S.tradeLog, prevReg = S.registry, prevAsset = S.assetReg;
    S.assetReg = { settings: { comm_pct: 0.15 } };
    S.registry = { stocks: [{ ticker: 'M', shares: 0, avg_cost: 0 }] };
    S.tradeLog = { trades: [] };
    openTrades('M');
    openTradeForm();
    const qty = document.getElementById('tfQty'), price = document.getElementById('tfPrice'),
          fee = document.getElementById('tfFee');
    qty.value = '4000'; price.value = '9.5';
    updateTradeFee();
    ok('the fee is computed from the saved broker rate',
       Math.abs(+fee.value - 4000 * 9.5 * commRate(0.15)) < 0.01, fee.value);
    // Once you correct it by hand, the app must stop overwriting your number.
    fee.value = '50'; fee.dataset.touched = '1';
    price.value = '10';
    updateTradeFee();
    eq('a hand-typed fee is never overwritten', fee.value, '50');
    // Dividends have no commission leg at all.
    fee.dataset.touched = '0';
    document.getElementById('tfType').value = 'div';
    updateTradeFee();
    eq('a dividend row is left alone', fee.value, '50');
    closeTradeForm();
    S.tradeLog = prevLog; S.registry = prevReg; S.assetReg = prevAsset;
  }

  // ══════════════════ net worth: icons, groups, donut legend ══════════════════
  sec('nwIconFor');
  eq('crypto category', nwIconFor('Crypto'), '🪙');
  eq('thai crypto', nwIconFor('คริปโต'), '🪙');
  eq('cash', nwIconFor('Cash / เงินฝาก'), '💵');
  eq('gold', nwIconFor('Gold / ทอง'), '🥇');
  eq('fund', nwIconFor('Fund / กองทุน'), '📊');
  eq('property', nwIconFor('Property / อสังหาฯ'), '🏠');
  eq('insurance', nwIconFor('ประกันชีวิต'), '🛡️');
  eq('car', nwIconFor('รถยนต์'), '🚗');
  eq('loan', nwIconFor('Loan / สินเชื่อ'), '💳');
  // Debt keywords win over the noun they attach to — a housing loan is a debt.
  eq('housing loan is not a house', nwIconFor('สินเชื่อบ้าน'), '💳');
  eq('case insensitive', nwIconFor('BITCOIN'), '🪙');
  eq('unknown asset falls back', nwIconFor('ของอย่างอื่น'), '💎');
  eq('unknown liability falls back', nwIconFor('อย่างอื่น', 'liability'), '💳');
  eq('empty', nwIconFor(''), '💎');
  eq('asset icon reads name too', nwAssetIcon({ name: 'ทองคำแท่ง', cat: 'อื่นๆ' }), '🥇');
  eq('asset icon reads ticker too', nwAssetIcon({ name: 'เหรียญ A', cat: 'อื่นๆ', ticker: 'ETH' }), '🪙');
  eq('asset icon prefers category match', nwAssetIcon({ name: 'ก้อนที่ 1', cat: 'Crypto' }), '🪙');

  sec('nwByCat');
  {
    const A = [
      { id: 'x1', cat: 'Crypto', qty: 2, manual_price: 100, price_mode: 'manual' },
      { id: 'x2', cat: 'Cash', qty: 1, manual_price: 900, price_mode: 'manual' },
      { id: 'x3', cat: 'Crypto', qty: 1, manual_price: 500, price_mode: 'manual' },
      { id: 'x4', qty: 1, manual_price: 50, price_mode: 'manual' }
    ];
    const g = nwByCat(A);
    eq('biggest category first', g.map(c => c.cat), ['Cash', 'Crypto', 'อื่นๆ']);
    eq('category sums', g.map(c => c.sum), [900, 700, 50]);
    eq('items inside sorted by value', g[1].list.map(a => a.id), ['x3', 'x1']);
    eq('blank category buckets to อื่นๆ', g[2].list.length, 1);
    eq('no assets', nwByCat([]), []);
  }

  sec('renderNetWorth — collapsible groups');
  {
    const prevReg = S.registry, prevAsset = S.assetReg, prevOpen = S.nwOpen, prevView = S.view;
    S.registry = { stocks: [{ ticker: 'CPF', shares: 1000, avg_cost: 20, current_price: 25, thesis_status: '🟢' }] };
    S.assetReg = {
      version: 1, snapshots: [], settings: { usdthb_override: 35 },
      assets: [
        { id: 'a1', kind: 'asset', cat: 'Crypto', name: 'Bitcoin', ticker: 'BTC', price_mode: 'auto', fetched_price: 100, qty: 10, price_cur: 'USD' },
        { id: 'a2', kind: 'asset', cat: 'Cash / เงินฝาก', name: 'บัญชีออมทรัพย์', price_mode: 'manual', manual_price: 50000, qty: 1, price_cur: 'THB' },
        { id: 'a3', kind: 'asset', cat: 'Cash / เงินฝาก', name: 'ฝากประจำ', price_mode: 'manual', manual_price: 25000, qty: 1, price_cur: 'THB' },
        { id: 'a4', kind: 'liability', cat: 'Loan / สินเชื่อ', name: 'สินเชื่อบ้าน', price_mode: 'manual', manual_price: 20000, qty: 1, price_cur: 'THB' }
      ]
    };
    S.nwOpen = {};
    renderNetWorth();
    const lists = document.getElementById('nwLists');
    const grps = () => [...lists.querySelectorAll('.nw-grp')];

    eq('one group per kind', grps().length, 4);
    eq('groups ordered: stocks, biggest category first, debts last',
       grps().map(g => g.dataset.key), ['stocks', 'cat:Cash / เงินฝาก', 'cat:Crypto', 'liab']);
    eq('everything starts collapsed', grps().filter(g => g.classList.contains('open')).length, 0);

    const cash = grps()[1];
    ok('group header shows the group value', cash.innerHTML.indexOf('฿75,000') !== -1);
    ok('group header shows how many items', cash.innerHTML.indexOf('2 รายการ') !== -1);
    ok('group header shows a percent', cash.innerHTML.indexOf('>56%<') !== -1);
    ok('group header shows the category icon', cash.innerHTML.indexOf('💵') !== -1);
    ok('debt group is marked and negative', grps()[3].className.indexOf('liab') !== -1 && grps()[3].innerHTML.indexOf('−฿20,000') !== -1);
    ok('rows carry a per-asset icon', grps()[2].innerHTML.indexOf('nw-row-ic">🪙') !== -1);

    // one tap on a header opens just that group
    cash.querySelector('.nw-grp-h').click();
    eq('tap expands only that group', grps().filter(g => g.classList.contains('open')).map(g => g.dataset.key), ['cat:Cash / เงินฝาก']);
    eq('open state is remembered', Object.keys(S.nwOpen), ['cat:Cash / เงินฝาก']);
    ok('expanded group lists its items', cash.querySelectorAll('.nw-grp-b .nw-row').length === 2);
    cash.querySelector('.nw-grp-h').click();
    eq('tapping again collapses it', S.nwOpen, {});

    // expand all / collapse all
    const btn = document.getElementById('nwExpandBtn');
    eq('button starts as expand-all', btn.textContent, '⊕ ขยายทั้งหมด');
    btn.click();
    eq('expand all opens every group', grps().filter(g => g.classList.contains('open')).length, 4);
    eq('button flips to collapse-all', btn.textContent, '⊖ ยุบทั้งหมด');
    btn.click();
    eq('collapse all closes every group', grps().filter(g => g.classList.contains('open')).length, 0);
    eq('button flips back', btn.textContent, '⊕ ขยายทั้งหมด');

    // a half-open list still offers "expand all"
    grps()[0].querySelector('.nw-grp-h').click();
    eq('partly open still offers expand-all', btn.textContent, '⊕ ขยายทั้งหมด');
    renderNetWorth();
    eq('re-render keeps what was expanded', grps().filter(g => g.classList.contains('open')).map(g => g.dataset.key), ['stocks']);
    S.nwOpen = {};
    renderNetWorth();

    sec('donut legend — value + percent + icon');
    const parts = nwAllocParts(netWorthTotals(), S.assetReg.assets.filter(a => a.kind !== 'liability'));
    eq('slices are stock + one per category, biggest first', parts.map(p => p.label), ['Cash / เงินฝาก', 'Crypto', 'หุ้น (พอร์ต SET/DR)']);
    eq('slice values', parts.map(p => p.v), [75000, 35000, 25000]);
    eq('slices carry icons', parts.map(p => p.icon), ['💵', '🪙', '⚔️']);
    eq('slices know where they point', parts.map(p => p.act), ['cat:Cash / เงินฝาก', 'cat:Crypto', 'stocks']);
    const leg = document.getElementById('nwAllocLegend');
    ok('legend renders a row per slice', leg.querySelectorAll('.dn-li').length === 3);
    ok('legend prints baht values', leg.innerHTML.indexOf('฿75,000') !== -1 && leg.innerHTML.indexOf('฿25,000') !== -1);
    ok('legend prints percents', leg.innerHTML.indexOf('55.6%') !== -1);
    ok('legend prints icons', leg.innerHTML.indexOf('💵') !== -1 && leg.innerHTML.indexOf('⚔️') !== -1);
    ok('legend percents add up to 100', (() => {
      const ps = [...leg.querySelectorAll('.dn-pct')].map(e => parseFloat(e.textContent));
      return Math.abs(ps.reduce((a, b) => a + b, 0) - 100) < 0.2;
    })());
    ok('legend entries are tappable', leg.querySelector('.dn-li').getAttribute('data-act') !== null);
    // the stock donut on the หุ้น tab uses the same legend
    eq('stock slices', allocParts(portfolioTotals().held).map(p => [p.label, p.v, p.icon, p.act]), [['CPF', 25000, '🟢', 'CPF']]);
    eq('legend html carries value and percent',
       donutLegendHtml([{ label: 'A', icon: '🪙', v: 25 }, { label: 'B', icon: '💵', v: 75 }], 100, 'x')
         .match(/(฿25|฿75|25\.0%|75\.0%)/g), ['฿25', '25.0%', '฿75', '75.0%']);

    sec('ทรัพย์สินอื่น breakdown');
    renderNwBreakdown('assets');
    let bh = document.getElementById('nwBreakBody').innerHTML;
    ok('title names the summary', document.getElementById('nwBreakTitle').textContent.indexOf('ทรัพย์สินอื่น') !== -1);
    ok('total of ทรัพย์สินอื่น (stocks excluded)', bh.indexOf('฿110,000') !== -1);
    ok('every kind is listed', bh.indexOf('Cash / เงินฝาก') !== -1 && bh.indexOf('Crypto') !== -1);
    ok('kind values', bh.indexOf('฿75,000') !== -1 && bh.indexOf('฿35,000') !== -1);
    ok('kind share of ทรัพย์สินอื่น', bh.indexOf('68.2%') !== -1);
    ok('items inside each kind', bh.indexOf('บัญชีออมทรัพย์') !== -1 && bh.indexOf('฿50,000') !== -1);
    ok('debts are not counted here', bh.indexOf('สินเชื่อบ้าน') === -1);
    ok('footer puts it next to หุ้น', bh.indexOf('฿135,000') !== -1);
    // 110k of 135k gross — measured against total assets, so it can never top 100%
    ok('header shares against total assets', bh.indexOf('81.5%') !== -1);
    ok('items link back to editing', bh.indexOf('nwBreakEdit') !== -1);
    renderNwBreakdown('liab');
    bh = document.getElementById('nwBreakBody').innerHTML;
    ok('debt view totals debts', bh.indexOf('−฿20,000') !== -1);
    ok('debt view lists the debt', bh.indexOf('สินเชื่อบ้าน') !== -1);
    ok('debt view drops assets', bh.indexOf('บัญชีออมทรัพย์') === -1);
    S.assetReg.assets = [];
    renderNwBreakdown('assets');
    ok('empty state', document.getElementById('nwBreakBody').innerHTML.indexOf('ยังไม่มี') !== -1);

    S.registry = prevReg; S.assetReg = prevAsset; S.nwOpen = prevOpen; S.view = prevView;
    document.getElementById('nwLists').innerHTML = '';
    document.getElementById('nwDash').innerHTML = '';
  }

  // ══════════════════ asset-category tabs ══════════════════
  sec('asset-category tabs — category keys');
  eq('same key whatever the case', nwCatKey('Crypto'), nwCatKey('crypto'));
  eq('stray spaces do not make a new category', nwCatKey('  Crypto   '), 'crypto');
  eq('inner runs of spaces collapse', nwCatKey('Cash  /  เงินฝาก'), 'cash / เงินฝาก');
  eq('blank category is อื่นๆ', nwCatKey(''), 'อื่นๆ');
  {
    const A = [
      { id: 'v1', cat: 'Crypto', qty: 1, manual_price: 100, price_mode: 'manual' },
      { id: 'v2', cat: 'crypto ', qty: 1, manual_price: 100, price_mode: 'manual' },
      { id: 'v3', cat: 'Crypto', qty: 1, manual_price: 100, price_mode: 'manual' }
    ];
    const g = nwByCat(A);
    eq('spelling variants group together', g.length, 1);
    eq('…under the spelling used most', g[0].cat, 'Crypto');
    eq('…with every item', g[0].list.length, 3);
    eq('…and a key', g[0].key, 'crypto');
    eq('a tie keeps the first spelling met', nwByCat([A[1], A[0]])[0].cat, 'crypto');
  }

  sec('asset-category tabs — tab bar, page, snapshot');
  {
    const prevReg = S.registry, prevAsset = S.assetReg, prevView = S.view, prevOffline = S.offline;
    const prevRange = S.kindRange, prevConfirm = window.confirm;
    S.offline = true;   // saves stay on this machine
    S.registry = { stocks: [{ ticker: 'CPF', shares: 1000, avg_cost: 20, current_price: 25, thesis_status: '🟢' }] };
    S.assetReg = {
      version: 1, settings: { usdthb_override: 35 },
      snapshots: [
        { date: '2026-01-01', net: 1, stocks: 1, assets: 1, liabilities: 30000, usdthb: 35 },   // before cats existed
        { date: '2026-02-01', net: 1, stocks: 1, assets: 1, liabilities: 25000, usdthb: 35, cats: { crypto: 20000, 'cash / เงินฝาก': 70000 } },
        { date: '2026-03-01', net: 1, stocks: 1, assets: 1, liabilities: 20000, usdthb: 35, cats: { crypto: 35000, 'cash / เงินฝาก': 75000 } }
      ],
      assets: [
        { id: 'k1', kind: 'asset', cat: 'Crypto', name: 'Bitcoin', ticker: 'BTC', price_mode: 'auto', fetched_price: 100, prev_close: 90, qty: 10, price_cur: 'USD' },
        { id: 'k2', kind: 'asset', cat: 'Cash / เงินฝาก', name: 'บัญชีออมทรัพย์', price_mode: 'manual', manual_price: 50000, qty: 1, price_cur: 'THB' },
        { id: 'k3', kind: 'asset', cat: 'Cash / เงินฝาก', name: 'ฝากประจำ', price_mode: 'manual', manual_price: 25000, qty: 1, price_cur: 'THB' },
        { id: 'k4', kind: 'asset', cat: 'Gold', name: 'ทองคำแท่ง', price_mode: 'manual', manual_price: 10000, qty: 1, price_cur: 'THB' },
        { id: 'k5', kind: 'liability', cat: 'Loan / สินเชื่อ', name: 'สินเชื่อบ้าน', price_mode: 'manual', manual_price: 15000, qty: 1, price_cur: 'THB' },
        { id: 'k6', kind: 'liability', cat: 'บัตรเครดิต', name: 'บัตร KTC', price_mode: 'manual', manual_price: 5000, qty: 1, price_cur: 'THB' }
      ]
    };
    fxInit();

    eq('one tab per category, biggest first, debts last',
       kindTabs().map(t => t.view), ['cat:cash / เงินฝาก', 'cat:crypto', 'cat:gold', 'liab']);
    eq('tab names are the category names', kindTabs().map(t => t.name), ['Cash / เงินฝาก', 'Crypto', 'Gold', 'หนี้สิน']);
    eq('tabs carry the category icon', kindTabs().map(t => t.icon), ['💵', '🪙', '🥇', '💳']);
    eq('all debts share one tab, biggest first', kindTabs()[3].list.map(a => a.id), ['k5', 'k6']);

    S.view = 'stocks';
    applyView();
    const bar = document.getElementById('viewTabs');
    const tabBtns = () => [...bar.querySelectorAll('.vtab')];
    eq('header row = หุ้น, Net Worth, then every category',
       tabBtns().map(b => b.dataset.view), ['stocks', 'networth', 'cat:cash / เงินฝาก', 'cat:crypto', 'cat:gold', 'liab']);
    ok('header labels show icon and name', tabBtns()[3].textContent === '🪙 Crypto', tabBtns()[3].textContent);
    ok('หุ้น is the active tab', tabBtns()[0].classList.contains('active') && !tabBtns()[3].classList.contains('active'));
    ok('the debt tab is marked', tabBtns()[5].classList.contains('liab'));

    // ── tap a category tab ──
    tabBtns()[3].click();
    eq('tapping a tab opens that category', S.view, 'cat:crypto');
    ok('its page shows, the others hide',
       !document.getElementById('kindView').classList.contains('hidden') &&
       document.getElementById('dashboard').classList.contains('hidden') &&
       document.getElementById('nwView').classList.contains('hidden'));
    ok('the tapped tab is now active', tabBtns()[3].classList.contains('active'));
    let kd = document.getElementById('kindDash');
    ok('hero shows the category total', kd.querySelector('.md-value').textContent === '฿35,000', kd.querySelector('.md-value').textContent);
    // 35,000 of (25,000 stocks + 120,000 assets)
    ok('hero shows share of total assets', kd.innerHTML.indexOf('24.1% ของทรัพย์สินรวม') !== -1);
    ok('hero shows today\'s move of auto-priced items', kd.innerHTML.indexOf('วันนี้ +฿3,500') !== -1);
    eq('rows list the items of this category only', [...kd.querySelectorAll('.kind-list .nw-row-nm')].map(e => e.textContent), ['Bitcoin']);
    ok('one item → no donut, graph takes the full width',
       !document.getElementById('kindAllocChart') && kd.querySelector('.md-charts').classList.contains('one'));

    eq('history: snapshots without cats are skipped', kindHistory(kindTabs()[1], S.assetReg.snapshots), [{ date: '2026-02-01', v: 20000 }, { date: '2026-03-01', v: 35000 }]);
    eq('history of a category with no record yet is empty', kindHistory(kindTabs()[2], S.assetReg.snapshots), []);
    eq('debt history reaches back before cats existed', kindHistory(kindTabs()[3], S.assetReg.snapshots).map(h => h.v), [30000, 25000, 20000]);
    S.kindRange = 'all';
    renderKindValueChart();
    ok('graph caption gives the change over the range', document.getElementById('kindChartNote').innerHTML.indexOf('+฿15,000') !== -1,
       document.getElementById('kindChartNote').innerHTML);

    // range chips are real buttons on this page
    const chip = document.querySelector('#kindRangeBar [data-k="1m"]');
    ok('range chips render on the category page', !!chip);
    chip.click();
    eq('tapping a range chip sets the category range', S.kindRange, '1m');
    ok('…and it is remembered', JSON.parse(localStorage.getItem(LS_KEY)).kindRange === '1m');
    ok('an empty range explains itself, never a blank box', document.getElementById('kindChartNote').textContent.indexOf('ช่วงนี้มีข้อมูล 0 จุด') !== -1,
       document.getElementById('kindChartNote').textContent);
    S.kindRange = 'all';

    // ── a category with two items has a donut ──
    switchView('cat:cash / เงินฝาก');
    kd = document.getElementById('kindDash');
    ok('two items → donut of each item', !!document.getElementById('kindAllocChart'));
    ok('donut legend names each item with value', document.getElementById('kindAllocLegend').innerHTML.indexOf('บัญชีออมทรัพย์') !== -1 &&
       document.getElementById('kindAllocLegend').innerHTML.indexOf('฿50,000') !== -1);
    ok('legend entries open the item', document.querySelector('#kindAllocLegend .dn-li').getAttribute('onclick').indexOf('kindAllocPick') === 0);
    ok('no graph data yet says when it will start', (() => {
      switchView('cat:gold');
      return document.getElementById('kindChartNote').textContent.indexOf('อัพเดตทั้งหมด') !== -1;
    })());

    // ── debt tab ──
    switchView('liab');
    kd = document.getElementById('kindDash');
    ok('debt total is negative and red', kd.querySelector('.md-value').textContent === '−฿20,000' && kd.querySelector('.md-value').getAttribute('style').indexOf('red') !== -1);
    ok('debt tab has no rename button', !document.getElementById('kindRenameBtn'));
    ok('a shrinking debt reads as good news', kindNoteHtml([{ date: 'a', v: 100 }, { date: 'b', v: 80 }], true).indexOf('var(--green)') !== -1);
    ok('a growing category reads as good news', kindNoteHtml([{ date: 'a', v: 80 }, { date: 'b', v: 100 }], false).indexOf('var(--green)') !== -1);
    ok('a growing debt does not', kindNoteHtml([{ date: 'a', v: 80 }, { date: 'b', v: 100 }], true).indexOf('var(--red)') !== -1);
    document.getElementById('kindAddBtn').click();
    eq('+ เพิ่มหนี้สิน opens the form as a debt', document.getElementById('asKind').value, 'liability');
    closeM('assetModal');

    eq('axis: small', fmtAxisBaht(900), '฿900');
    eq('axis: thousands', fmtAxisBaht(35000), '฿35k');
    eq('axis: millions', fmtAxisBaht(2400000), '฿2.4M');

    // ── snapshot now records each category ──
    const snapBefore = S.assetReg.snapshots.length;
    recordNwSnapshot();
    const snap = S.assetReg.snapshots[S.assetReg.snapshots.length - 1];
    eq('snapshot records a total per category', snap.cats, { 'cash / เงินฝาก': 75000, crypto: 35000, gold: 10000 });
    eq('snapshot still records debts as before', snap.liabilities, 20000);
    recordNwSnapshot();
    eq('still one snapshot per day', S.assetReg.snapshots.length, snapBefore + 1);
    eq('nwCatTotals leaves debts out', Object.keys(nwCatTotals(S.assetReg.assets)).sort(), ['cash / เงินฝาก', 'crypto', 'gold']);

    // ── + เพิ่มใน … fills the category; a new category makes a new tab ──
    switchView('cat:crypto');
    document.getElementById('kindAddBtn').click();
    eq('+ เพิ่มใน fills in the category', document.getElementById('asCat').value, 'Crypto');
    eq('…as an asset', document.getElementById('asKind').value, 'asset');
    ok('…and says so in the title', document.getElementById('assetModalTitle').textContent === '+ เพิ่มใน Crypto');
    document.getElementById('asCat').value = 'หุ้นกู้';
    document.getElementById('asName').value = 'หุ้นกู้ CPALL';
    document.getElementById('asQty').value = '200';
    document.getElementById('asPrice').value = '1000';
    await saveAsset();
    eq('saving a new category opens its new tab', S.view, 'cat:หุ้นกู้');
    ok('the new tab is in the header', tabBtns().some(b => b.dataset.view === 'cat:หุ้นกู้' && b.textContent === '📜 หุ้นกู้'));
    ok('…ordered by value (200k is the biggest category)', tabBtns()[2].dataset.view === 'cat:หุ้นกู้');
    eq('the save recorded the new category in today\'s snapshot', S.assetReg.snapshots[S.assetReg.snapshots.length - 1].cats['หุ้นกู้'], 200000);
    ok('the toast names the new tab', (document.getElementById('toast') || document.body).textContent.indexOf('สร้างแท็บ') !== -1);

    // ── same category, other spelling → no new tab ──
    openAddAsset({ cat: 'Crypto' });
    document.getElementById('asCat').value = ' crypto';
    document.getElementById('asName').value = 'ETH';
    document.getElementById('asQty').value = '1';
    document.getElementById('asPrice').value = '500';
    await saveAsset();
    eq('a spelling variant joins its category, no new tab', kindTabs().filter(t => t.key === 'crypto').length, 1);
    eq('…and does not switch tabs', S.view, 'cat:หุ้นกู้');

    // ── rename a category ──
    switchView('cat:crypto');
    document.getElementById('kindRenameBtn').click();
    eq('rename form starts with the current name', document.getElementById('catRenameInput').value, 'Crypto');
    document.getElementById('catRenameInput').value = 'คริปโต';
    await saveCatRename();
    eq('rename moves to the renamed tab', S.view, 'cat:คริปโต');
    ok('every item takes the new name', S.assetReg.assets.filter(a => nwCatKey(a.cat) === 'คริปโต').length === 2 &&
       !S.assetReg.assets.some(a => nwCatKey(a.cat) === 'crypto'));
    eq('its graph history moves with it', kindHistory(kindTabs().find(t => t.key === 'คริปโต'), S.assetReg.snapshots).slice(0, 2).map(h => h.v), [20000, 35000]);
    ok('no history is left under the old name', !S.assetReg.snapshots.some(s => s.cats && s.cats.crypto != null));
    // renaming onto an existing category merges both, history included
    const r = nwRenameCat('gold', 'Cash / เงินฝาก');
    eq('merge reports the key it landed on', r.key, 'cash / เงินฝาก');
    ok('merged items share one tab', kindTabs().find(t => t.key === 'cash / เงินฝาก').list.length === 3);
    eq('merged history adds the two totals', S.assetReg.snapshots[S.assetReg.snapshots.length - 1].cats['cash / เงินฝาก'], 85000);

    // ── delete the last item of a category → its tab goes, Net Worth opens ──
    window.confirm = () => true;
    switchView('cat:หุ้นกู้');
    const bond = S.assetReg.assets.find(a => a.name === 'หุ้นกู้ CPALL');
    deleteAssetById({ dataset: { id: bond.id } });
    ok('an emptied category loses its tab', !tabBtns().some(b => b.dataset.view === 'cat:หุ้นกู้'));
    eq('…and Net Worth opens instead of a blank page', S.view, 'networth');
    ok('…visibly', !document.getElementById('nwView').classList.contains('hidden') && document.getElementById('kindView').classList.contains('hidden'));

    // ── a data refresh keeps the header up to date ──
    S.view = 'stocks';
    applyView();
    S.assetReg.assets.push({ id: 'k9', kind: 'asset', cat: 'Fund / กองทุน', name: 'RMF', price_mode: 'manual', manual_price: 1, qty: 1, price_cur: 'THB' });
    renderDashboard();
    ok('renderDashboard rebuilds the tab bar', tabBtns().some(b => b.dataset.view === 'cat:fund / กองทุน'));

    // ── fold (~/dev/tools/fold): chart cards + the app's own groups, one ย่อ/ขยายทั้งหมด bar ──
    {
      const prevNwOpen = JSON.parse(JSON.stringify(S.nwOpen || {}));
      const wait = () => new Promise(r => setTimeout(r, 120));
      switchView('networth'); await wait();
      const nv = document.getElementById('nwView');
      const heads = () => [...nv.querySelectorAll('.md-card > [data-fold-head]')];
      const grps = () => [...nv.querySelectorAll('[data-groups="nw"] .nw-grp')];
      const bar = nv.querySelector('.fold-bar');
      ok('fold: net-worth chart cards get a fold head', heads().length >= 2, heads().length);
      ok('fold: bar sits in the net-worth page, not hidden', !!bar && bar.closest('#nwView') === nv && getComputedStyle(bar).display !== 'none');
      ok('fold: there are list groups to drive', grps().length >= 1, grps().length);
      bar.querySelector('[data-fold-all="open"]').click(); await wait();
      ok('fold: ขยายทั้งหมด opens chart cards and every list group',
         heads().every(h => h.parentElement.dataset.fold === 'open') && grps().every(g => g.classList.contains('open')));
      ok('fold: …through the app (S.nwOpen remembers them)', grps().every(g => S.nwOpen[g.dataset.key]));
      bar.querySelector('[data-fold-all="close"]').click(); await wait();
      ok('fold: ย่อทั้งหมด folds chart cards, canvas hidden',
         heads().every(h => h.parentElement.dataset.fold === 'closed') && !nv.querySelector('#nwValueChart, canvas').getClientRects().length);
      ok('fold: …and closes every list group', grps().every(g => !g.classList.contains('open')));
      heads()[0].click(); await wait();
      ok('fold: tap one card header → only it opens', heads()[0].parentElement.dataset.fold === 'open' && heads()[1].parentElement.dataset.fold === 'closed');
      const chip = heads()[0].querySelector('.sort-bar button');
      if (chip) { chip.click(); await wait(); ok('fold: a range chip inside the header does not fold the card', heads()[0].parentElement.dataset.fold === 'open'); }
      bar.querySelector('[data-fold-all="open"]').click(); await wait();
      S.nwOpen = prevNwOpen;
      switchView('stocks');
    }

    window.confirm = prevConfirm;
    S.registry = prevReg; S.assetReg = prevAsset; S.offline = prevOffline; S.kindRange = prevRange;
    S.view = prevView || 'stocks';
    applyView();
    document.getElementById('kindDash').innerHTML = '';
    document.getElementById('nwLists').innerHTML = '';
    document.getElementById('nwDash').innerHTML = '';
    saveLS();
  }

  // ══════════════════ stock list: grouping / expand / collapse ══════════════════
  sec('stSectorIcon');
  eq('bank', stSectorIcon('Banking'), '🏦');
  eq('thai bank', stSectorIcon('ธนาคาร'), '🏦');
  eq('healthcare', stSectorIcon('Healthcare'), '🏥');
  eq('technology', stSectorIcon('Technology'), '💻');
  eq('energy', stSectorIcon('Energy & Utilities'), '⚡');
  eq('petro before energy keywords', stSectorIcon('Petrochemicals'), '⛽');
  eq('food', stSectorIcon('Food & Beverage'), '🍽️');
  eq('property', stSectorIcon('Property Development'), '🏢');
  eq('unknown sector', stSectorIcon('Zzz'), '🏭');
  eq('blank sector', stSectorIcon(''), '🏭');

  sec('stGroupOf');
  {
    const prev = S.stGroup;
    const held = { ticker: 'AAA', sector: 'Banking', thesis_score: 80, shares: 10, avg_cost: 5 };
    const watch = { ticker: 'WWW', sector: '—', thesis_score: 50, shares: 0, avg_cost: 0 };
    S.stGroup = 'sector';
    eq('by sector', [stGroupOf(held).key, stGroupOf(held).name], ['sec:Banking', 'Banking']);
    eq('sector placeholder — becomes its own group', stGroupOf(watch).name, 'ไม่ระบุกลุ่ม');
    S.stGroup = 'status';
    eq('by status — strong', stGroupOf(held).key, 'sc:แข็งแกร่ง / ดี (75+)');
    eq('by status — watchlist band', stGroupOf(watch).key, 'sc:เฝ้าระวัง (45–59)');
    eq('status icon follows the score', stGroupOf(watch).icon, '🟠');
    S.stGroup = 'held';
    eq('by holding — held', stGroupOf(held).key, 'hd:held');
    eq('by holding — watch only', stGroupOf(watch).key, 'hd:watch');
    S.stGroup = prev;
  }

  sec('stockGroups + renderStockRows');
  {
    const prevReg = S.registry, prevKb = S.kb, prevSort = S.plSort, prevMode = S.stGroup, prevClosed = S.stClosed;
    S.registry = { portfolio_name: 'T', last_updated: TODAY, stocks: [
      { ticker: 'AAA', company: 'Alpha', sector: 'Technology', shares: 100, avg_cost: 10, current_price: 12, thesis_score: 78, catalysts: [], thesis_breakers: [] },
      { ticker: 'CCC', company: 'Gamma', sector: 'Technology', shares: 10, avg_cost: 10, current_price: 12, thesis_score: 50, catalysts: [], thesis_breakers: [] },
      { ticker: 'BBB', company: 'Beta', sector: 'Banking', shares: 50, avg_cost: 20, current_price: 18, thesis_score: 64, catalysts: [], thesis_breakers: [] },
      { ticker: 'WWW', company: 'Watch', sector: 'Food', shares: 0, avg_cost: 0, thesis_score: 70, catalysts: [], thesis_breakers: [] }
    ] };
    S.kb = { score_history: {}, catalyst_log: {}, guidance_tracker: {}, evidence_clips: [], value_history: [] };
    S.stClosed = {};

    S.stGroup = 'sector';
    S.plSort = { key: 'value', dir: 'desc' };
    let g = stockGroups();
    eq('sector groups, biggest value first', g.map(x => x.name), ['Technology', 'Banking', 'Food']);
    eq('group totals', g.map(x => x.value), [1320, 900, 0]);
    eq('group counts', g.map(x => x.n), [2, 1, 1]);
    eq('rows inside keep the sort', g[0].list.map(x => x.ticker), ['AAA', 'CCC']);
    eq('group icons', g.map(x => x.icon), ['💻', '🏦', '🍽️']);

    S.plSort = { key: 'ticker', dir: 'asc' };
    eq('name sort orders groups alphabetically', stockGroups().map(x => x.name), ['Banking', 'Food', 'Technology']);
    S.plSort = { key: 'score', dir: 'desc' };
    // Technology averages (78+50)/2 = 64 — level with Banking's 64, so the tie
    // breaks on the group name; Food (70) leads.
    eq('score sort orders groups by average score', stockGroups().map(x => x.name), ['Food', 'Banking', 'Technology']);

    // ── groups sorted by XD: a group is as urgent as its nearest holding ──
    {
      const prevXd = S.xd;
      // Technology holds CCC (soon) and AAA (far); Banking's BBB sits between;
      // Food's WWW has no XD at all.
      S.xd = { fetched_at: TODAY + 'T00:00:00Z', items: {
        CCC: { xd: '2099-01-02', conf: 'confirmed' },
        AAA: { xd: '2099-11-30', conf: 'estimated' },
        BBB: { xd: '2099-05-05', conf: 'confirmed' }
      } };
      S.plSort = { key: 'xd', dir: 'asc' };
      let x = stockGroups();
      eq('a group takes the nearest XD of its members, not the first one',
         x.map(g => g.name), ['Technology', 'Banking', 'Food']);
      eq('a group with no XD anywhere has none', x.find(g => g.name === 'Food').xd, null);
      eq('rows inside a group follow the same order', x[0].list.map(r => r.ticker), ['CCC', 'AAA']);

      S.plSort = { key: 'xd', dir: 'desc' };
      x = stockGroups();
      // desc reverses the same value each group sorts on — its NEAREST XD —
      // so Banking (May) now leads Technology (Jan)
      eq('flipping reverses the dated groups', x.slice(0, 2).map(g => g.name), ['Banking', 'Technology']);
      eq('…and the group with no XD is still last', x[2].name, 'Food');
      S.xd = prevXd;
    }

    S.stGroup = 'status';
    S.plSort = { key: 'value', dir: 'desc' };
    eq('status groups', stockGroups().map(x => x.name), ['แข็งแกร่ง / ดี (75+)', 'ติดตาม (60–74)', 'เฝ้าระวัง (45–59)']);
    S.stGroup = 'held';
    eq('held groups', stockGroups().map(x => x.name), ['ถือครองอยู่', 'เฝ้าดู (Watch only)']);
    eq('held group counts', stockGroups().map(x => x.n), [3, 1]);

    // ── rendered list ──
    S.stGroup = 'sector';
    renderMoneyDashboard();
    // #plRows is replaced on every renderMoneyDashboard, so never hold the node
    const rowsEl = () => document.getElementById('plRows');
    const grps = () => [...rowsEl().querySelectorAll('.nw-grp')];
    const btn = () => document.getElementById('stExpandBtn');
    eq('one group per sector', grps().length, 3);
    eq('groups carry their key', grps().map(x => x.dataset.key), ['sec:Technology', 'sec:Banking', 'sec:Food']);
    // Unlike the net-worth list, stock groups start EXPANDED — nothing the user
    // could see before this feature is hidden by it.
    eq('everything starts expanded', grps().filter(x => !x.classList.contains('open')).length, 0);
    eq('every stock still has a row', rowsEl().querySelectorAll('.st-row').length, 4);
    eq('button offers collapse-all', btn().textContent, '⊖ ยุบทั้งหมด');
    ok('header shows count and value', grps()[0].innerHTML.indexOf('2 รายการ') !== -1 && grps()[0].innerHTML.indexOf('฿1,320') !== -1);

    grps()[0].querySelector('.nw-grp-h').click();
    eq('tap collapses just that group', grps().filter(x => !x.classList.contains('open')).map(x => x.dataset.key), ['sec:Technology']);
    eq('collapsed groups are remembered', Object.keys(S.stClosed), ['sec:Technology']);
    eq('button now offers expand-all', btn().textContent, '⊕ ขยายทั้งหมด');
    btn().click();
    eq('expand all reopens everything', grps().filter(x => !x.classList.contains('open')).length, 0);
    eq('nothing left collapsed', S.stClosed, {});
    btn().click();
    eq('collapse all closes everything', grps().filter(x => x.classList.contains('open')).length, 0);
    eq('all three are remembered as collapsed', Object.keys(S.stClosed).length, 3);
    renderMoneyDashboard();
    eq('re-render keeps them collapsed', grps().filter(x => x.classList.contains('open')).length, 0);
    ok('collapsed rows are still in the DOM', rowsEl().querySelectorAll('.st-row').length === 4);

    setStGroup('none');
    eq('ungrouped renders a flat list', grps().length, 0);
    eq('flat list still has every row', rowsEl().querySelectorAll('.st-row').length, 4);
    ok('no expand button when ungrouped', btn().classList.contains('hidden'));
    ok('grouping choice is a chip', document.getElementById('stGroupBar').querySelectorAll('.sort-chip').length === 4);
    ok('active grouping chip is marked', document.getElementById('stGroupBar').querySelector('.sort-chip.on').dataset.key === 'none');
    setStGroup('sector');
    ok('switching back regroups', grps().length === 3 && !btn().classList.contains('hidden'));
    // the two lists keep separate memories
    ok('stock groups and net-worth groups do not share state', grpEls('st').length === 3 && grpEls('nw').length === 0);

    S.registry = prevReg; S.kb = prevKb; S.plSort = prevSort; S.stGroup = prevMode; S.stClosed = prevClosed;
  }

  // ══════════════════ net worth: sorting ══════════════════
  sec('nwByCat sorting');
  {
    const A = [
      { id: 'x1', cat: 'Crypto', name: 'Bitcoin', qty: 2, manual_price: 100, price_mode: 'manual' },
      { id: 'x2', cat: 'Cash',   name: 'ออมทรัพย์', qty: 1, manual_price: 900, price_mode: 'manual' },
      { id: 'x3', cat: 'Crypto', name: 'Ethereum', qty: 1, manual_price: 500, price_mode: 'manual' },
      { id: 'x4', cat: 'Gold',   name: 'ทองแท่ง', qty: 1, manual_price: 50, price_mode: 'manual' }
    ];
    eq('value desc (default)', nwByCat(A, { key: 'value', dir: 'desc' }).map(c => c.cat), ['Cash', 'Crypto', 'Gold']);
    eq('value asc', nwByCat(A, { key: 'value', dir: 'asc' }).map(c => c.cat), ['Gold', 'Crypto', 'Cash']);
    eq('by count desc', nwByCat(A, { key: 'count', dir: 'desc' }).map(c => c.cat), ['Crypto', 'Cash', 'Gold']);
    eq('by name asc', nwByCat(A, { key: 'name', dir: 'asc' }).map(c => c.cat), ['Cash', 'Crypto', 'Gold']);
    eq('by name desc', nwByCat(A, { key: 'name', dir: 'desc' }).map(c => c.cat), ['Gold', 'Crypto', 'Cash']);
    // the same key orders the items inside a category
    eq('items follow value desc', nwByCat(A, { key: 'value', dir: 'desc' })[1].list.map(a => a.id), ['x3', 'x1']);
    eq('items follow value asc', nwByCat(A, { key: 'value', dir: 'asc' })[1].list.map(a => a.id), ['x1', 'x3']);
    eq('items follow name asc', nwByCat(A, { key: 'name', dir: 'asc' })[1].list.map(a => a.id), ['x1', 'x3']);
    eq('count sort falls back to value inside', nwByCat(A, { key: 'count', dir: 'desc' })[0].list.map(a => a.id), ['x3', 'x1']);
    eq('no sort given behaves as value desc', nwByCat(A).map(c => c.cat), ['Cash', 'Crypto', 'Gold']);
  }

  sec('Net Worth sort chips');
  {
    const prevReg = S.registry, prevAsset = S.assetReg, prevOpen = S.nwOpen, prevSort = S.nwSort;
    S.registry = { stocks: [] };
    S.assetReg = { version: 1, snapshots: [], settings: { usdthb_override: 35 }, assets: [
      { id: 'a1', kind: 'asset', cat: 'Crypto', name: 'Bitcoin', price_mode: 'manual', manual_price: 100, qty: 1, price_cur: 'THB' },
      { id: 'a2', kind: 'asset', cat: 'Crypto', name: 'Ethereum', price_mode: 'manual', manual_price: 50, qty: 1, price_cur: 'THB' },
      { id: 'a3', kind: 'asset', cat: 'Cash', name: 'ออมทรัพย์', price_mode: 'manual', manual_price: 900, qty: 1, price_cur: 'THB' },
      { id: 'a4', kind: 'liability', cat: 'Loan', name: 'สินเชื่อบ้าน', price_mode: 'manual', manual_price: 400, qty: 1, price_cur: 'THB' }
    ] };
    S.nwOpen = {}; S.nwSort = { key: 'value', dir: 'desc' };
    renderNetWorth();
    const keys = () => [...document.querySelectorAll('#nwLists .nw-grp')].map(g => g.dataset.key);
    eq('value desc by default', keys(), ['cat:Cash', 'cat:Crypto', 'liab']);
    eq('sort chips render', document.getElementById('nwSortBar').querySelectorAll('.sort-chip').length, 3);
    ok('active chip shows a direction arrow', /มูลค่า ↓/.test(document.getElementById('nwSortBar').textContent));

    setNwSort('value');
    eq('tapping the active chip flips direction', S.nwSort.dir, 'asc');
    eq('flipped order', keys(), ['cat:Crypto', 'cat:Cash', 'liab']);
    setNwSort('count');
    eq('count sort defaults to biggest first', S.nwSort, { key: 'count', dir: 'desc' });
    eq('most items first', keys(), ['cat:Crypto', 'cat:Cash', 'liab']);
    setNwSort('name');
    eq('name sort defaults A→Z', S.nwSort, { key: 'name', dir: 'asc' });
    eq('alphabetical', keys(), ['cat:Cash', 'cat:Crypto', 'liab']);
    // debts always sit at the bottom — they are not one of the categories
    ok('หนี้สิน stays last whatever the sort', keys()[keys().length - 1] === 'liab');
    setNwSort('name');
    eq('name flips to Z→A', keys(), ['cat:Crypto', 'cat:Cash', 'liab']);

    S.nwSort = { key: 'value', dir: 'desc' };
    renderNetWorth();
    S.nwOpen = { 'cat:Crypto': true };
    renderNetWorth();
    const crypto = [...document.querySelectorAll('#nwLists .nw-grp')].find(g => g.dataset.key === 'cat:Crypto');
    eq('items inside follow the same sort', [...crypto.querySelectorAll('.nw-row-nm')].map(e => e.textContent), ['Bitcoin', 'Ethereum']);
    setNwSort('value');
    const crypto2 = [...document.querySelectorAll('#nwLists .nw-grp')].find(g => g.dataset.key === 'cat:Crypto');
    eq('flipping the sort flips the items too', [...crypto2.querySelectorAll('.nw-row-nm')].map(e => e.textContent), ['Ethereum', 'Bitcoin']);

    S.registry = prevReg; S.assetReg = prevAsset; S.nwOpen = prevOpen; S.nwSort = prevSort;
    document.getElementById('nwLists').innerHTML = '';
    document.getElementById('nwDash').innerHTML = '';
  }

  // ══════════════════ today's move ══════════════════
  sec('stockDay / dayStats');
  {
    const daysAgo = d => new Date(Date.now() - d * 86400000).toISOString();
    eq('no previous close → no day move', stockDay({ current_price: 10, shares: 5 }), null);
    eq('no price yet → no day move', stockDay({ prev_close: 10, shares: 5 }), null);
    eq('zero prev close is not a divide', stockDay({ current_price: 10, prev_close: 0, shares: 5 }), null);
    let d = stockDay({ current_price: 10.5, prev_close: 10, shares: 100 });
    ok('percent up', Math.abs(d.pct - 5) < 1e-9, d.pct);
    ok('baht change uses shares', Math.abs(d.chg - 50) < 1e-9, d.chg);
    d = stockDay({ current_price: 9, prev_close: 10, shares: 100 });
    ok('percent down is negative', Math.abs(d.pct + 10) < 1e-9, d.pct);
    ok('baht change down', Math.abs(d.chg + 100) < 1e-9, d.chg);
    eq('watch-only still gets a percent, zero baht', stockDay({ current_price: 11, prev_close: 10, shares: 0 }).chg, 0);

    const prevReg = S.registry;
    S.registry = { stocks: [
      { ticker: 'AAA', shares: 100, avg_cost: 9, current_price: 10.5, prev_close: 10 },   // +50
      { ticker: 'BBB', shares: 50,  avg_cost: 20, current_price: 18,  prev_close: 20 },   // −100
      { ticker: 'NOP', shares: 10,  avg_cost: 5,  current_price: 6 },                     // no prev → skipped
      { ticker: 'WWW', shares: 0,   avg_cost: 0,  current_price: 3, prev_close: 2 }       // no shares → skipped
    ] };
    const ds = dayStats();
    eq('only holdings with both prices count', ds.n, 2);
    ok('portfolio day change in baht', Math.abs(ds.chg + 50) < 1e-9, ds.chg);
    ok('portfolio day percent off yesterday value', Math.abs(ds.pct - (-50 / 2000 * 100)) < 1e-9, ds.pct);
    ok('has a day move', ds.has);
    S.registry = { stocks: [{ ticker: 'AAA', shares: 100, avg_cost: 9, current_price: 10 }] };
    ok('no prev closes anywhere → nothing to show', !dayStats().has);
    S.registry = { stocks: [] };
    ok('empty portfolio is safe', !dayStats().has && dayStats().chg === 0);

    // applyQuote is what the price refresh writes
    const st = { ticker: 'AAA' };
    applyQuote(st, { price: 12, prev: 11 });
    eq('quote writes price', st.current_price, 12);
    eq('quote writes previous close', st.prev_close, 11);
    ok('quote stamps the time', !!st.price_updated);
    applyQuote(st, { price: 13, prev: 0 });
    eq('a quote without a prev close keeps the old one', st.prev_close, 11);
    eq('…but still updates the price', st.current_price, 13);
    S.registry = prevReg;
  }

  sec('price freshness');
  {
    const daysAgo = d => new Date(Date.now() - d * 86400000 - 60000).toISOString();
    eq('no timestamp', daysSinceISO(null), null);
    eq('garbage timestamp', daysSinceISO('not a date'), null);
    eq('same day', daysSinceISO(new Date().toISOString()), 0);
    eq('four days', daysSinceISO(daysAgo(4)), 4);
    eq('fresh price gets no badge', staleDays({ current_price: 10, price_updated: daysAgo(1) }), null);
    eq('three days old gets a badge', staleDays({ current_price: 10, price_updated: daysAgo(3) }), 3);
    eq('no price at all → no badge', staleDays({ price_updated: daysAgo(9) }), null);
  }

  // ══════════════════ chart ranges ══════════════════
  sec('rangeStartDate / filterByRange');
  eq('1 month back', rangeStartDate('1m', '2026-08-20'), '2026-07-21');
  eq('3 months back', rangeStartDate('3m', '2026-08-20'), '2026-05-22');
  eq('1 year back', rangeStartDate('1y', '2026-08-20'), '2025-08-20');
  eq('year to date', rangeStartDate('ytd', '2026-08-20'), '2026-01-01');
  eq('all time has no lower bound', rangeStartDate('all', '2026-08-20'), null);
  eq('unknown key behaves like all', rangeStartDate('zzz', '2026-08-20'), null);
  {
    const H = [
      { date: '2025-12-30', value: 100 }, { date: '2026-01-05', value: 110 },
      { date: '2026-07-25', value: 120 }, { date: '2026-08-19', value: 130 }
    ];
    eq('all keeps everything', filterByRange(H, 'all', '2026-08-20').length, 4);
    eq('ytd drops last year', filterByRange(H, 'ytd', '2026-08-20').map(h => h.date),
       ['2026-01-05', '2026-07-25', '2026-08-19']);
    eq('1m keeps only the last month', filterByRange(H, '1m', '2026-08-20').map(h => h.date),
       ['2026-07-25', '2026-08-19']);
    eq('filtering never mutates the source', H.length, 4);
    eq('empty history is safe', filterByRange([], '1m', '2026-08-20'), []);
    eq('entries without a date are dropped', filterByRange([{ value: 5 }], 'all', '2026-08-20'), []);

    const d = rangeDelta(filterByRange(H, 'ytd', '2026-08-20'), 'value');
    eq('range delta baht', d.chg, 20);
    ok('range delta percent', Math.abs(d.pct - (20 / 110 * 100)) < 1e-9, d.pct);
    eq('one point is not a delta', rangeDelta([{ date: 'x', value: 1 }], 'value'), null);
    eq('no points is not a delta', rangeDelta([], 'value'), null);
  }

  sec('range chips on the charts');
  {
    const prevReg = S.registry, prevKb = S.kb, prevRange = S.plRange, prevMode = S.stGroup;
    const iso = d => new Date(Date.now() - d * 86400000).toISOString().split('T')[0];
    S.stGroup = 'none';
    S.registry = { stocks: [{ ticker: 'AAA', company: 'A', sector: 'Tech', shares: 100, avg_cost: 10, current_price: 12, prev_close: 11, thesis_score: 70, catalysts: [], thesis_breakers: [] }] };
    S.kb = { score_history: {}, catalyst_log: {}, guidance_tracker: {}, evidence_clips: [],
             value_history: [
               { date: iso(200), value: 800, cost: 1000 },
               { date: iso(40),  value: 900, cost: 1000 },
               { date: iso(5),   value: 1100, cost: 1000 },
               { date: iso(0),   value: 1200, cost: 1000 }
             ] };
    S.plRange = 'all';
    renderMoneyDashboard();
    ok('hero shows today’s move', /วันนี้/.test(document.getElementById('moneyDash').textContent));
    ok('row shows today’s move', document.querySelector('.st-day') !== null);
    const bar = () => document.getElementById('plRangeBar');
    eq('a chip per range', bar().querySelectorAll('.sort-chip').length, 5);
    eq('active chip is the saved range', bar().querySelector('.sort-chip.on').dataset.k, 'all');
    const note = () => document.getElementById('valueChartNote');
    ok('all-time note spans the oldest point', note().textContent.indexOf(iso(200)) !== -1);

    setChartRange('pl', '1m');
    eq('choice is remembered', S.plRange, '1m');
    eq('chip follows the choice', bar().querySelector('.sort-chip.on').dataset.k, '1m');
    ok('note now starts inside the month', note().textContent.indexOf(iso(5)) !== -1);
    ok('note shows the change over the range', /\+฿100|\+฿100/.test(note().textContent), note().textContent);

    setChartRange('pl', '1y');
    ok('a year back reaches the older point', note().textContent.indexOf(iso(200)) !== -1);
    // a range with too few points explains itself instead of drawing a line
    S.kb.value_history = [{ date: iso(300), value: 800, cost: 1000 }, { date: iso(290), value: 850, cost: 1000 }];
    setChartRange('pl', '1m');
    ok('thin range says so', /เลือกช่วงที่กว้างขึ้น/.test(note().textContent), note().textContent);
    S.kb.value_history = [];
    setChartRange('pl', 'all');
    ok('no history at all keeps the old message', /ยังไม่มีข้อมูลย้อนหลัง/.test(note().textContent));

    S.registry = prevReg; S.kb = prevKb; S.plRange = prevRange; S.stGroup = prevMode;
  }

  // ══════════════════ contribution + warnings ══════════════════
  sec('contributionRows');
  {
    const prevReg = S.registry;
    S.registry = { stocks: [
      { ticker: 'WIN',  shares: 100, avg_cost: 10, current_price: 15 },  // +500 on cost 1000
      { ticker: 'LOSE', shares: 100, avg_cost: 20, current_price: 17 },  // −300 on cost 2000
      { ticker: 'FLAT', shares: 100, avg_cost: 10, current_price: 10 },  // 0 → dropped
      { ticker: 'WATCH', shares: 0,  avg_cost: 0 }                       // not held
    ] };
    const rows = contributionRows();
    eq('winners first, losers last', rows.map(r => r.ticker), ['WIN', 'LOSE']);
    eq('baht contribution', rows.map(r => Math.round(r.pl)), [500, -300]);
    // points are measured against total cost, so they add up to the portfolio return
    const tot = portfolioTotals();
    const sum = rows.reduce((a, r) => a + r.pts, 0);
    ok('points add up to the portfolio return', Math.abs(sum - tot.plPct) < 1e-9, sum + ' vs ' + tot.plPct);
    S.registry = { stocks: [] };
    eq('no holdings → no rows', contributionRows(), []);
    S.registry = prevReg;
  }

  sec('concentration + stale alerts');
  {
    const prevReg = S.registry, prevKb = S.kb;
    S.kb = { score_history: {}, catalyst_log: {}, guidance_tracker: {}, evidence_clips: [] };
    const fresh = new Date().toISOString();
    S.registry = { stocks: [
      { ticker: 'BIG', sector: 'Tech', shares: 100, avg_cost: 10, current_price: 10, thesis_score: 70, price_updated: fresh, catalysts: [] },
      { ticker: 'SM1', sector: 'Bank', shares: 10, avg_cost: 10, current_price: 10, thesis_score: 70, price_updated: fresh, catalysts: [] },
      { ticker: 'SM2', sector: 'Food', shares: 10, avg_cost: 10, current_price: 10, thesis_score: 70, price_updated: fresh, catalysts: [] }
    ] };
    let titles = getAlerts().map(a => a.title).join(' | ');
    ok('warns when one stock dominates', /BIG คิดเป็น 83%/.test(titles), titles);
    ok('warns when one sector dominates', /กลุ่ม Tech คิดเป็น 83%/.test(titles), titles);
    ok('fresh prices raise no clock alert', titles.indexOf('🕒') === -1, titles);

    S.registry.stocks = [
      { ticker: 'A', sector: 'Tech', shares: 10, avg_cost: 10, current_price: 10, thesis_score: 70, price_updated: fresh, catalysts: [] },
      { ticker: 'B', sector: 'Bank', shares: 10, avg_cost: 10, current_price: 10, thesis_score: 70, price_updated: fresh, catalysts: [] },
      { ticker: 'C', sector: 'Food', shares: 10, avg_cost: 10, current_price: 10, thesis_score: 70, price_updated: fresh, catalysts: [] },
      { ticker: 'D', sector: 'Energy', shares: 10, avg_cost: 10, current_price: 10, thesis_score: 70, price_updated: fresh, catalysts: [] },
      { ticker: 'E', sector: 'Retail', shares: 10, avg_cost: 10, current_price: 10, thesis_score: 70, price_updated: fresh, catalysts: [] }
    ];
    titles = getAlerts().map(a => a.title).join(' | ');
    ok('an evenly spread portfolio is quiet', titles.indexOf('⚖️') === -1, titles);

    // one sector only — nothing to compare against, so no sector warning
    S.registry.stocks = [
      { ticker: 'A', sector: 'Tech', shares: 10, avg_cost: 10, current_price: 10, thesis_score: 70, price_updated: fresh, catalysts: [] },
      { ticker: 'B', sector: 'Tech', shares: 10, avg_cost: 10, current_price: 10, thesis_score: 70, price_updated: fresh, catalysts: [] },
      { ticker: 'C', sector: 'Tech', shares: 10, avg_cost: 10, current_price: 10, thesis_score: 70, price_updated: fresh, catalysts: [] },
      { ticker: 'D', sector: 'Tech', shares: 10, avg_cost: 10, current_price: 10, thesis_score: 70, price_updated: fresh, catalysts: [] },
      { ticker: 'E', sector: 'Tech', shares: 10, avg_cost: 10, current_price: 10, thesis_score: 70, price_updated: fresh, catalysts: [] }
    ];
    ok('a single-sector portfolio does not warn about that sector',
       getAlerts().map(a => a.title).join(' | ').indexOf('กลุ่ม Tech') === -1);

    S.registry.stocks.forEach(s => { s.price_updated = new Date(Date.now() - 9 * 86400000).toISOString(); });
    titles = getAlerts().map(a => a.title).join(' | ');
    ok('old prices raise a clock alert', /🕒 ราคายังไม่ได้อัพเดต 9 วัน/.test(titles), titles);
    S.registry.stocks.forEach(s => { delete s.price_updated; });
    ok('never-fetched prices say so', /ยังไม่เคยดึงราคาตลาด/.test(getAlerts().map(a => a.title).join(' | ')));
    S.registry = prevReg; S.kb = prevKb;
  }

  // ══════════════════ trade log ══════════════════
  const near = (name, got, want, tol) => ok(name, Math.abs(got - want) <= (tol == null ? 0.005 : tol), 'got ' + got + ' want ' + want);

  sec('positionFromTrades — cost basis');
  {
    const prevLog = S.tradeLog, prevReg = S.registry, prevKb = S.kb;
    const log = ts => { S.tradeLog = { version: 1, trades: ts }; };

    log([{ id: '1', date: '2026-01-05', ticker: 'AAA', type: 'buy', qty: 100, price: 10, fee: 0 }]);
    let pos = positionFromTrades('AAA');
    eq('one buy: shares', pos.qty, 100);
    near('one buy: cost', pos.cost, 1000);
    near('one buy: average', pos.avgCost, 10);

    // fees are part of what the position cost
    log([{ id: '1', date: '2026-01-05', ticker: 'AAA', type: 'buy', qty: 100, price: 10, fee: 50 }]);
    near('buy fee joins the cost', positionFromTrades('AAA').avgCost, 10.5);
    near('buy fee counted as a fee too', positionFromTrades('AAA').fees, 50);

    // two buys average out
    log([
      { id: '1', date: '2026-01-05', ticker: 'AAA', type: 'buy', qty: 100, price: 10, fee: 0 },
      { id: '2', date: '2026-02-05', ticker: 'AAA', type: 'buy', qty: 100, price: 20, fee: 0 }
    ]);
    pos = positionFromTrades('AAA');
    eq('two buys: shares', pos.qty, 200);
    near('two buys: average', pos.avgCost, 15);

    // a partial sell realises against the average and leaves it alone
    log([
      { id: '1', date: '2026-01-05', ticker: 'AAA', type: 'buy',  qty: 100, price: 10, fee: 0 },
      { id: '2', date: '2026-02-05', ticker: 'AAA', type: 'buy',  qty: 100, price: 20, fee: 0 },
      { id: '3', date: '2026-03-05', ticker: 'AAA', type: 'sell', qty: 50,  price: 25, fee: 30 }
    ]);
    pos = positionFromTrades('AAA');
    eq('after a partial sell: shares', pos.qty, 150);
    near('average is untouched by a sell', pos.avgCost, 15);
    near('realised = (25 − 15) × 50 − 30', pos.realized, 470);
    near('remaining cost', pos.cost, 2250);

    // selling everything empties the position completely
    log([
      { id: '1', date: '2026-01-05', ticker: 'AAA', type: 'buy',  qty: 100, price: 10, fee: 0 },
      { id: '2', date: '2026-03-05', ticker: 'AAA', type: 'sell', qty: 100, price: 8,  fee: 0 }
    ]);
    pos = positionFromTrades('AAA');
    eq('sold out: no shares', pos.qty, 0);
    near('sold out: no cost left behind', pos.cost, 0);
    near('a loss is realised as a loss', pos.realized, -200);
    near('sold out: average resets', pos.avgCost, 0);

    // you cannot sell more than you hold
    log([
      { id: '1', date: '2026-01-05', ticker: 'AAA', type: 'buy',  qty: 100, price: 10, fee: 0 },
      { id: '2', date: '2026-03-05', ticker: 'AAA', type: 'sell', qty: 500, price: 12, fee: 0 }
    ]);
    pos = positionFromTrades('AAA');
    eq('oversell clamps to what is held', pos.qty, 0);
    near('oversell only realises the real shares', pos.realized, 200);

    // dividends are net of withholding and never touch the position
    log([
      { id: '1', date: '2026-01-05', ticker: 'AAA', type: 'buy', qty: 1000, price: 10, fee: 0 },
      { id: '2', date: '2026-05-05', ticker: 'AAA', type: 'div', qty: 1000, price: 0.5, tax: 50 }
    ]);
    pos = positionFromTrades('AAA');
    near('dividend net of tax', pos.dividends, 450);
    eq('dividend leaves the shares alone', pos.qty, 1000);
    near('dividend leaves the average alone', pos.avgCost, 10);
    near('withholding tax is not a fee', pos.fees, 0);

    // entry order does not matter; trade date does
    log([
      { id: '2', date: '2026-03-05', ticker: 'AAA', type: 'sell', qty: 50, price: 25, fee: 0 },
      { id: '1', date: '2026-01-05', ticker: 'AAA', type: 'buy',  qty: 100, price: 10, fee: 0 }
    ]);
    near('a sell typed first still sells what was bought earlier', positionFromTrades('AAA').realized, 750);
    eq('…and leaves the right number of shares', positionFromTrades('AAA').qty, 50);

    // same day: the order they were entered decides
    log([
      { id: '1', date: '2026-03-05', ticker: 'AAA', type: 'buy',  qty: 100, price: 10, fee: 0 },
      { id: '2', date: '2026-03-05', ticker: 'AAA', type: 'sell', qty: 100, price: 11, fee: 0 }
    ]);
    near('same-day buy then sell', positionFromTrades('AAA').realized, 100);

    // other tickers are not mixed in
    log([
      { id: '1', date: '2026-01-05', ticker: 'AAA', type: 'buy', qty: 100, price: 10, fee: 0 },
      { id: '2', date: '2026-01-05', ticker: 'BBB', type: 'buy', qty: 50,  price: 40, fee: 0 }
    ]);
    eq('AAA only counts AAA', positionFromTrades('AAA').qty, 100);
    eq('BBB only counts BBB', positionFromTrades('BBB').qty, 50);
    eq('lowercase ticker still matches', positionFromTrades('aaa').qty, 100);
    eq('unknown ticker is empty', positionFromTrades('ZZZ').n, 0);
    eq('no log at all is safe', (S.tradeLog = null, positionFromTrades('AAA').qty), 0);

    S.tradeLog = prevLog; S.registry = prevReg; S.kb = prevKb;
  }

  sec('tradeYearStats');
  {
    const prevLog = S.tradeLog;
    S.tradeLog = { version: 1, trades: [
      { id: '1', date: '2025-01-05', ticker: 'AAA', type: 'buy',  qty: 100, price: 10, fee: 20 },
      { id: '2', date: '2025-06-05', ticker: 'AAA', type: 'div',  qty: 100, price: 1, tax: 10 },
      { id: '3', date: '2026-03-05', ticker: 'AAA', type: 'sell', qty: 50, price: 20, fee: 30 },
      { id: '4', date: '2026-07-05', ticker: 'AAA', type: 'div',  qty: 50, price: 1, tax: 5 }
    ] };
    const st = tradeYearStats();
    near('realised lands in the year it was sold', st['2026'].realized, 50 * (20 - 10.2) - 30);
    eq('the buy year has no realised gain', st['2025'].realized, 0);
    near('dividends by year', st['2025'].dividends, 90);
    near('dividends the next year', st['2026'].dividends, 45);
    near('fees by year', st['2025'].fees, 20);
    eq('trade count by year', [st['2025'].n, st['2026'].n], [2, 2]);
    near('all-time realised', st.all.realized, 50 * (20 - 10.2) - 30);
    near('all-time dividends', st.all.dividends, 135);
    eq('years listed newest first', tradeYears(), ['2026', '2025']);
    S.tradeLog = prevLog;
  }

  // ══════════════════ selling out of a holding ══════════════════
  sec('closedPosition — sold out is not the same as never owned');
  {
    const prevReg = S.registry, prevLog = S.tradeLog, prevShow = S.stShowClosed,
          prevGroup = S.stGroup, prevClosed = S.stClosed, prevRowOpen = S.stRowOpen,
          prevSort = S.plSort;
    S.stGroup = 'none'; S.stClosed = {}; S.stRowOpen = {}; S.stShowClosed = false;
    // Group order follows the sort key, so pin it rather than inheriting
    // whatever an earlier section left behind.
    S.plSort = { key: 'value', dir: 'desc' };
    S.registry = { portfolio_name: 't', stocks: [
      { ticker: 'CPF',  avg_cost: 22, shares: 1000, thesis_score: 40, current_price: 24,
        catalysts: [], thesis_breakers: [] },
      { ticker: 'BDMS', avg_cost: 22, shares: 1000, thesis_score: 75, current_price: 24,
        catalysts: [], thesis_breakers: [] },
      { ticker: 'CPN',  avg_cost: 0,  shares: 0,    thesis_score: 70,
        catalysts: [], thesis_breakers: [] }
    ] };
    S.tradeLog = { version: 1, trades: [
      { id: 'a', date: '2026-01-05', ticker: 'CPF', type: 'buy',  qty: 1000, price: 22, fee: 37 },
      { id: 'b', date: '2026-08-20', ticker: 'CPF', type: 'sell', qty: 1000, price: 24, fee: 40 }
    ] };
    syncPositionsFromTrades();
    const cpf = S.registry.stocks.find(s => s.ticker === 'CPF');
    const cpn = S.registry.stocks.find(s => s.ticker === 'CPN');
    const bdms = S.registry.stocks.find(s => s.ticker === 'BDMS');

    eq('selling everything leaves no shares', cpf.shares, 0);
    ok('a sold-out holding is a closed position', closedPosition(cpf));
    ok('a stock never owned is NOT a closed position — it is a watchlist entry',
       !closedPosition(cpn));
    ok('a stock you still hold is not closed', !closedPosition(bdms));
    eq('the realized profit is kept, not thrown away', cpf.realized_pl, 1923);
    ok('and so is the row itself, for its history',
       !!S.registry.stocks.find(s => s.ticker === 'CPF'));
    eq('closedPositions lists it', closedPositions().map(s => s.ticker), ['CPF']);

    // The complaint: it stayed in the main list, captioned like a watchlist item.
    eq('a sold-out holding drops out of the stock list',
       sortedStockRows().map(s => s.ticker), ['BDMS', 'CPN']);
    renderDashboard();
    let rows = [].slice.call(document.querySelectorAll('#plRows .st-row'))
      .map(r => r.dataset.ticker);
    eq('…and out of the rendered rows', rows, ['BDMS', 'CPN']);
    // Every DOM lookup here is guarded: a regression must show up as one red
    // line, not as a null-deref that takes the whole run down with it.
    const rowText = tk => ([].slice.call(document.querySelectorAll('#plRows .st-row'))
      .filter(r => r.dataset.ticker === tk)[0] || { textContent: '' }).textContent;
    const hdr = ([].slice.call(document.querySelectorAll('.md-card-t'))
      .filter(e => e.textContent.indexOf('หุ้นทั้งหมด') !== -1)[0] || { textContent: '' }).textContent;
    ok('the header counts what you can actually see', hdr.indexOf('(2)') !== -1, hdr);

    // A closed position must not keep voting on the portfolio's score.
    const sum = document.getElementById('portfolioSummary').textContent;
    ok('its score is out of the average', sum.indexOf('73') !== -1, sum.slice(0, 80));
    ok('…and out of the colour counts (CPF was the only 🔴)', sum.indexOf('🔴') === -1);

    // Hidden, not deleted: one tap brings it back.
    const btn = document.getElementById('stClosedBtn') || { classList: { contains: () => true }, textContent: '' };
    ok('the list says how many are hidden', !btn.classList.contains('hidden') &&
       btn.textContent.indexOf('1') !== -1, btn.textContent);
    stToggleClosed();
    rows = [].slice.call(document.querySelectorAll('#plRows .st-row')).map(r => r.dataset.ticker);
    eq('showing them puts it back in the list', rows, ['BDMS', 'CPF', 'CPN']);
    const txt = rowText('CPF');
    ok('and it reads as sold, not as a watchlist item', txt.indexOf('ขายหมดแล้ว') !== -1);
    ok('"Watch only" is gone from it', txt.indexOf('Watch only') === -1);
    ok('it shows what you actually made', txt.indexOf('1,923') !== -1, txt.slice(0, 120));
    ok('and when you sold', txt.indexOf('2026-08-20') !== -1);
    ok('a real watchlist row still says Watch only',
       rowText('CPN').indexOf('Watch only') !== -1, rowText('CPN').slice(0, 80));

    // Grouping gains the third bucket rather than lumping sold in with watched.
    S.stGroup = 'held';
    eq('ถือ/เฝ้าดู now has three buckets',
       stockGroups().map(g => g.name + ':' + g.list.map(x => x.ticker).join('/')),
       ['ถือครองอยู่:BDMS', 'ขายหมดแล้ว:CPF', 'เฝ้าดู (Watch only):CPN']);
    S.stGroup = 'none';

    stToggleClosed();
    eq('hiding them again works', sortedStockRows().map(s => s.ticker), ['BDMS', 'CPN']);

    // Buying back makes it a live holding again, with no leftover state.
    S.tradeLog.trades.push({ id: 'c', date: '2026-08-25', ticker: 'CPF', type: 'buy',
                             qty: 500, price: 23, fee: 19 });
    syncPositionsFromTrades();
    ok('buying back reopens the position', !closedPosition(cpf));
    eq('…and it returns to the list on its own',
       sortedStockRows().map(s => s.ticker), ['BDMS', 'CPF', 'CPN']);

    // Deleting the trades hands the stock back to manual editing, and a
    // hand-edited zero is a watchlist entry, not a sale.
    S.tradeLog = { version: 1, trades: [] };
    syncPositionsFromTrades();
    ok('with no trades left it is not a closed position', !closedPosition(cpf));

    // Choosing to see them has to survive a reload, like the other list
    // preferences — otherwise it silently re-hides on every visit.
    S.stShowClosed = true;
    saveLS();
    ok('the choice is written to localStorage',
       JSON.parse(localStorage.getItem(LS_KEY) || '{}').stShowClosed === true);
    S.stShowClosed = false;
    loadLS();
    eq('…and comes back on load', S.stShowClosed, true);

    S.registry = prevReg; S.tradeLog = prevLog; S.stShowClosed = prevShow;
    S.stGroup = prevGroup; S.stClosed = prevClosed; S.stRowOpen = prevRowOpen;
    S.plSort = prevSort;
    saveLS();
  }

  sec('syncPositionsFromTrades');
  {
    const prevLog = S.tradeLog, prevReg = S.registry, prevKb = S.kb;
    S.kb = { score_history: {}, catalyst_log: {}, guidance_tracker: {}, evidence_clips: [] };
    S.registry = { portfolio_name: 'T', stocks: [
      { ticker: 'AAA', company: 'A', sector: 'Tech', shares: 999, avg_cost: 999, thesis_score: 70, catalysts: [], thesis_breakers: [] },
      { ticker: 'MAN', company: 'M', sector: 'Bank', shares: 40, avg_cost: 5, thesis_score: 70, catalysts: [], thesis_breakers: [] }
    ] };
    S.tradeLog = { version: 1, trades: [
      { id: '1', date: '2026-01-05', ticker: 'AAA', type: 'buy',  qty: 100, price: 10, fee: 0 },
      { id: '2', date: '2026-02-05', ticker: 'AAA', type: 'sell', qty: 40,  price: 15, fee: 0 },
      { id: '3', date: '2026-02-06', ticker: 'AAA', type: 'div',  qty: 60,  price: 1, tax: 6 },
      { id: '4', date: '2026-02-07', ticker: 'NEW', type: 'buy',  qty: 10,  price: 100, fee: 0 }
    ] };
    syncPositionsFromTrades();
    const aaa = S.registry.stocks.find(s => s.ticker === 'AAA');
    eq('shares come from the book', aaa.shares, 60);
    near('average cost comes from the book', aaa.avg_cost, 10);
    near('realised is stored on the stock', aaa.realized_pl, 200);
    near('dividends are stored on the stock', aaa.dividends_received, 54);
    eq('the stock is marked as book-driven', aaa.pos_source, 'trades');
    eq('position date follows the last trade', aaa.position_date, '2026-02-06');
    ok('a ticker only in the book gets created', !!S.registry.stocks.find(s => s.ticker === 'NEW'));
    eq('…with the position from the book', S.registry.stocks.find(s => s.ticker === 'NEW').shares, 10);
    const man = S.registry.stocks.find(s => s.ticker === 'MAN');
    eq('a hand-entered stock is left alone', [man.shares, man.avg_cost], [40, 5]);
    ok('…and is not marked book-driven', !fromTrades(man));

    // remove the trades → the stock goes back to being edited by hand
    S.tradeLog.trades = S.tradeLog.trades.filter(t => t.ticker !== 'AAA');
    syncPositionsFromTrades();
    ok('deleting every trade releases the stock', !fromTrades(S.registry.stocks.find(s => s.ticker === 'AAA')));
    ok('…and clears the derived numbers', S.registry.stocks.find(s => s.ticker === 'AAA').realized_pl === undefined);

    // opening balances for positions that predate the book
    S.tradeLog = { version: 1, trades: [] };
    syncPositionsFromTrades();
    const need = stocksNeedingOpening().map(s => s.ticker).sort();
    // NEW is in the list too: releasing it kept its last position, which is now
    // a hand-held one like any other.
    eq('hand-entered positions are offered an opening balance', need, ['AAA', 'MAN', 'NEW']);
    const op = openingTradeFor(S.registry.stocks.find(s => s.ticker === 'MAN'), '2026-08-20');
    eq('opening trade is a buy of the whole position', [op.type, op.qty, op.price], ['buy', 40, 5]);
    S.tradeLog.trades.push(op);
    syncPositionsFromTrades();
    const man2 = S.registry.stocks.find(s => s.ticker === 'MAN');
    eq('opening balance reproduces the position exactly', [man2.shares, man2.avg_cost], [40, 5]);
    eq('…and it is now book-driven', man2.pos_source, 'trades');
    eq('…so it is no longer offered', stocksNeedingOpening().map(s => s.ticker), ['AAA', 'NEW']);

    S.tradeLog = prevLog; S.registry = prevReg; S.kb = prevKb;
  }

  sec('วางพอร์ต never silently overwrites the book');
  {
    const prevLog = S.tradeLog, prevReg = S.registry, prevKb = S.kb, prevOff = S.offline, prevParsed = S.pasteParsed;
    S.offline = true;
    S.kb = { score_history: {}, catalyst_log: {}, guidance_tracker: {}, evidence_clips: [], value_history: [] };
    S.registry = { portfolio_name: 'T', stocks: [] };
    S.tradeLog = { version: 1, trades: [
      { id: '1', date: '2026-01-05', ticker: 'BOOK', type: 'buy', qty: 100, price: 10, fee: 0 }
    ] };
    syncPositionsFromTrades();
    S.registry.stocks.push({ ticker: 'HAND', company: 'H', sector: '—', shares: 10, avg_cost: 5, thesis_score: 70, catalysts: [], thesis_breakers: [] });

    S.pasteParsed = parsePortfolioPaste('#วันที่ 2026-08-01\nBOOK | 999 | 99 | 12\nHAND | 20 | 6 | 7');
    S.pasteOverwrite = false;
    applyPastePort();
    const book = S.registry.stocks.find(s => s.ticker === 'BOOK');
    const hand = S.registry.stocks.find(s => s.ticker === 'HAND');
    eq('a book-driven position survives the paste', [book.shares, book.avg_cost], [100, 10]);
    eq('…but its market price is still updated', book.current_price, 12);
    eq('a hand-entered position is updated as before', [hand.shares, hand.avg_cost], [20, 6]);

    // ticking the override hands the stock back to the pasted numbers
    S.pasteParsed = parsePortfolioPaste('#วันที่ 2026-08-02\nBOOK | 999 | 99 | 13');
    S.pasteOverwrite = true;
    applyPastePort();
    const book2 = S.registry.stocks.find(s => s.ticker === 'BOOK');
    eq('override wins when asked for', [book2.shares, book2.avg_cost], [999, 99]);
    eq('…and the stock stops following the book', book2.pos_source, 'manual-override');
    eq('…while the trades themselves are untouched', S.tradeLog.trades.length, 1);
    S.pasteOverwrite = false;
    syncPositionsFromTrades();   // what every reload does
    eq('a pasted override survives the next reload', [book2.shares, book2.avg_cost], [999, 99]);
    eq('…and an overridden stock is not offered an opening balance', stocksNeedingOpening().map(s => s.ticker), ['HAND']);

    S.tradeLog = prevLog; S.registry = prevReg; S.kb = prevKb; S.offline = prevOff; S.pasteParsed = prevParsed;
  }

  sec('✏️ edit of a book-driven position survives a reload');
  {
    const prevLog = S.tradeLog, prevReg = S.registry, prevKb = S.kb, prevOff = S.offline;
    S.offline = true;
    S.kb = { score_history: {}, catalyst_log: {}, guidance_tracker: {}, evidence_clips: [], value_history: [] };
    S.registry = { portfolio_name: 'T', stocks: [] };
    S.tradeLog = { version: 1, trades: [
      { id: '1', date: '2026-08-12', ticker: 'CPN', type: 'buy', qty: 1000, price: 52.59, fee: 0 },
      { id: '2', date: '2026-08-12', ticker: 'PTT', type: 'buy', qty: 8800, price: 32.52, fee: 0 }
    ] };
    syncPositionsFromTrades();
    const saveBtn = document.querySelector('#editDetailsModal .btn-p');

    openEditDetails('CPN');
    ok('the modal says the book owns the numbers', document.getElementById('edPosNote').textContent.indexOf('สมุด') !== -1);
    document.getElementById('edShares').value = '1800';
    document.getElementById('edAvgCost').value = '57.65';
    saveBtn.click();
    const cpn = () => S.registry.stocks.find(s => s.ticker === 'CPN');
    eq('the edit is applied', [cpn().shares, cpn().avg_cost], [1800, 57.65]);
    eq('…and the stock stops following the book', cpn().pos_source, 'manual-override');
    syncPositionsFromTrades();   // what every reload does
    eq('the edit survives the next reload', [cpn().shares, cpn().avg_cost], [1800, 57.65]);

    openEditDetails('PTT');
    document.getElementById('edCompany').value = 'PTT Plc';
    saveBtn.click();
    const ptt = S.registry.stocks.find(s => s.ticker === 'PTT');
    eq('saving without touching the numbers keeps the book in charge', ptt.pos_source, 'trades');

    openEditDetails('CPN');
    ok('an overridden stock offers the way back', !!document.querySelector('#edPosNote a'));
    document.querySelector('#edPosNote a').click();
    eq('↩︎ puts the book numbers back in the form', [document.getElementById('edShares').value, document.getElementById('edAvgCost').value], ['1000', '52.59']);
    saveBtn.click();
    eq('…and saving hands the stock back to the book', [cpn().shares, cpn().avg_cost, cpn().pos_source], [1000, 52.59, 'trades']);

    S.tradeLog = prevLog; S.registry = prevReg; S.kb = prevKb; S.offline = prevOff;
  }

  sec('trade log screen');
  {
    const prevLog = S.tradeLog, prevReg = S.registry, prevKb = S.kb, prevOff = S.offline;
    S.offline = true;
    S.kb = { score_history: {}, catalyst_log: {}, guidance_tracker: {}, evidence_clips: [], value_history: [] };
    S.registry = { portfolio_name: 'T', stocks: [
      { ticker: 'AAA', company: 'A', sector: 'Tech', shares: 0, avg_cost: 0, thesis_score: 70, catalysts: [], thesis_breakers: [] }
    ] };
    S.tradeLog = { version: 1, trades: [] };
    openTrades();
    ok('empty book explains itself', /ยังไม่มีรายการ/.test(document.getElementById('tradeList').textContent));

    // add a buy through the real form
    openTradeForm();
    document.getElementById('tfDate').value = '2026-02-01';
    document.getElementById('tfType').value = 'buy';
    document.getElementById('tfTicker').value = 'aaa';
    document.getElementById('tfQty').value = '100';
    document.getElementById('tfPrice').value = '10';
    document.getElementById('tfFee').value = '25';
    updateTradePreview();
    ok('form previews what it will cost', /1,025/.test(document.getElementById('tfPreview').textContent),
       document.getElementById('tfPreview').textContent);
    saveTradeForm();
    eq('the trade is in the book', S.tradeLog.trades.length, 1);
    eq('ticker is stored uppercase', S.tradeLog.trades[0].ticker, 'AAA');
    eq('the position follows immediately', S.registry.stocks.find(s => s.ticker === 'AAA').shares, 100);
    ok('the list shows it', /AAA · ซื้อ/.test(document.getElementById('tradeList').textContent));
    ok('the summary counts it', /รายการ/.test(document.getElementById('tradeSummary').textContent));

    // a sell shows what it realised
    openTradeForm();
    document.getElementById('tfDate').value = '2026-03-01';
    document.getElementById('tfType').value = 'sell';
    document.getElementById('tfTicker').value = 'AAA';
    document.getElementById('tfQty').value = '50';
    document.getElementById('tfPrice').value = '20';
    document.getElementById('tfFee').value = '0';
    saveTradeForm();
    eq('two entries now', S.tradeLog.trades.length, 2);
    eq('shares halved', S.registry.stocks.find(s => s.ticker === 'AAA').shares, 50);
    ok('the sell row shows realised gain', /กำไรที่รับรู้/.test(document.getElementById('tradeList').textContent));
    ok('newest entry is listed first',
       document.getElementById('tradeList').textContent.indexOf('2026-03-01') <
       document.getElementById('tradeList').textContent.indexOf('2026-02-01'));

    // a dividend prefills the 10% withholding
    openTradeForm();
    document.getElementById('tfQty').value = '50';
    document.getElementById('tfPrice').value = '2';
    document.getElementById('tfType').value = 'div';
    onTradeTypeChange();
    near('withholding prefilled at 10%', +document.getElementById('tfTax').value, 10);
    ok('fee field hides for dividends', document.getElementById('tfFeeGroup').classList.contains('hidden'));
    document.getElementById('tfDate').value = '2026-05-01';
    document.getElementById('tfTicker').value = 'AAA';
    saveTradeForm();
    near('dividend recorded net of tax', positionFromTrades('AAA').dividends, 90);

    // filters
    setTradeYear('2026');
    eq('all three are in 2026', filteredTrades().length, 3);
    setTradeTicker('AAA');
    eq('filtering by ticker keeps them', filteredTrades().length, 3);
    setTradeYear('all');
    eq('back to everything', filteredTrades().length, 3);

    // the detail modal shows the stock's own page of the book
    const dh = tradeDetailHtml(S.registry.stocks.find(s => s.ticker === 'AAA'));
    ok('detail shows the entry count', /3 รายการ/.test(dh), dh.slice(0, 120));
    ok('detail shows realised gain', /กำไรที่ขายจริง/.test(dh));
    ok('detail of an untouched stock offers to start one',
       /ยังไม่มีรายการ/.test(tradeDetailHtml({ ticker: 'ZZZ' })));

    // deleting the last trade of a ticker releases it
    S.tradeLog.trades = [];
    syncPositionsFromTrades();
    ok('no trades → not book-driven', !fromTrades(S.registry.stocks.find(s => s.ticker === 'AAA')));

    closeM('tradeModal');
    S.tradeLog = prevLog; S.registry = prevReg; S.kb = prevKb; S.offline = prevOff;
  }

  // ══════════════════ benchmark vs the index ══════════════════
  sec('benchParseChart');
  {
    const payload = { chart: { result: [{
      timestamp: [1754006400, 1754092800, 1754179200],
      indicators: { quote: [{ close: [1200, null, 1230] }] }
    }] } };
    const pts = benchParseChart(payload);
    eq('drops days with no close', pts.length, 2);
    eq('closes come through', pts.map(p => p.close), [1200, 1230]);
    ok('dates look like dates', /^\d{4}-\d{2}-\d{2}$/.test(pts[0].date), pts[0].date);
    eq('an error payload is empty, not a crash', benchParseChart({ chart: { error: 'x' } }), []);
    eq('null payload is empty', benchParseChart(null), []);
    eq('missing quotes is empty', benchParseChart({ chart: { result: [{ timestamp: [1] }] } }), []);
  }

  sec('benchOverlay / benchVerdict');
  {
    const prevBench = S.bench, prevRange = S.plRange;
    S.plRange = 'all';
    S.bench = { symbol: '^SET.BK', points: [
      { date: '2026-01-01', close: 1000 },
      { date: '2026-02-01', close: 1100 },
      { date: '2026-03-01', close: 1050 }
    ] };
    eq('close on an exact date', benchCloseOn('2026-02-01'), 1100);
    eq('close falls back to the last trading day before', benchCloseOn('2026-02-15'), 1100);
    eq('before the series starts there is nothing', benchCloseOn('2025-12-31'), null);

    const hist = [
      { date: '2026-01-01', value: 100000, cost: 90000 },
      { date: '2026-02-01', value: 120000, cost: 90000 },
      { date: '2026-03-01', value: 130000, cost: 90000 }
    ];
    const ov = benchOverlay(hist);
    // the same money put into the index on day one
    eq('overlay starts at the portfolio value', ov[0], 100000);
    near('overlay follows the index', ov[1], 110000);
    near('…and back down with it', ov[2], 105000);

    const v = benchVerdict(hist);
    near('portfolio return', v.port, 30);
    near('index return', v.bench, 5);
    near('difference is the alpha', v.diff, 25);
    ok('note says it beat the index', /ชนะดัชนี/.test(benchNoteHtml(hist)), benchNoteHtml(hist));

    // a portfolio that lags
    const lag = [{ date: '2026-01-01', value: 100000, cost: 90000 }, { date: '2026-02-01', value: 101000, cost: 90000 }];
    ok('note says it lagged', /แพ้ดัชนี/.test(benchNoteHtml(lag)));

    S.bench = null;
    eq('no index data → no overlay', benchOverlay(hist), null);
    eq('…and no verdict', benchVerdict(hist), null);
    ok('…so the note offers to fetch it', /ดึงดัชนี SET/.test(benchNoteHtml(hist)));
    S.bench = { symbol: 'x', points: [{ date: '2027-01-01', close: 1000 }] };
    eq('index history that starts after the range is unusable', benchOverlay(hist), null);
    S.bench = prevBench; S.plRange = prevRange;
  }

  // ══════════════════ dividends ══════════════════
  sec('last12Months');
  eq('twelve months ending this one', last12Months('2026-08-20').length, 12);
  eq('oldest is eleven months back', last12Months('2026-08-20')[0], '2025-09');
  eq('newest is this month', last12Months('2026-08-20')[11], '2026-08');
  eq('crossing the new year', last12Months('2026-01-15')[0], '2025-02');

  sec('divByMonth / divByTicker12m / forecast');
  {
    const prevLog = S.tradeLog, prevReg = S.registry, prevXd = S.xd;
    S.tradeLog = { version: 1, trades: [
      { id: 'd1', date: '2026-04-22', ticker: 'SCB',  type: 'div', qty: 500,  price: 5.5,  tax: 275 },
      { id: 'd2', date: '2026-08-06', ticker: 'BDMS', type: 'div', qty: 1000, price: 0.75, tax: 75 },
      { id: 'd3', date: '2024-05-05', ticker: 'SCB',  type: 'div', qty: 500,  price: 4,    tax: 200 },
      { id: 'b1', date: '2026-01-05', ticker: 'SCB',  type: 'buy', qty: 500,  price: 105,  fee: 0 }
    ] };
    const months = divByMonth('2026-08-20');
    eq('twelve buckets', months.length, 12);
    near('april dividend lands in april', months.find(m => m.month === '2026-04').amount, 2475);
    near('august dividend lands in august', months.find(m => m.month === '2026-08').amount, 675);
    eq('a month with nothing is zero, not missing', months.find(m => m.month === '2026-06').amount, 0);
    near('twelve-month total', divTotal12m('2026-08-20'), 3150);
    ok('an old dividend is outside the window', divTotal12m('2026-08-20') < 3150 + 1600);
    ok('buys are not dividends', divTrades().length === 3);

    const byTk = divByTicker12m('2026-08-20');
    near('per-stock received', byTk.SCB.received, 2475);
    near('per-share for the year', byTk.SCB.dps, 5.5);
    ok('the old year is excluded from per-stock too', Math.abs(byTk.SCB.dps - 5.5) < 1e-9);

    S.registry = { stocks: [
      { ticker: 'SCB',  shares: 500,  avg_cost: 105 },
      { ticker: 'BDMS', shares: 1000, avg_cost: 22.5 },
      { ticker: 'NEW',  shares: 200,  avg_cost: 10 },
      { ticker: 'DRX',  shares: 100,  avg_cost: 50 },
      { ticker: 'GONE', shares: 0,    avg_cost: 0 }
    ] };
    S.xd = { fetched_at: 'x', items: { NEW: { dps: 1.25, conf: 'confirmed' }, DRX: { dps: 3, isDR: true } } };
    const fc = divForecast12m('2026-08-20');
    eq('biggest expected first', fc.map(r => r.ticker), ['SCB', 'BDMS', 'NEW']);
    near('forecast repeats what it paid per share', fc[0].cash, 2750);
    eq('…from the book when there is history', fc[0].source, 'book');
    eq('a stock with no history falls back to XD', fc[2].source, 'xd');
    near('…on the shares held now', fc[2].cash, 250);
    ok('DRs are left out (issuer sets its own amount)', !fc.find(r => r.ticker === 'DRX'));
    ok('stocks no longer held are left out', !fc.find(r => r.ticker === 'GONE'));

    near('yield on cost', yieldOnCost({ ticker: 'SCB', shares: 500, avg_cost: 105 }, '2026-08-20'), 2475 / 52500 * 100);
    eq('no dividends → no yield on cost', yieldOnCost({ ticker: 'NEW', shares: 200, avg_cost: 10 }, '2026-08-20'), null);
    eq('no cost → no yield on cost', yieldOnCost({ ticker: 'SCB', shares: 0, avg_cost: 0 }, '2026-08-20'), null);

    // the screen
    renderDivBook();
    const h = document.getElementById('divBook').innerHTML;
    ok('shows the twelve-month total', h.indexOf('฿3,150') !== -1);
    ok('shows a bar per month', document.querySelectorAll('#divBook .dv-bar').length === 12);
    ok('lists the forecast', h.indexOf('SCB') !== -1 && h.indexOf('฿2,750') !== -1);
    ok('marks rows that came from XD instead of the book', h.indexOf('จาก XD') !== -1);
    ok('shows yield on cost', h.indexOf('4.71%') !== -1, 'yield row missing');

    S.tradeLog = { version: 1, trades: [] };
    renderDivBook();
    ok('with no dividends yet it says how to start',
       /ยังไม่มีปันผลในสมุด/.test(document.getElementById('divBook').textContent));

    S.tradeLog = prevLog; S.registry = prevReg; S.xd = prevXd;
  }

  sec('logging a dividend from the XD table');
  {
    const prevLog = S.tradeLog, prevReg = S.registry, prevOff = S.offline;
    S.offline = true;
    S.registry = { stocks: [{ ticker: 'CPF', company: 'C', sector: '—', shares: 6500, avg_cost: 20, thesis_score: 70, catalysts: [], thesis_breakers: [] }] };
    S.tradeLog = { version: 1, trades: [] };
    const btn = document.createElement('button');
    btn.dataset.tk = 'CPF'; btn.dataset.dps = '0.45'; btn.dataset.shares = '6500'; btn.dataset.date = '2026-08-31';
    logDividendFor(btn);
    eq('form opens as a dividend', document.getElementById('tfType').value, 'div');
    eq('ticker prefilled', document.getElementById('tfTicker').value, 'CPF');
    eq('shares prefilled', +document.getElementById('tfQty').value, 6500);
    eq('amount per share prefilled', +document.getElementById('tfPrice').value, 0.45);
    eq('XD date prefilled', document.getElementById('tfDate').value, '2026-08-31');
    near('10% withholding prefilled', +document.getElementById('tfTax').value, 292.5);
    saveTradeForm();
    near('saving it books the net amount', positionFromTrades('CPF').dividends, 6500 * 0.45 - 292.5);
    closeM('tradeModal');
    S.tradeLog = prevLog; S.registry = prevReg; S.offline = prevOff;
  }

  // ══════════════════ target allocation ══════════════════
  sec('rebalanceRows');
  {
    const prevReg = S.registry, prevAsset = S.assetReg, prevOff = S.offline;
    S.offline = true;
    S.registry = { stocks: [
      { ticker: 'A', sector: 'Tech', shares: 100, avg_cost: 10, current_price: 60 },   // 6000
      { ticker: 'B', sector: 'Bank', shares: 100, avg_cost: 10, current_price: 30 },   // 3000
      { ticker: 'C', sector: 'Food', shares: 100, avg_cost: 10, current_price: 10 },   // 1000
      { ticker: 'W', sector: 'Tech', shares: 0,   avg_cost: 0 }                        // watch only
    ] };
    S.assetReg = { version: 1, assets: [], snapshots: [], settings: { usdthb_override: 35, targets: {} } };

    eq('mix by sector', actualSectorMix().map(r => [r.key, r.value]).sort(),
       [['Bank', 3000], ['Food', 1000], ['Tech', 6000]]);
    ok('watch-only stocks are not part of the mix', actualSectorMix().length === 3);

    setTargets('sector', { Tech: 40, Bank: 40, Gold: 20 });
    const rows = rebalanceRows('sector');
    eq('biggest holding first', rows.map(r => r.key), ['Tech', 'Bank', 'Food', 'Gold']);
    near('actual percent', rows[0].pct, 60);
    near('over target by baht', rows[0].diffBaht, 2000);      // 60% of 10000 vs 40%
    near('under target by baht', rows[1].diffBaht, -1000);    // 30% vs 40%
    ok('a bucket with no target is flagged', rows[2].hasTarget === false);
    eq('a target with nothing held still shows up', [rows[3].key, rows[3].value], ['Gold', 0]);
    near('…and says how much to add', rows[3].diffBaht, -2000);
    near('targets add up', targetSum('sector'), 100);

    const card = targetCardHtml('sector');
    ok('over-weight says to trim', /ลด ฿2,000/.test(card), card.slice(0, 300));
    ok('under-weight says to add', /เพิ่ม ฿1,000/.test(card));
    ok('a bucket without a target says so', /ยังไม่ตั้งเป้า/.test(card));

    // within tolerance counts as on plan
    setTargets('sector', { Tech: 59, Bank: 30, Food: 11 });
    ok('close enough is on plan', /ตามแผน/.test(targetCardHtml('sector')));
    // a target set that does not add to 100 warns but still works
    setTargets('sector', { Tech: 50 });
    ok('a lopsided target set warns', /รวมเป้าหมาย 50%/.test(targetCardHtml('sector')));
    setTargets('sector', {});
    ok('no targets at all invites setting them', /ยังไม่ได้ตั้งเป้าหมาย/.test(targetCardHtml('sector')));

    // net worth uses asset classes instead
    S.assetReg.assets = [
      { id: 'a1', kind: 'asset', cat: 'Gold', name: 'ทอง', price_mode: 'manual', manual_price: 5000, qty: 1, price_cur: 'THB' },
      { id: 'a2', kind: 'liability', cat: 'Loan', name: 'หนี้', price_mode: 'manual', manual_price: 3000, qty: 1, price_cur: 'THB' }
    ];
    const mix = actualClassMix();
    eq('stocks and asset categories, no debts', mix.map(r => r.key), ['หุ้น', 'Gold']);
    near('stock side comes from the portfolio', mix[0].value, 10000);
    setTargets('class', { 'หุ้น': 50, Gold: 50 });
    const cls = rebalanceRows('class');
    near('net worth rebalance in baht', cls[0].diffBaht, 2500);   // 10000 of 15000 vs 50%
    eq('the two kinds keep separate targets', Object.keys(targetsFor('sector')).length, 0);

    // editing through the modal
    openTargets('sector');
    const inputs = () => [...document.querySelectorAll('#targetBody .tg-input')];
    eq('one input per bucket', inputs().length, 3);
    inputs()[0].value = '50';
    inputs()[1].value = '30';
    inputs()[2].value = '';
    updateTargetSum();
    ok('the running total is shown', /80%/.test(document.getElementById('tgSum').textContent));
    ok('…and warns it is not 100', /100%/.test(document.getElementById('tgSum').textContent));
    eq('blank means no target', Object.keys(readTargetInputs()).sort(), ['Bank', 'Tech']);
    saveTargets();
    eq('targets are stored on the asset registry', S.assetReg.settings.targets.sector, { Tech: 50, Bank: 30 });
    ok('the modal closes on save', document.getElementById('targetModal').classList.contains('hidden'));

    S.registry = prevReg; S.assetReg = prevAsset; S.offline = prevOff;
  }

  // ══════════════════ annual report + export ══════════════════
  sec('divTaxCredit');
  near('20% rate credits a quarter of the dividend', divTaxCredit(1000, 20), 250);
  near('30% rate', divTaxCredit(1000, 30), 1000 * 30 / 70);
  near('default rate is 20%', divTaxCredit(1000), 250);
  eq('no rate → no credit', divTaxCredit(1000, 0), 0);
  eq('a nonsense rate → no credit', divTaxCredit(1000, 100), 0);

  sec('positionsAsOf / valueOn');
  {
    const prevLog = S.tradeLog, prevKb = S.kb;
    S.tradeLog = { version: 1, trades: [
      { id: '1', date: '2025-03-01', ticker: 'AAA', type: 'buy',  qty: 100, price: 10, fee: 0 },
      { id: '2', date: '2026-02-01', ticker: 'AAA', type: 'buy',  qty: 100, price: 20, fee: 0 },
      { id: '3', date: '2026-06-01', ticker: 'AAA', type: 'sell', qty: 150, price: 25, fee: 0 },
      { id: '4', date: '2026-06-01', ticker: 'BBB', type: 'buy',  qty: 10,  price: 100, fee: 0 }
    ] };
    let at = positionsAsOf('2025-12-31');
    eq('only what was held back then', at.map(r => r.ticker), ['AAA']);
    eq('…at the quantity held then', at[0].qty, 100);
    near('…and the average then', at[0].avgCost, 10);
    at = positionsAsOf('2026-12-31');
    eq('later, both are held', at.map(r => r.ticker).sort(), ['AAA', 'BBB']);
    eq('…after the sale', at.find(r => r.ticker === 'AAA').qty, 50);

    S.kb = { value_history: [
      { date: '2025-12-20', value: 900, cost: 800 },
      { date: '2026-01-10', value: 1000, cost: 800 },
      { date: '2026-08-01', value: 1400, cost: 900 }
    ] };
    eq('value on a date takes the last point at or before it', valueOn('2026-01-01').date, '2025-12-20');
    eq('exact match wins', valueOn('2026-08-01').value, 1400);
    eq('before any history there is nothing', valueOn('2020-01-01'), null);
    S.tradeLog = prevLog; S.kb = prevKb;
  }

  sec('reportData');
  {
    const prevLog = S.tradeLog, prevKb = S.kb, prevReg = S.registry;
    S.registry = { portfolio_name: 'T', stocks: [] };
    S.kb = { value_history: [
      { date: '2024-12-28', value: 100000, cost: 95000 },
      { date: '2025-12-30', value: 150000, cost: 120000 }
    ] };
    S.tradeLog = { version: 1, trades: [
      { id: '1', date: '2025-02-01', ticker: 'AAA', type: 'buy',  qty: 1000, price: 10, fee: 30 },
      { id: '2', date: '2025-05-01', ticker: 'AAA', type: 'div',  qty: 1000, price: 1,  tax: 100 },
      { id: '3', date: '2025-09-01', ticker: 'AAA', type: 'sell', qty: 400,  price: 15, fee: 25 },
      { id: '4', date: '2024-04-01', ticker: 'OLD', type: 'buy',  qty: 10,   price: 5,  fee: 0 }
    ] };
    const d = reportData('2025', 20);
    eq('only this year’s trades', d.trades.length, 3);
    near('bought includes the fee', d.bought, 10030);
    near('sold is net of the fee', d.sold, 5975);
    near('net invested', d.netInvested, 10030 - 5975);
    near('realised for the year', d.stats.realized, 400 * (15 - 10.03) - 25);
    eq('one dividend row', d.divs.length, 1);
    near('dividend gross', d.divTotals.gross, 1000);
    near('dividend net', d.divTotals.net, 900);
    near('tax credit at 20%', d.divTotals.credit, 250);
    eq('opening value is the last point before the year', d.startVal.date, '2024-12-28');
    eq('closing value is the last point in the year', d.endVal.date, '2025-12-30');
    ok('a finished year is not marked current', d.isCurrent === false);
    eq('holdings for a past year come from the book', d.holdings.map(h => h.ticker).sort(), ['AAA', 'OLD']);
    eq('…at the year-end quantity', d.holdings.find(h => h.ticker === 'AAA').qty, 600);

    const html = reportHtml(d);
    ok('report names the year', /รายงานพอร์ตประจำปี 2025/.test(html));
    ok('report shows realised gain', /กำไรที่ขายจริง/.test(html));
    ok('report shows the tax credit', /เครดิตภาษี/.test(html));
    ok('report explains the credit rate', /อัตราภาษีนิติบุคคล 20%/.test(html));
    ok('report lists the trades', /2025-09-01/.test(html));

    const now = new Date().toISOString().slice(0, 4);
    ok('the running year is marked as unfinished', reportData(now, 20).isCurrent === true);

    S.tradeLog = prevLog; S.kb = prevKb; S.registry = prevReg;
  }

  sec('CSV export');
  {
    const prevLog = S.tradeLog;
    S.tradeLog = { version: 1, trades: [
      { id: '1', date: '2026-02-01', ticker: 'AAA', type: 'buy',  qty: 100, price: 10, fee: 5, note: 'ปกติ' },
      { id: '2', date: '2026-03-01', ticker: 'AAA', type: 'sell', qty: 50,  price: 12, fee: 5, note: 'ขาย, ครึ่งนึง' },
      { id: '3', date: '2025-03-01', ticker: 'OLD', type: 'div',  qty: 10,  price: 1, tax: 1 }
    ] };
    const csv = tradesCsv('2026').split('\n');
    eq('header row', csv[0].split(',')[0], 'วันที่');
    eq('a row per trade in that year', csv.length, 3);
    ok('buys are negative money out', csv[1].indexOf('-1005') !== -1, csv[1]);
    ok('sells are positive money in', csv[2].indexOf('595') !== -1, csv[2]);
    ok('a comma inside a note is quoted', /"ขาย, ครึ่งนึง"/.test(csv[2]), csv[2]);
    eq('all years exports everything', tradesCsv('all').split('\n').length, 4);
    eq('quotes inside text are doubled', csvCell('a"b'), '"a""b"');
    eq('plain text is left alone', csvCell('AAA'), 'AAA');
    S.tradeLog = prevLog;
  }

  // ══════════════════ monthly insights ══════════════════
  sec('monthBounds / monthStats');
  {
    eq('month start and end', monthBounds('2026-02'), { start: '2026-02-01', end: '2026-02-28' });
    eq('a 31-day month', monthBounds('2026-08').end, '2026-08-31');
    eq('a leap February', monthBounds('2024-02').end, '2024-02-29');

    const prevKb = S.kb, prevLog = S.tradeLog, prevBench = S.bench;
    S.kb = { score_history: {
        AAA: [{ date: '2026-02-10', score: 80, delta: 10, reason: 'งบดี' },
              { date: '2026-03-10', score: 78, delta: -2, reason: 'ราคาแพง' }],
        BBB: [{ date: '2026-02-20', score: 60, delta: 0, reason: 'ไม่เปลี่ยน' }]
      },
      value_history: [
        { date: '2026-01-30', value: 100000, cost: 90000 },
        { date: '2026-02-15', value: 105000, cost: 90000 },
        { date: '2026-02-27', value: 110000, cost: 90000 }
      ] };
    S.tradeLog = { version: 1, trades: [
      { id: '1', date: '2026-02-05', ticker: 'AAA', type: 'buy',  qty: 100, price: 10, fee: 20 },
      { id: '2', date: '2026-02-25', ticker: 'AAA', type: 'sell', qty: 50,  price: 14, fee: 10 },
      { id: '3', date: '2026-03-05', ticker: 'AAA', type: 'div',  qty: 50,  price: 1, tax: 5 }
    ] };
    S.bench = { symbol: 'x', points: [
      { date: '2026-01-30', close: 1000 }, { date: '2026-02-27', close: 1020 }
    ] };
    const m = monthStats('2026-02');
    near('value change over the month', m.chgPct, 10);
    near('index change over the same span', m.benchPct, 2);
    eq('only that month’s trades', m.trades.length, 2);
    near('bought in the month', m.bought, 1020);
    near('sold in the month', m.sold, 690);
    near('realised in the month', m.realized, 50 * (14 - 10.2) - 10);
    eq('dividends land in their own month', m.dividends, 0);
    near('march dividend shows up in march', monthStats('2026-03').dividends, 45);
    eq('score moves in the month', m.scoreMoves.map(x => x.ticker), ['AAA']);
    ok('a zero-delta score entry is not a move', m.scoreMoves.length === 1);
    eq('a quiet month is empty but safe', monthStats('2026-06').trades.length, 0);

    openInsights('2026-02');
    const body = document.getElementById('insightsBody');
    ok('shows the month’s value change', /\+10\.00%/.test(body.textContent), body.textContent.slice(0, 200));
    ok('compares with the index', /ชนะดัชนี 8\.00%/.test(body.textContent));
    ok('lists the month’s trades', /AAA/.test(body.textContent));
    ok('lists the score moves', /งบดี/.test(body.textContent));
    ok('a month chip per month', document.querySelectorAll('#insightsBody .sort-chip').length === 12);
    closeM('insightsModal');
    S.kb = prevKb; S.tradeLog = prevLog; S.bench = prevBench;
  }

  // ══════════════════ alert rules ══════════════════
  sec('evalAlertRules');
  {
    const prevReg = S.registry, prevAlerts = S.alerts, prevXd = S.xd, prevKb = S.kb, prevOff = S.offline;
    S.offline = true;
    S.kb = { score_history: {}, catalyst_log: {}, guidance_tracker: {}, evidence_clips: [] };
    S.registry = { stocks: [
      { ticker: 'AAA', sector: 'Tech', shares: 100, avg_cost: 10, current_price: 12, thesis_score: 70, catalysts: [], price_updated: new Date().toISOString() },
      { ticker: 'BBB', sector: 'Bank', shares: 100, avg_cost: 20, current_price: 15, thesis_score: 70, catalysts: [], price_updated: new Date().toISOString() },
      { ticker: 'NOP', sector: 'Food', shares: 100, avg_cost: 10, thesis_score: 70, catalysts: [], price_updated: new Date().toISOString() }
    ] };
    S.xd = { fetched_at: 'x', items: { AAA: { xd: xdToday(), dps: 1, conf: 'confirmed' } } };
    S.alerts = { version: 1, rules: [
      { id: 'r1', ticker: 'AAA', type: 'price_above', value: 11, enabled: true },
      { id: 'r2', ticker: 'AAA', type: 'price_above', value: 20, enabled: true },
      { id: 'r3', ticker: 'BBB', type: 'price_below', value: 16, enabled: true },
      { id: 'r4', ticker: 'BBB', type: 'below_cost_pct', value: 20, enabled: true },
      { id: 'r5', ticker: 'AAA', type: 'gain_pct', value: 15, enabled: true },
      { id: 'r6', ticker: '',    type: 'xd_within', value: 7, enabled: true },
      { id: 'r7', ticker: 'NOP', type: 'price_below', value: 5, enabled: true },
      { id: 'r8', ticker: 'ZZZ', type: 'price_above', value: 5, enabled: true },
      { id: 'r9', ticker: 'AAA', type: 'price_above', value: 1, enabled: false }
    ] };
    const res = evalAlertRules();
    const hit = id => res.find(x => x.rule.id === id).hit;
    eq('disabled rules are not evaluated at all', res.length, 8);
    ok('price target reached', hit('r1'));
    ok('price target not reached', !hit('r2'));
    ok('price floor reached', hit('r3'));
    ok('down 25% trips a 20% stop', hit('r4'));
    ok('up 20% trips a 15% gain rule', hit('r5'));
    ok('XD within 7 days', hit('r6'));
    ok('a stock with no market price cannot trip', !hit('r7'));
    eq('…and says why', res.find(x => x.rule.id === 'r7').detail, 'ยังไม่มีราคาตลาด');
    ok('an unknown ticker cannot trip', !hit('r8'));
    ok('…and says so', /ไม่พบ ZZZ/.test(res.find(x => x.rule.id === 'r8').detail));

    // hits appear on the dashboard alerts panel
    const titles = getAlerts().map(a => a.title).join(' | ');
    ok('a tripped rule becomes an alert card', /🔔 AAA ราคาขึ้นถึง 11/.test(titles), titles);
    ok('an untripped rule stays quiet', titles.indexOf('ราคาขึ้นถึง 20') === -1);

    // the screen + the routine handoff
    openAlertRules();
    ok('rules are listed', /AAA ราคาขึ้นถึง 11/.test(document.getElementById('rulesBody').textContent));
    ok('counts what is tripped now', /เข้าเงื่อนไขตอนนี้/.test(document.getElementById('rulesBody').textContent));
    const prompt = routinePromptText();
    ok('routine prompt names the file', prompt.indexOf('alert_rules.json') !== -1);
    ok('routine prompt carries the folder id', prompt.indexOf(S.folderId) !== -1);
    ok('routine prompt lists the rules', /AAA ราคาขึ้นถึง 11/.test(prompt));
    ok('routine prompt says not to mail when nothing trips', /ไม่ต้องส่งอีเมล/.test(prompt));

    // add + delete through the form
    document.getElementById('rlTicker').value = 'aaa';
    document.getElementById('rlType').value = 'price_below';
    document.getElementById('rlValue').value = '9';
    addAlertRule();
    eq('rule added and uppercased', S.alerts.rules[S.alerts.rules.length - 1].ticker, 'AAA');
    const newId = S.alerts.rules[S.alerts.rules.length - 1].id;
    deleteAlertRule(newId);
    ok('rule deleted', !S.alerts.rules.find(r => r.id === newId));
    document.getElementById('rlValue').value = '';
    addAlertRule();
    eq('a rule with no value is refused', S.alerts.rules.length, 9);
    closeM('rulesModal');

    S.registry = prevReg; S.alerts = prevAlerts; S.xd = prevXd; S.kb = prevKb; S.offline = prevOff;
  }

  // ══════════════════ network layer, with fetch stubbed ══════════════════
  // NOTE: these are the only async assertions in the suite, which is why the
  // harness IIFE is async. Anything added below them still runs, but it must
  // stay ABOVE the L.push('PASS …') footer or its results are dropped.
  sec('tvScan / fetchQuotesFor / fetchXdTV (stubbed fetch)');
  try {
    const realFetch = window.fetch;
    const calls = [];
    function stub(handler) {
      window.fetch = function (url, opts) {
        calls.push({ url: String(url), opts: opts });
        return Promise.resolve(handler(String(url), opts));
      };
    }
    function jsonRes(obj) {
      return { ok: true, status: 200, json: function () { return Promise.resolve(obj); },
               text: function () { return Promise.resolve(JSON.stringify(obj)); } };
    }
    const dead = { ok: false, status: 503, json: function () { return Promise.reject(new Error('no')); },
                   text: function () { return Promise.resolve(''); } };

    // — tvScan maps columns back onto ticker names
    calls.length = 0;
    stub(function () {
      return jsonRes({ totalCount: 2, data: [
        { s: 'SET:M', d: ['M', 21.8, -0.5] },
        { s: 'SET:PTT', d: ['PTT', 41, 0.5] }
      ] });
    });
    let rows = await tvScan(['M', 'PTT', 'GONE', 'MC.PA'], ['name', 'close', 'change_abs']);
    eq('one request for the whole list', calls.length, 1);
    eq('posts to the scanner', calls[0].url, 'https://scanner.tradingview.com/thailand/scan');
    eq('uses POST', calls[0].opts.method, 'POST');
    ok('text/plain body avoids a CORS preflight',
       calls[0].opts.headers['Content-Type'] === 'text/plain');
    ok('non-SET symbols are not sent to TV', calls[0].opts.body.indexOf('MC.PA') === -1);
    eq('columns land on their names', rows.M, { name: 'M', close: 21.8, change_abs: -0.5 });
    eq('a ticker TV does not know is simply absent', rows.GONE, undefined);

    stub(function () { return dead; });
    eq('a failed scan is null, not an empty result', await tvScan(['M'], ['close']), null);

    calls.length = 0;
    eq('a list with no SET tickers makes no request',
       await tvScan(['MC.PA', 'THB=X'], ['close']), {});
    eq('…and really made none', calls.length, 0);

    // — fetchQuotesFor: TV first, Yahoo only for what is left
    calls.length = 0;
    stub(function (url) {
      if (url.indexOf('scanner.tradingview.com') >= 0) {
        return jsonRes({ totalCount: 1, data: [{ s: 'SET:M', d: [21.8, -0.5, 'THB'] }] });
      }
      if (url.indexOf('MSFT') >= 0) {
        return jsonRes({ chart: { result: [{ meta: { regularMarketPrice: 500, previousClose: 490 } }] } });
      }
      return dead;
    });
    let got = await fetchQuotesFor(['M', 'MSFT', 'NOPE']);
    eq('TV covered M', got.quotes.M, { price: 21.8, prev: 22.3 });
    eq('Yahoo filled the foreign symbol', got.quotes.MSFT.price, 500);
    eq('what neither source knew is reported', got.fail, ['NOPE']);
    eq('TV was asked exactly once', calls.filter(function (c) {
      return c.url.indexOf('scanner.tradingview') >= 0; }).length, 1);
    ok('M never went to Yahoo', !calls.some(function (c) {
      return c.url.indexOf('scanner.tradingview') < 0 && c.url.indexOf('M.BK') >= 0; }));

    // — TV down entirely: everything falls back, nothing is silently lost
    stub(function (url) {
      if (url.indexOf('scanner.tradingview.com') >= 0) return dead;
      return jsonRes({ chart: { result: [{ meta: { regularMarketPrice: 7, previousClose: 6 } }] } });
    });
    got = await fetchQuotesFor(['M', 'PTT']);
    eq('TV outage falls back to Yahoo for every ticker',
       [got.quotes.M.price, got.quotes.PTT.price], [7, 7]);
    eq('no failures when Yahoo answers', got.fail, []);

    // — a stalled proxy must not hold the button. Every remote call has a
    // deadline, and the whole Yahoo fallback stage has a budget on top.
    calls.length = 0;
    stub(function (url, opts) {
      if (url.indexOf('scanner.tradingview') >= 0) return dead;
      // never settles on its own — only the abort signal can end it
      return new Promise(function (resolve, reject) {
        if (opts && opts.signal) {
          opts.signal.addEventListener('abort', function () { reject(new Error('aborted')); });
        }
      });
    });
    {
      const t0 = Date.now();
      const stalled = await fetchQuotesFor(['DEAD1']);
      const took = Date.now() - t0;
      eq('a ticker no source answers for is reported, not hung', stalled.fail, ['DEAD1']);
      ok('…and it gave up in seconds, not minutes', took < FALLBACK_BUDGET_MS + 5000,
         'took ' + took + 'ms');
    }
    {
      // once the stage is out of budget the rest are named immediately
      const many = ['D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8'];
      const t0 = Date.now();
      const stalled = await fetchQuotesFor(many);
      const took = Date.now() - t0;
      eq('every unreachable ticker is accounted for', stalled.fail.length, many.length);
      ok('a portfolio of dead tickers still finishes on budget',
         took < FALLBACK_BUDGET_MS + 10000, 'took ' + took + 'ms');
    }

    // — fetchXdTV keeps only what is announced and still ahead
    stub(function () {
      return jsonRes({ totalCount: 2, data: [
        { s: 'SET:M', d: [1787745540, 0.4, 1789127940, 1778500740, 0.5] },
        { s: 'SET:PTT', d: [null, null, null, 1772711940, 1.4] }
      ] });
    });
    const xdRows = await fetchXdTV(['M', 'PTT'], '2026-08-21');
    eq('announced XD is returned', xdRows.M.xd, '2026-08-26');
    eq('a holding with nothing announced is left for the estimate tier',
       xdRows.PTT, undefined);

    stub(function () { return dead; });
    eq('a failed XD scan is null so callers know to fall back',
       await fetchXdTV(['M'], '2026-08-21'), null);

    // — a batch caller that already has TV's answer must not ask TV again.
    // Most holdings have nothing announced at any moment, so getting this
    // wrong turns one request into one per holding.
    calls.length = 0;
    stub(function (url) {
      if (url.indexOf('scanner.tradingview') >= 0) return jsonRes({ totalCount: 0, data: [] });
      return jsonRes({ chart: { result: [{ events: { dividends: {
        a: { date: Date.parse('2024-08-26T00:00:00Z') / 1000, amount: 0.5 },
        b: { date: Date.parse('2025-08-26T00:00:00Z') / 1000, amount: 0.5 }
      } } }] } });
    });
    const viaBatch = await fetchXdFor('PTT', null);
    eq('“TV had nothing” does not re-query TV',
       calls.filter(function (c) { return c.url.indexOf('scanner.tradingview') >= 0; }).length, 0);
    eq('…and falls through to the estimate tier', viaBatch.conf, 'estimated');

    calls.length = 0;
    await fetchXdFor('PTT');
    eq('a standalone call DOES ask TV itself',
       calls.filter(function (c) { return c.url.indexOf('scanner.tradingview') >= 0; }).length, 1);

    // — and the same through the real button path, which is what actually runs
    {
      const prevReg = S.registry, prevXd = S.xd;
      S.registry = { stocks: [
        { ticker: 'M', shares: 1000 }, { ticker: 'PTT', shares: 500 },
        { ticker: 'CPALL', shares: 200 }, { ticker: 'NOSHARES', shares: 0 }
      ] };
      S.xd = null;
      calls.length = 0;
      // updateXD reads the real clock, so this fixture's ex-date has to move
      // with it — a hardcoded one turns green into red the day it goes past.
      const soonXd = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0];
      const soonEpoch = Date.parse(soonXd + 'T12:00:00Z') / 1000;
      stub(function (url) {
        if (url.indexOf('scanner.tradingview') >= 0) {
          return jsonRes({ totalCount: 1, data: [
            { s: 'SET:M', d: [soonEpoch, 0.4, soonEpoch + 86400 * 14, 1778500740, 0.5] }
          ] });
        }
        return jsonRes({ chart: { result: [{ events: { dividends: {
          a: { date: Date.parse('2025-04-22T00:00:00Z') / 1000, amount: 2 }
        } } }] } });
      });
      await updateXD();
      eq('updateXD hits the scanner exactly once for the whole portfolio',
         calls.filter(function (c) { return c.url.indexOf('scanner.tradingview') >= 0; }).length, 1);
      eq('the announced holding is confirmed', S.xd.items.M.conf, 'confirmed');
      eq('…with the announced date', S.xd.items.M.xd, soonXd);
      eq('the rest fall through to the estimate tier', S.xd.items.PTT.conf, 'estimated');
      eq('a zero-share holding is not fetched at all', S.xd.items.NOSHARES, undefined);
      S.registry = prevReg; S.xd = prevXd;
      try { localStorage.removeItem(XD_KEY); } catch (e) {}
    }

  // ══════════════════ SET x-calendar import ══════════════════
  // The bookmarklet's payload is the ONLY way set.or.th data reaches this app,
  // so the parser is a trust boundary: it is handed a URL fragment that may be
  // truncated, stale, or hand-edited, and it must never half-load.
  sec('setXdParse / setXdNext / setXdHist');
  {
    const prevStore = S.setxd;
    const PAY = {
      v: 1, at: '2026-09-02T04:00:00.000Z',
      cal: [
        ['TISCO-P', '2026-09-07', 2, '2026-09-21'],
        ['stm03',   '2026-12-15', 0.00239, '2027-01-19'],
        ['STM03',   '2026-09-22', 0.00239, '2026-10-27'],
        ['LVMH01',  '2026-12-01', 0.0954, '2026-12-30'],
        ['GONE',    '2026-01-05', 1, '2026-02-01']
      ],
      hist: {
        PTT: [['2025-03-06', 1.3], ['2025-10-01', 0.9], ['2026-03-05', 1.4]],
        MSFT80: [['2025-11-20', 0.01163], ['2026-02-19', 0.01179],
                 ['2026-05-21', 0.01205], ['2026-08-20', 0.0149]],
        EMPTY: []
      }
    };
    const st = setXdParse(PAY);
    ok('a well-formed payload parses', !!st);
    eq('every calendar row is counted', st.nCal, 5);
    eq('tickers are upper-cased, so one stock is one key', Object.keys(st.cal).sort(),
       ['GONE', 'LVMH01', 'STM03', 'TISCO-P']);
    eq('a history with no rows is dropped, not stored empty',
       Object.keys(st.hist).sort(), ['MSFT80', 'PTT']);

    // Both of STM03's rounds are announced; the table is about the near one.
    eq('two announced rounds → the nearer one wins',
       setXdNext(st, 'STM03', '2026-09-02').xd, '2026-09-22');
    eq('…and once it has passed, the later round takes over',
       setXdNext(st, 'STM03', '2026-10-01').xd, '2026-12-15');
    eq('a round already gone answers nothing', setXdNext(st, 'GONE', '2026-09-02'), null);
    eq('the ex-date itself still counts as upcoming',
       setXdNext(st, 'TISCO-P', '2026-09-07').xd, '2026-09-07');
    eq('lower case asks the same question', setXdNext(st, 'tisco-p', '2026-09-02').dps, 2);
    eq('a stock SET never mentioned answers nothing', setXdNext(st, 'NOSUCH', '2026-09-02'), null);
    eq('history comes back oldest first', setXdHist(st, 'PTT').map(function (r) { return r.date; }),
       ['2025-03-06', '2025-10-01', '2026-03-05']);
    eq('no history is null, not an empty list', setXdHist(st, 'NOSUCH'), null);

    // A truncated fragment is the realistic failure: the URL got cut, so the
    // JSON does not close. Half a store is worse than no store.
    eq('truncated JSON → null', setXdParse('{"v":1,"cal":[["PTT","2026-'), null);
    eq('not JSON at all → null', setXdParse('hello'), null);
    eq('empty string → null', setXdParse(''), null);
    eq('null → null', setXdParse(null), null);
    eq('a payload from a future format → null', setXdParse({ v: 2, cal: [['PTT', '2026-09-07', 1, null]] }), null);
    eq('a payload with no rows at all → null', setXdParse({ v: 1, cal: [], hist: {} }), null);
    eq('an object that is not a payload → null', setXdParse({ hello: 'world' }), null);

    // Bad rows are dropped, and dropping them must not take the good ones down.
    const mixed = setXdParse({ v: 1, cal: [
      ['OK', '2026-09-07', 1, '2026-09-21'],
      ['BAD', '2026-13-40', 1, null],
      ['NODATE', null, 1, null],
      [null, '2026-09-07', 1, null],
      'notarow',
      ['OK2', '2026-09-08', 'not a number', 'also not a date']
    ] });
    eq('only the valid rows survive', Object.keys(mixed.cal).sort(), ['OK', 'OK2']);
    eq('an impossible date is rejected, not rolled over', setXdDate('2026-02-30'), null);
    eq('a real leap day is kept', setXdDate('2024-02-29'), '2024-02-29');
    eq('a non-numeric amount becomes no amount', mixed.cal.OK2[0].dps, null);
    eq('a junk payment date becomes no payment date', mixed.cal.OK2[0].pay, null);
    eq('zero baht is no baht, not a real dividend', setXdNum(0), null);
    eq('a negative amount is refused', setXdNum(-1), null);
    eq('a numeric string is accepted — SET sends tentativeDividend as text', setXdNum('0.0842'), 0.0842);

    // ── the tiers ──
    sec('SET tiers: announced, then estimated');
    const item = xdFromSetRow('TISCO-P', st, '2026-09-02');
    eq('an announced SET row is confirmed', item.conf, 'confirmed');
    eq('…and says so', item.src, 'set');
    eq('…with the amount', item.dps, 2);
    eq('…and the payment date', item.pay, '2026-09-21');
    // This is the whole reason a DR row could never show money before: Yahoo
    // has only the underlying, in euros. SET publishes the DR's own baht.
    const dr = xdFromSetRow('LVMH01', st, '2026-09-02');
    eq('a DR announced by SET is native, so its baht is shown', dr.native, true);
    eq('…and it is the DR\'s own figure', dr.dps, 0.0954);
    eq('…flagged as such', dr.isDR, true);
    eq('nothing announced → no row from this tier', xdFromSetRow('PTT', st, '2026-09-02'), null);

    const est = xdEstimateFromSet('PTT', st, '2026-09-02');
    eq('a projection off SET history is an estimate', est.conf, 'estimated');
    eq('…named apart from the Yahoo projection', est.src, 'set-est');
    eq('…landing on the autumn slot', est.xd, '2026-10-01');
    // The basis names the dates of THAT slot only. PTT pays twice a year, so
    // quoting the spring rounds under an autumn projection would be a lie
    // about where the date came from.
    eq('…showing only the slot it was projected from', est.basis, ['2025-10-01']);
    // A DR's SET history IS in baht per unit, so unlike the Yahoo tier this
    // estimate is allowed to carry money.
    const drEst = xdEstimateFromSet('MSFT80', st, '2026-09-02');
    eq('a DR estimated off SET history keeps its baht', drEst.dps, 0.01163);
    eq('…because the figure is the DR\'s own', drEst.native, true);
    eq('one lone history row is not a pattern', xdEstimateFromSet('EMPTY', st, '2026-09-02'), null);
    eq('no history, no estimate', xdEstimateFromSet('NOSUCH', st, '2026-09-02'), null);

    // ── staleness ──
    sec('SET staleness');
    eq('a store fetched today is fresh', setXdAgeDays(st, '2026-09-02'), 0);
    eq('…and ages by the day', setXdAgeDays(st, '2026-09-12'), 10);
    ok('two weeks old is still usable', !setXdIsStale(st, '2026-09-15'));
    ok('past two weeks it is called out', setXdIsStale(st, '2026-09-20'));
    ok('a store that never existed counts as stale', setXdIsStale(null, '2026-09-02'));

    // ── the round trip through the URL ──
    sec('setXdTakeHash / setXdSave round trip');
    const frag = 'https://example.com/app/#setxd=' + encodeURIComponent(JSON.stringify(PAY));
    const fromUrl = setXdTakeHash(frag);
    ok('the fragment the bookmarklet writes parses back', !!fromUrl);
    eq('…with every row intact', fromUrl.nCal, 5);
    eq('a URL with no fragment yields nothing', setXdTakeHash('https://example.com/app/'), null);
    eq('a fragment about something else yields nothing',
       setXdTakeHash('https://example.com/app/#tab=networth'), null);
    eq('a fragment that is not valid JSON yields nothing',
       setXdTakeHash('https://example.com/app/#setxd=%7Bbroken'), null);

    setXdSave(st);
    S.setxd = undefined;                    // force a real read back off disk
    const reread = setXdLoad();
    ok('what was saved can be read back', !!reread);
    eq('…with the same calendar rows', reread.nCal, 5);
    eq('…the same next date', setXdNext(reread, 'STM03', '2026-09-02').xd, '2026-09-22');
    eq('…and the same history', setXdHist(reread, 'PTT').length, 3);
    eq('…keeping the original fetch time, not the save time', reread.fetched_at, PAY.at);
    setXdSave(null);
    S.setxd = undefined;
    eq('forgetting the store really forgets it', setXdLoad(), null);

    // ── the bookmarklet itself ──
    sec('setXdBookmarklet');
    const bm = setXdBookmarklet(['ptt', 'ADVANC', 'PTT', '', 'LVMH01']);
    ok('it is a bookmarklet', bm.indexOf('javascript:') === 0);
    ok('the portfolio is baked in, upper-cased and de-duplicated',
       bm.indexOf('["PTT","ADVANC","LVMH01"]') > 0);
    ok('it knows the calendar endpoint', bm.indexOf('/api/set/stock-calendar/') > 0);
    ok('it knows the per-symbol history endpoint', bm.indexOf('/corporate-action/historical') > 0);
    ok('it returns through the fragment this app reads', bm.indexOf('#' + SETXD_HASH) > 0);
    ok('it sends people to SET when run anywhere else', bm.indexOf('set.or.th') > 0);
    ok('a stray newline would break the bookmark URL', bm.indexOf('\n') < 0);
    ok('an empty portfolio still produces a usable bookmarklet',
       setXdBookmarklet([]).indexOf('javascript:') === 0);

    // ── precedence: the tiers must not blend ──
    sec('XD tier precedence');
    {
      // The SET row above is dated 2026-09-07. Read against the real clock it
      // stopped being "upcoming" on 09-08 and TradingView won by default — so
      // pin today to the date the fixture was written for.
      const realToday = window.xdToday;
      window.xdToday = () => '2026-09-02';
      const tvRow = { dividend_ex_date_upcoming: Date.parse('2026-11-11T12:00:00Z') / 1000,
                      dividend_amount_upcoming: 9,
                      dividend_payment_date_upcoming: Date.parse('2026-11-30T12:00:00Z') / 1000 };
      const both = await fetchXdFor('TISCO-P', tvRow, st);
      eq('SET outranks TradingView when both have announced', both.src, 'set');
      eq('…so the exchange\'s own date is the one shown', both.xd, '2026-09-07');
      const tvOnly = await fetchXdFor('NOSUCH', tvRow, st);
      eq('TradingView still wins where SET is silent', tvOnly.src, 'tv');
      eq('…with its date', tvOnly.xd, '2026-11-11');
      const setEst = await fetchXdFor('PTT', null, st);
      eq('with nothing announced, SET history beats a network call', setEst.src, 'set-est');
      eq('…and no request went out for it', setEst.xd, '2026-10-01');
      window.xdToday = realToday;
    }

    eq('a source with no badge is silent, not "undefined"', xdSrcBadge(null), '');
    ok('a SET row is labelled SET', xdSrcBadge('set').indexOf('SET') > 0);
    ok('a TradingView row says so', xdSrcBadge('tv').indexOf('TradingView') > 0);

    S.setxd = prevStore;
    try { localStorage.removeItem(SETXD_KEY); } catch (e) {}
  }

    window.fetch = realFetch;
  } catch (e) {
    fail++;
    L.push('  FAIL network-layer block threw  → ' + (e && e.message ? e.message : e));
  }

  } catch (e) {
    fail++;
    L.push('');
    L.push('  FAIL harness threw and stopped early  → ' + (e && e.message ? e.message : e));
    L.push((e && e.stack ? e.stack : '').split('\n').slice(1, 4).join('\n'));
  }

  L.push('');
  L.push('PASS ' + pass + '   FAIL ' + fail);
  const pre = document.createElement('pre');
  pre.id = 'testout';
  pre.textContent = L.join('\n');
  document.body.appendChild(pre);

})();
