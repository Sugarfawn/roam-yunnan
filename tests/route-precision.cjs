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
    const outcomes=await p.evaluate(async()=>{
      const J=RoamJourneyRouting,A=RoamAttractions;
      const poi=(poiId,name,x=100.14,extra={})=>({poiId,name,category:'风景名胜',adcode:'532901',city:'大理市',
        provider:'amap',coordinateSystem:'GCJ-02',coordinates:[x,25.68],...extra});
      const old=poi('old','大理古城'),tower=poi('tower','五华楼',100.15),swan=poi('swan','磻溪S弯景点',100.16);
      let walkTime=600,invalid=false,offset=false,driveFail=false;
      const sdk={
        plugin(names,callback){callback();},
        Walking:class{search(a,b,callback){
          const time=invalid?null:walkTime;
          callback('complete',{routes:[{time:'',distance:0},{distance:970,time,path:[a,b]}]});
        }},
        Driving:class{search(a,b,callback){
          callback('complete',{routes:driveFail?[]:[{distance:1800,time:430,path:[a,offset?[100.2,25.68]:b]}]});
        }},
        Transfer:class{search(a,b,callback){callback('complete',{plans:[]});}}
      };
      window.RoamAMap={load:async()=>sdk,resolve:async item=>item,search:async keyword=>{
        if(keyword==='喜洲古镇')return [poi('a',keyword),poi('b',keyword,100.18)];
        if(keyword==='磻溪S湾')return [
          poi('parking','磻溪S弯景点',100.16,{category:'交通设施服务;停车场'}),
          poi('wrong','磻溪S湾',100.17,{adcode:'532929'}),swan,swan
        ];
        return [old,tower].filter(x=>x.name===keyword);
      }};
      const manual={...poi('gate','公园南门'),match:'user-confirmed'};
      const results={
        pick:(await J.resolveSpot(A.get('dali-panxi')))?.poiId,
        manual:(await J.resolveSpot(A.get('dali-panxi'),{'dali-panxi':manual}))?.poiId,
        ambiguous:await J.resolveSpot(A.get('dali-xizhou')),
        broad:await J.resolveSpot(A.get('dali-canger')),
        walk:(await J.recommend(old,tower,'undecided')).mode,
        easy:(await J.recommend(old,tower,'undecided',true)).mode,
        missingBus:(await J.recommend(old,tower,'public')).status,
        short:J.distance(7),
      };
      J.clear();invalid=true;results.bad=(await J.route(old,tower,'walk')).status;
      J.clear();invalid=false;walkTime=9000;driveFail=true;
      results.noFallback=(await J.recommend(old,tower,'undecided')).status;
      J.clear();driveFail=false;offset=true;
      results.gap=(await J.route(old,tower,'drive')).needsAccess;
      J.clear();offset=false;walkTime=600;
      const c=RoamJourneyController,q=structuredClone(c.context().plan);
      q.days[0].stops=['dali-old-city','dali-wuhua','dali-panxi'];q.settings.selected=q.days[0].stops.slice();
      q.settings.transport='undecided';
      c.update(q,'核验交通');
      return results;
    });
    assert.deepEqual(outcomes,{pick:'swan',manual:'gate',ambiguous:null,broad:null,walk:'walk',easy:'drive',
      missingBus:'unavailable',short:'7 米',bad:'unavailable',noFallback:'unavailable',gap:true});
    const plan=()=>p.evaluate(()=>RoamJourneyController.context().plan);
    const modes=()=>p.evaluate(()=>RoamJourneyController.context().plan.days[0].traffic?.legs.map(l=>l.mode));
    const waitMode=mode=>p.waitForFunction(value=>RoamJourneyController.context().plan.days[0].traffic?.legs[0]?.mode===value,mode);
    await waitMode('walk');
    await p.locator('.wb2-leg').first().click();
    assert.deepEqual(await modes(),['walk','walk']);
    await p.selectOption('.wb2-leg-mode select','public');
    await waitMode('public');
    const incomplete=await p.evaluate(()=>{
      const q=RoamJourneyController.context().plan;return RoamTraffic.assess(q,q.days[0]).missingLegs;
    });
    assert.equal(incomplete,1);
    await p.waitForFunction(()=>document.querySelector('.wb2-route-copy p').textContent.includes('未查到可用的公交'));
    await p.selectOption('.wb2-leg-mode select','drive');
    await waitMode('drive');
    assert.deepEqual(await modes(),['drive','walk']);
    assert.equal(Object.keys((await plan()).settings.legModes).length,1);
    const rejected=await p.evaluate(()=>{
      const q=structuredClone(RoamJourneyController.context().plan),d=q.days[0],f=RoamTraffic;
      d.traffic.legs[0].mode='walk';d.traffic.legs[0].source='AMap.Walking';
      const wrongMode=f.verifiedLegs(d,q.settings).length;
      d.traffic.legs[1].fromKey='wrong';
      return [wrongMode,f.verifiedLegs(d,q.settings).length];
    });
    assert.deepEqual(rejected,[1,0]);
    await p.selectOption('.wb2-leg-mode select','');
    await waitMode('walk');
    assert.equal(Object.keys((await plan()).settings.legModes).length,0);
    await p.locator('.wb2-card h3').first().click();
    await p.evaluate(()=>{
      window.RoamPlaceSearch={bind(spot,confirm){
        const saved=RoamJourneyController.context().plan.settings.poiBindings[spot.id];
        confirm({...saved,name:'确认入口',poiId:'gate',coordinates:[100.145,25.68],match:'user-confirmed'});
      }};
    });
    await p.getByRole('button',{name:'重选位置'}).click();
    await waitMode('walk');
    await p.waitForFunction(()=>document.querySelector('.wb2-route-copy p').textContent.includes('手动确认'));
    await p.getByRole('button',{name:'重查交通',exact:true}).click();
    await waitMode('walk');
    assert.equal((await plan()).settings.poiBindings['dali-old-city'].poiId,'gate');
    assert.deepEqual(errors,[]);
    console.log('PASS: POI filtering, manual overrides, ambiguous names, mode selection, missing transit, access gaps and road evidence.');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
