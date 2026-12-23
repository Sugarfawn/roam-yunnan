/* Bounded browser-side road verification; credentials remain with the existing AMap SDK. */
(function(root){
  'use strict';
  function abortError(){const e=Error('交通核验已取消');e.name='AbortError';return e;}
  function guard(signal){if(signal?.aborted)throw abortError();}
  async function wait(promise,signal){
    guard(signal);if(!signal)return promise;
    let listener;const aborted=new Promise((_,reject)=>{listener=()=>reject(abortError());signal.addEventListener('abort',listener,{once:true});});
    try{return await Promise.race([promise,aborted]);}finally{signal.removeEventListener('abort',listener);}
  }
  // Keep results in itinerary order even when a later lookup finishes first.
  async function ordered(items,limit,task,signal){
    const results=new Array(items.length);
    let cursor=0,failed=false;
    async function worker(){
      while(!failed&&cursor<items.length){
        guard(signal);
        const i=cursor++;
        try{results[i]=await task(items[i],i);guard(signal);}
        catch(error){failed=true;throw error;}
      }
    }
    await Promise.all(Array.from({length:Math.min(limit,items.length)},worker));
    return results;
  }
  async function checkDay(plan,day,{signal}={},limit=1){
    const F=root.RoamTraffic,J=root.RoamJourneyRouting,settings={...plan.settings,poiBindings:{...plan.settings.poiBindings}},list=F.entries(day,settings);
    const locations=await ordered(list,limit,entry=>entry.type==='personal'?entry.place:wait(J.resolveSpot(entry.spot,settings.poiBindings),signal),signal);
    const points=[];
    list.forEach((entry,i)=>{
      const poi=locations[i];
      if(!poi)return;
      points.push({key:entry.key,index:entry.indexInDay,name:entry.name,poi});
      if(entry.type==='attraction')settings.poiBindings[entry.id]=poi;
    });
    const legs=await ordered(list.slice(0,-1),limit,async(from,i)=>{
      const to=list[i+1],a=locations[i],b=locations[i+1],mode=settings.legModes?.[F.legKey(day,from,to)];
      const result=await wait(mode?J.route(a,b,mode):J.recommend(a,b,settings.transport,settings.aiProfile?.mobility==='easy'),signal);
      return {from,to,result};
    },signal);
    return{dayNumber:day.dayNumber,bindings:settings.poiBindings,traffic:F.evidence(day,settings,legs),points,legs};
  }
  async function checkPlan(plan,{signal,onDay,onProgress,dayNumbers}={}){
    const snapshot=JSON.parse(JSON.stringify(plan)),eligible=snapshot.days.filter(d=>d.type!=='transfer'&&(!dayNumbers||dayNumbers.includes(d.dayNumber)));
    if(!eligible.length)return;
    guard(signal);
    if(root.RoamAMap?.load)await wait(root.RoamAMap.load(),signal);
    // Two workers across dates, or across stops and legs for a single edited date.
    let done=0;
    const limit=eligible.length===1?2:1;
    await ordered(eligible,2,async day=>{
      const result=await checkDay(snapshot,day,{signal},limit);
      guard(signal);onDay?.(result);onProgress?.(++done,eligible.length);
    },signal);
  }
  root.RoamTrafficService=Object.freeze({checkDay,checkPlan});
})(window);
