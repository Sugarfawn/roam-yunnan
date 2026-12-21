/* Forecasts stay in this tab. Only a district code is passed to AMap Weather. */
(function(root){
  'use strict';
  const F=root.RoamTraffic,M=root.RoamTripModel,E=root.RoamJourneyEdit,A=root.RoamAttractions;
  const C=()=>root.RoamJourneyController;
  const localDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'});
  const today=()=>localDate.format(new Date());
  const dateOf=(p,i)=>M.dayDate(p.settings.startDate,i);
  const inRange=date=>date>=today()&&date<=M.dayDate(today(),3);
  const districts={erhai:'532901',yulong:'530702',meili:'533422',shangri:'533401',banna:'532801'};
  const ttl=30*60*1000,cache=new Map();
  function district(entry,s){
    if(entry.type==='personal')return entry.place.adcode;
    return s.poiBindings?.[entry.id]?.adcode||root.RoamJourneyRouting.district(entry.spot);
  }
  function codes(p,i){
    const d=p.days[i];
    if(d.type==='transfer')return [];
    const result=F.entries(d,p.settings).map(e=>district(e,p.settings)).filter(v=>/^53\d{4}$/.test(v));
    return [...new Set(result.length?result:[districts[d.area]].filter(Boolean))];
  }
  function clean(data,code){
    const published=Date.parse(String(data?.reportTime).replace(' ','T')+'+08:00');
    const age=Date.now()-published;
    if(String(data?.adcode)!==code||!data.city||!Array.isArray(data.forecasts)||
       !Number.isFinite(age)||age< -300000||age>86400000)return null;
    const byDate=new Map();
    const temp=n=>n!==null&&n!==undefined&&String(n).trim()!==''&&Number.isFinite(Number(n))&&Number(n)>=-90&&Number(n)<=65;
    for(const f of data.forecasts){
      if(!f||!M.date(f.date)||!inRange(f.date)||!temp(f.dayTemp)||!temp(f.nightTemp)||
         ![f.dayWeather,f.nightWeather].every(v=>typeof v==='string'&&v.trim()&&v.length<=20))continue;
      const day=f.dayWeather.trim(),night=f.nightWeather.trim();
      byDate.set(f.date,{day,night,dayTemp:Number(f.dayTemp),nightTemp:Number(f.nightTemp),
        wet:/雨|雪|冰雹|雷暴/.test(day),fog:/雾|霾|沙尘/.test(day),
        clear:['晴','多云','阴'].includes(day),
        wind:f.dayWindDir&&f.dayWindPower?f.dayWindDir+'风 '+f.dayWindPower+' 级':''});
    }
    return byDate.size?{city:data.city,time:data.reportTime,byDate}:null;
  }
  function fetchWeather(code){
    return new Promise(resolve=>{
      let finished=false;
      const timer=setTimeout(()=>finish(null),14000);
      function finish(data){
        if(finished)return;
        finished=true;clearTimeout(timer);resolve(data);
      }
      root.RoamAMap.load().then(sdk=>{
        if(finished)return;
        sdk.plugin('AMap.Weather',()=>{
          if(finished)return;
          try{
            new sdk.Weather().getForecast(code,(err,data)=>{
              try{finish(err?null:clean(data,code));}catch{finish(null);}
            });
          }catch{finish(null);}
        });
      }).catch(()=>finish(null));
    });
  }
  function fresh(record){
    return record&&record.date===today()&&Date.now()<record.until;
  }
  function request(code,force=false){
    const old=cache.get(code);
    if(old?.pending||(!force&&fresh(old)))return old.promise;
    const record={pending:true,date:today()};cache.set(code,record);
    record.promise=fetchWeather(code).then(value=>{
      record.data=value;record.pending=false;record.until=Date.now()+(value?ttl:60000);
      return value;
    });
    return record.promise;
  }
  const dataFor=code=>fresh(cache.get(code))?cache.get(code).data:null;
  const mountain=spot=>spot.kind.some(k=>k==='hike'||k==='highland');
  const outdoor=spot=>mountain(spot)||spot.kind.includes('nature');
  const formatDate=date=>date.slice(5).replace('-','/');
  function badge(p,i){
    const date=dateOf(p,i),areas=codes(p,i);
    if(!areas.length)return {text:'转场日'};
    if(!date)return {text:'查看天气'};
    if(date<today())return {text:'日期已过'};
    if(!inRange(date))return {text:'预报未到'};
    const rows=areas.map(code=>dataFor(code)?.byDate.get(date)).filter(Boolean);
    if(!rows.length)return {text:areas.some(code=>cache.get(code)?.pending)?'查询中…':'天气待查'};
    const adverse=rows.find(f=>f.wet||f.fog);
    const first=adverse||rows[0];
    const text=areas.length>1?(adverse?'部分'+first.day:'多区天气'):first.day+' '+first.dayTemp+'°';
    return {text,warn:!!adverse};
  }
  let version=0,board,dialog;
  function sync(p,world){
    if(world)board=world;
    if(!board||!p||innerWidth<951)return;
    const id=++version;
    const areas=new Set(p.days.flatMap((_,i)=>inRange(dateOf(p,i))?codes(p,i):[]));
    const pending=Array.from(areas,code=>request(code));
    function paint(){
      if(version!==id||C().context().plan!==p)return;
      p.days.forEach((d,i)=>{
        const b=board.children[i]?.querySelector('.tw-launch');
        if(!b)return;
        const state=badge(p,i);
        b.hidden=d.type==='transfer';
        if(b.textContent!==state.text)b.textContent=state.text;
        b.classList.toggle('tw-warn',!!state.warn);
        b.title=state.text+' · 查看区县预报与行程建议';
        b.setAttribute('aria-label','第 '+(i+1)+' 天天气 · '+state.text);
      });
    }
    paint();
    if([...areas].some(code=>cache.get(code)?.pending))Promise.all(pending).then(paint);
  }
  function flexible(p,d){
    if(d.type==='transfer'||p.lockedDays?.includes(d.dayNumber)||d.outing||d.note||d.startTime||
       Object.keys(d.timings||{}).length)return false;
    const list=F.entries(d,p.settings);
    if(list.some(e=>e.type==='personal'&&!e.role))return false;
    return !list.slice(1).some((e,i)=>p.settings.legModes?.[F.legKey(d,list[i],e)]);
  }
  // Try a later dry date in the same area, without displacing fixed arrangements.
  function option(p,i,spot,code){
    const source=p.days[i],date=dateOf(p,i),data=dataFor(code),f=data?.byDate.get(date);
    if(!inRange(date)||!f||!(f.wet||f.fog)||!outdoor(spot)||!flexible(p,source)||
       p.settings.mustVisit.includes(spot.id)||!source.stops.includes(spot.id))return null;
    const actions=[];
    for(let j=i+1;j<p.days.length;j++){
      const target=p.days[j],day=data.byDate.get(dateOf(p,j));
      if(!day?.clear||target.area!==source.area||!flexible(p,target))continue;
      if(target.stops.length&&(mountain(spot)||spot.kind.includes('dedicated')||
        target.stops.some(id=>A.get(id).cluster!==spot.cluster||mountain(A.get(id))||A.get(id).kind.includes('dedicated'))))continue;
      if(target.stops.length>=({slow:2,standard:3,full:4})[p.settings.pace])continue;
      actions.push({type:'move_stop',stopId:spot.id,toDay:j+1});
    }
    actions.push({type:'defer_stop',stopId:spot.id});
    for(const action of actions){
      try{
        const next=E.apply(p,[action],{assistant:true});
        if(!root.RoamOuting.permits(p,next))continue;
        if(action.toDay){
          const target=next.days[action.toDay-1];
          if(['over','tight'].includes(F.assess(next,target).status))continue;
          if(spot.kind.some(k=>['hike','dedicated'].includes(k))&&F.assess(next,target).usableMinutes<420)continue;
        }
        const changedDays=[i+1,action.toDay].filter(Boolean);
        // Entry order normalization must not invalidate unrelated road evidence.
        next.days=next.days.map((d,j)=>changedDays.includes(j+1)?d:structuredClone(p.days[j]));
        for(const n of changedDays){
          const changed=next.days[n-1];
          changed.theme=changed.stops.map(id=>A.get(id).name).slice(0,2).join(' · ')||'自由安排';
          changed.why='根据天气预报调整，交通与开放情况需重新核实。';
          delete changed.routeReview;
          if(next.ai?.dayNotes)next.ai.dayNotes=next.ai.dayNotes.filter(note=>note.dayNumber!==n);
        }
        next.activeDay=(action.toDay||i+1)-1;
        return {action,next};
      }catch{ /* A failed rule check leaves the itinerary untouched. */ }
    }
    return null;
  }
  function el(tag,cls,text){
    const n=document.createElement(tag);n.className=cls;
    if(text!==undefined)n.textContent=text;
    return n;
  }
  function button(cls,text,fn){
    const b=el('button',cls,text);b.type='button';b.onclick=fn;return b;
  }
  function open(index,apply){
    if(dialog?.open)return;
    const current=()=>C().context().plan;
    const p=current(),trip=p.tripId,modal=dialog=el('dialog','tw-dialog');
    const wrap=el('div','tw-wrap'),head=el('header','tw-head'),title=el('h2','','沿途天气');
    const select=el('select','tw-day'),content=el('div','tw-content'),foot=el('footer','tw-foot');
    title.id='tw-title';modal.setAttribute('aria-labelledby',title.id);
    select.setAttribute('aria-label','查看行程日天气');
    p.days.forEach((d,i)=>{
      const date=dateOf(p,i);
      const opt=new Option('第 '+(i+1)+' 天'+(date?' · '+formatDate(date):''),i);
      opt.disabled=d.type==='transfer';select.add(opt);
    });
    select.value=String(index);select.onchange=()=>{index=Number(select.value);show();};
    const close=button('tw-close','×',()=>modal.close());close.setAttribute('aria-label','关闭沿途天气');
    const edit=button('tw-edit','调整出发日期',()=>{modal.close();root.RoamJourneyUI.editMeta();});
    const refresh=button('tw-refresh','刷新预报',()=>show(true));
    head.append(title,select,close);
    foot.append(el('span','','高德天气 · 北京时间 · 区县预报仅供参考，出发前请复核。'),edit,refresh);
    wrap.append(head,content,foot);modal.append(wrap);document.body.append(modal);
    let run=0;
    modal.onclose=()=>{run++;modal.remove();};
    modal.onclick=e=>{if(e.target===modal)modal.close();};
    function forecast(data,date){
      const strip=el('div','tw-strip');
      for(let j=0;j<4;j++){
        const day=M.dayDate(today(),j),f=data.byDate.get(day);
        const tile=el('div','tw-tile'+(day===date?' is-current':''));
        tile.append(el('span','',formatDate(day)+(day===date?' · 行程日':!j?' · 今天':'')));
        if(!f)tile.append(el('b','','未发布'));
        else{
          tile.append(el('strong','',f.day+(f.day===f.night?'':' 转 '+f.night)),
            el('b','',f.dayTemp+'° / '+f.nightTemp+'°'));
          if(f.wind)tile.append(el('small','',f.wind));
        }
        strip.append(tile);
      }
      return strip;
    }
    function preview(spot,code,choice,data){
      const before=current(),signature=E.signature(before);
      const box=el('section','tw-preview'),n=choice.action.toDay;
      const destination=n?'第 '+n+' 天 · '+formatDate(dateOf(before,n-1))+' '+data.byDate.get(dateOf(before,n-1)).day:'待安排';
      const change=spot.name+' · 第 '+(index+1)+' 天 → '+destination;
      box.append(el('h3','','调整预览'),el('strong','',change));
      for(const k of [index+1,n].filter(Boolean)){
        const entries=F.entries(choice.next.days[k-1],before.settings);
        box.append(el('p','','第 '+k+' 天调整后　'+(entries.map(e=>e.name).join(' → ')||'自由安排')));
      }
      box.append(el('p','','应用后将重新核验交通，可撤销。预约、开放和接驳仍需自行确认。'));
      const actions=el('div','tw-actions');
      actions.append(button('','保留原安排',()=>show()),button('tw-primary','应用调整',()=>{
        const latest=current();
        const freshChoice=latest&&signature===E.signature(latest)&&data===dataFor(code)&&
          codes(latest,index).includes(code)&&district({type:'attraction',id:spot.id,spot},latest.settings)===code&&
          option(latest,index,spot,code);
        if(!freshChoice||freshChoice.action.toDay!==n||!apply(freshChoice.next,n||index+1)){
          actions.replaceChildren(el('p','tw-error','行程或预报已变化，请刷新后重新比较。'));return;
        }
        modal.close();
      }));
      box.append(actions);content.replaceChildren(box);
      actions.querySelector('button').focus();
    }
    function region(plan,code,date){
      const data=dataFor(code),section=el('section','tw-region');
      const entries=F.entries(plan.days[index],plan.settings).filter(e=>district(e,plan.settings)===code);
      const spots=entries.filter(e=>e.type==='attraction').map(e=>e.spot);
      const places=[...new Set(entries.map(e=>e.name))].join('、');
      if(!data){
        section.append(el('p','tw-error',(places||'目的地')+' 暂未取得有效预报。请稍后刷新，行程已保留。'));return section;
      }
      const line=el('div','tw-line');
      line.append(el('h3','',data.city),el('small','','发布于 '+data.time.slice(5,16)+' · 日间 / 夜间气温（℃）'));
      section.append(line,forecast(data,date));
      if(places)section.append(el('p','tw-places',places));
      const f=data.byDate.get(date);
      if(!f&&inRange(date))section.append(el('p','tw-tip','这一天的预报暂缺，未生成调整建议。'));
      if(spots.some(mountain))section.append(el('p','tw-tip','含高海拔或徒步行程。山上天气可能不同，请另查景区公告、步道和索道运行情况。'));
      if(!f)return section;
      if(!f.wet&&!f.fog){
        const night=/雨|雪|雾|雷/.test(f.night);
        section.append(el('p','tw-tip',night?'夜间预报有'+f.night+'，请核对晚间活动和返程安排。':'白天预报为'+f.day+'，暂无基于降水或能见度的调序建议。'));
        return section;
      }
      section.append(el('p','tw-tip tw-caution','白天预报为'+f.day+'。'+(f.fog?'观景视野可能受影响。':'户外行程可考虑改期，或提前找好室内备选地点。')));
      let count=0;
      for(const spot of spots.filter(outdoor)){
        const choice=option(plan,index,spot,code);
        if(!choice)continue;
        const n=choice.action.toDay;
        const action=el('div','tw-suggest');
        action.append(el('span','',spot.name+' → '+(n?'第 '+n+' 天 · 白天'+data.byDate.get(dateOf(plan,n-1)).day:'待安排')),
          button('tw-primary','预览调整',()=>preview(spot,code,choice,data)));
        section.append(action);count++;
      }
      if(!count)section.append(el('p','tw-places','没有可自动调整的户外景点。必去、锁定和已指定的安排会保留。'));
      return section;
    }
    async function show(force=false){
      const token=++run,plan=current();
      if(!plan||plan.tripId!==trip||!plan.days[index]){modal.close();return;}
      const date=dateOf(plan,index),areas=codes(plan,index);
      content.replaceChildren(el('p','tw-tip','正在查询目的地预报…'));
      refresh.disabled=true;
      await Promise.all(areas.map(code=>request(code,force)));
      if(token!==run||!modal.open)return;
      refresh.disabled=false;
      if(plan!==current()){show();return;}
      sync(plan);
      content.replaceChildren();
      if(!inRange(date)){
        const reason=!date?'尚未设置出发日期':date<today()?'该行程日已过':'行程日期超出预报范围';
        content.append(el('p','tw-tip tw-caution',reason+'。以下仅为当地近期预报，不用于调整行程。'));
      }
      if(!areas.length)content.append(el('p','tw-tip','当天暂无可查询的区县。'));
      for(const code of areas)content.append(region(plan,code,date));
    }
    modal.showModal();show();
  }
  function resume(){
    if(document.hidden||document.body.dataset.plannerView!=='result'||!board)return;
    sync(C().context().plan);
  }
  root.addEventListener('focus',resume);
  setInterval(resume,60000);
  root.RoamTripWeather=Object.freeze({open,sync});
})(window);
