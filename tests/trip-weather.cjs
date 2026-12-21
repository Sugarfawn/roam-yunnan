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
      window.responses='wet';window.calls=[];
      const sdk={
        plugin(name,ready){ready();},
        Weather:class{getForecast(code,cb){
          window.calls.push(code);
          const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'});
          const forecasts=['小雨','晴','阴','多云'].map((dayWeather,i)=>({
            date:RoamTripModel.dayDate(today,i),dayWeather,dayTemp:20+i,
            nightWeather:'多云',nightTemp:0,dayWindDir:'东',dayWindPower:'1-3'
          })).reverse();
          const done=()=>cb(null,{city:code==='532901'?'大理市':code==='530721'?'玉龙县':'古城区',
            adcode:window.responses==='wrong'?'000000':code,
            reportTime:window.responses==='stale'?'2000-01-01 12:00:00':today+' 00:00:00',forecasts});
          if(window.responses==='fail')cb('error');else if(window.responses==='delay')window.release=done;else done();
        }}
      };
      window.RoamAMap={load:async()=>sdk,search:async()=>[]};
    });
    const open=async(i=0)=>{
      await p.locator('.tw-launch').nth(i).click();
      await p.waitForSelector('.tw-region');
    };
    const close=()=>p.click('.tw-close');
    const mutate=fn=>p.evaluate(fn);
    const order=()=>p.evaluate(()=>RoamJourneyController.context().plan.days.map(d=>d.stops));
    await open();assert.match(await p.innerText('.tw-content'),/尚未设置/);
    assert.equal(await p.locator('.tw-suggest').count(),0);
    await close();
    await p.evaluate(()=>{const c=RoamJourneyController,q=structuredClone(c.context().plan);q.settings.startDate=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'});q.days[0].stops=['dali-longkan','dali-old-city'];q.days[2].stops=['dali-panxi'];q.settings.selected=q.days.flatMap(d=>d.stops);q.userEdited=true;c.update(q,'天气测试')});
    await open();
    assert.equal(await p.innerText('.is-current.tw-tile strong'),'小雨 转 多云');
    assert.equal(await p.innerText('.is-current.tw-tile b'),'20° / 0°');
    assert.match(await p.innerText('.tw-suggest'),/龙龛.*第 2 天/);
    assert.deepEqual(await p.evaluate(()=>window.calls),['532901']);
    const original=await order();
    await p.click('.tw-suggest button');assert.deepEqual(await order(),original);
    await p.click('.tw-actions button:first-child');await p.click('.tw-suggest button');
    await p.click('.tw-actions .tw-primary');
    assert.deepEqual(await order(),[['dali-old-city'],['dali-longkan'],['dali-panxi'],[]]);
    await p.click('#wb-undo');assert.deepEqual(await order(),original);
    await open();await p.click('.tw-suggest button');
    await mutate(()=>RoamJourneyController.context().plan.lockedDays=[1]);
    await p.click('.tw-actions .tw-primary');
    assert.match(await p.innerText('.tw-error'),/已变化/);await close();
    await open();assert.equal(await p.locator('.tw-suggest').count(),0);await close();
    await mutate(()=>{
      const q=RoamJourneyController.context().plan;
      q.lockedDays=[];q.settings.mustVisit=['dali-longkan'];
    });
    await open();assert.equal(await p.locator('.tw-suggest').count(),0);await close();
    await mutate(()=>{
      const q=RoamJourneyController.context().plan;q.settings.mustVisit=[];
      q.days[0].timings={'dali-longkan':{start:'10:30'}};
    });
    await open();assert.equal(await p.locator('.tw-suggest').count(),0);await close();
    await mutate(()=>{
      const q=RoamJourneyController.context().plan;
      q.days[0].timings={};q.days[0].outing={completed:['dali-longkan']};
    });
    await open();assert.equal(await p.locator('.tw-suggest').count(),0);await close();
    await mutate(()=>{
      const q=RoamJourneyController.context().plan;
      delete q.days[0].outing;q.lockedDays=[2,3,4];
    });
    await open();
    assert.match(await p.innerText('.tw-suggest'),/待安排/);
    await p.click('.tw-suggest button');await p.click('.tw-actions .tw-primary');
    assert.ok(await p.evaluate(()=>RoamJourneyController.context().plan.unassigned.includes('dali-longkan')));
    await p.click('#wb-undo');
    await open();
    for(const mode of ['fail','stale','wrong']){
      await p.evaluate(mode=>window.responses=mode,mode);
      await p.click('.tw-refresh');
      await p.waitForSelector('.tw-error');
      assert.equal(await p.locator('.tw-suggest').count(),0);
    }
    await mutate(()=>window.responses='delay');await p.click('.tw-refresh');
    await p.waitForFunction(()=>typeof window.release==='function');
    await p.selectOption('.tw-day','1');
    await mutate(()=>window.release());
    await p.waitForSelector('.tw-tile');
    assert.match(await p.innerText('.is-current.tw-tile strong'),/晴/);await close();
    await p.evaluate(()=>{
      const c=RoamJourneyController,q=structuredClone(c.context().plan);
      q.settings.startDate=RoamTripModel.dayDate(q.settings.startDate,10);c.update(q,'远期旅行');
    });
    await open();assert.match(await p.innerText('.tw-content'),/超出预报范围/);
    assert.equal(await p.locator('.tw-tile.is-current').count(),0);
    await p.click('.tw-edit');await p.waitForSelector('#journey-meta[open]');
    await p.keyboard.press('Escape');
    await p.evaluate(()=>{
      window.responses='wet';
      const c=RoamJourneyController;
      c.create({fresh:true,area:'yulong',days:2,title:'丽江',mode:'manual',startDate:new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'})});
      const q=structuredClone(c.context().plan);
      q.days[0].stops=['lijiang-old-city','lijiang-yulong-mountain'];
      q.settings.selected=q.days[0].stops.slice();q.userEdited=true;c.update(q,'丽江两区');
    });
    await open();
    assert.equal(await p.locator('.tw-region').count(),2);
    assert.match(await p.innerText('.tw-content'),/山上天气/);
    assert.equal(await p.evaluate(()=>RoamJourneyRouting.district(RoamAttractions.get('banna-menghai'))),'532801');
    assert.deepEqual(errors,[]);
    console.log('PASS: district and date matching, rain, zero Celsius, preview, move, undo, stale guards, protected days, defer, retry, late response, mountain and multiple districts.');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
