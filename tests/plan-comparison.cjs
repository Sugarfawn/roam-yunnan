/* Exercise the real browser flow and server validation with an offline model. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {createServer}=require('../server.cjs');
const server=createServer({
  configProvider:()=>({apiKey:'offline-test-only',model:'recorded'}),
  fetchImpl:async(url,options)=>{
    const {baseline}=JSON.parse(JSON.parse(options.body).messages.at(-1).content);
    const output={title:'大理四天三晚',summary:'分开安排海西、海东和古城，留足返程时间。',days:baseline.days.map(d=>({
      dayNumber:d.dayNumber,theme:d.theme,reason:d.why||'按片区减少折返。',stops:d.stops
    }))};
    return {ok:true,json:async()=>({choices:[{finish_reason:'stop',message:{content:JSON.stringify(output)}}]})};
  }
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH});
 try{
 const p=await browser.newPage({viewport:{width:1024,height:650},reducedMotion:'reduce'});
 const errors=[],requests=[];
 p.setDefaultTimeout(8000);
 p.on('pageerror',e=>errors.push(e.message));
 const base='http://127.0.0.1:'+server.address().port;
 await p.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
 await p.route('**/map-config.local.js*',r=>r.fulfill({body:'window.RoamMapConfig={}',contentType:'text/javascript'}));
 await p.goto(base+'/explore/yunnan/planner/?place=erhai&view=edit');
 await p.fill('#new-trip-date','2027-01-19');
 await p.click('#create-journey');
 for(const id of ['dali-old-city','dali-wuhua','dali-longkan','dali-panxi','dali-xizhou','dali-shuanglang','dali-xiaoputuo','dali-wenbi','dali-three-pagodas','dali-fengyangyi']){
   await p.check('input[name=spot][value="'+id+'"]');
 }
 await p.click('#continue-to-arrange');await p.click('#continue-to-settings');
 await p.check('input[name=pace][value=standard]');await p.selectOption('#profile-party','friends');
 await p.evaluate(()=>document.querySelector('#planner-advanced').open=true);
 await p.fill('#arrival-time','11:00');
 await p.fill('#ai-expectation','每天预留散步时间');
 let failClassic=true,delay=false,release;
 await p.route('**/api/ai/plan',async r=>{
   const s=r.request().postDataJSON().settings;
   requests.push(s);
   if(delay){
     await new Promise(resolve=>{const prev=release;release=()=>{prev?.();resolve();};});
     return r.abort().catch(()=>{});
   }
   if(failClassic&&s.aiRequest.includes('【经典游】')){
     failClassic=false;
     return r.fulfill({status:429,json:{code:'BUSY',error:'请稍后再试'}});
   }
   return r.continue();
 });
 const compare=async()=>{
   await p.click('.pc-open');
   await p.waitForSelector('.pc-start');
   assert.equal(await p.locator('.pc-card').count(),3);
 };
 const ready=n=>p.waitForFunction(count=>document.querySelectorAll('.pc-card[data-state=ready]').length===count,n);
 const fit=async()=>assert.ok(await p.locator('.pc-dialog').evaluate(d=>{
   const r=d.getBoundingClientRect();
   return r.top>=0&&r.bottom<=innerHeight&&d.scrollWidth<=d.clientWidth&&
     [...d.querySelectorAll('.pc-pick')].every(b=>b.getBoundingClientRect().bottom<=r.bottom);
 }));
 await compare();assert.equal(requests.length,0);
 await p.click('.pc-start');await ready(2);
 await p.waitForSelector('.pc-retry');
 assert.equal(requests.length,3);
 assert.deepEqual(requests.map(r=>r.pace).sort(),['full','slow','standard']);
 assert.ok(requests.every(s=>s.aiRequest.startsWith('每天预留散步时间')&&s.arrivalTime==='11:00'&&s.aiProfile.party==='friends'));
 assert.equal(await p.evaluate(()=>RoamJourneyController.context().plan),null);
 await p.click('.pc-retry');await ready(3);
 assert.equal(requests.length,4);
 await fit();
 await p.locator('.pc-route summary').first().click();
 assert.ok(await p.locator('.pc-route').first().evaluate(d=>d.open));
 assert.ok((await p.locator('.pc-metrics').first().innerText()).includes('已选覆盖'));
 assert.ok(!(await p.locator('.pc-metrics').first().innerText()).includes('站间交通\n0分'));
 await p.click('.pc-card[data-pace=standard] .pc-pick');
 await p.waitForSelector('.wb2-canvas');
 const chosen=await p.evaluate(()=>{
   const {plan,trip}=RoamJourneyController.context();
   return {id:trip.id,request:plan.settings.aiRequest,pace:plan.settings.pace,valid:plan.validation.valid,order:plan.days.map(d=>d.stops)};
 });
 assert.equal(chosen.pace,'standard');assert.equal(chosen.request,'每天预留散步时间');assert.ok(chosen.valid);
 await p.evaluate(()=>{RoamJourneyController.edit();RoamPlannerUI.showStep(3);});
 await p.selectOption('#profile-mobility','easy');
 await compare();delay=true;await p.click('.pc-start');
 await p.waitForFunction(()=>document.querySelectorAll('.pc-card[data-state=loading]').length===2);
 await p.waitForTimeout(150);
 assert.equal(requests.length,6);
 await p.keyboard.press('Escape');await p.waitForSelector('.pc-dialog',{state:'detached'});
 release();delay=false;
 assert.equal(await p.evaluate(()=>RoamJourneyController.context().trip.id),chosen.id);
 await p.evaluate(()=>{
   window.RoamAMap={load:async()=>({})};
   window.RoamTrafficService={...RoamTrafficService,checkDay:async(plan,day)=>{
     const F=RoamTraffic,s=plan.settings,list=F.entries(day,s);
     const legs=list.slice(1).map((to,i)=>({from:list[i],to,result:{
       status:'ok',mode:'drive',source:'AMap.Driving',durationSeconds:600,distanceMeters:1800,queriedAt:new Date().toISOString()
     }}));
     return {traffic:F.evidence(day,s,legs),bindings:s.poiBindings};
   }};
 });
 await compare();await p.click('.pc-start');await ready(3);
 assert.equal(requests.length,9);
 const evidence=await p.locator('.pc-metrics dd:last-child').allTextContents();
 assert.ok(evidence.every(t=>/分|小时/.test(t)),JSON.stringify(evidence));
 assert.ok(requests.slice(4).every(s=>s.pace==='slow'));
 assert.equal(await p.locator('.pc-same:visible').count(),3);
 await p.click('.pc-card[data-pace=slow] .pc-pick');
 await p.waitForSelector('.wb2-canvas');
 const copy=await p.evaluate(id=>({
   old:RoamTripLibrary.get(id).plan.days.map(d=>d.stops),
   id:RoamJourneyController.context().trip.id,
   mobility:RoamJourneyController.context().plan.settings.aiProfile.mobility
 }),chosen.id);
 assert.notEqual(copy.id,chosen.id);assert.deepEqual(copy.old,chosen.order);assert.equal(copy.mobility,'easy');
 await p.evaluate(()=>{RoamJourneyController.edit();RoamPlannerUI.showStep(3);});
 await p.fill('#ai-expectation','旅'.repeat(400));
 await compare();
 assert.match(await p.innerText('.pc-status'),/跳过重复/);
 await p.click('.pc-back');
 assert.equal(requests.length,9);
 assert.deepEqual(errors,[]);
 console.log('PASS: three plans, isolated retry, limited concurrency, selection, cancellation, mobility, identical routes, new copy.');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
