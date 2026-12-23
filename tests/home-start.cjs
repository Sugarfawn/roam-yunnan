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
    const calls=[];
    p.on('request',request=>{if(request.url().includes('/api/ai/plan'))calls.push(request.url());});
    await p.goto(base);
    assert.equal(await p.locator('#home-resume').isVisible(),false);
    const photos=await p.evaluate(()=>HomePhotos.map(({id,city})=>({id,city})));
    assert.equal(photos.length,5);
    let release;
    const held=new Promise(resolve=>{release=resolve;});
    await p.route('**/erhai-background.webp',async r=>{await held;await r.continue().catch(()=>{});});
    const link=()=>p.getAttribute('#home-direct','href');
    await p.click('[data-slide="1"]');
    assert.match(await link(),/place=erhai/);
    await p.click('#cover-next');
    release();
    await p.waitForFunction(()=>document.querySelector('#cover-index').textContent==='03');
    assert.match(await link(),/place=yulong/);
    assert.equal(await p.getAttribute('#cover-pause','aria-pressed'),'true');
    await p.unroute('**/erhai-background.webp');
    await p.route('**/banna-background.webp',r=>r.abort());
    await p.click('[data-slide="4"]');
    await p.waitForFunction(()=>document.querySelector('.home-background.is-visible').src.endsWith('banna-card.webp'));
    assert.match(await link(),/place=banna/);
    await p.unroute('**/banna-background.webp');

    for(const [i,photo] of photos.entries()){
      await p.click('[data-slide="'+i+'"]');
      assert.equal(await link(),'/explore/yunnan/planner/?place='+photo.id+'&view=edit');
      assert.ok((await p.textContent('#home-direct')).includes(photo.city));
      await p.click('#home-direct');
      await p.waitForSelector('#journey-create');
      assert.equal(await p.inputValue('#plan-area'),photo.id);
      assert.ok((await p.inputValue('#new-trip-title')).includes(photo.city));
      await p.goto(base);
    }
    for(const [width,height] of [[951,620],[1024,650],[1366,768],[1920,1080]]){
      await p.setViewportSize({width,height});
      for(const i of [0,3,4]){
        await p.click('[data-slide="'+i+'"]');
        const visible=await p.evaluate(()=>[...document.querySelectorAll('.home-card strong,.home-direct,#cover-plan')].every(el=>{
          const r=el.getBoundingClientRect();
          return el.scrollWidth<=el.clientWidth+1&&r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight;
        }));
        assert.ok(visible,'cropped on '+width);
      }
    }
    const tripCount=()=>p.evaluate(()=>RoamTripLibrary.list().length);
    // A delayed photo catalogue must not block choosing a day or opening the guide.
    let releasePhotos;
    const waiting=new Promise(resolve=>{releasePhotos=resolve;});
    await p.route('**/attraction-photo-data.js*',async r=>{await waiting;await r.continue().catch(()=>{});});
    await p.click('#home-demo');
    await p.waitForSelector('#sample-days li');
    assert.equal(await p.locator('#sample-days li').count(),4);
    const day=i=>p.locator('#sample-days button').nth(i);
    assert.equal(await p.locator('.sample-path li').count(),4);
    assert.ok(await p.isEnabled('#sample-guide')&&await p.isEnabled('#sample-open'));
    await day(2).click();
    assert.match(await p.innerText('#sample-guide'),/第 3 天/);
    assert.equal(await p.isVisible('#sample-photo'),false);
    releasePhotos();
    await p.waitForSelector('#sample-photo:visible');
    assert.equal(await day(2).getAttribute('aria-pressed'),'true');
    assert.ok((await day(2).innerText()).includes(await p.innerText('#sample-place')));
    await p.unroute('**/attraction-photo-data.js*');
    const photosByDay=new Set();
    for(let i=0;i<4;i++){
      await day(i).click();
      await p.waitForSelector('#sample-photo:visible');
      await p.locator('#sample-photo').evaluate(img=>img.decode());
      photosByDay.add(await p.getAttribute('#sample-photo','src'));
      assert.ok((await day(i).innerText()).includes(await p.innerText('#sample-place')));
      assert.equal(await day(i).getAttribute('aria-pressed'),'true');
    }
    assert.equal(photosByDay.size,4);
    await p.keyboard.press('Escape');
    assert.equal(await tripCount(),0);
    await p.click('#home-demo');await p.click('#sample-open');
    await p.waitForSelector('.wb2-card');
    assert.equal(await p.locator('.wb2-card').count(),10);
    assert.equal(await tripCount(),1);
    const id=await p.evaluate(()=>{
      const c=RoamJourneyController,q=structuredClone(c.context().plan);
      q.days[0].note='保留我的修改';c.update(q,'示例测试');return q.tripId;
    });
    await p.goto(base);await p.waitForSelector('#home-resume');
    await p.click('#home-demo');await p.click('#sample-open');
    await p.waitForSelector('.wb2-card');
    assert.equal(await tripCount(),1);
    assert.equal(new URL(p.url()).searchParams.get('trip'),id);
    assert.equal(await p.evaluate(()=>RoamJourneyController.context().plan.days[0].note),'保留我的修改');
    assert.equal(await p.locator('.wb-tour').count(),0);
    // A changed route must be reflected in the preview, with no second trip.
    const layout=JSON.stringify({assistant:false,map:false});
    await p.evaluate(layout=>{
      localStorage.setItem('roam.workbench.view',layout);
      const c=RoamJourneyController,q=structuredClone(c.context().plan);
      q.days[0].stops.reverse();q.days[0].userEdited=true;c.update(q,'调整示例');
    },layout);
    await p.setViewportSize({width:951,height:620});
    await p.emulateMedia({reducedMotion:'reduce'});
    await p.goto(base);await p.click('#home-demo');
    assert.match(await day(0).innerText(),/五华楼.*大理古城/);
    await day(2).click();
    assert.ok(await p.locator('#sample-trip').evaluate(d=>d.scrollWidth<=d.clientWidth&&d.scrollHeight<=d.clientHeight));
    await p.click('#sample-guide');
    await p.waitForSelector('.rp-dialog');
    assert.equal(await p.innerText('.rp-day[aria-pressed=true]'),'第 3 天');
    assert.match(await p.innerText('.rp-details'),/文笔村/);
    assert.equal(await p.locator('.rp-row').count(),3);
    assert.ok(await p.locator('.rp-dialog').evaluate(d=>d.scrollWidth<=d.clientWidth&&d.scrollHeight<=d.clientHeight));
    assert.ok(await p.locator('.rp-fallback').evaluate(d=>d.scrollWidth<=d.clientWidth));
    await p.locator('.rp-row').last().click();
    assert.match(await p.innerText('.rp-details'),/双廊/);
    assert.equal(await tripCount(),1);
    assert.equal(new URL(p.url()).searchParams.get('trip'),id);
    await p.click('.rp-close');
    const step=i=>p.locator('.tour-step').nth(i).click();
    assert.equal(await p.locator('.tour-step.visited').count(),1);
    await step(0);await p.click('.rp-close');
    assert.equal(await p.locator('.tour-step.visited').count(),1);
    await step(1);await p.click('.lx-primary');await p.click('.lx-done');
    assert.match(await p.innerText('.lx-card'),/扎染/);
    await p.waitForFunction(()=>{
      const area=document.querySelector('.wb2-viewport').getBoundingClientRect();
      const tag=document.querySelector('.lx-card').getBoundingClientRect();
      return tag.left>=area.left&&tag.right<=area.right&&tag.top>=area.top&&tag.bottom<=area.bottom;
    });
    await step(2);await p.waitForSelector('.review-dialog[open]');await p.keyboard.press('Escape');
    await step(3);await p.waitForSelector('#trip-export[open]');await p.click('.tx-close');
    assert.equal(await p.locator('.tour-step.visited').count(),4);
    await p.click('.tour-leave');
    assert.equal(await p.locator('.wb-tour').count(),0);
    assert.ok(await p.locator('.wb2-shell.no-assistant.no-map').count());
    assert.equal(await p.evaluate(()=>localStorage.getItem('roam.workbench.view')),layout);
    await p.reload();await p.waitForSelector('.lx-card');
    assert.equal(await p.locator('.wb-tour,.rp-dialog').count(),0);
    assert.equal(await p.evaluate(()=>RoamJourneyController.context().plan.days[0].note),'保留我的修改');
    assert.deepEqual(calls,[]);assert.deepEqual(errors,[]);
    console.log('PASS: destination links, slow or missing photos, desktop sizing, photos, day-specific tour, pane restoration and persistent edits');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
