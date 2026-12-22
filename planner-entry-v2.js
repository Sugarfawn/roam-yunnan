(function(){
  'use strict';
  const C=window.RoamJourneyController,$=s=>document.querySelector(s),make=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
  const heading=$('.planning-heading'),summary=make('div');summary.className='journey-known-info';heading.after(summary);
  const quick=$('#quick-pick-spots'),tabs=$('.place-mode-tabs');if(quick&&tabs){
    const count=C.context().settings.experiences?.length;
    const local=make('button','云南体验'+(count?' · '+count:''));local.type='button';local.className='lx-open';
    local.onclick=()=>window.RoamExperiences.open();
    tabs.append(local,quick);
  }
  function update(){const c=C.context(),s=c.settings;summary.replaceChildren();summary.append(make('strong',window.RoamDestinations.get(s.area)?.city||'云南'),make('span',s.days+'天'+Math.max(0,s.days-1)+'晚'),make('span',s.startDate?s.startDate+' — '+window.RoamTripModel.dayDate(s.startDate,s.days-1):'日期待定'));const b=make('button','修改旅行信息');b.type='button';b.onclick=()=>window.RoamJourneyUI.editMeta();summary.append(b);const days=$('input[name=days]')?.closest('fieldset');if(days)days.hidden=Boolean(c.trip);const destination=$('#plan-area')?.closest('.planner-field');if(destination)destination.hidden=true;}
  new MutationObserver(update).observe($('#planning-section'),{attributes:true,attributeFilter:['hidden']});new MutationObserver(update).observe($('#planner-region-name'),{childList:true});window.addEventListener('journey-details',update);$('#new-trip-days')?.addEventListener('change',()=>setTimeout(update));$('#create-journey')?.addEventListener('click',()=>setTimeout(update));update();
  const title=$('#arrange-trip-step .form-section-title h2');if(title)title.textContent='抵离与旅行偏好';
  const preferences=$('.preference-options')?.closest('.form-section');if(preferences){const fields=make('div');fields.className='entry-profile';for(const[id,label,options]of [['profile-party','同行者',[['','还没决定'],['solo','一个人'],['couple','两个人'],['family','带家人 / 老人或孩子'],['friends','朋友同行']]],['profile-mobility','步行强度',[['regular','正常慢逛'],['easy','少走路，多休息']]]]){const l=make('label',label),select=make('select');select.id=id;options.forEach(([v,t])=>select.append(new Option(t,v)));select.value=C.context().settings.aiProfile?.[id==='profile-party'?'party':'mobility']||(id==='profile-mobility'?'regular':'');l.append(select);fields.append(l);}preferences.prepend(fields);}
})();
