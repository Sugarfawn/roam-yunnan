/* Replan the rest of one day from an explicitly confirmed stop and time. */
(function(root){
  'use strict';
  const F=root.RoamTraffic,M=root.RoamTripModel,R=root.RoamRules;
  const current=()=>root.RoamJourneyController.context().plan;
  const clone=x=>JSON.parse(JSON.stringify(x));
  const mins=t=>Number(t.slice(0,2))*60+Number(t.slice(3));
  const clock=m=>(m>=1440?'次日 ':'')+String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
  const duration=m=>(m>=60?Math.floor(m/60)+' 小时 ':'')+(m%60||!m?m%60+' 分':'');
  const reasons={delay:'出发延迟',rain:'遇到下雨',skip:'临时取消'};
  const locked=(p,n)=>p.lockedDays?.includes(n);
  function fixed(p,d,e,i,count){
    if(i<count)return '已完成';
    if(e.type!=='attraction')return e.role?'住宿':'自选地点';
    if(p.settings.mustVisit.includes(e.id))return '必去';
    if(d.timings?.[e.key])return '已指定时间或备注';
    return '';
  }
  function validPrefix(d,list){
    const done=d.outing?.completed;
    return Array.isArray(done)&&done.every((key,i)=>list[i]?.key===key);
  }
  function permits(before,after){
    return !before||before.days.every((day,i)=>{
      if(!day.outing?.completed?.length||!validPrefix(day,F.entries(day,before.settings)))return true;
      const target=after.days[i];
      // The legacy editor orders stops directly even when the board has a separate entryOrder.
      return target&&validPrefix(day,F.entries(target,after.settings))&&
        day.outing.completed.every(key=>day.stops.indexOf(key)===target.stops.indexOf(key));
    });
  }
  // Only include the leg from the last completed stop and subsequent legs.
  function forecast(p,d,count,time){
    const all=F.entries(d,p.settings),left=all.slice(count);
    const start=mins(time),end=R.assess(d,p.settings).windowEnd;
    const verified=F.verifiedLegs(d,p.settings,all);
    let low=start,high=start,missing=0,unknown=0,road=0;
    const warnings=[];
    const rows=left.map((e,j)=>{
      const prev=all[count+j-1];
      let leg='';
      if(prev){
        const record=verified.find(r=>r.key===F.legKey(d,prev,e));
        if(record){
          const minutes=Math.ceil(record.durationSeconds/60);
          low+=minutes;high+=minutes;road+=minutes;leg='路上 '+duration(minutes);
        }else{missing++;leg='路段待核实';}
      }
      const t=d.timings?.[e.key],est=e.spot?.estimate;
      let stay='';
      if(M.clock(t?.start)&&M.clock(t?.end)&&t.end>t.start){
        if(low>mins(t.start))warnings.push(e.name+' 的固定时段可能赶不上，请先核对。');
        else if(high>mins(t.start))warnings.push('按较长停留估算，可能错过'+e.name+'的开始时间。');
        low=Math.max(low,mins(t.start))+mins(t.end)-mins(t.start);
        high=Math.max(high,mins(t.start))+mins(t.end)-mins(t.start);
        stay=t.start+'–'+t.end+' 固定';
      }else if(est){low+=est.min;high+=est.max;stay=est.min+'–'+est.max+' 分钟';}
      else if(e.place?.kind==='restaurant'){low+=60;high+=60;stay='用餐预留 60 分钟';}
      else if(e.role)stay=e.role==='end'?'返回住宿':'住宿出发';
      else{unknown++;stay='停留待确认';}
      return {name:e.name,detail:[leg,stay].filter(Boolean).join(' · ')};
    });
    if(left.length){low+=30;high+=30;}
    if(missing||unknown)warnings.push([missing?missing+' 段交通':'',unknown?unknown+' 处停留':''].filter(Boolean).join('、')+'待核实，未计入估算。');
    if(left.length&&low>end)warnings.push('按已知安排，至少超过计划结束时间 '+duration(low-end)+'。');
    else if(left.length&&high>end)warnings.push('按较长停留估算，可能超过计划结束时间 '+duration(high-end)+'。');
    return {low,high,end,road,missing,unknown,rows,warnings,
      label:!left.length?'无剩余站点':(missing||unknown?'已知部分至 ':'预计至 ')+clock(low)+(low===high?'':' – '+clock(high))};
  }
  function summary(p,d){
    const items=F.entries(d,p.settings);
    if(!validPrefix(d,items)||!M.clock(d.outing.time))return '路线已变化 · 重新确认进度';
    const done=d.outing.completed.length;
    if(done===items.length)return items.length?'已完成全部 '+done+' 站 · 查看进度':'已移回待安排';
    return '已完成 '+done+'/'+items.length+' · '+d.outing.time+' 出发 · '+forecast(p,d,done,d.outing.time).label;
  }
  function candidate(p,n,count,time,reason,omit){
    const next=clone(p),d=next.days[n-1],list=F.entries(d,next.settings);
    if(locked(p,n)||d.type==='transfer'||!M.clock(time)||count<0||count>list.length)throw Error('请确认日期、时间和已完成的地点。');
    const allowed=list.filter((e,i)=>!fixed(p,d,e,i,count));
    if([...omit].some(id=>!allowed.some(e=>e.id===id)))throw Error('包含已完成或固定地点，请重新选择。');
    d.outing={reason,time,completed:list.slice(0,count).map(e=>e.key)};
    if(omit.size){
      d.stops=d.stops.filter(id=>!omit.has(id));
      d.entryOrder=list.filter(e=>!e.role&&!omit.has(e.key)).map(e=>e.key);
      next.unassigned=[...new Set([...(next.unassigned||[]),...omit])];
      d.userEdited=next.userEdited=true;delete d.traffic;
      if(next.ai){
        next.ai.edited=true;
        next.ai.dayNotes=next.ai.dayNotes?.filter(note=>note.dayNumber!==n);
        d.theme=d.stops.map(id=>root.RoamAttractions.get(id).name).slice(0,2).join(' · ')||'自由安排';
        d.why='已按途中变化调整，未完成的地点可在待安排中查看。';
      }
    }
    const updated=F.entries(d,next.settings);
    if(!validPrefix(d,updated)||JSON.stringify(updated.map(e=>e.key))!==JSON.stringify(list.filter(e=>!omit.has(e.key)).map(e=>e.key)))throw Error('原有顺序发生变化，请先核对当天路线。');
    next.activeDay=n-1;
    if(!permits(p,next))throw Error('请先单独更正已完成进度，再调整这些地点。');
    return next;
  }
  const el=(tag,cls,text)=>{
    const n=document.createElement(tag);n.className=cls||'';
    if(text!==undefined)n.textContent=text;return n;
  };
  function button(label,cls,fn){
    const b=el('button',cls,label);b.type='button';b.onclick=fn;return b;
  }
  function field(name,input){
    const label=el('label','out-field',name);label.append(input);return label;
  }
  const dialog=el('dialog','out-dialog');
  dialog.setAttribute('aria-labelledby','out-title');document.body.append(dialog);
  let job=null;
  function stop(){job?.abort();job=null;}
  dialog.addEventListener('close',stop);
  dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
  function open(index,active,apply){
    stop();
    const p=current(),base=root.RoamJourneyEdit.signature(p);
    const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
    const match=p.days.findIndex((d,i)=>M.dayDate(p.settings.startDate,i)===today);
    const day=el('select','out-day'),done=el('select','out-done'),time=el('input','out-time');
    time.type='time';
    p.days.forEach((d,i)=>{
      const date=M.dayDate(p.settings.startDate,i);
      day.append(new Option('第 '+(i+1)+' 天'+(date?' · '+date.slice(5):''),String(i+1)));
    });
    day.selectedIndex=index??(match>=0?match:active);
    const box=el('section','out-body'),head=el('header'),title=el('h2','','途中调整');
    title.id='out-title';const close=button('×','out-close',()=>dialog.close());close.setAttribute('aria-label','关闭途中调整');
    head.append(title,day,close);
    const modes=el('div','out-modes'),fields=el('div','out-fields'),editor=el('div','out-editor');
    fields.append(field('行程进度',done),field('继续出发时间（当地）',time));
    const help=el('p','out-help'),list=el('div','out-list'),info=el('div','out-info'),footer=el('footer');
    info.setAttribute('aria-live','polite');
    const back=button('保留原行程','out-back',()=>dialog.close());
    const preview=button('预览剩余行程','out-primary',showPreview);
    const change=button('返回修改','out-change',()=>{reset();render();});
    const confirm=button('确认应用','out-primary out-confirm',accept);
    const heading=el('h3','','选择移回待安排的地点');
    editor.append(modes,fields,help,heading,list);
    footer.append(back,change,preview,confirm);box.append(head,editor,info,footer);
    dialog.replaceChildren(box);
    let reason='delay',omit=new Set(),entries=[],n,d,result;
    for(const [key,name] of Object.entries(reasons)){
      const b=button(name,'',()=>{reason=key;recommend();});
      b.dataset.reason=key;modes.append(b);
    }
    function reset(){
      stop();result=null;editor.hidden=false;info.replaceChildren();
      preview.hidden=false;preview.disabled=false;change.hidden=confirm.hidden=true;
    }
    function selectDay(){
      reset();n=Number(day.value);d=p.days[n-1];entries=F.entries(d,p.settings);
      const previous=validPrefix(d,entries)?d.outing:null;
      done.replaceChildren(new Option('还未出发','0'));
      entries.forEach((e,i)=>done.append(new Option('已完成至 '+(i+1)+'. '+e.name,String(i+1))));
      done.value=String(previous?.completed.length||0);
      const budget=R.assess(d,p.settings);
      time.value=M.clock(previous?.time)||clock(Math.max(660,budget.windowStart||0));
      reason=previous?.reason==='rain'?'rain':'delay';
      if(previous){omit=new Set();render();}else recommend();
    }
    function recommend(){
      omit=new Set();
      const count=Number(done.value);
      if(d.type!=='transfer'&&!locked(p,n)){
        const free=entries.filter((e,i)=>!fixed(p,d,e,i,count));
        if(reason==='rain'){
          for(const e of free)if(e.spot.kind.some(k=>['nature','hike','highland'].includes(k)))omit.add(e.id);
        }else if(reason==='delay'&&M.clock(time.value)){
          const a=forecast(p,d,count,time.value);
          let excess=a.low-a.end;
          for(const e of free.reverse()){
            if(excess<=0)break;
            if(e.spot.estimate){omit.add(e.id);excess-=e.spot.estimate.min;}
          }
        }
      }
      render();
    }
    function render(){
      const count=Number(done.value);
      const disabled=locked(p,n)?'这一天已锁定，请先在工作台解锁。':d.type==='transfer'?'转场日请单独核实班次和接驳。':!entries.length?'当天还没有地点，请先在景点库中添加。':'';
      preview.disabled=Boolean(disabled);editor.hidden=Boolean(disabled);info.textContent=disabled;
      if(disabled)return;
      for(const b of modes.children)b.setAttribute('aria-pressed',String(reason===b.dataset.reason));
      help.textContent=reason==='rain'?'雨天优先考虑移出自然、徒步和高海拔类景点。可自行调整勾选。':reason==='skip'?'勾选今天不去的地点。它们会留在待安排清单中。':'根据新的出发时间估算，优先从末站开始精简。勾选的地点会移回待安排。';
      list.replaceChildren();
      entries.forEach((e,i)=>{
        const why=fixed(p,d,e,i,count),label=el('label','out-stop');
        const cb=el('input');cb.type='checkbox';cb.disabled=!!why;cb.checked=omit.has(e.id);
        cb.onchange=()=>{if(cb.checked)omit.add(e.id);else omit.delete(e.id);sync();};
        const timing=d.timings?.[e.key];
        label.append(cb,el('span','',e.name),el('small','',[timing?.start,why|| (e.spot?.estimate?e.spot.estimate.min+'–'+e.spot.estimate.max+' 分钟':'')].filter(Boolean).join(' · ')));
        list.append(label);
      });
      function sync(){
        heading.textContent='移回待安排 · 已选 '+omit.size+' 处';
        preview.disabled=!M.clock(time.value)||(reason==='skip'&&!omit.size);
      }
      sync();
    }
    function unchanged(){return current()&&base===root.RoamJourneyEdit.signature(current());}
    async function showPreview(){
      if(!unchanged()){info.textContent='行程有变化，请关闭后重新调整。';return;}
      const count=Number(done.value),at=time.value;
      if(!M.clock(at))return;
      if(n===1&&M.clock(p.settings.arrivalTime)&&at<p.settings.arrivalTime){
        info.textContent='出发时间早于已填写的抵达时间，请重新选择。';return;
      }
      if(entries.slice(0,count).some(e=>M.clock(d.timings?.[e.key]?.end)>at)){
        info.textContent='继续出发时间早于已完成地点的固定结束时间，请核对进度。';return;
      }
      let next;
      try{next=candidate(current(),n,count,at,reason,omit);}catch(e){info.textContent=e.message;return;}
      const target=next.days[n-1],request=job=new AbortController();
      preview.disabled=true;editor.hidden=true;change.hidden=false;preview.hidden=true;
      info.textContent='正在核对剩余路线，当前行程尚未修改…';
      info.append(button('先看估算','out-fast',()=>request.abort()));
      const timer=setTimeout(()=>request.abort(),16000);
      try{
        if(!F.fresh(target,next.settings)&&F.entries(target,next.settings).length>Math.max(1,count)){
          const check=await root.RoamTrafficService.checkDay(next,target,{signal:request.signal});
          next.settings.poiBindings=check.bindings;target.traffic=check.traffic;
        }
      }catch{ /* Leave unresolved roads marked as unknown. */ }
      finally{clearTimeout(timer);}
      if(request!==job||!dialog.open)return;
      if(!unchanged()){info.textContent='行程有变化，请关闭后重新调整。';return;}
      const a=forecast(next,target,count,at),before=forecast(current(),current().days[n-1],count,at);
      const route=el('div','out-preview');
      route.append(el('h3','',reasons[reason]+' · '+at+' 继续出发'));
      const compare=el('div','out-compare');
      for(const [title,value] of [['保留原安排',before],['调整后',a]]){
        const card=el('section');
        card.append(el('small','',title+' · 剩余 '+value.rows.length+' 站'),el('strong','',value.label));
        compare.append(card);
      }
      route.append(compare);
      if(a.rows.length&&(before.missing!==a.missing||before.unknown!==a.unknown)){
        route.append(el('p','out-warning','两版缺少的交通或停留数据不同，结束时间不能直接比较。'));
      }
      if(count)route.append(el('p','out-context','已完成至 '+entries[count-1].name+'，从此处接续路线。'));
      if(omit.size)route.append(el('p','out-context','移回待安排 · '+entries.filter(e=>omit.has(e.id)).map(e=>e.name).join('、')));
      for(const [i,row] of a.rows.entries()){
        const line=el('div','out-stop');
        line.append(el('span','',(i+1)+'　'+row.name),el('small','',row.detail));route.append(line);
      }
      for(const text of a.warnings)route.append(el('p','out-warning',text));
      if(a.rows.length)route.append(el('p','out-help','按 '+clock(a.end)+' 结束估算，含 30 分钟机动。未安排的餐饮、首站前及末站后接驳未计入。'));
      info.replaceChildren(route);confirm.hidden=false;result=next;dialog.scrollTop=0;
    }
    function accept(){
      if(!result||!unchanged()){info.textContent='行程已变化，请重新预览。';confirm.hidden=true;return;}
      const latest=clone(current());
      latest.days[n-1]=result.days[n-1];latest.activeDay=n-1;
      latest.unassigned=result.unassigned;latest.userEdited=result.userEdited;
      latest.ai=result.ai;latest.settings.poiBindings={...result.settings.poiBindings,...latest.settings.poiBindings};
      if(apply(latest,n))dialog.close();
      else{info.textContent='无法应用。请先单独更正已完成进度，再调整这些地点。';confirm.hidden=true;}
    }
    day.onchange=selectDay;done.onchange=recommend;
    time.oninput=()=>{if(reason==='delay')recommend();else render();};
    selectDay();dialog.showModal();
  }
  root.RoamOuting={open,summary,permits};
})(window);
