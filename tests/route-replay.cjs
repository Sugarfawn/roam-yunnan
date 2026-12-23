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
    await p.click('.rp-open');
    assert.equal(await p.locator('.rp-dialog').count(),0);
    await p.emulateMedia({reducedMotion:'reduce'});
    await p.evaluate(()=>{
      const c=RoamJourneyController,q=structuredClone(c.context().plan);
      const ids=[['dali-old-city','dali-wuhua','dali-xizhou'],[],['dali-panxi'],['dali-longkan']];
      q.days.forEach((d,i)=>{d.stops=ids[i];d.userEdited=true;});
      q.days[0].timings={'dali-old-city':{start:'09:00',end:'10:45',note:'城门见面'}};
      q.settings.selected=ids.flat();q.settings.transport='drive';q.userEdited=true;c.update(q,'预演测试');
    });
    const signature=()=>p.evaluate(()=>RoamJourneyEdit.signature(RoamJourneyController.context().plan));
    const initial=await signature();
    const name=()=>p.innerText('.rp-details h3');
    const seek=n=>p.locator('.rp-progress').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input'));},n);
    const close=async()=>{await p.keyboard.press('Escape');await p.waitForSelector('.rp-dialog',{state:'detached'});};
    await p.setViewportSize({width:951,height:650});
    await p.click('.rp-open');
    await p.waitForSelector('.rp-fallback:visible');
    assert.equal(await p.innerText('.rp-play'),'播放');
    assert.equal(await p.locator('.rp-row').count(),3);
    assert.match(await p.innerText('.rp-row[aria-current=true]'),/大理古城.*09:00.*10:45/s);
    assert.deepEqual(await p.locator('.rp-link').allTextContents(),['交通待核验','交通待核验']);
    await p.locator('.rp-row').nth(1).click();
    assert.equal(await name(),'五华楼');
    await p.keyboard.press('ArrowLeft');
    assert.equal(await name(),'大理古城');
    assert.equal(await name(),'大理古城');
    assert.match(await p.innerText('.rp-stay'),/09:00.*10:45/);
    assert.equal(await p.innerText('.rp-details p'),'城门见面');
    assert.ok(await p.locator('.rp-photo img').evaluate(img=>img.complete&&img.naturalWidth>0));
    assert.ok(await p.locator('.rp-dialog').evaluate(d=>d.scrollWidth<=d.clientWidth&&d.scrollHeight<=d.clientHeight));
    assert.ok(await p.locator('.rp-day').nth(1).isDisabled());
    await p.click('.rp-next');assert.equal(await name(),'五华楼');
    assert.match(await p.innerText('.rp-travel'),/交通待核验/);
    await p.locator('.rp-day').nth(2).click();assert.equal(await name(),'磻溪村S湾');
    await p.click('.rp-prev');assert.equal(await name(),'喜洲古镇');
    await seek(4300);assert.equal(await name(),'龙龛码头与湖岸');
    await seek(5000);assert.equal(await p.innerText('.rp-play'),'重播');
    await p.click('.rp-play');await p.click('.rp-play');
    assert.equal(await name(),'大理古城');
    await close();assert.equal(await signature(),initial);
    await p.emulateMedia({reducedMotion:'no-preference'});
    await p.evaluate(()=>{
      window.demo={maps:0,clears:0,destroyed:0,paths:[],positions:[],checks:0};
      const sdk={
        Map:class{
          constructor(host){this.host=host;demo.maps++;}
          add(nodes){for(const n of [nodes].flat())if(n.content)this.host.append(n.content);}
          remove(n){n.content.remove();}
          clearMap(){demo.clears++;this.host.replaceChildren();}
          setFitView(nodes){demo.fit=nodes.length;}
          destroy(){demo.destroyed++;}
        },
        Marker:class{
          constructor(opts){Object.assign(this,opts);}
          setPosition(pos){demo.positions.push(pos);}
        },
        Polyline:class{
          constructor(opts){demo.paths.push(opts.path);}
          setOptions(){}
        }
      };
      window.RoamAMap={load:async()=>sdk};
      window.RoamTrafficService={checkDay:async(plan,day,{signal})=>{
        demo.checks++;
        if(day.dayNumber===3){
          await new Promise(resolve=>{window.release=resolve;});
          demo.aborted=signal.aborted;
        }
        const F=RoamTraffic,list=F.entries(day,plan.settings);
        const points=list.map((e,i)=>({key:e.key,poi:{coordinates:[100+i,25]}}));
        const legs=list.slice(1).map((to,i)=>({from:list[i],to,result:{
          status:'ok',mode:'drive',source:i?'untrusted':'AMap.Driving',durationSeconds:600,distanceMeters:1200,queriedAt:new Date().toISOString(),
          paths:i?[[[101,25],[102,25]]]:[[[100,25],[100.1,25]],[[100.9,25],[101,25]]]
        }}));
        return {points,legs,traffic:F.evidence(day,plan.settings,legs)};
      }};
    });
    await p.click('.rp-open');await p.waitForSelector('.rp-pin');
    await p.click('.rp-play');
    assert.equal(await p.locator('.rp-pin').count(),3);
    assert.match(await p.innerText('.rp-travel'),/驾车.*1.2 公里.*10分钟/);
    await p.click('.rp-switch');
    assert.equal(await p.innerText('.rp-switch'),'查看地图');
    assert.match(await p.locator('.rp-link').first().innerText(),/驾车.*1.2 公里.*10分钟/);
    assert.equal(await p.locator('.rp-link').last().innerText(),'交通待核验');
    await seek(700);
    assert.equal(await p.locator('.rp-link.is-moving').count(),1);
    await p.click('.rp-switch');
    assert.equal(await p.inputValue('.rp-progress'),'700');
    assert.equal(await p.evaluate(()=>demo.checks),1);
    await seek(655);await seek(885);
    const points=await p.evaluate(()=>demo.positions);
    assert.ok(Math.abs(points.at(-2)[0]-100.05)<1e-6);
    assert.ok(Math.abs(points.at(-1)[0]-100.95)<1e-6);
    assert.equal(await p.evaluate(()=>demo.paths.length),2);
    assert.equal(await p.evaluate(()=>demo.fit),4);
    await p.selectOption('.rp-speed','3');await p.click('.rp-play');
    await p.waitForFunction(()=>document.querySelector('.rp-details h3').textContent==='五华楼');
    await p.click('.rp-play');await seek(1700);
    assert.match(await p.innerText('.rp-travel'),/待核验/);
    assert.equal(await p.locator('.rp-cursor').count(),0);
    await p.locator('.rp-pin').nth(2).click();assert.equal(await name(),'喜洲古镇');
    assert.match(await p.innerText('.rp-travel'),/跨天/);
    await p.click('.rp-next');
    await p.waitForFunction(()=>!!window.release);
    await p.click('.rp-next');await p.waitForSelector('.rp-pin');
    assert.equal(await name(),'龙龛码头与湖岸');
    await close();
    await p.evaluate(()=>window.release());await p.waitForFunction(()=>demo.aborted);
    assert.equal(await p.evaluate(()=>demo.destroyed),1);
    assert.equal(await p.evaluate(()=>demo.maps),1);
    await p.emulateMedia({reducedMotion:'reduce'});
    await p.evaluate(()=>{
      const load=RoamAMap.load;
      let attempt=0;
      window.originalMap=RoamAMap;
      window.RoamAMap={load:async()=>{
        if(++attempt===1)throw Error('offline');
        await new Promise(resolve=>{window.reconnect=resolve;});
        return load();
      }};
    });
    await p.click('.rp-open');
    await p.waitForSelector('.rp-switch');
    assert.equal(await p.innerText('.rp-switch'),'重试地图');
    await p.click('.rp-switch');
    await p.waitForFunction(()=>!!window.reconnect);
    assert.ok(await p.isHidden('.rp-switch'));
    await p.locator('.rp-row').nth(1).click();
    assert.equal(await name(),'五华楼');
    await p.evaluate(()=>window.reconnect());
    await p.waitForSelector('.rp-switch');
    assert.equal(await p.innerText('.rp-switch'),'查看地图');
    assert.ok(await p.isVisible('.rp-fallback'));
    await p.click('.rp-switch');
    assert.ok(await p.isHidden('.rp-fallback'));
    assert.equal(await name(),'五华楼');
    assert.equal(await p.locator('.rp-pin.is-here').innerText(),'2');
    await close();
    await p.evaluate(()=>{window.RoamAMap=window.originalMap;});
    assert.equal(await signature(),initial);
    // One confirmed hotel can be both the first and the last stop on every day.
    await p.evaluate(()=>{
      const c=RoamJourneyController,q=structuredClone(c.context().plan);
      q.settings.personalPlaces=[{name:'湖畔酒店',provider:'amap',poiId:'hotel1',adcode:'532901',
        coordinates:[100.16,25.68],city:'大理市',coordinateSystem:'GCJ-02',kind:'hotel',fromDay:1,toDay:4}];
      window.RoamTrafficService={checkPlan:async()=>{},checkDay:async(plan,day)=>{
        const points=RoamTraffic.entries(day,plan.settings).map((entry,i)=>({
          key:entry.key,poi:entry.place||{coordinates:[100.2+i/100,25.7]}
        }));
        return {points,legs:[]};
      }};
      c.update(q,'酒店往返');
    });
    const hotelSignature=await signature();
    await p.click('.rp-open');await p.waitForSelector('.rp-pin');
    assert.equal(await p.locator('.rp-stop').count(),13);
    assert.equal(await p.locator('.rp-pin').count(),4);
    assert.equal(await p.innerText('.rp-stay'),'从住宿出发');
    assert.equal(await p.locator('.rp-photo img').count(),0);
    await p.locator('.rp-pin').first().click();
    assert.equal(await p.innerText('.rp-stay'),'返回住宿');
    await seek(12500);
    assert.equal(await p.innerText('.rp-stay'),'返回住宿');
    assert.equal(await p.innerText('.rp-counter'),'13 / 13 站');
    await p.click('.rp-switch');
    assert.match(await p.innerText('.rp-row[aria-current=true]'),/返回住宿/);
    assert.ok(await p.locator('.rp-row[aria-current=true]').evaluate(row=>{
      const box=row.getBoundingClientRect(),area=row.closest('.rp-fallback').getBoundingClientRect();
      return box.top>=area.top&&box.bottom<=area.bottom;
    }));
    assert.ok(await p.locator('.rp-stop[aria-current=true]').evaluate(n=>{
      const box=n.getBoundingClientRect(),strip=n.parentElement.getBoundingClientRect();
      return box.left>=strip.left-1&&box.right<=strip.right+1;
    }));
    await close();
    assert.equal(await signature(),hotelSignature);
    assert.deepEqual(errors,[]);
    console.log('PASS: timeline, map retry, delayed responses, reduced motion, photos, seeking, road evidence, auto-advance, cleanup and unchanged plan.');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
