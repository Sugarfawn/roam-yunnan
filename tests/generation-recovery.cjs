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
 let mode='busy',release;
 await p.route('**/api/ai/plan',async r=>{
   requests.push(r.request().postDataJSON().settings);
   if(mode==='success')return r.continue();
   if(mode==='network')return r.abort('internetdisconnected');
   if(mode==='busy')return r.fulfill({status:429,json:{code:'BUSY',error:'请稍后重试。'}});
   if(mode==='invalid')return r.fulfill({status:422,json:{code:'INPUT_INVALID',error:'酒店日期有冲突。'}});
   if(mode==='bad')return r.fulfill({status:200,json:{plan:null}});
   await new Promise(resolve=>{release=resolve;});
   await r.fulfill({status:502,json:{error:'延迟响应'}}).catch(()=>{});
 });
 const failed=reason=>p.waitForFunction(r=>{
   const dialog=document.querySelector('#wizard-generation-dialog');
   return dialog.open&&dialog.dataset.state==='error'&&dialog.dataset.reason===r;
 },reason);
 const retry=()=>p.click('#retry-ai-generation');
 const regenerate=async()=>{await p.click('#regenerate-plan');await p.click('#confirm-regenerate');};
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
 await p.click('#generate-plan');
 await failed('BUSY');
 assert.equal(requests.length,1);
 mode='success';await retry();
 await p.waitForSelector('.wb2-card');
 assert.deepEqual(requests[0],requests[1]);
 assert.equal(requests.length,2);
 const original=await p.evaluate(()=>RoamJourneyController.context().trip.id);
 mode='invalid';await regenerate();await failed('INPUT_INVALID');
 assert.ok(await p.isHidden('#retry-ai-generation'));
 await p.click('#dismiss-generation');
 mode='network';await regenerate();await failed('NETWORK');
 mode='bad';await retry();await failed('INVALID_PLAN');

 // Simulate the browser deadline without a 105-second wait.
 await p.evaluate(()=>{
   const schedule=window.setTimeout;window.originalSchedule=schedule;
   window.setTimeout=(fn,ms,...rest)=>schedule(fn,ms===105000?900:ms,...rest);
 });
 mode='hold';await retry();await failed('timeout');release();
 await p.evaluate(()=>{window.setTimeout=window.originalSchedule;});
 await retry();await p.waitForSelector('.generation-steps .current');
 await p.click('.generation-reference summary');
 assert.equal(await p.locator('.generation-days>div').count(),4);
 assert.ok(await p.isHidden('.generation-copy'));
 await p.keyboard.press('Escape');await failed('user');release();
 assert.match(await p.textContent('#ai-generation-message'),/已取消/);
 const dayList=await p.locator('.generation-days span').allTextContents();
 await p.click('.generation-copy');
 await p.waitForSelector('#wizard-generation-dialog',{state:'hidden'});
 const state=await p.evaluate(id=>{
   const c=RoamJourneyController.context(),lib=RoamTripLibrary;
   return {old:lib.get(id).plan.ai?.provider,count:lib.list().length,mode:c.plan.planningMode,
     id:c.trip.id,settings:c.plan.settings,days:c.plan.days.map(d=>RoamTraffic.entries(d,c.plan.settings).map(e=>e.name).join(' → '))};
 },original);
 assert.notEqual(original,state.id);
 assert.equal(state.old,'deepseek');assert.equal(state.count,2);
 assert.equal(state.mode,'manual');assert.deepEqual(state.days,dayList);
 assert.equal(state.settings.aiRequest,'每天预留散步时间');
 assert.equal(state.settings.startDate,'2027-01-19');
 await p.reload();await p.waitForSelector('.wb2-card');
 assert.equal(await p.evaluate(()=>RoamJourneyController.context().trip.id),state.id);
 await p.evaluate(id=>RoamJourneyController.open(id),original);
 assert.equal(await p.evaluate(()=>RoamJourneyController.context().plan.ai.provider),'deepseek');
 assert.equal(requests.length,7);

 // Answers supplied after pressing Generate must survive dismissal and a page reload.
 await p.evaluate(()=>RoamJourneyController.create({fresh:true,mode:'ai',days:4,title:'新旅行',area:'erhai'}));
 await p.check('input[name=spot][value=dali-old-city]');
 await p.click('#continue-to-arrange');await p.click('#continue-to-settings');
 await p.check('input[name=pace][value=standard]');
 await p.selectOption('#profile-mobility','easy');
 await p.selectOption('#profile-party','family');
 mode='busy';await p.click('#generate-plan');
 await p.locator('label:has(input[name=q-arrival][value=evening])').click();
 await p.getByRole('button',{name:'确认，生成路线'}).click();
 await failed('BUSY');await p.click('#dismiss-generation');
 for(let i=0;i<2;i++){
   if(i)await p.reload();
   await p.waitForSelector('#arrange-trip-step');
   assert.equal(await p.inputValue('#arrival-time'),'17:00');
   assert.equal(await p.inputValue('#arrival-window'),'half');
   assert.equal(await p.inputValue('#profile-party'),'family');
   assert.equal(await p.inputValue('#profile-mobility'),'easy');
   assert.ok(await p.isChecked('input[name=pace][value=slow]'));
 }
 assert.equal(requests.length,8);
 assert.deepEqual(errors,[]);
 console.log('PASS: retry, failed validation, offline, timeout, cancellation, independent editable route, original restored');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
