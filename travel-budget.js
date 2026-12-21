/* Local planning estimates, in integer fen for the whole party. No provider prices. */
(function(root){
  'use strict';
  const controller=()=>root.RoamJourneyController;
  const labels={stay:'住宿',food:'餐饮',ride:'交通',ticket:'门票',other:'其他'};
  const colors={stay:'#397454',food:'#c7944c',ride:'#48848b',ticket:'#99685e',other:'#9ca794'};
  const categories=Object.keys(labels);
  const currency=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2});
  const decimal=new Intl.NumberFormat('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const money=fen=>'¥'+(fen%100?decimal:currency).format(fen/100);
  const valid=n=>Number.isSafeInteger(n)&&n>=0&&n<=9999999999;
  const asText=n=>valid(n)?String(n/100):'';
  function parse(text){
    text=text.trim();
    if(!text)return null;
    if(!/^(?:\d{1,8}(?:\.\d{0,2})?|\.\d{1,2})$/.test(text))return NaN;
    const [whole,frac='']=text.split('.');
    return Number(whole)*100+Number(frac.padEnd(2,'0'));
  }
  function rowsFor(plan){
    return plan.days.map((day,i)=>{
      const dayKey=i+1,list=root.RoamTraffic.entries(day,plan.settings);
      const hotel=list.find(e=>e.role==='start');
      const food=list.filter(e=>e.place?.kind==='restaurant').map(e=>e.name);
      const daily=(type,hint,optional=false)=>({key:type+':'+dayKey,type,hint,optional});
      const last=dayKey===plan.days.length;
      return [
        daily('stay',last?'末晚如需住宿可填':hotel?.name||'当晚全部房间合计',last),
        daily('food',food.join('、')||'三餐和零食合计'),
        daily('ride',day.type==='transfer'?'城际车票与接驳':list.length>1?'当天 '+(list.length-1)+' 段及往返交通':'车票、打车或自驾等'),
        ...list.filter(e=>e.type==='attraction').map(e=>({type:'ticket',key:'ticket:'+e.id,hint:e.name})),
        daily('other','购物、保险等，可选',true)
      ];
    });
  }
  function summarize(rows,amounts){
    const groups=Object.fromEntries(categories.map(type=>[type,{sum:0,count:0,missing:0}]));
    let sum=0,count=0,missing=0;
    const days=rows.map(items=>{
      const day={sum:0,count:0,missing:0};
      for(const {type,key,optional} of items){
        const value=amounts[key],group=groups[type];
        if(valid(value)){
          day.sum+=value;day.count++;sum+=value;count++;group.sum+=value;group.count++;
        }else if(!optional){day.missing++;missing++;group.missing++;}
      }
      return day;
    });
    return {groups,sum,count,days,missing};
  }
  const el=(tag,cls,text)=>{
    const item=document.createElement(tag);item.className=cls;
    if(text!==undefined)item.textContent=text;
    return item;
  };
  function button(cls,text,fn){
    const b=el('button',cls,text);b.type='button';b.onclick=fn;return b;
  }
  const launch=document.getElementById('wb-budget');
  if(!launch)return;
  let dialog;
  function refresh(){
    const {trip,plan}=controller().context();
    if(!trip||!plan)return;
    if(dialog?.open&&dialog.dataset.trip!==trip.id)dialog.close();
    const data=trip.travelBudget;
    const info=summarize(rowsFor(plan),data?.amounts||{});
    const over=valid(data?.limit)&&info.sum>data.limit;
    launch.classList.toggle('is-over',over);
    launch.textContent=over?'预算超支':'旅行预算';
    launch.title=over?'已超出 '+money(info.sum-data.limit):info.count?'已填 '+money(info.sum)+' · '+info.missing+' 项待填':'管理这趟旅行的费用';
  }
  function open(){
    const {trip,plan}=controller().context();
    if(!trip||!plan||dialog?.open)return;
    const original=trip.travelBudget||{},rows=rowsFor(plan);
    const saved=original.amounts||{},fields=new Map(),panels=[],tabs=[],bars=[];
    let active=plan.activeDay||0;
    const modal=dialog=el('dialog','tb-dialog');
    modal.dataset.trip=trip.id;
    modal.setAttribute('aria-labelledby','tb-title');
    const form=el('form','tb-form'),head=el('header','tb-head');
    const title=el('h2','','旅行预算');title.id='tb-title';
    const close=button('tb-close','×',()=>modal.close());
    close.setAttribute('aria-label','关闭旅行预算');
    head.append(title,el('span','tb-trip',trip.title),close);
    const body=el('div','tb-body'),left=el('aside','tb-left'),right=el('section','tb-right');
    const controls=el('div','tb-controls');
    function input(label,value,cls){
      const field=el('input',cls);field.type='text';field.inputMode='decimal';
      field.autocomplete='off';field.placeholder='待填';field.value=value;
      field.setAttribute('aria-label',label);
      field.addEventListener('input',()=>{notice.textContent='';update();});
      return field;
    }
    const limit=input('全程预算上限（元）',asText(original.limit),'tb-limit');
    limit.placeholder='不限';
    const people=input('同行人数',String(Number.isInteger(original.people)&&original.people>=1&&original.people<=99?original.people:1),'tb-people');
    people.inputMode='numeric';
    for(const [text,field] of [['全程上限（元）',limit],['人数',people]]){
      const label=el('label','',text);label.append(field);controls.append(label);
    }
    const summary=el('section','tb-summary'),amount=el('strong','tb-amount');
    const average=el('span','tb-average'),meter=el('div','tb-meter'),fill=el('div','');
    const balance=el('b','tb-balance'),missing=el('span','tb-missing');
    meter.append(fill);
    const stat=el('div','tb-stat');stat.append(balance,missing);
    summary.append(el('span','','全程已填合计'),amount,average,meter,stat);
    const split=el('section','tb-split');
    const heading=el('div','tb-breakdown');
    const largest=button('tb-find','定位最大一笔',()=>{
      const candidates=[...fields.values()].filter(f=>valid(parse(f.input.value)));
      const item=candidates.sort((a,b)=>parse(b.input.value)-parse(a.input.value))[0];
      if(item)focusItem(item);
    });
    heading.append(el('h3','','费用分布'),largest);split.append(heading);
    for(const type of categories){
      const line=el('div','tb-category'),track=el('div','tb-track'),bar=el('div',''),value=el('b','');
      bar.style.background=colors[type];track.append(bar);
      line.append(el('span','',labels[type]),track,value);split.append(line);bars.push({type,bar,value});
    }
    left.append(controls,summary,split);
    const nav=el('nav','tb-tabs'),list=el('div','tb-list');
    nav.setAttribute('aria-label','切换预算日期');
    const hint=el('div','tb-hint','全员合计（元），免费填 0，未知留空。门票随景点改期。');
    const next=button('tb-find','下一项待填 ↓',()=>{
      const empty=[...fields.values()].filter(f=>!f.optional&&!f.input.value.trim());
      const item=empty.find(f=>f.day>=active)||empty[0];
      if(item)focusItem(item);
    });
    hint.append(next);
    right.append(nav,hint,list);
    function select(i){
      active=i;
      panels.forEach((panel,j)=>{
        panel.hidden=i!==j;tabs[j].button.setAttribute('aria-pressed',String(i===j));
      });
      list.scrollTop=0;
    }
    function focusItem(item){
      select(item.day);
      item.input.focus();item.input.select();
      item.input.scrollIntoView({block:'nearest'});
    }
    function applyToEmpty(type,source){
      const value=parse(source.value);
      if(!valid(value)){source.focus();notice.textContent='请先填入有效金额。';return;}
      let count=0;
      for(const f of fields.values()){
        if(f.type!==type||f.optional||f.input.value.trim())continue;
        f.input.value=asText(value);count++;
      }
      notice.textContent=count?'已补齐 '+count+' 天的'+labels[type]+'费用，原有金额已保留。':'该项没有空白日期。';
      update();
    }
    rows.forEach((items,i)=>{
      const tab=button('tb-tab','',()=>select(i));
      const date=root.RoamTripModel.dayDate(plan.settings.startDate,i);
      const value=el('b',''),day='第 '+(i+1)+' 天';
      tab.append(el('span','',date?day+' · '+date.slice(5).replace('-','/'):day),value);
      nav.append(tab);tabs.push({button:tab,value});
      const panel=el('div','tb-day');panels.push(panel);list.append(panel);
      for(const item of items){
        const line=el('div','tb-row'),label=el('label','tb-name');
        const field=input(day+' '+labels[item.type]+' '+item.hint,asText(saved[item.key]),'tb-price');
        field.id='tb-field-'+fields.size;field.dataset.key=item.key;
        label.htmlFor=field.id;
        const category=el('b','',labels[item.type]);category.style.setProperty('--dot',colors[item.type]);
        label.append(category,el('span','',item.hint));
        line.append(label,field);
        if(!item.optional&&item.type!=='ticket'&&rows.length>(item.type==='stay'?2:1)){
          const copy=button('tb-copy','补齐空白日',()=>applyToEmpty(item.type,field));
          copy.title='用这笔金额填入其他空白日期的'+labels[item.type]+(item.type==='stay'?'，不含末晚':'');
          line.append(copy);
        }
        panel.append(line);
        fields.set(item.key,{...item,input:field,day:i});
      }
    });
    const foot=el('footer','tb-foot'),notice=el('p','tb-notice'),save=el('button','tb-save','保存预算');
    const info=el('div','tb-info');
    notice.setAttribute('role','status');
    info.append(notice,el('span','','金额由你估算，仅保存在当前浏览器。完整 JSON 备份会包含预算。'));
    save.type='submit';foot.append(info,button('tb-cancel','取消',()=>modal.close()),save);
    body.append(left,right);form.append(head,body,foot);modal.append(form);document.body.append(modal);
    function update(){
      // Keep inactive ticket/day values for undo, but never charge them to this route.
      const amounts={...saved},cap=parse(limit.value),size=Number(people.value);
      const invalid=[];
      function mark(field,bad,day){
        field.setAttribute('aria-invalid',String(bad));
        if(bad)invalid.push({field,day});
      }
      mark(limit,Number.isNaN(cap));
      mark(people,!/^[1-9]\d?$/.test(people.value.trim()));
      for(const [key,f] of fields){
        const n=parse(f.input.value);
        mark(f.input,Number.isNaN(n),f.day);
        if(valid(n))amounts[key]=n;else delete amounts[key];
      }
      const s=summarize(rows,amounts);
      next.hidden=![...fields.values()].some(f=>!f.optional&&!f.input.value.trim());
      largest.hidden=!s.sum;
      amount.textContent=s.count?money(s.sum):'待填写';
      average.textContent=s.count&&people.getAttribute('aria-invalid')==='false'?'人均约 '+money(Math.round(s.sum/size)):'填写费用后显示人均金额';
      const hasLimit=valid(cap),over=hasLimit&&s.sum>cap,near=hasLimit&&s.count&&s.sum>=cap*0.8;
      summary.dataset.state=over?'over':near?'near':'normal';
      meter.hidden=!hasLimit;
      fill.style.width=(cap>0?Math.min(100,s.sum/cap*100):over?100:0)+'%';
      balance.textContent=!hasLimit?'未设上限':over?'已超出 '+money(s.sum-cap):
        !s.count?'上限 '+money(cap):s.sum===cap?'已达预算上限':(near?'仅余 ':'还剩 ')+money(cap-s.sum);
      missing.textContent=s.missing?s.missing+' 项待填':'基础项已填齐';
      for(const {type,bar,value} of bars){
        const group=s.groups[type];
        bar.style.width=(s.sum?group.sum/s.sum*100:0)+'%';
        value.textContent=group.count?money(group.sum):group.missing?'待填':'—';
        value.title=group.missing?'另有 '+group.missing+' 项待填':'';
      }
      tabs.forEach((tab,i)=>{
        const day=s.days[i];
        tab.value.textContent=day.count?money(day.sum):'待填';
        tab.button.title=day.missing?day.missing+' 项待填':'基础项已填齐';
        tab.button.classList.toggle('tb-error',invalid.some(v=>v.day===i));
      });
      if(invalid.length)notice.textContent=invalid[0].field===people?'人数请填 1 至 99 的整数。':'金额需为非负数，最多 8 位整数、2 位小数。';
      else if(!notice.textContent){
        const inactive=Object.keys(saved).filter(k=>!fields.has(k)&&valid(saved[k])).length;
        if(inactive)notice.textContent=inactive+' 项费用已移出本次行程，暂不计入合计。';
      }
      return {invalid,data:{amounts,limit:cap,people:size}};
    }
    form.onsubmit=event=>{
      event.preventDefault();
      const {invalid,data}=update();
      if(invalid.length){
        const {field,day}=invalid[0];if(day!==undefined)select(day);
        field.focus();return;
      }
      const c=controller();
      if(c.context().plan!==plan||c.context().trip?.id!==trip.id){
        notice.textContent='行程已变化，请关闭后重新打开预算。';return;
      }
      if(!c.saveBudget(trip.id,data)){
        notice.textContent='保存失败，请检查浏览器存储空间后重试。';return;
      }
      modal.close();refresh();c.notify('旅行预算已保存。');
    };
    modal.onclose=()=>modal.remove();
    select(active);update();modal.showModal();
  }
  launch.onclick=open;
  root.RoamTravelBudget=Object.freeze({refresh});
})(window);
