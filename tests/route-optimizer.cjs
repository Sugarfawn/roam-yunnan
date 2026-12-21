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
      const ids=['dali-old-city','dali-wuhua','dali-panxi','dali-xizhou'];
      const poi=i=>({name:'景点'+i,poiId:'p'+i,provider:'amap',coordinateSystem:'GCJ-02',
        city:'大理市',adcode:'532901',coordinates:[100+i/100,25.68],match:'user-confirmed'});
      const sdk={plugin(names,ready){ready();},Driving:class{
        search(a,b,callback){
          const distance=Math.round(Math.abs(b[0]-a[0])*100000);
          const time=distance*0.6+(a[0]>b[0]?60:0);
          callback('complete',{routes:[{distance,time,path:[a,b]}]});
        }
      }};
      window.RoamAMap={load:async()=>sdk,search:async()=>[]};
      q.settings.transport='drive';q.settings.selected=ids;
      q.settings.poiBindings=Object.fromEntries(ids.map((id,i)=>[id,poi(i)]));
      const d=q.days[0];d.stops=[ids[0],ids[3],ids[1],ids[2]];
      d.entryOrder=d.stops.slice();d.note='当天安排';d.userEdited=true;
      q.userEdited=true;c.update(q,'测试路线');
    });
    const original=['dali-old-city','dali-xizhou','dali-wuhua','dali-panxi'];
    const expected=['dali-old-city','dali-wuhua','dali-panxi','dali-xizhou'];
    const order=()=>p.evaluate(()=>RoamJourneyController.context().plan.days[0].stops);
    const open=async()=>{await p.click('.wb2-optimize');await p.waitForSelector('.ro-summary:not(.ro-busy)');};
    await open();
    assert.match(await p.innerText('.ro-summary'),/节省 31 分钟/);
    assert.deepEqual(await order(),original);
    await p.click('.ro-tab:first-child');
    assert.equal(await p.locator('.ro-tab:first-child').getAttribute('aria-pressed'),'true');
    await p.check('.ro-lock input');
    assert.equal(await p.locator('.ro-line span').last().innerText(),'磻溪村S湾');
    await p.selectOption('.ro-day','1');
    assert.equal(await p.isVisible('.ro-apply'),false);
    await p.keyboard.press('Escape');
    assert.deepEqual(await order(),original);
    await open();
    await p.evaluate(()=>{RoamJourneyController.context().plan.settings.poiBindings['dali-wuhua'].coordinates[0]+=0.001;});
    await p.click('.ro-apply');
    assert.match(await p.innerText('.ro-summary'),/重新比较/);
    assert.deepEqual(await order(),original);
    await p.evaluate(()=>{RoamJourneyController.context().plan.settings.poiBindings['dali-wuhua'].coordinates[0]=100.01;});
    await p.click('.ro-again');
    await p.click('.ro-apply');
    assert.deepEqual(await order(),expected);
    const stored=await p.evaluate(()=>{
      const q=RoamJourneyController.context().plan,d=q.days[0];
      return [d.entryOrder,d.note,RoamTraffic.verifiedLegs(d,q.settings).length,RoamTraffic.assess(q,d).roadMinutes];
    });
    assert.deepEqual(stored,[expected,'当天安排',3,30]);
    await open();
    assert.match(await p.innerText('.ro-summary'),/保留原路线/);
    assert.equal(await p.isVisible('.ro-apply'),false);
    await p.click('.ro-back');
    await p.click('#wb-undo');
    assert.deepEqual(await order(),original);
    // A slow response must not overwrite a new day, even if the provider ignores abort.
    await p.evaluate(()=>{
      const sdk=window.RoamAMap;
      window.RoamAMap={load:()=>new Promise(resolve=>{
        window.finishMap=()=>{window.RoamAMap=sdk;resolve({});};
      })};
    });
    await p.click('.wb2-optimize');
    await p.waitForSelector('.ro-busy');
    await p.selectOption('.ro-day','1');
    await p.evaluate(()=>window.finishMap());
    await p.waitForSelector('.ro-summary:not(.ro-busy)');
    assert.match(await p.innerText('.ro-summary'),/至少两个/);
    assert.equal(await p.isVisible('.ro-apply'),false);
    await p.click('.ro-back');
    await p.evaluate(()=>{
      const sdk=window.RoamAMap;
      window.RoamAMap={load:async()=>{window.RoamAMap=sdk;throw Error('offline');}};
    });
    await open();
    assert.match(await p.innerText('.ro-summary'),/无法连接/);
    await p.click('.ro-back');
    const guards=await p.evaluate(async()=>{
      const q=structuredClone(RoamJourneyController.context().plan),d=q.days[0],O=RoamRouteOptimizer;
      const check=()=>Boolean(O.inspect(q,0).reason);
      const saved=[];
      q.lockedDays=[1];saved.push(check());q.lockedDays=[];
      d.type='transfer';saved.push(check());d.type='sightseeing';
      d.outing={completed:d.stops.slice(0,3)};saved.push(check());delete d.outing;
      q.settings.mustVisit=[d.stops[2]];saved.push(check());q.settings.mustVisit=[];
      d.timings={[d.stops[2]]:{start:'10:30'}};saved.push(check());d.timings={};
      const list=RoamTraffic.entries(d,q.settings);
      q.settings.legModes={[RoamTraffic.legKey(d,list[1],list[2])]:'drive'};
      saved.push(check());q.settings.legModes={};
      const hotel={...q.settings.poiBindings[d.stops[0]],poiId:'hotel',kind:'hotel',fromDay:1,toDay:1,coordinates:[99.99,25.68]};
      q.settings.personalPlaces=[hotel];
      const summary=O.inspect(q,0);
      saved.push(summary.fixed[0]==='住宿'&&summary.fixed.at(-1)==='住宿');
      q.settings.personalPlaces=[];
      const service=RoamTrafficService;
      window.RoamTrafficService={async checkDay(...args){
        const result=await service.checkDay(...args);result.legs[0].result={...result.legs[0].result,needsAccess:true};return result;
      }};
      const r=await O.compare(q,0,new AbortController().signal,()=>{});
      saved.push(!r.after&&r.message.includes('接驳'));
      window.RoamTrafficService=service;
      return saved;
    });
    assert.deepEqual(guards,Array(8).fill(true));
    await p.evaluate(()=>{delete RoamJourneyController.context().plan.settings.poiBindings['dali-panxi'];});
    await open();
    assert.match(await p.innerText('.ro-summary'),/确认位置/);
    await p.click('.ro-locate');
    await p.waitForSelector('.wb2-route-focus');
    assert.match(await p.innerText('.wb2-route-focus'),/磻溪村S湾/);
    assert.deepEqual(errors,[]);
    console.log('PASS: road comparison, endpoint pin, protected stops, cancellation, stale data, apply, undo and map recovery.');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
