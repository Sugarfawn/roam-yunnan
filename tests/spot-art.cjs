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
    const requests=[];
    p.on('request',r=>{if(r.url().includes('/assets/dali-references/'))requests.push(r.url());});
    await p.goto(base+'/destinations/detail.html?id=erhai');
    const audit=await p.evaluate(async()=>{
      const all=await Promise.all(RoamAttractions.all.map(async spot=>{
        const photo=RoamAttractionPhotos[spot.id];
        const img=RoamSpotArt.image(spot);
        await img.decode();
        if(!img.naturalWidth||!img.alt)throw Error(spot.id);
        if(!photo){
          if(!img.alt.includes('主题插画')||!img.src.startsWith('data:image/svg+xml'))throw Error(spot.id);
          return 'art';
        }
        if(img.dataset.art||!photo.author||!photo.license||!photo.licenseUrl||!photo.source||!img.src.endsWith(photo.src))throw Error(spot.id);
        return 'photo';
      }));
      return {art:all.filter(a=>a==='art').length,photo:all.filter(a=>a==='photo').length};
    });
    assert.deepEqual(audit,{art:9,photo:29});
    const longkan=p.locator('.guide-spot:has([data-select-spot=dali-longkan])');
    assert.match(await longkan.innerText(),/主题插画/);
    assert.ok(await longkan.locator('.editorial-photo-open').isDisabled());
    await p.click('.guide-spot:has([data-select-spot=dali-wenbi]) .editorial-photo-open');
    assert.match(await p.innerText('#attraction-photo-viewer'),/Kcx36/);
    assert.equal(await p.locator('.editorial-viewer-links a').count(),2);
    await p.keyboard.press('Escape');
    await p.route('**/dali-wenbi.jpg',r=>r.abort());
    await p.goto(base+'/explore/yunnan/planner/?place=erhai&view=edit');
    await p.click('[data-mode=manual]');await p.click('#create-journey');
    await p.evaluate(()=>{
      const c=RoamJourneyController,q=structuredClone(c.context().plan);
      const ids=['dali-xiaoputuo','dali-wenbi','dali-longkan'];
      q.days[0].stops=ids;q.days[0].userEdited=true;
      q.settings.selected=ids;q.userEdited=true;
      c.update(q,'配图检查');
    });
    const card=id=>p.locator('.wb2-card[data-key="'+id+'"]');
    await card('dali-wenbi').locator('img[data-art]').waitFor({state:'attached'});
    await card('dali-xiaoputuo').locator('.spot-more').click();
    assert.match(await p.innerText('.spot-sheet figcaption'),/Kcx36.*CC BY-SA 4.0/);
    assert.equal(await p.locator('.spot-sheet figcaption a').count(),2);
    await p.keyboard.press('Escape');
    await card('dali-wenbi').locator('.spot-more').click();
    await p.waitForSelector('.spot-sheet img[data-art]');
    assert.equal(await p.innerText('.spot-sheet figcaption'),'主题插画');
    await p.keyboard.press('Escape');
    await p.emulateMedia({reducedMotion:'reduce'});
    await p.click('.rp-open');
    assert.equal(await p.locator('.rp-credit a').count(),2);
    await p.click('.rp-next');
    await p.waitForSelector('.rp-photo img[data-art]');
    assert.equal(await p.innerText('.rp-credit'),'主题插画');
    assert.equal(await p.locator('.rp-credit a').count(),0);
    await p.click('.rp-next');
    assert.equal(await p.innerText('.rp-credit'),'主题插画');
    assert.deepEqual(requests.map(url=>url.split('/').pop()).filter(name=>name!=='dali-wuhua.webp'),[]);
    assert.deepEqual(errors,[]);
    console.log('PASS: 29 local photos, 9 labelled illustrations, guide credits, failed downloads, details and replay.');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
