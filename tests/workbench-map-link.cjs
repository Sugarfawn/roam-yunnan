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
    await p.emulateMedia({reducedMotion:'reduce'});
    await p.setViewportSize({width:1024,height:650});
    await p.evaluate(()=>{
      const c=RoamJourneyController,q=structuredClone(c.context().plan);
      const ids=[['dali-old-city','dali-wuhua','dali-panxi','dali-xizhou'],['dali-longkan','dali-three-pagodas'],[],['dali-caicun']];
      q.days.forEach((day,i)=>{day.stops=ids[i];day.userEdited=true;});
      q.settings.startDate='2027-05-11';
      q.settings.selected=ids.flat();q.userEdited=true;c.update(q,'地图联动测试');
    });
    const signature=()=>p.evaluate(()=>RoamJourneyEdit.signature(RoamJourneyController.context().plan));
    const before=await signature();
    const active=()=>p.getAttribute('.wb2-card.selected','data-key');
    const visibleCard=async()=>{
      await p.waitForFunction(()=>{
        const a=document.querySelector('.wb2-viewport').getBoundingClientRect();
        const b=document.querySelector('.wb2-card.selected')?.getBoundingClientRect();
        return b&&b.top>=a.top&&b.left>=a.left&&b.bottom<=a.bottom&&b.right<=a.right;
      });
    };
    const tab=n=>p.locator('.wb2-map-tabs button').nth(n).click();
    const action=name=>p.locator('.wb2-map-panel').getByRole('button',{name,exact:true}).click();
    const query=p.locator('.wb-find input'),hits=p.locator('.wb-find [role=option]');
    await p.selectOption('.wb2-jump','find');
    await query.fill('未安排行程');
    assert.equal(await hits.count(),0);
    await query.fill('5月12日');
    assert.equal(await hits.count(),2);
    await query.press('ArrowDown');
    // A map response for a different day must not reset the active suggestion.
    const locateFourthDay=()=>p.evaluate(()=>{
      const plan=RoamJourneyController.context().plan;
      RoamWorkbench.setDayRoutes(plan,4,[{key:'dali-caicun',index:0,poi:{coordinates:[100,25]}}],[]);
    });
    await locateFourthDay();
    await query.press('Enter');
    await visibleCard();
    assert.equal(await active(),'dali-three-pagodas');
    await action('查找站点');
    await query.fill('第 1 天 古城');
    await query.press('Enter');
    await visibleCard();
    assert.equal(await active(),'dali-old-city');
    await p.locator('[data-key=dali-old-city]').press('Enter');
    await p.waitForSelector('.wb2-map[data-state=error]',{state:'attached'});
    await p.waitForSelector('.wb2-map-status button');
    assert.equal(await p.locator('.wb2-stop-list button:visible').count(),4);
    await action('查找站点');
    await p.click('.wb-find-bar button');
    await query.fill('才村');
    // Opening the map requests fresh traffic. Supply the result for that new request.
    await locateFourthDay();
    assert.equal(await hits.count(),0);
    await p.click('.wb-find-bar button');
    assert.equal(await hits.count(),1);
    await hits.first().click();
    await visibleCard();
    assert.equal(await active(),'dali-caicun');
    await tab(1);
    await p.click('[data-stop=dali-xizhou]');
    await visibleCard();
    assert.equal(await active(),'dali-xizhou');
    await action('← 上一站');
    assert.equal(await active(),'dali-panxi');
    await tab(0);
    assert.equal(await p.locator('.wb2-card.selected').count(),0);
    await p.click('[data-stop=dali-caicun]');
    await visibleCard();
    assert.equal(await active(),'dali-caicun');
    await tab(3);
    await p.getByText('还没有安排地点',{exact:true}).first().waitFor();
    await tab(1);

    // Route shapes and marker events are deterministic; there are no external map requests.
    await p.evaluate(()=>{
      class MapView{
        constructor(canvas){this.canvas=canvas;window.mapFixture=this;}
        clearMap(){this.canvas.replaceChildren();}
        add(overlays){
          this.lines=overlays.filter(o=>o instanceof Line);
          for(const o of overlays)if(o.content)this.canvas.append(o.content);
        }
        setFitView(items){this.bounds=items;}
        setZoomAndCenter(zoom,pos){this.center=pos;}
        getZoom(){return 10;}
        resize(){}
      }
      class Marker{
        constructor(options){Object.assign(this,options);}
        getPosition(){return this.position;}
        on(name,fn){this.pick=fn;}
      }
      class Line{
        constructor(options){this.options=options;}
        setOptions(opts){Object.assign(this.options,opts);}
        on(name,fn){this.pick=fn;}
      }
      window.RoamAMap={load:async()=>({Map:MapView,Marker,Polyline:Line})};
      window.RoamTrafficService={checkPlan:async plan=>{
      for(const d of plan.days){
        const points=RoamTraffic.entries(d,plan.settings).map((e,i)=>({
          key:e.key,name:e.name,index:i,poi:{name:e.name,poiId:e.key,coordinates:[100+i*.01,25+d.dayNumber*.1]}
        }));
        const legs=points.slice(1).map((to,i)=>({from:points[i],to,
          result:{status:'ok',mode:'walk',distanceMeters:520,durationSeconds:480,paths:[[points[i].poi.coordinates,to.poi.coordinates]]}
        }));
        RoamWorkbench.setDayRoutes(plan,d.dayNumber,points,legs);
      }
      }};
    });
    await action('重试地图');
    await p.waitForSelector('.wb-map-marker');
    await action('查找站点');
    await p.click('.wb-find-bar button');
    assert.equal(await hits.count(),0);
    await p.click('.wb-find-bar button');
    await query.fill('喜洲');
    await query.press('Enter');
    await visibleCard();
    await p.waitForFunction(()=>document.querySelector('.wb-map-marker.is-active')?.textContent==='4');
    await p.locator('.wb-map-marker').last().click();
    await visibleCard();
    assert.equal(await active(),'dali-xizhou');
    await p.waitForFunction(()=>document.querySelector('.wb-map-marker.is-active')?.textContent==='4');
    await action('← 上一站');
    assert.equal(await active(),'dali-panxi');
    await p.evaluate(()=>window.mapFixture.lines[0].pick());
    await p.waitForSelector('.wb2-leg.selected');
    await p.waitForFunction(()=>mapFixture.bounds?.length===1&&mapFixture.bounds[0]===mapFixture.lines[0]);
    assert.equal(await p.locator('.wb-map-marker.is-active').count(),2);
    assert.match(await p.innerText('.wb2-route-copy'),/大理古城 → 五华楼/);
    await action('下一段 →');
    await p.waitForFunction(()=>mapFixture.bounds[0]===mapFixture.lines[1]);
    assert.equal(await p.evaluate(()=>mapFixture.lines[1].options.strokeWeight),8);
    await p.locator('.wb2-day').nth(1).locator('.wb2-leg').click();
    await p.waitForFunction(()=>mapFixture.bounds[0]?._wbLeg?.day===2);
    await action('展开地图');
    await action('查找站点');await query.fill('Day 2');
    assert.equal(await hits.count(),2);
    await query.press('Escape');
    await p.waitForSelector('.map-wide');
    await p.locator('.wb-map-marker').last().click();
    await action('查看卡片');
    await visibleCard();
    assert.equal(await active(),'dali-three-pagodas');
    await action('站点列表');
    await p.click('[data-stop=dali-longkan]');
    await action('返回地图');
    await p.waitForFunction(()=>document.querySelector('.wb-map-marker.is-active')?.textContent==='1');
    await tab(0);
    await p.waitForFunction(()=>document.querySelectorAll('.wb-map-marker').length===7);
    assert.equal(await p.locator('.wb-map-marker.is-active,.wb2-card.selected,.wb2-leg.selected').count(),0);
    assert.equal(await signature(),before);
    assert.deepEqual(errors,[]);
    console.log('PASS: search across days, keyboard and date lookup, unlocated filter, card, marker, path, day, offline list, retry, expanded map and overview navigation');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
