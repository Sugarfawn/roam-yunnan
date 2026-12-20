/* Exercise the desktop library, drag/drop and home resume without API traffic. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { createServer } = require('../server.cjs');
(async () => {
  const server = createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH});
  try {
    const p = await browser.newPage({viewport:{width:1366,height:768}});
    p.setDefaultTimeout(5000);
    const errors=[];
    p.on('pageerror', err => errors.push(err.message));
    await p.route('**/*', r => new URL(r.request().url()).origin===base ? r.continue() : r.abort());
    await p.route('**/map-config.local.js*',r=>r.fulfill({body:'window.RoamMapConfig={}',contentType:'text/javascript'}));
    await p.goto(base);
    assert.equal(await p.locator('#home-resume').isVisible(),false);
    await p.goto(base+'/explore/yunnan/planner/?place=erhai&view=edit');
    await p.click('[data-mode=manual]');
    await p.click('#create-journey');
    await p.selectOption('.wb2-filters select','2');
    await p.fill('.wb2-filters input','大理古城');
    await p.click('[data-spot=dali-old-city] .spot-more');
    assert.equal(await p.locator('#spot-sheet-title').textContent(),'大理古城');
    await p.click('.spot-sheet-apply');
    await p.click('.wb2-card .spot-more');
    assert.equal(await p.locator('.spot-sheet-apply').count(),0);
    await p.keyboard.press('Escape');
    await p.fill('.wb2-filters input','');
    await p.locator('[data-spot=dali-longkan]').dragTo(p.locator('.wb2-day-body').first());
    const stops=()=>p.evaluate(()=>window.RoamJourneyController.context().plan.days.map(d=>d.stops));
    const expected=[['dali-longkan'],['dali-old-city'],[],[]];
    assert.deepEqual(await stops(),expected);
    await p.locator('.wb2-summary').first().click();
    const budget=p.locator('.wb2-budget');
    assert.match(await budget.innerText(),/已知部分合计/);
    assert.match(await budget.innerText(),/未提供酒店/);
    await p.keyboard.press('Escape');
    await p.locator('.wb2-summary').nth(2).click();
    assert.equal(await p.locator('.wb2-filters select').inputValue(),'3');
    await p.click('#save-plan');
    await p.goto(base);
    await p.click('#home-library');
    assert.equal(await p.locator('#home-trip-list a').count(),1);
    await p.keyboard.press('Escape');
    await p.click('#home-resume');
    await p.locator('.wb2-card').first().waitFor();
    assert.deepEqual(await stops(),expected);
    assert.deepEqual(errors,[]);
    console.log('PASS: catalogue search, date selection, drag, save, home resume');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
