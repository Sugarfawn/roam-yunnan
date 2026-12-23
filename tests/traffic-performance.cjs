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
    await p.addInitScript(()=>{
      let traffic;
      window.readDays=[];
      Object.defineProperty(window,'RoamTraffic',{
        get:()=>traffic,
        set:f=>{traffic={...f,entries(day,...args){window.readDays.push(day.dayNumber);return f.entries(day,...args);}};}
      });
    });
    await p.goto(base+'/explore/yunnan/planner/?place=erhai&view=edit');
    await p.click('[data-mode=manual]');
    await p.click('#create-journey');
    const measures=await p.evaluate(async()=>{
      const c=RoamJourneyController,F=RoamTraffic,service=RoamTrafficService;
      const q=structuredClone(c.context().plan);
      const ids=[['dali-old-city','dali-wuhua','dali-three-pagodas'],['dali-longkan','dali-panxi','dali-xizhou'],
        ['dali-wenbi','dali-xiaoputuo','dali-shuanglang'],['dali-caicun','dali-yan-courtyard','dali-fengyangyi']];
      q.days.forEach((d,i)=>{d.stops=ids[i];d.userEdited=true;});
      q.settings.selected=ids.flat();q.userEdited=true;
      const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
      const result=()=>({status:'ok',mode:'drive',durationSeconds:480,distanceMeters:1000,source:'AMap.Driving',queriedAt:new Date().toISOString(),paths:[]});
      function simulate(plan,d){
        const list=F.entries(d,plan.settings);
        const legs=list.slice(0,-1).map((from,i)=>({from,to:list[i+1],result:result()}));
        return {dayNumber:d.dayNumber,bindings:{},points:[],legs,traffic:F.evidence(d,plan.settings,legs)};
      }
      window.RoamTrafficService={async checkPlan(plan,{dayNumbers,onDay}){
        await Promise.resolve();
        for(const d of plan.days)if(dayNumbers.includes(d.dayNumber))onDay(simulate(plan,d));
      }};
      const original=Storage.prototype.setItem;
      const writes={journeys:0,travel:0};
      Storage.prototype.setItem=function(k){
        if(k==='roam.yunnan.journeys.v1')writes.journeys++;
        if(k==='roam.yunnan.travel.v1')writes.travel++;
        return original.apply(this,arguments);
      };
      if(!c.update(q,'预备行程'))throw Error('行程无效');
      const edit={...writes};writes.journeys=writes.travel=0;
      await delay(10);
      Storage.prototype.setItem=original;
      const saved=RoamTripLibrary.get(c.context().trip.id).plan.days.filter(d=>d.traffic).length;
      const times=[];
      for(let i=0;i<9;i++){
        const next=structuredClone(c.context().plan);
        next.days[0].stops.reverse();
        const start=performance.now();
        c.update(next,'调整首日顺序');
        times.push(performance.now()-start);
        await delay(10);
      }
      window.RoamWorkbenchMap={render(){},resize(){}};
      RoamWorkbench.selectStop(0,ids[0][0]);
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      window.readDays.length=0;
      const begin=performance.now();
      for(let i=0;i<20;i++)RoamWorkbench.renderMap();
      const mapMs=Math.round(performance.now()-begin),reads=window.readDays.length,hidden=window.readDays.filter(n=>n!==1).length;
      let busy=0,peak=0,calls=0,checked;
      async function fake(value){
        peak=Math.max(peak,++busy);calls++;
        await delay(calls%2?25:15);busy--;
        return value;
      }
      window.RoamAMap={load:async()=>({})};
      window.RoamJourneyRouting={...window.RoamJourneyRouting,resolveSpot:spot=>fake({poiId:spot.id,coordinates:[100,25]}),recommend:()=>fake(result()),route:()=>fake(result())};
      const start=performance.now();
      await service.checkPlan(q,{dayNumbers:[1],onDay:d=>{checked=d;}});
      const queryMs=Math.round(performance.now()-start);
      const ctrl=new AbortController();
      let starts=0,late=0;
      window.RoamJourneyRouting.resolveSpot=()=>{starts++;return new Promise(()=>{});};
      const pending=service.checkPlan(q,{dayNumbers:[1],signal:ctrl.signal,onDay:()=>late++});
      await delay(0);ctrl.abort();
      const cancelled=await pending.then(()=>false,e=>e.name==='AbortError');
      if(!cancelled||starts!==2||late)throw Error('取消查询后仍在执行');
      // Leave one batch in flight. A slow day must not block saving earlier results.
      let send,finish;
      window.RoamTrafficService={checkPlan(plan,{onDay}){
        send=i=>onDay(simulate(plan,plan.days[i]));
        return new Promise(resolve=>{finish=resolve;});
      }};
      const next=structuredClone(c.context().plan);
      for(const d of next.days)delete d.traffic;
      c.update(next,'慢速核验');
      const tripId=c.context().trip.id;
      const count=()=>RoamTripLibrary.get(tripId).plan.days.filter(d=>d.traffic).length;
      send(0);await delay(200);
      if(count()!==1)throw Error('慢速查询未保存中间结果');
      send(1);window.dispatchEvent(new Event('pagehide'));
      if(count()!==2)throw Error('离开页面丢失结果');
      send(2);
      c.create({title:'切换测试',mode:'manual',days:4,startDate:'',fresh:true});
      send(3);finish();await delay(150);
      if(count()!==3||c.context().plan.days.some(d=>d.traffic))throw Error('切换后数据串扰');
      return {edit,writes,saved,medianEditMs:Math.round(times.sort((a,b)=>a-b)[4]*10)/10,mapMs,reads,hidden,peak,calls,queryMs,
        points:checked.points.map(p=>p.key),legs:checked.legs.map(l=>[l.from.key,l.to.key])};
    });
    console.log(measures);
    assert.deepEqual(measures.edit,{journeys:1,travel:1});
    assert.deepEqual(measures.writes,{journeys:1,travel:1});
    assert.equal(measures.saved,4);
    assert.equal(measures.reads,20);
    assert.equal(measures.hidden,0);
    assert.equal(measures.peak,2);
    assert.equal(measures.calls,5);
    assert.deepEqual(measures.points,['dali-old-city','dali-wuhua','dali-three-pagodas']);
    assert.deepEqual(measures.legs,[measures.points.slice(0,2),measures.points.slice(1)]);
    assert.deepEqual(errors,[]);
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
