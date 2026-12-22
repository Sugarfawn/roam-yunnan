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
    await p.click('#home-demo');
    await p.click('#sample-open');
    await p.waitForSelector('.wb2-card');
    const plan=()=>p.evaluate(()=>RoamJourneyController.context().plan);
    const signature=()=>p.evaluate(()=>RoamJourneyEdit.signature(RoamJourneyController.context().plan));
    await p.evaluate(()=>{
      const c=RoamJourneyController,q=structuredClone(c.context().plan);
      q.title='和家人一起慢游云南大理'.repeat(5);
      q.settings.startDate='2027-05-11';
      q.days[0].timings={'dali-old-city':{start:'09:30',end:'11:00',note:'约在城门见'}};
      c.update(q,'长标题测试');
    });
    const initial=await signature();
    const map=p.getByRole('button',{name:'路线地图',exact:true});
    await map.click();
    for(const width of [951,1081,1221,1366,1440]){
      await p.setViewportSize({width,height:650});
      const clipped=await p.evaluate(()=>{
        const list=['.wb-title-line','.wb-actions','.wb-top','.wb2-canvas-head','.wb2-day-date'];
        return list.filter(s=>{const el=document.querySelector(s);return el.scrollWidth>el.clientWidth+1;});
      });
      assert.deepEqual(clipped,[],String(width));
    }
    await p.setViewportSize({width:951,height:620});
    const old=p.locator('.wb2-card[data-key="dali-old-city"]');
    const compact=p.locator('.wb2-density');
    const fullHeight=(await old.boundingBox()).height;
    await compact.click();
    assert.equal(await compact.getAttribute('aria-pressed'),'true');
    assert.ok((await old.boundingBox()).height<fullHeight*.65);
    assert.ok(await old.locator('.wb2-card-actions').isHidden());
    assert.match(await old.innerText(),/09:30/);
    await old.locator('.wb2-expand-card').click();
    assert.match(await old.innerText(),/约在城门见/);
    assert.equal(await p.locator('.wb2-card-actions:visible').count(),1);
    await old.locator('.wb2-expand-card').click();
    await old.locator('h3').click();
    assert.equal(await p.getAttribute('.wb2-card.selected','data-key'),'dali-old-city');
    await compact.click();
    assert.equal(await p.getAttribute('.wb2-card.selected','data-key'),'dali-old-city');
    assert.equal(await signature(),initial);
    await compact.click();
    await old.locator('.wb2-expand-card').click();
    await old.getByRole('button',{name:'下移大理古城'}).click();
    assert.equal((await plan()).days[0].stops[0],'dali-wuhua');
    await p.click('#wb-undo');
    assert.equal((await plan()).days[0].stops[0],'dali-old-city');
    assert.equal(await compact.getAttribute('aria-pressed'),'true');
    await p.evaluate(()=>RoamJourneyController.create({fresh:true,area:'erhai',days:2,title:'另一趟旅行',mode:'manual'}));
    assert.equal(await compact.getAttribute('aria-pressed'),'false');
    assert.deepEqual(errors,[]);
    console.log('PASS: desktop toolbar, compact cards, notes, map selection, reorder, undo and trip isolation');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
