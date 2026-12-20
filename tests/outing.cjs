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
    await p.evaluate(()=>{
      const c=RoamJourneyController,q=structuredClone(c.context().plan);
      const d=q.days[0];
      d.stops=['dali-old-city','dali-caicun','dali-longkan','dali-xizhou','dali-panxi'];
      q.settings.selected=[...d.stops];q.settings.mustVisit=['dali-longkan'];
      q.settings.personalPlaces=['hotel','restaurant'].map(kind=>({
        name:kind,kind,provider:'amap',coordinateSystem:'GCJ-02',adcode:'532901',
        coordinates:[100.1,25.7],poiId:'test-'+kind,fromDay:1,toDay:1
      }));
      d.timings={'dali-xizhou':{start:'16:00',end:'17:00',note:'保留'}};
      q.lockedDays=[2];q.userEdited=d.userEdited=true;
      if(!c.update(q,'途中调整测试'))throw Error('fixture');
    });
    const state=()=>p.evaluate(()=>{
      const q=RoamJourneyController.context().plan,d=q.days[0];
      return {stops:d.stops,progress:d.outing||null,pending:q.unassigned,timings:d.timings,
        keys:RoamTraffic.entries(d,q.settings).map(e=>e.key)};
    });
    const original=await state(),preview=()=>p.click('button.out-primary:not(.out-confirm)');
    assert.equal(original.keys.length,8);
    await p.click('.wb2-outing');
    await p.selectOption('.out-day','2');
    assert.match(await p.innerText('.out-info'),/锁定/);
    assert.ok(await p.isDisabled('.out-primary:not(.out-confirm)'));
    await p.selectOption('.out-day','3');
    assert.match(await p.innerText('.out-info'),/还没有地点/);
    await p.selectOption('.out-day','1');
    await p.selectOption('.out-done','2');
    await p.fill('.out-time','18:00');
    assert.equal(await p.locator('.out-list :checked').count(),2);
    await preview();
    await p.waitForSelector('.out-confirm');
    assert.match(await p.innerText('.out-preview'),/固定时段可能赶不上/);
    assert.match(await p.innerText('.out-preview'),/待核实/);
    assert.deepEqual(await state(),original);
    await p.click('.out-change');
    await p.fill('.out-time','13:30');
    await p.click('[data-reason=rain]');
    assert.deepEqual(await p.locator('.out-list input').evaluateAll(list=>list.map(e=>e.disabled?'fixed':e.checked)),
      ['fixed','fixed','fixed',true,'fixed','fixed',true,'fixed']);
    await p.click('[data-reason=skip]');
    assert.ok(await p.isDisabled('.out-primary:not(.out-confirm)'));
    await p.locator('.out-list input').nth(3).check();
    await p.evaluate(()=>{
      window.realTraffic=RoamTrafficService;
      window.RoamTrafficService={...realTraffic,checkDay:(_p,_d,{signal})=>new Promise((_,reject)=>{
        signal.addEventListener('abort',()=>reject(Error('cancelled')),{once:true});
      })};
    });
    await preview();
    await p.click('.out-fast');
    await p.waitForSelector('.out-confirm');
    assert.match(await p.innerText('.out-preview'),/待核实/);
    await p.evaluate(()=>{window.RoamTrafficService=realTraffic;});
    await p.click('.out-back');
    assert.deepEqual(await state(),original);
    await p.click('.wb2-outing');
    await p.selectOption('.out-day','1');
    await p.selectOption('.out-done','2');
    await p.fill('.out-time','13:30');
    await p.click('[data-reason=rain]');
    await p.locator('.out-list input').nth(6).uncheck();
    await preview();
    await p.click('.out-confirm');
    const next=await state();
    assert.deepEqual(next.progress,{reason:'rain',time:'13:30',completed:original.keys.slice(0,2)});
    assert.deepEqual(next.timings,original.timings);
    assert.deepEqual(next.keys,original.keys.filter(k=>k!=='dali-caicun'));
    assert.ok(next.pending.includes('dali-caicun'));
    assert.equal(await p.locator('.wb2-done[draggable=true]').count(),0);
    assert.equal(await p.evaluate(()=>{
      const c=RoamJourneyController;
      return c.update(RoamTripModel.defer(c.context().plan,'dali-old-city'),'误移完成站');
    }),false);
    await p.evaluate(()=>{
      const c=RoamJourneyController;
      c.actions.removePersonal(c.context().plan.settings.personalPlaces[0].id);
      c.actions.moveStop(0,1);
      c.actions.moveToDay('dali-old-city',2);
      c.actions.removeStop('dali-old-city');
    });
    assert.deepEqual(await state(),next);
    await p.reload();
    await p.waitForSelector('.wb2-progress');
    assert.deepEqual(await state(),next);
    await p.click('.wb2-progress');
    assert.equal(await p.locator('.out-list :checked').count(),0);
    await p.click('.out-back');
    await p.click('#wb-undo');
    assert.deepEqual(await state(),original);
    assert.deepEqual(errors,[]);
    console.log('PASS: delay, rain, cancellation, protected stops, preview, resume, undo');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
