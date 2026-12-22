/* Public itinerary data is built from an allow-list, never from the JSON backup. */
(function(root){
  'use strict';
  const F=root.RoamTraffic,M=root.RoamTripModel;
  const city=id=>root.RoamDestinations.get(id)?.city||'云南';
  const pad=n=>String(n).padStart(2,'0');
  const join=parts=>parts.filter(Boolean).join(' · ');
  const date=(s,i)=>M.dayDate(s.startDate,i);
  const caution='停留时长仅供参考，出发前请复核开放时间、预约与交通。';
  function road(d,from,to,legs){
    if(!from)return '';
    if(to.indexInDay!==from.indexInDay+1)return '中间另有安排，交通请分段核对';
    const leg=legs.find(l=>l.key===F.legKey(d,from,to));
    if(!leg)return '交通待核实';
    if(leg.status==='same')return '同一地点';
    const mode={drive:'驾车',public:'公交',walk:'步行'}[leg.mode];
    const distance=leg.distanceMeters>=1000?(leg.distanceMeters/1000).toFixed(1)+' 公里':Math.round(leg.distanceMeters)+' 米';
    return join([mode,distance,'约 '+Math.max(1,Math.ceil(leg.durationSeconds/60))+' 分钟',leg.needsAccess?'另需核对接驳':'']);
  }
  function itinerary(plan,options){
    const s=plan.settings;
    const title=options.title&&plan.title?plan.title:city(s.area)+(s.areas.length>1?'出发':'')+' · '+s.days+' 天漫游';
    const end=date(s,s.days-1);
    const period=options.dates&&end?s.startDate+(s.days>1?' 至 '+end:''):'';
    const days=plan.days.map((d,i)=>{
      const entries=F.entries(d,s),legs=F.verifiedLegs(d,s,entries),rows=[];
      const done=d.outing?.completed;
      const progress=Array.isArray(done)&&done.every((key,n)=>entries[n]?.key===key)&&M.clock(d.outing.time);
      let previous=null;
      for(const e of entries){
        if(!options.personal&&e.type==='personal')continue;
        const t=d.timings?.[e.key],est=e.spot?.estimate;
        const time=M.clock(t?.start)&&M.clock(t?.end)?t.start+' – '+t.end:
          est?est.min+'–'+est.max+' 分钟':'';
        const kind=e.role?(e.role==='start'?'住宿出发':'返回住宿'):
          e.place?.kind==='restaurant'?(e.place.slot==='lunch'?'午餐':'晚餐'):e.place?'自选地点':'';
        const tags=join([progress&&e.indexInDay<done.length?'已完成':'',s.mustVisit.includes(e.id)?'必去':'',kind,e.spot?.zone]);
        rows.push({name:e.name,tags,time,via:road(d,previous,e,legs),note:options.notes?join([t?.note,...(root.RoamExperiences?.forSpot(s,e.id)||[]).map(item=>item.title)]):''});
        previous=e;
      }
      const sub=progress?(done.length===entries.length?'已完成':progress+' 继续出发'):M.clock(d.startTime)?d.startTime+' 出发':'';
      const when=options.dates?date(s,i):'';
      const dayTitle=join([city(d.area||s.area),d.type==='transfer'?'转场日':'',when&&when.slice(5).replace('-','/'),sub]);
      const hints=[];
      if(!rows.length&&d.type!=='transfer')hints.push(entries.length?'当天仅有未公开的安排':'自由安排');
      if(d.type==='transfer')hints.push('请单独确认城际交通和接驳。');
      if(options.notes&&d.note)hints.push('当日备注　'+d.note);
      return {number:i+1,dayTitle,rows,hints};
    });
    const pending=options.pending?(plan.unassigned||[]).map(id=>root.RoamAttractions.get(id)?.name).filter(Boolean):[];
    const count=days.reduce((n,d)=>n+d.rows.length,0);
    const subtitle=join([period,s.days+' 天',count+' 站']);
    const plain=[title,subtitle];
    for(const day of days){
      plain.push('','第 '+day.number+' 天　'+day.dayTitle);
      day.rows.forEach((r,j)=>{
        if(r.via)plain.push('   ↓ '+r.via);
        plain.push((j+1)+'. '+join([r.name,r.tags,r.time]));
        if(r.note)plain.push('   备注　'+r.note);
      });
      plain.push(...day.hints);
    }
    if(pending.length)plain.push('','待安排　'+pending.join('、'));
    plain.push('',caution);
    return {title,subtitle,days,pending,plain:plain.join('\n')};
  }

  // The same SVG pages drive the preview, the PNG and the browser's print layout.
  const ns='http://www.w3.org/2000/svg',width=760,limit=981;
  const ink='#214d41',sage='#536d60',gold='#98632f',paper='#fffdf6';
  const font='"Microsoft YaHei","PingFang SC",sans-serif';
  const measure=document.createElement('canvas').getContext('2d');
  function svg(parent,name,attrs,content){
    const el=document.createElementNS(ns,name);
    for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
    if(content!==undefined)el.textContent=content;
    if(parent)parent.append(el);
    return el;
  }
  function wrap(value,max,size,weight=400){
    measure.font=weight+' '+size+'px '+font;
    const result=[];
    for(const part of String(value).split(/\r?\n/)){
      let line='';
      for(const ch of part){
        if(line&&measure.measureText(line+ch).width>max){result.push(line);line='';}
        line+=ch;
      }
      result.push(line);
    }
    return result;
  }
  function landscape(page,height){
    const g=svg(page,'g',{transform:'translate(0 '+(height-160)+')'});
    const path=(d,fill)=>svg(g,'path',{d,fill});
    svg(g,'circle',{cx:620,cy:62,r:37,fill:'#eba65e'});
    path('M325 134L456 67L492 80L538 42L595 80L647 66L703 25L760 55V153H325Z','#c9d9bf');
    path('M443 122L537 60L601 96L651 81L709 45L760 77V149H426Z','#95b5a1');
    path('M361 145L435 115L487 118L527 102L576 110L665 87L714 71L760 81V150Z','#648f7e');
    path('M0 150 Q123 133 219 143T440 130 Q536 116 647 128L760 118V160H0Z','#b8d1c4');
    path('M0 138 Q84 161 234 148T466 152L760 155V160H0Z','#83ad9c');
    path('M610 128h36l-10 3h-32Zm-9 9h24l10 2h-44Zm-27 10h38l-10 2h-35Z','#fff0c8');
    path('M614 122Q682 111 701 95L760 79V132L721 121L677 127Z',ink);
    path('M700 70h12v41h-12ZM704 47h3v25h-3Z',ink);
    for(const y of [60,70,80,90]){
      const r=13+(y-60)/4;
      path('M'+(706-r)+' '+y+' q'+r+' 2 '+r+' -9 q'+r+' 11 '+r+' 9 l-4 4 H'+(710-r)+'Z',ink);
    }
    for(const [x,y] of [[484,40],[503,31],[525,39]]){
      svg(g,'path',{d:'M'+x+' '+y+'q5 -1 9 4q4 -5 9 -4',stroke:ink,'stroke-width':1.5,fill:'none'});
    }
    path('M459 139q27 3 50 0l-9 6h-31Zm23 -27 2 26h-21Z',ink);
  }
  function pagesFor(data){
    const pages=[];
    let page,y;
    const label=(x,top,text,size=18,color=ink,weight=400,anchor='start')=>
      svg(page,'text',{x,y:top,fill:color,'font-size':size,'font-weight':weight,'text-anchor':anchor},text);
    const line=(x1,y1,x2,y2,color='#d7dfd3')=>svg(page,'line',{x1,y1,x2,y2,stroke:color,'stroke-width':1.5});
    const rect=(x,y,width,height,fill,rx=0)=>svg(page,'rect',{x,y,width,height,fill,rx});
    function finish(){
      const h=y+55;
      page.setAttribute('viewBox','0 0 '+width+' '+h);
      page.setAttribute('width',width);page.setAttribute('height',h);
      if(page.lastElementChild.tagName!=='line')line(36,y+4,724,y+4);
      label(38,h-20,caution,15,sage,500);
      label(722,h-20,pad(pages.length),15,sage,600,'end');
    }
    function start(){
      if(page)finish();
      page=svg(null,'svg',{style:'stroke:none;overflow:hidden','font-family':font,role:'img','aria-label':data.title+' 第 '+(pages.length+1)+' 页'});
      pages.push(page);rect(0,0,width,1100,paper);
      if(pages.length===1){
        const lines=wrap(data.title,432,32,700);
        y=160+(lines.length-1)*42;
        rect(0,0,width,y,'#edf1e4');landscape(page,y);
        label(36,36,'漫游云南     /     R O A M   Y U N N A N',14,ink,600);
        lines.forEach((s,i)=>label(34,82+42*i,s,32,ink,700));
        label(36,y-43,data.subtitle,17,sage,500);
        y+=20;
      }else{
        rect(0,0,width,92,'#edf1e4');
        label(36,36,'漫游云南    /    R O A M   Y U N N A N',14,ink,600);
        label(36,69,data.subtitle,17,sage,500);
        svg(page,'circle',{cx:680,cy:39,r:18,fill:'#e9ae6f'});
        svg(page,'path',{d:'M490 92 595 48 676 72 740 34 760 45V92Z',fill:'#a5beaa'});
        svg(page,'path',{d:'M555 92 643 66 679 79 760 59V92Z',fill:'#658f80'});
        y=111;
      }
    }
    function heading(day,continued=false){
      rect(36,y,108,38,ink,7);
      label(90,y+26,'DAY  '+pad(day.number),18,paper,700,'middle');
      label(162,y+26,day.dayTitle+(continued?' · 续':''),20,ink,600);
      y+=50;
    }
    function para(str,day){
      for(const text of wrap(str,622,17)){
        if(y+29>limit){start();if(day)heading(day,true);}
        label(86,y+20,text,17,sage);y+=27;
      }
      y+=6;
    }
    start();
    for(const day of data.days){
      const rows=day.rows.map((r,index)=>{
        const names=wrap(r.name,420,21,600);
        const height=48+27*(names.length-1)+(r.via?28:0)+(r.tags?24:0);
        return {...r,index,names,height};
      });
      const estimate=80+rows.reduce((n,r)=>n+r.height+(r.note?wrap(r.note,622,17).length*27+6:0),0)
        +day.hints.reduce((n,h)=>n+wrap(h,622,17).length*27+6,0);
      if(y+estimate>limit&&(estimate<=limit-111||y+85+(rows[0]?.height||0)>limit))start();
      heading(day);
      for(const r of rows){
        if(y+r.height>limit){start();heading(day,true);}
        if(r.via){
          line(57,y-6,57,y+32,'#b5c7ba');
          label(86,y+16,r.via,16,sage);
          y+=28;
        }
        svg(page,'circle',{cx:57,cy:y+22,r:14,fill:'#e2ecde'});
        label(57,y+28,r.index+1,15,ink,700,'middle');
        r.names.forEach((name,i)=>label(86,y+29+i*27,name,21,ink,600));
        if(r.time)label(718,y+28,r.time,18,gold,500,'end');
        y+=48+27*(r.names.length-1);
        if(r.tags){label(86,y+9,r.tags,16,sage,400);y+=24;}
        if(r.note)para('备注　'+r.note,day);
      }
      for(const hint of day.hints)para(hint,day);
      y+=12;line(36,y,724,y);y+=18;
    }
    if(data.pending.length){
      if(y+74>limit)start();
      label(38,y+22,'待安排',19,gold,600);y+=34;
      para(data.pending.join('、'));
    }
    finish();
    return pages;
  }

  function download(blob,name){
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download=name.replace(/[\\/:*?"<>|]/g,'_');
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  async function png(pages){
    const height=pages.reduce((n,p)=>n+Number(p.getAttribute('height')),0);
    const scale=Math.min(2,15000/height,Math.sqrt(18000000/(width*height)));
    if(scale<.9)throw Error('行程较长，请改用打印或保存 PDF。');
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(width*scale);canvas.height=Math.ceil(height*scale);
    const ctx=canvas.getContext('2d');
    ctx.fillStyle=paper;ctx.fillRect(0,0,canvas.width,canvas.height);
    let y=0;
    for(const p of pages){
      const h=Number(p.getAttribute('height'));
      const source=new XMLSerializer().serializeToString(p);
      const url=URL.createObjectURL(new Blob([source],{type:'image/svg+xml;charset=utf-8'}));
      try{
        const img=new Image();img.src=url;await img.decode();
        ctx.drawImage(img,0,Math.round(y*scale),canvas.width,Math.round(h*scale));y+=h;
      }finally{URL.revokeObjectURL(url);}
    }
    return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error()),'image/png'));
  }
  const dialog=document.createElement('dialog');
  dialog.id='trip-export';dialog.setAttribute('aria-labelledby','export-title');
  dialog.innerHTML='<header><h2 id="export-title">导出与分享</h2><button type="button" class="tx-close" aria-label="关闭导出">×</button></header>'+
    '<div class="tx-layout"><section class="tx-preview" aria-label="行程预览" tabindex="0"></section>'+
    '<aside><h3>分享内容</h3><p class="tx-info"></p>'+
    '<label><input type="checkbox" name="dates" checked>旅行日期</label>'+
    '<label><input type="checkbox" name="pending" checked>待安排的景点</label>'+
    '<label><input type="checkbox" name="title">原行程标题</label>'+
    '<label><input type="checkbox" name="personal">住宿、餐厅与自选地点</label>'+
    '<label><input type="checkbox" name="notes">每日备注、景点备注与云南体验</label>'+
    '<p class="tx-privacy"></p>'+
    '<button type="button" class="tx-save">保存长图</button>'+
    '<div class="tx-actions"><button type="button" class="tx-copy">复制文字</button><button type="button" class="tx-print">打印 / PDF</button></div>'+
    '<p class="tx-status" role="status"></p><textarea class="tx-fallback" aria-label="可手动复制的行程" readonly hidden></textarea>'+
    '<details class="tx-backup"><summary>完整备份 · JSON</summary><p>备份包含私人地点、预算、旅行偏好和历史记录，不受上方勾选限制。请仅供自己保存。</p>'+
    '<button type="button">下载完整备份</button></details></aside></div>';
  document.body.append(dialog);
  const $=selector=>dialog.querySelector(selector),panel=$('.tx-preview'),fallback=$('.tx-fallback');
  const status=text=>{$('.tx-status').textContent=text;};
  const inputs=[...dialog.querySelectorAll('input')];
  let trip,data,pages,version=0;
  function render(){
    version++;
    fallback.hidden=true;fallback.value='';status('');
    $('.tx-save').disabled=false;
    const options=Object.fromEntries(inputs.map(i=>[i.name,i.checked&&!i.disabled]));
    data=itinerary(trip.plan,options);pages=pagesFor(data);
    panel.replaceChildren(...pages);
    $('.tx-info').textContent='共 '+pages.length+' 页 · 以打开时的行程为准';
    $('.tx-privacy').textContent=options.notes||options.personal||options.title?'已包含自填内容，分享前请核对隐私。':'默认隐藏原始标题、私人地点和备注。';
  }
  function open(record){
    if(!record?.plan)return;
    trip=structuredClone(record);
    trip.plan.title=trip.title||trip.plan.title;
    const p=trip.plan;
    for(const i of inputs){
      i.disabled=({dates:!date(p.settings,0),pending:!p.unassigned?.length,title:!p.title,
        personal:!p.settings.personalPlaces?.length,
        notes:!p.days.some(d=>d.stops.some(id=>root.RoamExperiences?.forSpot(p.settings,id).length)||d.note||Object.values(d.timings||{}).some(t=>t.note))})[i.name];
      i.checked=!i.disabled&&i.defaultChecked;
    }
    $('.tx-backup').open=false;
    render();dialog.showModal();panel.scrollTop=0;$('aside').scrollTop=0;
  }
  function exportTrip(id,live){
    const record=root.RoamTripLibrary.get(id);
    const trip=live?{...record,id,title:live.title||record?.title,settings:live.settings,plan:live}:record;
    if(!trip){root.RoamJourneyController.notify('暂无可导出的行程。');return;}
    if(innerWidth<951||!trip.plan){backup(trip);return;}
    open(trip);
  }
  function backup(value){
    download(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}),(value.title||'云南行程')+'.json');
  }
  inputs.forEach(i=>i.addEventListener('change',render));
  $('.tx-close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    version++;panel.replaceChildren();trip=data=pages=null;fallback.value='';
  });
  $('.tx-copy').onclick=async()=>{
    const current=version;
    try{
      await navigator.clipboard.writeText(data.plain);
      if(current===version){status('已复制行程，可以粘贴给同行者。');fallback.hidden=true;}
    }catch{
      if(current!==version)return;
      status('浏览器未允许复制，请按 Ctrl+C 手动复制。');
      fallback.hidden=false;fallback.value=data.plain;fallback.focus();fallback.select();
    }
  };
  $('.tx-save').onclick=async()=>{
    const current=version;
    $('.tx-save').disabled=true;status('正在生成长图…');
    try{
      const file=await png(pages);
      if(current===version){download(file,data.title+'.png');status('已开始下载长图。');}
    }catch{if(current===version)status('长图生成失败，请改用打印或保存 PDF。');}
    finally{if(current===version)$('.tx-save').disabled=false;}
  };
  $('.tx-backup button').onclick=()=>backup(trip);
  $('.tx-print').onclick=()=>{
    status('在打印窗口选择“另存为 PDF”即可保存。');
    root.print();
  };
  // Print normal-flow copies: modal top-layer sizing would clip multi-page jobs.
  const print=document.createElement('div');print.id='tx-paper';print.hidden=true;
  root.addEventListener('beforeprint',()=>{
    if(!dialog.open)return;
    print.replaceChildren(...pages.map(p=>p.cloneNode(true)));
    document.body.append(print);
  });
  root.addEventListener('afterprint',()=>{print.remove();print.replaceChildren();});
  root.RoamTripExport=Object.freeze({exportTrip});
})(window);
