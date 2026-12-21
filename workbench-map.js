/* Multi-day map canvas: one AMap instance, day-coloured markers and real road paths. */
(function(root){
  'use strict';
  let instance=null, currentContainer=null;

  async function ensure(container){
    if(!root.RoamAMap)throw new Error('地图模块未加载');
    const AMap=await root.RoamAMap.load();
    if(!instance||currentContainer!==container){
      if(instance&&currentContainer){try{instance.destroy();}catch{}}
      container.replaceChildren();
      const canvas=document.createElement('div');
      canvas.className='wb-map-canvas';
      container.append(canvas);
      instance=new AMap.Map(canvas,{zoom:10,center:[100.8,25.2],viewMode:'2D',mapStyle:'amap://styles/whitesmoke',resizeEnable:true,animateEnable:false,showLabel:true});
      currentContainer=container;
    }
    return {AMap,map:instance};
  }

  function markerContent(text,color,active){
    const button=document.createElement('button');
    button.type='button';
    button.className='wb-map-marker'+(active?' is-active':'');
    button.style.setProperty('--marker-color',color);
    const strong=document.createElement('strong');strong.textContent=text;
    button.append(strong);
    return button;
  }

  async function render(container,{days=[],mode='all',activeDay=1,activeKey=null,activeLeg=null,focusRequest=0,onMarker=null,onLeg=null}={}){
    if(!container)return;
    const token=String(Number(container.dataset.mapToken||0)+1);container.dataset.mapToken=token;
    try{
      const {AMap,map}=await ensure(container);
      if(container.dataset.mapToken!==token)return;
      const shown=days.filter(day=>mode==='all'||day.dayNumber===activeDay);
      // The router replaces paths when it refreshes them. Compare references instead of
      // serializing thousands of coordinates on every card selection or pane resize.
      const paths=shown.flatMap(day=>(day.legs||[]).flatMap(leg=>leg.result?.paths||[]));
      const key=JSON.stringify([mode,shown.map(day=>[
        day.dayNumber,day.color,
        (day.points||[]).map(p=>[p.key,p.index,p.name,p.poi?.poiId,p.poi?.name,p.poi?.coordinates]),
        (day.legs||[]).map(l=>[l.from.key,l.to.key,l.result?.paths?.length||0])
      ])]);
      const recenter=map._wbRequest!==focusRequest;
      map._wbRequest=focusRequest;
      map._wbActiveDay=activeDay;map._wbPick=onMarker;map._wbPickLeg=onLeg;
      container.dataset.state='ready';
      if(map._wbKey===key&&paths.length===map._wbPaths.length&&paths.every((p,i)=>p===map._wbPaths[i])){
        const legKey=activeLeg?JSON.stringify(activeLeg):'';
        if(recenter||map._wbActiveKey!==activeKey||map._wbActiveLeg!==legKey)focus(activeKey,activeLeg);
        return;
      }
      map.clearMap();
      const markers=[],lines=[];
      const groups=new Map();
      for(const day of shown){
        for(const point of day.points||[]){
          if(!point?.poi?.coordinates)continue;
          const key=point.poi.coordinates.join(',');
          if(!groups.has(key))groups.set(key,{items:[]});
          groups.get(key).items.push({day:day.dayNumber,color:day.color,point});
        }
      }
      for(const group of groups.values()){
        const first=group.items[0];
        const dayNumbers=[...new Set(group.items.map(item=>item.day))];
        const markerLabel=mode==='single'?String(first.point.index+1):'D'+String(dayNumbers[0]).padStart(2,'0')+'·'+String(first.point.index+1);
        const label=dayNumbers.length>1?group.items.length+' 站':group.items.length>1?group.items.map(e=>e.point.index+1).join('/'):markerLabel;
        const content=markerContent(label,first.color,group.items.some(item=>item.point.key===activeKey));
        const stops=group.items.map(({day,point})=>'第 '+day+' 天第 '+(point.index+1)+' 站 '+(point.name||point.poi.name));
        content.title=stops.join('、');
        content.setAttribute('aria-label','查看'+content.title);
        const marker=new AMap.Marker({position:first.point.poi.coordinates,content,anchor:'center'});
        marker._wb={group,dayNumbers};
        marker._wbContent=content;
        let lastPick=0;
        const pick=()=>{
          const now=Date.now();if(now-lastPick<180)return;lastPick=now;
          const preferred=dayNumbers.includes(map._wbActiveDay)?map._wbActiveDay:dayNumbers[0];
          const candidates=group.items.filter(entry=>entry.day===preferred);
          const current=candidates.findIndex(entry=>entry.point.key===map._wbActiveKey);
          const item=candidates[(current+1)%candidates.length]||first;
          map._wbPick?.(preferred,item.point.key);
        };
        content.addEventListener('click',event=>{event.stopPropagation();pick();});
        marker.on('click',pick);
        markers.push(marker);
      }
      for(const day of shown){
        for(const leg of day.legs||[]){
          for(const path of leg.result?.paths||[]){
            if(!Array.isArray(path)||path.length<2)continue;
            const line=new AMap.Polyline({path,strokeColor:day.color,strokeWeight:5,strokeOpacity:.88,lineJoin:'round',lineCap:'round',showDir:true});line._wbLeg={day:day.dayNumber,from:leg.from.key,to:leg.to.key};
            line.on?.('click',()=>map._wbPickLeg?.(day.dayNumber,leg.from.key,leg.to.key));
            lines.push(line);
          }
        }
      }
      if(lines.length||markers.length)map.add([...lines,...markers]);
      map._wbMarkers=markers;
      map._wbLines=lines;
      map._wbActiveKey=null;map._wbActiveLeg='';
      map._wbKey=key;map._wbPaths=paths;
      if(!markers.length)map._wbFrame=null;
      if(markers.length){
        const frame=markers.length+':'+markers.map(m=>m.getPosition().toString()).join('|')+':'+shown.map(d=>d.dayNumber).join(',')+':'+lines.length;
        if(map._wbFrame!==frame){map.setFitView([...markers,...lines],false,[42,42,42,42],14);map._wbFrame=frame;}
      }
      if(activeKey||activeLeg)focus(activeKey,activeLeg);
      setTimeout(()=>{try{map.resize();}catch{}},40);
    }catch(error){
      if(container.dataset.mapToken!==token)return;
      container.replaceChildren();
      container.dataset.state='error';
      const message=document.createElement('p');message.className='wb-map-error';
      message.textContent='地图暂时无法加载，仍可查看站点顺序。';
      container.append(message);
      instance=null;currentContainer=null;
    }
  }

  // Wait for render() to install the new day's overlays before fitting a selected leg.
  function focus(key,leg=null){
    if(!instance)return;
    instance._wbActiveKey=key;
    instance._wbActiveLeg=leg?JSON.stringify(leg):'';
    const markers=instance._wbMarkers||[],lines=instance._wbLines||[],bounds=[];
    const match=(item,id)=>item.day===instance._wbActiveDay&&item.point.key===id;
    for(const marker of markers){
      const {items}=marker._wb.group;
      const picked=items.find(item=>match(item,key))||items.find(item=>match(item,leg?.to));
      const content=marker._wbContent;
      content.classList.toggle('is-active',!!picked);
      marker.setzIndex?.(picked?240:100);
      content.setAttribute('aria-pressed',String(!!picked));
      if(items.length>1){
        const label=picked?String(picked.point.index+1):items.map(e=>e.point.index+1).join('/');
        content.firstChild.textContent=marker._wb.dayNumbers.length>1?items.length+' 站':label;
      }
      if(picked)bounds.push(marker);
    }
    const highlighted=new Set();
    for(const line of lines){
      const info=line._wbLeg;
      const picked=leg&&info.day===leg.day&&info.from===leg.from&&info.to===leg.to;
      if(picked)highlighted.add(line);
    }
    for(const line of lines){
      const emphasis=highlighted.has(line);
      const level=emphasis?'selected':highlighted.size?'dim':'normal';
      if((line._wbLevel||'normal')===level)continue;
      line._wbLevel=level;
      line.setOptions?.({strokeWeight:emphasis?8:5,strokeOpacity:emphasis?1:highlighted.size ? .28 : .88,zIndex:emphasis?80:50});
    }
    if(highlighted.size)instance.setFitView([...highlighted],false,[54,54,54,54],15);
    else if(bounds.length>1)instance.setFitView(bounds,false,[48,48,48,48],15);
    else if(bounds.length)instance.setZoomAndCenter(Math.max(instance.getZoom(),15),bounds[0].getPosition());
    else if(markers.length)instance.setFitView([...markers,...lines],false,[42,42,42,42],14);
  }

  function resize(){try{instance?.resize();}catch{}}

  function focusLeg(day,from,to){
    if(!instance)return;
    instance._wbActiveDay=day;
    focus(from,{day,from,to});
  }
  root.RoamWorkbenchMap=Object.freeze({render,focus,resize,focusLeg});
})(window);
