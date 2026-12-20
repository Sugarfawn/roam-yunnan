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
    const measures=await p.evaluate(async()=>{
      const c=RoamJourneyController,library=RoamTripLibrary;
      const q=structuredClone(c.context().plan);
      const ids=[['dali-old-city','dali-wuhua'],['dali-longkan','dali-panxi','dali-xizhou'],['dali-wenbi'],['dali-caicun']];
      q.days.forEach((day,i)=>{day.stops=ids[i];day.userEdited=true;});
      q.settings.selected=ids.flat();q.userEdited=true;
      c.update(q,'预备行程');
      const dayNodes=()=>[...document.querySelectorAll('.wb2-day')];
      const cols=dayNodes(),catalogue=document.querySelector('.wb2-spot');
      cols[1].querySelector('details').open=true;
      const original=Storage.prototype.setItem,counts=[],durations=[];
      let writes=0;
      Storage.prototype.setItem=function(k,v){
        if(k==='roam.yunnan.journeys.v1')writes++;
        return original.apply(this,arguments);
      };
      try{
        for(let i=0;i<6;i++){
          const next=structuredClone(c.context().plan);
          next.days[0].stops.reverse();writes=0;
          const start=performance.now();
          if(!c.update(next,'单日排序'))throw Error('排序失败');
          durations.push(Math.round(performance.now()-start));counts.push(writes);
          await new Promise(r=>requestAnimationFrame(r));
        }
      }finally{Storage.prototype.setItem=original;}
      const kept=cols.map(n=>n.isConnected);
      const expanded=dayNodes()[1].querySelector('details').open;
      const catalogueKept=catalogue.isConnected;
      const first=c.context().trip.id;
      const saved=library.get(first);
      c.create({title:'切换测试',mode:'manual',days:4,startDate:'',fresh:true});
      const empty=document.querySelectorAll('.wb2-card').length===0;
      c.open(first);
      const restored=dayNodes().map(n=>[...n.querySelectorAll('.wb2-card')].map(el=>el.dataset.key));
      return {kept,expanded,catalogueKept,counts,durations,empty,restored,ids,history:saved.history.length};
    });
    assert.deepEqual(measures.kept,[false,true,true,true]);
    assert.ok(measures.expanded&&measures.catalogueKept);
    assert.deepEqual(measures.counts,Array(6).fill(1));
    assert.ok(measures.empty&&measures.history>=6);
    assert.deepEqual(measures.restored,measures.ids);
    await p.click('#wb-undo');
    assert.deepEqual(await p.evaluate(()=>RoamJourneyController.context().plan.days[0].stops),[...measures.ids[0]].reverse());

    // A stationary drag in the centre must not start a permanent animation loop.
    const idleReads=await p.evaluate(async()=>{
      const viewport=document.querySelector('.wb2-viewport'),card=document.querySelector('.wb2-card');
      const rect=viewport.getBoundingClientRect(),transfer=new DataTransfer();
      const getRect=viewport.getBoundingClientRect.bind(viewport);
      let count=0;
      viewport.getBoundingClientRect=()=>{count++;return getRect();};
      card.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:transfer}));
      viewport.dispatchEvent(new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer:transfer,
        clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2}));
      for(let i=0;i<6;i++)await new Promise(r=>requestAnimationFrame(r));
      card.dispatchEvent(new DragEvent('dragend',{bubbles:true,dataTransfer:transfer}));
      delete viewport.getBoundingClientRect;
      return count;
    });
    assert.equal(idleReads,1);

    // Reusing the same path should only change marker emphasis, never hide new road data.
    const map=await p.evaluate(async()=>{
      let clears=0,focuses=0,received='',pick;
      class FakeMap{
        clearMap(){clears++} add(){} resize(){} setFitView(){} getZoom(){return 10}
        setZoomAndCenter(){focuses++}
      }
      class Marker{
        constructor(options){this.options=options}on(event,fn){pick=fn;}getPosition(){return this.options.position}
      }
      window.RoamAMap={load:async()=>({Map:FakeMap,Marker,Polyline:class{}})};
      const points=['a','b'].map((key,index)=>({key,index,poi:{name:key,coordinates:[100+index,25],poiId:key}}));
      const result={paths:[[[100,25],[101,25]]]};
      const days=[{dayNumber:1,color:'green',points,legs:[{from:points[0],to:points[1],result}]}];
      const el=document.createElement('div');
      const draw=key=>RoamWorkbenchMap.render(el,{days,activeKey:key,onMarker:()=>{received=key;}});
      await draw('a');await draw('b');await draw('b');
      const before=clears;pick();
      result.paths=[[[100,25],[100.2,25.1],[101,25]]];
      await draw('b');
      points[0].poi.coordinates=[100.1,25.2];
      await draw('a');
      return {before,clears,focuses,received};
    });
    assert.deepEqual(map,{before:1,clears:3,focuses:4,received:'b'});
    assert.deepEqual(errors,[]);
    console.log('PASS: single-day updates, one write, preserved UI, trip switching, undo, map reuse. Update ms',measures.durations.join(','));
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
