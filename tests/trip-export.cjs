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
    const fs=require('node:fs/promises');
    const download=async selector=>{
      const pending=p.waitForEvent('download');
      await p.click(selector);
      const file=await pending;
      return {name:file.suggestedFilename(),content:await fs.readFile(await file.path())};
    };
    await p.evaluate(()=>{
      const c=RoamJourneyController;
      const q=structuredClone(c.context().plan);
      q.title='私密标题';q.settings.startDate='2027-05-11';
      q.days[0].stops=['dali-old-city','dali-wuhua','dali-xizhou'];
      q.days[0].timings={'dali-old-city':{start:'09:30',end:'10:50',note:'门票备注 <测试>'}};
      q.days[0].note='同行备注';q.days[0].outing={time:'11:00'};
      q.days[1].stops=['dali-longkan','dali-caicun'];
      q.days[2].stops=['dali-panxi','dali-wenbi'];
      q.days[3].stops=['dali-shuanglang','dali-xiaoputuo'];
      q.settings.selected=[...q.days.flatMap(d=>d.stops),'dali-ideal'];
      q.settings.mustVisit=['dali-xizhou'];q.settings.aiRequest='不公开的偏好';
      q.settings.personalPlaces=['hotel','restaurant'].map(kind=>({
        name:kind==='hotel'?'私人旅馆':'私房餐厅',kind,provider:'amap',coordinateSystem:'GCJ-02',
        adcode:'532901',coordinates:[100.1,25.7],poiId:'test-'+kind,fromDay:1,toDay:1
      }));
      q.days[0].outing.completed=RoamTraffic.entries(q.days[0],q.settings).slice(0,2).map(e=>e.key);
      if(!c.update(q,'测试分享'))throw Error('fixture');
      const {plan}=c.context(),F=RoamTraffic;
      for(const d of plan.days.slice(1,3)){
        const [from,to]=F.entries(d,plan.settings);
        const now=Date.now()-(d.dayNumber===3?F.TTL+5000:0);
        const result={status:'ok',mode:'drive',source:'AMap.Driving',durationSeconds:721,
          distanceMeters:d.dayNumber===3?91900:2300,queriedAt:new Date(now).toISOString()};
        d.traffic=F.evidence(d,plan.settings,[{from,to,result}],now);
      }
      Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.copied=text;}}});
    });
    await p.click('#wb-export');
    const preview=()=>p.textContent('.tx-preview');
    const hidden=/私密标题|私房餐厅|私人旅馆|门票备注|同行备注|不公开的偏好|91\.9 公里/;
    assert.doesNotMatch(await preview(),hidden);
    for(const part of ['2027-05-11','09:30','必去','已完成','分段核对','待安排','交通待核实','2.3 公里','13 分钟']){
      assert.ok((await preview()).includes(part),part);
    }
    await p.click('.tx-copy');
    const copied=await p.evaluate(()=>window.copied);
    assert.doesNotMatch(copied,hidden);
    assert.match(copied,/第 4 天/);
    const image=await download('.tx-save');
    assert.doesNotMatch(image.name,hidden);
    assert.equal(image.content.toString('ascii',1,4),'PNG');
    assert.equal(image.content.readUInt32BE(16),1520);
    assert.ok(image.content.readUInt32BE(20)>1800);
    assert.equal(await p.locator('.tx-preview image').count(),1);
    assert.ok((await p.getAttribute('.tx-preview image','href')).startsWith('data:image/webp'));
    const pageHeight=await p.locator('.tx-preview svg').evaluateAll(pages=>pages.reduce((n,s)=>n+s.viewBox.baseVal.height,0));
    assert.ok(image.content.readUInt32BE(20)<pageHeight*2,'no repeated page headers or print margins in PNG');
    const pdf=await p.pdf({preferCSSPageSize:true});
    assert.equal(pdf.toString('ascii',0,4),'%PDF');
    assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length,await p.locator('.tx-preview svg').count());
    assert.equal(await p.locator('#tx-paper').count(),0);
    await p.setViewportSize({width:951,height:620});
    await p.selectOption('.tx-range','2');
    await p.click('[data-style=ink]');
    assert.equal(await p.locator('.tx-preview svg').count(),1);
    assert.equal(await p.locator('.tx-preview image').count(),0);
    assert.match(await preview(),/第 2 天/);
    assert.match(await preview(),/2027-05-12/);
    assert.match(await preview(),/龙龛/);
    assert.doesNotMatch(await preview(),/待安排|2027-05-11|喜洲古镇|双廊|私密标题/);
    assert.ok(await p.locator('.tx-preview svg').evaluate(el=>[...el.querySelectorAll('[fill]')].every(n=>{
      const hex=n.getAttribute('fill');
      return hex==='none'||(hex.slice(1,3)===hex.slice(3,5)&&hex.slice(3,5)===hex.slice(5,7));
    })));
    await p.click('.tx-copy');
    const dayText=await p.evaluate(()=>window.copied);
    assert.match(dayText,/龙龛/);assert.doesNotMatch(dayText,/2027-05-11|待安排|喜洲古镇|双廊/);
    await p.click('[data-style=art]');
    assert.ok(await p.locator('.tx-preview path').count()>10);
    const dayImage=await download('.tx-save');
    assert.ok(dayImage.name.includes('第 2 天'));
    assert.ok(dayImage.content.readUInt32BE(20)<image.content.readUInt32BE(20));
    await p.selectOption('.tx-range','0');
    await p.click('[data-style=photo]');
    await p.waitForSelector('.tx-preview image');
    await p.setViewportSize({width:1366,height:768});
    await p.click('.tx-backup summary');
    const backup=JSON.parse((await download('.tx-backup button')).content);
    assert.equal(backup.plan.settings.personalPlaces[0].name,'私人旅馆');
    assert.ok(backup.history.length);
    for(const key of ['personal','notes','title','dates','pending'])await p.click('#trip-export input[name='+key+']');
    for(const text of ['私密标题','私房餐厅','私人旅馆','门票备注 <测试>','同行备注'])assert.ok((await preview()).includes(text));
    assert.doesNotMatch(await preview(),/2027-05-11|待安排|不公开的偏好/);
    await p.evaluate(()=>navigator.clipboard.writeText=async()=>{throw Error('denied');});
    await p.click('.tx-copy');
    assert.match(await p.inputValue('.tx-fallback'),/门票备注/);
    await p.keyboard.press('Escape');
    await p.evaluate(()=>RoamJourneyUI.library());
    await p.locator('.journey-shelf-row button').filter({hasText:'导出'}).first().click();
    assert.ok(await p.isVisible('#trip-export'));
    assert.doesNotMatch(await preview(),hidden);
    assert.ok(await p.isHidden('.tx-fallback'));
    await p.keyboard.press('Escape');
    await p.evaluate(()=>{
      const c=RoamJourneyController,q=structuredClone(c.context().plan);
      for(const day of q.days){
        day.note='很长的每日备注'.repeat(56);
        for(const id of day.stops)day.timings[id]={note:'备注中有换行\n'+'拉长的文字'.repeat(52)};
      }
      c.update(q,'长备注');
    });
    await p.click('#wb-export');
    await p.check('#trip-export input[name=notes]');
    const pageCount=await p.locator('.tx-preview svg').count();
    assert.ok(pageCount>3);
    assert.ok(await p.evaluate(()=>[...document.querySelectorAll('.tx-preview svg')].every(svg=>{
      const h=svg.viewBox.baseVal.height;
      return h<=1090&&[...svg.querySelectorAll('text')].every(t=>{
        const b=t.getBBox();return b.x>=0&&b.x+b.width<760&&b.y+b.height<h;
      });
    })));
    await p.keyboard.press('Escape');
    await p.route('**/erhai-background.webp',r=>r.abort());
    await p.reload();await p.click('#wb-export');
    await p.waitForSelector('.tx-save:enabled');
    assert.match(await p.innerText('.tx-status'),/山水插画/);
    assert.ok(await p.locator('.tx-preview path').count()>10);
    assert.doesNotMatch(await preview(),hidden);
    assert.deepEqual(errors,[]);
    console.log('PASS: itinerary privacy, traffic expiry, PNG, clipboard fallback, A4 pagination, themes, one-day scope, JSON, library, long notes, photo fallback');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
