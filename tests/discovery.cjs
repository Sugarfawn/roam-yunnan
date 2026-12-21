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
    await p.emulateMedia({reducedMotion:'reduce'});
    const map=base+'/explore/yunnan/?place=erhai';
    const visible=()=>p.locator('.guide-spot:visible').count();
    await p.goto(map);
    assert.match(await p.innerText('#atlas-guide'),/17/);
    await p.click('#atlas-compare');
    const pair=p.locator('.compare-pair select');
    assert.deepEqual(await pair.evaluateAll(nodes=>nodes.map(n=>n.value)),['erhai','yulong']);
    assert.equal(await pair.last().locator('option[value=erhai]').isDisabled(),true);
    await pair.first().selectOption('banna');
    await pair.last().selectOption('kunming');
    assert.match(await p.innerText('.compare-pair'),/斗南花市/);
    await p.click('.compare-pair section:last-child footer a:first-child');
    assert.equal(await p.isVisible('#atlas-guide'),false);
    assert.match(await p.getAttribute('#explore-place','href'),/place=kunming/);
    await p.fill('#atlas-query','喜洲');
    await p.press('#atlas-query','Enter');
    await p.waitForURL(/spot=dali-xizhou/);
    assert.equal(await visible(),1);
    assert.equal(await p.inputValue('#guide-query'),'喜洲古镇');
    await p.click('[data-select-spot=dali-xizhou]');
    await p.click('[data-kind=all]');
    assert.equal(await visible(),17);
    await p.evaluate(()=>window.scrollBy(0,1100));
    await p.click('[data-kind=town]');
    assert.ok(await visible()<17);
    const first=await p.locator('.guide-spot:visible').first().boundingBox();
    assert.ok(first.y>=60&&first.y<150,'filtered list should show its first match');
    await p.click('[data-select-spot=dali-old-city]');
    await p.fill('#guide-query','不存在的景点');
    assert.equal(await visible(),0);
    await p.click('#guide-empty button');
    await p.fill('#guide-query','古城片区');
    assert.ok(await visible()>=2);
    await p.click('[data-kind=selected]');
    assert.equal(await visible(),2);
    await p.reload();
    await p.click('[data-kind=selected]');
    assert.equal(await visible(),2);
    await p.click('#guide-continue');
    await p.waitForURL(/planner.*spots=/);
    await p.waitForFunction(()=>window.RoamJourneyController);
    const selected=await p.evaluate(()=>RoamJourneyController.context().settings.selected);
    assert.deepEqual(selected.sort(),['dali-old-city','dali-xizhou']);
    for(const [width,height] of [[1024,650],[1920,1080]]){
      await p.setViewportSize({width,height});
      await p.goto(map);
      await p.click('#atlas-guide');
      await p.click('.guide-jump');
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.ok((await p.locator('#guide-query').boundingBox()).y<100);
    }
    for(const id of ['meili','shangri','yulong','banna']){
      await p.goto(base+'/destinations/detail.html?id='+id);
      assert.ok(await visible()>0);
      await p.click('[data-kind=selected]');
      assert.equal(await visible(),0);
      await p.click('#guide-empty button');
      assert.ok(await visible()>0);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS: comparison, map search, guide filters, saved choices and planner handoff.');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
