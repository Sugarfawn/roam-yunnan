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
 const errors=[];
 p.setDefaultTimeout(8000);
 p.on('pageerror',e=>errors.push(e.message));
 const base='http://127.0.0.1:'+server.address().port;
 await p.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
 await p.route('**/map-config.local.js*',r=>r.fulfill({body:'window.RoamMapConfig={}',contentType:'text/javascript'}));
 await p.goto(base+'/explore/yunnan/planner/?place=erhai&view=edit');
 await p.fill('#new-trip-date','2027-01-19');
 await p.click('#create-journey');

 const pick=async id=>{
   await p.click('[data-experience="'+id+'"]');
   await p.click('.lx-primary');
 };
 const selected=()=>p.evaluate(()=>RoamJourneyController.context().settings.experiences||[]);
 const duo=['tie-dye','rushan'];
 await p.click('.lx-open:visible');
 assert.equal(await p.locator('.lx-item').count(),6);
 await p.click('[data-category="非遗"]');
 assert.equal(await p.locator('.lx-item').count(),2);
 await pick('tie-dye');
 await p.click('[data-category="风味"]');
 await pick('rushan');
 await p.click('[data-category="已选"]');
 assert.equal(await p.locator('.lx-item').count(),2);
 await p.click('.lx-done');
 assert.deepEqual(await selected(),duo);
 assert.equal(await p.locator('input[name=spot]:checked').count(),1);
 await p.locator('input[name=must][value="dali-old-city"]').evaluate(el=>{if(!el.checked)el.click();});
 for(const id of ['dali-old-city','dali-wuhua','dali-longkan','dali-panxi','dali-xizhou','dali-shuanglang','dali-xiaoputuo','dali-wenbi','dali-three-pagodas','dali-fengyangyi']){
   await p.check('input[name=spot][value="'+id+'"]');
 }
 await p.click('#continue-to-arrange');await p.click('#continue-to-settings');
 await p.check('input[name=pace][value=standard]');await p.selectOption('#profile-party','friends');
 await p.evaluate(()=>document.querySelector('#planner-advanced').open=true);
 await p.fill('#arrival-time','11:00');
 await p.fill('#ai-expectation','每天预留散步时间');
 await p.click('#generate-plan');

 await p.waitForSelector('.lx-card');
 assert.deepEqual(await selected(),duo);
 const checkTitles=text=>{assert.match(text,/白族扎染/);assert.match(text,/烤乳扇/);};
 checkTitles(await p.innerText('.lx-card'));
 await p.click('#wb-export');
 assert.doesNotMatch(await p.textContent('.tx-preview'),/白族扎染|烤乳扇/);
 await p.check('input[name=notes]');
 checkTitles(await p.textContent('.tx-preview'));
 await p.click('.tx-close');
 await p.click('.rp-open');
 await p.locator('.rp-stop').filter({hasText:'大理古城'}).first().click();
 checkTitles(await p.innerText('.lx-replay'));
 await p.keyboard.press('Escape');
 await p.evaluate(()=>{
   const c=RoamJourneyController;
   c.create({fresh:true,area:'erhai',days:4,title:'云南',mode:'manual'});
   const q=structuredClone(c.context().plan);
   q.settings.preferences=['food'];
   c.update(q,'美食偏好');
 });
 await p.click('.lx-open:visible');
 assert.equal(await p.locator('.lx-item').first().getAttribute('data-experience'),'rushan');
 assert.match(await p.innerText('.lx-why'),/美食/);
 await p.click('[data-experience="tie-dye"]');
 await p.selectOption('.lx-day','2');
 await p.click('.lx-primary');
 await pick('rushan');
 assert.deepEqual(await selected(),duo);
 await p.click('.lx-remove');
 assert.deepEqual(await selected(),['tie-dye']);
 await p.click('.lx-done');
 assert.deepEqual(await p.evaluate(()=>RoamJourneyController.context().plan.days.map(d=>d.stops)),[[],['dali-old-city'],[],[]]);
 await p.click('#wb-undo');
 assert.deepEqual(await selected(),duo);
 await p.reload();await p.waitForSelector('.lx-card');
 checkTitles(await p.innerText('.lx-card'));
 await p.locator('.wb2-lock').nth(1).click();
 await p.click('.lx-card');
 assert.match(await p.innerText('.lx-actions'),/锁定/);
 assert.equal(await p.locator('.lx-remove').count(),0);
 await p.click('[data-experience="xizhou-baba"]');
 assert.ok(await p.locator('.lx-day option[value="2"]').isDisabled());
 await p.click('.lx-done');
 // All destinations should have matching local photos, references and usable days.
 for(const [area,count] of Object.entries({yulong:4,meili:3,shangri:3,banna:3})){
   await p.evaluate(area=>RoamJourneyController.create({fresh:true,area,days:4,title:'核对体验',mode:'manual'}),area);
   await p.click('.lx-open:visible');
   assert.equal(await p.locator('.lx-item').count(),count,area);
   for(const row of await p.locator('.lx-item').all()){
     await row.click();
     assert.match(await p.getAttribute('.lx-source','href'),/^https:\/\//);
     assert.ok(await p.locator('.lx-photo').evaluate(async hero=>{
       const img=hero.querySelector('img');
       if(!img)return false;
       await img.decode();
       return img.naturalWidth>0;
     }),await row.innerText());
     assert.ok(await p.locator('.lx-primary').isVisible());
   }
   await p.click('.lx-done');
 }
 assert.deepEqual(await p.evaluate(()=>RoamRules.normalize({area:'erhai',selected:['dali-old-city'],
   experiences:['missing','rushan','rushan','napa','lake-birds']}).experiences),['rushan']);
 assert.deepEqual(errors,[]);
 console.log('PASS: recommendations, generation, replay, private export, adding, removal, undo, reload and locked days');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
