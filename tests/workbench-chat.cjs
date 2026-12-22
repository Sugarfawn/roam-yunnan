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
    const state=()=>p.evaluate(()=>RoamJourneyController.context().plan);
    const signature=()=>p.evaluate(()=>RoamJourneyEdit.signature(RoamJourneyController.context().plan));
    const assistant=p.getByRole('button',{name:'AI 助手',exact:true});
    const composer=p.locator('.wb2-chat-form textarea');
    const ask=async text=>{await composer.fill(text);await composer.press('Enter');};
    const preview=p.getByRole('button',{name:'预览变化',exact:true});
    const requests=[];
    let release;
    await p.route('**/api/ai/chat',async route=>{
      const payload=route.request().postDataJSON();
      requests.push(payload);
      const {message}=payload;
      if(message==='等待回复'||message==='切换前提问'||message==='旧计划'){
        await new Promise(resolve=>release=resolve);
      }
      if(message==='网络中断'&&requests.filter(r=>r.message===message).length===1){
        return route.fulfill({status:503,json:{error:'临时不可用'}});
      }
      const result={reply:'已回复 '+message,suggestions:['能否少走一点？']};
      if(message==='调整首日'||message==='旧计划'){
        result.proposal={base:await p.evaluate(plan=>RoamJourneyEdit.signature(plan),payload.plan),
          summary:'减少第一天的停留',actions:[
            {type:'move_stop',stopId:'dali-xizhou',toDay:3},
            {type:'defer_stop',stopId:'dali-panxi'},
            {type:'profile',values:{mobility:'少走路'}}
          ]};
      }
      return route.fulfill({json:result}).catch(()=>{});
    });
    await p.evaluate(()=>{
      const c=RoamJourneyController,q=structuredClone(c.context().plan);
      const ids=[['dali-old-city','dali-panxi','dali-xizhou'],[],['dali-wenbi'],[]];
      q.days.forEach((d,i)=>d.stops=ids[i]);
      q.days[2].timings={'dali-wenbi':{start:'08:00',end:'11:40'}};
      q.settings.pace='standard';
      q.settings.selected=ids.flat();c.update(q,'测试行程');
    });
    const id=(await state()).tripId;
    await assistant.click();
    const before=await signature();
    await composer.fill('和家人出游');
    await p.click('.wb2-compose-hint');
    await p.click('.cr-question [data-day="2"]');
    assert.match(await p.innerText('.cr-question section'),/暂无站点/);
    await p.click('.cr-question [data-day="1"]');
    assert.match(await p.innerText('.cr-question section'),/喜洲古镇/);
    await p.getByRole('button',{name:'减少赶路',exact:true}).click();
    assert.match(await composer.inputValue(),/^和家人出游\n.*第 1 天/);
    assert.equal(requests.length,0);
    assert.equal(await signature(),before);
    await ask('调整首日');
    await preview.click();
    const diff=await p.innerText('.wb2-diff');
    for(const text of ['第 1 天','第 3 天','当前','建议','待安排','喜洲古镇','文笔村','少走路'])assert.ok(diff.includes(text),text);
    assert.equal(await signature(),before);
    assert.match(await p.innerText('.cr-day:first-of-type .cr-old'),/移到第 3 天/);
    assert.match(await p.locator('.cr-day .cr-new').last().innerText(),/来自第 1 天/);
    assert.equal(await p.locator('.cr-day').count(),2);
    assert.match(await p.innerText('.cr-alert'),/第 3 天(安排过满|时间偏紧)/);
    assert.match(diff,/08:00–11:40/);
    assert.match(diff,/舒缓慢旅行/);
    await p.keyboard.press('Escape');
    await preview.waitFor();
    assert.equal(await p.locator('.proposal-mark').count(),0);
    await composer.fill('保留我的下一条草稿');
    await p.reload();
    await preview.waitFor();
    assert.equal(await composer.inputValue(),'保留我的下一条草稿');
    await p.setViewportSize({width:951,height:620});
    await preview.click();
    assert.ok(await p.locator('.wb2-diff').evaluate(dialog=>{
      const panel=dialog.querySelector('.cr-body');
      return panel.clientWidth>=panel.scrollWidth&&dialog.getBoundingClientRect().bottom<=innerHeight;
    }));
    await p.click('.wb2-diff .primary');
    await p.waitForSelector('.wb2-diff[open]',{state:'detached'});
    await p.setViewportSize({width:1366,height:768});
    assert.ok((await state()).days[2].stops.includes('dali-xizhou'));
    await p.click('#wb-undo');
    assert.ok((await state()).days[0].stops.includes('dali-xizhou'));
    await ask('调整首日');
    await preview.click();
    await p.evaluate(()=>{
      const c=RoamJourneyController,q=structuredClone(c.context().plan);
      q.days[1].note='手工调整';c.update(q,'新安排');
    });
    assert.equal(await p.locator('.wb2-proposal:not(.inactive)').count(),0);
    assert.equal(await p.locator('.proposal-mark').count(),0);
    assert.equal(await p.locator('.wb2-diff[open]').count(),0);
    await ask('网络中断');
    await p.waitForSelector('.wb2-chat-retry');
    await composer.fill('这条还没写完');
    await p.click('.wb2-chat-retry');
    await p.waitForSelector('.wb2-next-questions button');
    assert.equal(requests.at(-1).message,'网络中断');
    assert.ok(!requests.at(-1).history.some(m=>['网络中断','临时不可用'].includes(m.content)));
    await p.click('.wb2-next-questions button');
    await p.waitForFunction(()=>!document.querySelector('.wb2-send').disabled);
    assert.equal(await composer.inputValue(),'这条还没写完');
    const delayed=async text=>{
      release=null;
      await ask(text);
      await p.waitForSelector('.wb2-message.loading');
      for(let i=0;!release&&i<200;i++)await p.waitForTimeout(10);
      assert.ok(release,'expected a pending chat request');
    };
    await delayed('等待回复');
    await composer.fill('尚未发送');
    await p.click('.wb2-stop');release();
    await p.waitForSelector('.wb2-chat-retry');
    assert.equal(await composer.inputValue(),'尚未发送');
    await delayed('旧计划');
    await p.evaluate(()=>{
      const c=RoamJourneyController,q=structuredClone(c.context().plan);
      q.days[0].note='新的备注';c.update(q,'首日修改');
    });
    release();
    await p.getByText(/等待期间行程已变化/).waitFor();
    assert.equal(await p.locator('.wb2-proposal:not(.inactive)').count(),0);
    await delayed('切换前提问');
    await composer.fill('第一趟旅行的草稿');
    await p.evaluate(()=>RoamJourneyController.create({title:'第二趟',mode:'manual',days:4,startDate:'',fresh:true}));
    release();
    await assistant.click();
    assert.equal(await composer.inputValue(),'');
    await ask('第二趟旅行');
    await p.getByText('已回复 第二趟旅行').waitFor();
    assert.ok(!requests.at(-1).history.some(m=>m.content==='切换前提问'));
    await p.evaluate(id=>RoamJourneyController.open(id),id);
    assert.equal(await composer.inputValue(),'第一趟旅行的草稿');
    assert.equal(await p.locator('.wb2-chat-list').getByText('已回复 切换前提问').count(),0);
    // With a longer fixed stop this same move must be rejected, not offered for confirmation.
    await p.evaluate(()=>{
      const c=RoamJourneyController,q=structuredClone(c.context().plan);
      q.days[2].timings['dali-wenbi'].end='14:00';c.update(q,'延长游览');
    });
    const fixed=await signature();
    await ask('调整首日');await preview.click();
    await p.locator('.wb2-proposal-status').filter({hasText:'超过当天预算'}).waitFor();
    assert.equal(await p.locator('.wb2-diff[open],.wb2-proposal:not(.inactive)').count(),0);
    assert.equal(await signature(),fixed);
    assert.deepEqual(errors,[]);
    console.log('PASS: preview, refresh, apply, undo, stale rejection, retry, draft recovery and trip switching');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1;});
