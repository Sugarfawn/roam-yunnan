const {chromium}=require('playwright'),{createServer}=require('../server.cjs'),assert=require('node:assert/strict');
(async()=>{const s=createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const b=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH}:{})});try{
const p=await b.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());const base='http://127.0.0.1:'+s.address().port;
await p.goto(base);await p.locator('#cover-plan').click();await p.locator('.atlas-region').last().waitFor();assert.equal(await p.locator('.atlas-region').count(),16);assert.equal(await p.locator('.map-marker').count(),0);
for(const [code,id]of [['532900','erhai'],['530700','yulong'],['532800','banna'],['530100','kunming'],['533300','nujiang']]){await p.locator('.atlas-region[data-adcode="'+code+'"]').focus();await p.keyboard.press('Enter');await p.waitForFunction(id=>document.querySelector('#explore-place').href.includes('place='+id),id);assert.equal(await p.locator('.atlas-region.is-selected').getAttribute('data-adcode'),code);}
await p.reload();await p.locator('.atlas-region').last().waitFor();assert.equal(await p.locator('#selected-name').textContent(),'怒江');
await p.fill('#atlas-query','迪庆');
assert.equal(await p.locator('#atlas-options [role=option]').count(),2);
await p.keyboard.press('ArrowDown');await p.keyboard.press('Enter');
assert.equal(await p.locator('#selected-name').innerText(),'阿布吉措');
await p.click('.atlas-switch button');
assert.equal(await p.locator('#selected-name').innerText(),'梅里雪山');
await p.click('[data-destination="erhai"]');
assert.match(await p.locator('#explore-place').getAttribute('href'),/place=erhai/);
await p.route('**/data/yunnan-prefectures.geojson',r=>r.abort());await p.reload();await p.locator('#retry-region-boundaries').waitFor({state:'visible'});assert.equal(await p.locator('.map-marker').count(),0);await p.unroute('**/data/yunnan-prefectures.geojson');await p.locator('#retry-region-boundaries').click();await p.locator('.atlas-region').last().waitFor();
await p.locator('#map-source-button').click();await p.locator('.sources-dialog').waitFor({state:'visible'});await p.keyboard.press('Escape');assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,checks:['16 selectable regions','zero special dots','region selection and URL persistence','destination search, keyboard and shortcuts','boundary retry','sources dialog'],errors}));
}finally{await b.close();await new Promise(r=>s.close(r));}})().catch(e=>{console.error(e.stack);process.exitCode=1;});
