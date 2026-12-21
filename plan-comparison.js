/* Optional desktop comparison. Candidates stay in memory until explicitly chosen. */
(function(root){
  'use strict';
  const R=root.RoamRules,F=root.RoamTraffic,A=root.RoamAttractions;
  const styles=[
    {name:'轻松游',pace:'slow',goal:'少赶路，多留白',prompt:'优先就近安排，留出休息与自由活动时间。'},
    {name:'经典游',pace:'standard',goal:'兼顾代表景点和休息',prompt:'优先安排已选的代表性景点，平衡每天的游览量。'},
    {name:'深度游',pace:'full',goal:'围绕兴趣，深入同一片区',prompt:'围绕所选兴趣在同一片区深入游览，给出每站的体验建议，不为凑数增加地点。'}
  ];
  const el=(tag,cls,text)=>{
    const n=document.createElement(tag);n.className=cls;
    if(text!==undefined)n.textContent=text;
    return n;
  };
  function button(cls,text,fn){
    const b=el('button',cls,text);b.type='button';b.onclick=fn;return b;
  }
  function minutes(n){
    return (n>=60?Math.floor(n/60)+'小时':'')+(n%60||!n?n%60+'分':'');
  }
  function describe(plan){
    const settings=plan.settings,days=plan.days.map(day=>F.entries(day,settings));
    const ids=new Set(plan.days.flatMap(d=>d.stops));
    const coverage=settings.selected.filter(id=>ids.has(id)).length;
    const visits=[...ids].map(id=>A.get(id).estimate).filter(Boolean);
    const total=field=>visits.reduce((n,v)=>n+v[field],0);
    const min=total('min'),max=total('max');
    const missing=settings.selected.filter(id=>!ids.has(id));
    const must=missing.filter(id=>settings.mustVisit.includes(id));
    const extra=[...ids].filter(id=>!settings.selected.includes(id));
    return {
      coverage:settings.selected.length?coverage+' / '+settings.selected.length+' 处':'未选目录景点',
      duration:visits.length?(visits.length<ids.size?'已知 ':'')+minutes(min)+(max===min?'':' – '+minutes(max)):'暂无估算',
      days,missing,must,extra,
      order:JSON.stringify(days.map(list=>list.map(e=>e.key)))
    };
  }
  function roadText(plan,pending){
    const s=plan.settings;
    let legs=0,known=0,seconds=0,access=false;
    for(const d of plan.days){
      if(d.type==='transfer')continue;
      const list=F.entries(d,s),verified=F.verifiedLegs(d,s,list);
      legs+=Math.max(0,list.length-1);
      for(const l of verified){known++;seconds+=l.durationSeconds;access||=l.needsAccess;}
    }
    if(!legs)return '无站间路段';
    if(!known&&!pending)return legs+' 段待核验';
    if(known<legs)return (pending?'核验中 ':'已核验 ')+known+' / '+legs+' 段';
    return minutes(Math.ceil(seconds/60))+(access?' + 接驳待查':'');
  }
  const paceName={slow:'舒缓',standard:'标准',full:'充实'};
  function requestFor(input,style){
    // Keep explicit mobility restrictions and the complete original user request.
    const pace=input.aiProfile.mobility==='easy'?'slow':style.pace;
    const note='【'+style.name+'】'+style.prompt;
    const text=[input.aiRequest,note].filter(Boolean).join('\n');
    const compact=input.aiRequest+'\n【'+style.name+'】';
    const settings=R.normalize({...input,pace,planningMode:'ai',aiRequest:text.length<=400?text:compact.length<=400?compact:input.aiRequest});
    // The server rejects invalid templates before calling the model. Try only
    // gentler paces without dropping any selected place or changing dates.
    const paces=['slow','standard','full'];
    for(let i=paces.indexOf(pace);i>=0;i--){
      const candidate={...settings,pace:paces[i]};
      if(R.generate(candidate).validation.valid)return candidate;
    }
    return settings;
  }
  function open(input,copy){
    return new Promise(resolve=>{
      const dialog=el('dialog','pc-dialog'),wrap=el('div','pc-wrap'),head=el('header','pc-head');
      const intro=el('div',''),title=el('h2','','同一趟旅行，三种玩法');
      title.id='pc-title';dialog.setAttribute('aria-labelledby',title.id);
      const regions=input.areas.map(id=>root.RoamDestinations.get(id)?.city).filter(Boolean);
      intro.append(title,el('p','',regions.join(' · ')+' · '+input.days+' 天 · 已选 '+input.selected.length+' 个景点 · '+input.mustVisit.length+' 个必去'));
      const close=button('pc-close','×',()=>dialog.close());
      close.setAttribute('aria-label','关闭方案对比');head.append(intro,close);
      const grid=el('div','pc-grid'),status=el('div','pc-status'),foot=el('footer','pc-foot');
      const note=el('p','pc-note'),back=button('pc-back','返回调整',()=>dialog.close());
      const start=button('pc-primary pc-start','生成三份方案',begin);
      status.setAttribute('role','status');
      const easy=input.aiProfile.mobility==='easy';
      status.textContent=easy?'三份方案都按少走路、多休息安排，分别侧重留白、代表景点和兴趣体验。':
        '沿用已选地点、抵离时间和交通偏好，比较三种安排。';
      note.textContent='将向 DeepSeek 发送最多三次规划请求，包含本次偏好和所选地点。'+(copy?'选中后另存为新旅行，原行程保留。':'选中后才保存行程。');
      foot.append(note,back,start);wrap.append(head,status,grid,foot);dialog.append(wrap);
      document.body.append(dialog);
      let active=0,closed=false,started=false,selection=null,roadQueue=Promise.resolve();
      const jobs=new Set();
      dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
      dialog.onclose=()=>{
        closed=true;
        for(const job of jobs)job.abort();
        dialog.remove();resolve(selection);
      };
      const cards=styles.map((style,i)=>{
        const box=el('section','pc-card'),header=el('header','pc-label'),body=el('div','pc-body');
        box.dataset.pace=style.pace;
        header.append(el('span','pc-index','0'+(i+1)),el('h3','',style.name));
        const settings=requestFor(input,style);
        header.append(el('small','',paceName[settings.pace]+'节奏'));
        const hint=el('div','pc-intro');
        hint.append(el('strong','',style.goal),el('p','',style.prompt));
        body.append(hint);box.append(header,body);grid.append(box);
        return {style,settings,box,body,state:'idle'};
      });
      if(!easy&&cards.some(c=>c.settings.pace!==c.style.pace))
        status.textContent='部分节奏与片区或时间安排冲突，已改用通过检查的较慢节奏。地点清单和日期不变。';
      // A full-length request may leave no room for style text. Never send the
      // same settings twice when the pace is also constrained.
      const unique=new Set();
      for(const c of cards){
        const key=JSON.stringify(c.settings);
        c.duplicate=unique.has(key);unique.add(key);
      }
      if(unique.size<cards.length){
        status.textContent='旅行期待已接近字数上限，无法区分部分玩法。缩短文字后可再试，本次会跳过重复请求。';
        start.textContent='生成 '+unique.size+' 份方案';
      }
      function begin(){
        if(started)return;
        started=true;start.remove();back.textContent='关闭对比';
        note.textContent='覆盖按已选景点统计。游览为景点停留估算，交通仅含高德核验的日内路段，城际另计。'+(copy?'选中后另存新旅行。':'');
        for(const card of cards){
          const base=R.generate(card.settings);
          if(card.duplicate)fail(card,'当前偏好与另一方案完全相同，已跳过重复请求。',false);
          else if(!base.validation.valid)fail(card,base.validation.violations[0]||'当前条件有冲突，请返回调整。',false);
          else pending(card,'queued','等待生成');
        }
        pump();
      }
      function pending(card,state,msg){
        card.box.dataset.state=card.state=state;
        card.body.replaceChildren(el('p','pc-pending',msg));
      }
      function fail(card,msg,retry){
        card.box.dataset.state=card.state='error';
        const info=el('div','pc-error');
        info.append(el('strong','','这份方案暂未完成'),el('p','',msg));
        if(retry)info.append(button('pc-retry','单独重试',()=>{
          pending(card,'queued','等待生成');pump();
        }));
        card.body.replaceChildren(info);
      }
      function refresh(){
        const ready=cards.filter(c=>c.state==='ready');
        status.textContent='已生成 '+ready.length+' / 3 份'+(active?' · 选用任一方案会停止其余请求。':
          ready.length?' · 可展开每日说明，选择适合你的安排。':' · 请检查偏好或服务后重试。');
        for(const c of ready){
          const same=ready.find(other=>other!==c&&other.info.order===c.info.order);
          c.same.textContent=same?'与'+same.style.name+'的每日顺序相同':'';
          c.same.hidden=!same;
        }
      }
      function pump(){
        if(closed||!dialog.open)return;
        // The bundled server accepts at most two simultaneous planning requests.
        while(active<2){
          const c=cards.find(c=>c.state==='queued'&&c.style.pace===input.pace)||cards.find(c=>c.state==='queued');
          if(!c)break;
          active++;generate(c);
        }
        refresh();
      }
      async function generate(card){
        const job=new AbortController();jobs.add(job);
        const timer=setTimeout(()=>job.abort('timeout'),105000);
        pending(card,'loading','DeepSeek 正在编排行程…');
        try{
          const plan=await root.RoamAIService.generate(card.settings,job.signal,()=>{
            if(dialog.open&&!job.signal.aborted)pending(card,'loading','正在核对地点和时间…');
          });
          if(!dialog.open)return;
          job.signal.throwIfAborted();
          plan.settings.aiRequest=input.aiRequest;
          plan.planningMode=plan.settings.planningMode='ai';
          card.plan=plan;card.info=describe(plan);
          show(card);
          roadQueue=roadQueue.then(()=>verify(card));
        }catch(err){
          if(dialog.open)fail(card,job.signal.aborted?'生成超时，其他方案仍可查看。':err.message,
            !['INPUT_INVALID','KEY_NOT_CONFIGURED'].includes(err.code));
        }finally{
          clearTimeout(timer);jobs.delete(job);active--;pump();
        }
      }
      async function verify(card){
        if(!dialog.open)return;
        const {plan,road}=card,job=new AbortController();jobs.add(job);
        const timer=setTimeout(()=>job.abort(),45000);
        try{
          const days=plan.days.filter((d,i)=>d.type!=='transfer'&&card.info.days[i].length>1);
          if(!days.length)return;
          await root.RoamAMap.load();
          for(const day of days){
            job.signal.throwIfAborted();
            const data=await root.RoamTrafficService.checkDay(plan,day,{signal:job.signal});
            if(!dialog.open||job.signal.aborted)return;
            plan.settings.poiBindings=data.bindings;day.traffic=data.traffic;
            road.textContent=roadText(plan,true);
            const assessment=F.assess(plan,day);
            if(['tight','over'].includes(assessment.status)){
              const row=card.body.querySelectorAll('.pc-route:not(.pc-reason)')[day.dayNumber-1];
              row.querySelector('summary span').append(el('small','pc-risk',' · '+assessment.label));
            }
          }
        }catch{
          // Incomplete evidence stays visibly partial. The workbench will retry after selection.
        }finally{
          clearTimeout(timer);jobs.delete(job);
          if(dialog.open)road.textContent=roadText(plan,false);
        }
      }
      function show(card){
        const {plan,info,body,box,style}=card;
        const metrics=el('dl','pc-metrics');
        function metric(label,value){
          const dd=el('dd','',value);
          metrics.append(el('dt','',label),dd);return dd;
        }
        metric('已选覆盖',info.coverage);
        metric('游览合计',info.duration);
        card.road=metric('站间交通',roadText(plan,true));
        card.same=el('p','pc-same');
        const detail=el('div','pc-detail');
        const reason=el('details','pc-route pc-reason'),label=el('summary','');
        label.append(el('b','','方案思路'),el('span','',plan.ai.title));
        reason.append(label,el('p','',plan.ai.summary));
        detail.append(card.same,reason);
        const names=ids=>ids.map(id=>A.get(id).name).join('、');
        if(info.must.length)detail.append(el('p','pc-warn','必去未排入 · '+names(info.must)));
        const rest=info.missing.filter(id=>!info.must.includes(id));
        if(rest.length)detail.append(el('p','pc-warn','待安排 · '+names(rest)));
        if(info.extra.length)detail.append(el('p','pc-extra','另外推荐 · '+names(info.extra)));
        plan.days.forEach((day,i)=>{
          const row=el('details','pc-route'),summary=el('summary','');
          const stops=info.days[i].map(e=>e.name);
          if(day.type==='transfer')stops.unshift('城际转场');
          summary.append(el('b','','第 '+(i+1)+' 天'),el('span','',stops.join(' → ')||'自由安排'));
          row.append(summary,el('p','',plan.ai.dayNotes?.[i]?.reason||day.theme));detail.append(row);
        });
        const pick=button('pc-primary pc-pick',(copy?'另存':'选用')+style.name,()=>{
          if(!dialog.open||selection)return;
          const chosen=structuredClone(plan);
          for(const day of chosen.days){
            if(day.traffic&&F.verifiedLegs(day,chosen.settings).length!==F.entries(day,chosen.settings).length-1)delete day.traffic;
          }
          selection={plan:chosen,name:style.name};dialog.close();
        });
        box.dataset.state=card.state='ready';
        body.replaceChildren(el('p','pc-goal',style.goal),metrics,detail,pick);
      }
      dialog.showModal();
    });
  }
  root.RoamPlanComparison=Object.freeze({open});
})(window);
