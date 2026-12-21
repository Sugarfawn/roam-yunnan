/* Provider POIs and road responses stay separate from the unverified attraction entrance data. */
(function(root){
  'use strict';
  const S=()=>root.RoamAMap,P=()=>root.RoamPersonalPlaces;
  const lookups=new Map(),routes=new Map(),issues=new Map();let pluginPromise;
  const aliases={
    'dali-wuhua':['五华楼'],
    'dali-panxi':['磻溪S湾','磻溪村S湾','磻溪S弯景点'],
    'dali-wase':['挖色镇'],
    'dali-xiaoputuo':['小普陀'],
    'dali-wenbi':['文笔村'],
    'dali-ideal':['理想邦旅游度假小镇','理想邦'],
    'dali-fengyangyi':['凤阳邑古村落牌坊','凤阳邑'],
    'dali-jizhao':['寂照庵','苍山景区-寂照庵'],
    'dali-canger':['苍洱大道'],
    'dali-old-city':['大理古城'],'dali-three-pagodas':['崇圣寺三塔文化旅游区','崇圣寺三塔'],
    'dali-longkan':['龙龛码头','龙龛古渡'],'dali-caicun':['才村码头'],
    'dali-xizhou':['喜洲古镇'],'dali-yan-courtyard':['严家大院博物馆','严家大院'],
    'dali-shuanglang':['双廊古镇'],'dali-erhai-park':['洱海公园'],
    'lijiang-old-city':['丽江古城'],'lijiang-black-dragon':['黑龙潭公园','黑龙潭'],
    'lijiang-shuhe':['束河古镇'],'lijiang-baisha':['白沙古镇'],'lijiang-mural':['白沙壁画'],
    'lijiang-yuhu':['玉湖村','丽江玉湖景区'],'lijiang-yulong-mountain':['玉龙雪山景区','玉龙雪山国家级风景名胜区'],
    'lijiang-yunshanping':['云杉坪'],'lijiang-yushui':['玉水寨','丽江玉水寨风景区'],
    'meili-feilai':['飞来寺观景台','飞来寺风景区观景台'],'meili-moon-bend':['金沙江大湾','梅里雪山国家公园金沙江大湾'],'meili-mingyong':['明永冰川景区游客中心'],'meili-deqin-town':['德钦县城'],
    'shangri-abuji':['阿布吉措'],'shangri-songzanlin':['松赞林寺','噶丹松赞林寺'],
    'shangri-napahai':['纳帕海'],'shangri-oldtown':['独克宗古城','香格里拉市独克宗古城'],
    'banna-botanical':['中国科学院西双版纳热带植物园'],'banna-gasa':['西双版纳傣族园'],
    'banna-mengyuan':['勐远仙境'],'banna-menghai':['景洪市澜沧江江边']
  };
  const normalized=s=>String(s).normalize('NFKC').toLowerCase().replace(/[\s·•()（）\-—,，]/g,'');
  const queries=spot=>aliases[spot.id]||[spot.name];
  // Only a unique named POI in the expected district can be chosen automatically.
  // Geographic regions, roads and alpine lakes need an explicit meeting point.
  const manual=new Set(['meili-deqin-town','banna-menghai','shangri-napahai','shangri-abuji','dali-canger']);
  function district(spot){
    if(spot.area==='erhai')return '532901';
    if(spot.area==='meili')return '533422';
    if(spot.area==='shangri')return '533401';
    if(spot.area==='banna')return ['banna-gasa','banna-menghai'].includes(spot.id)?'532801':'532823';
    if(spot.area==='yulong')return ['lijiang-old-city','lijiang-black-dragon','lijiang-shuhe'].includes(spot.id)?'530702':'530721';
  }
  function matches(spot,row){
    if(!row?.poiId||manual.has(spot.id)||!queries(spot).some(name=>normalized(name)===normalized(row.name)))return false;
    if(/停车|公交车站|住宿服务|餐饮服务|购物服务|住宅|票务|售票|政府机关|公司企业|医疗保健/.test(row.category||''))return false;
    return !row.adcode||!district(spot)||row.adcode===district(spot);
  }
  async function resolveSpot(spot,bindings){
    const saved=P().normalizeBindings(bindings)[spot.id];
    if(saved&&(saved.match==='user-confirmed'||matches(spot,saved)))return saved;
    if(manual.has(spot.id)){issues.set(spot.id,'范围较大，请选择实际到访点');return null;}
    if(lookups.has(spot.id))return lookups.get(spot.id);
    issues.delete(spot.id);
    const promise=(async()=>{
      for(const query of queries(spot)){
        const rows=await S().search(query,spot.area,'other');
        const unique=new Map(rows.filter(row=>matches(spot,row)).map(row=>[row.poiId,row]));
        if(unique.size>1){issues.set(spot.id,'有多个同名地点，请核对地址');return null;}
        if(!unique.size)continue;
        const poi=await S().resolve(unique.values().next().value);
        if(!matches(spot,poi))continue;
        const result=P().normalizeBindings({[spot.id]:{...poi,match:'exact-name',queriedAt:new Date().toISOString()}})[spot.id];
        if(result)return result;
      }
      return null;
    })().catch(()=>null);
    lookups.set(spot.id,promise);
    const result=await promise;
    if(!result&&lookups.get(spot.id)===promise)lookups.delete(spot.id);
    return result;
  }
  function routePlugins(){
    if(!pluginPromise)pluginPromise=S().load().then(AMap=>new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('ROUTE_PLUGIN_TIMEOUT')),16000);AMap.plugin(['AMap.Driving','AMap.Walking','AMap.Transfer'],()=>{clearTimeout(t);resolve(AMap);});})).catch(error=>{pluginPromise=null;throw error;});
    return pluginPromise;
  }
  function pathsOf(value){
    const paths=[],seen=new Set();
    function visit(node,depth=0){
      if(!node||depth>9||typeof node!=='object'||seen.has(node))return;seen.add(node);
      if(Array.isArray(node)){node.forEach(n=>visit(n,depth+1));return;}
      if(Array.isArray(node.path)){
        const p=node.path.map(point=>Array.isArray(point)?point:
          typeof point?.getLng==='function'&&typeof point?.getLat==='function'?[point.getLng(),point.getLat()]:[point?.lng,point?.lat]);
        if(p.length>1&&p.every(pair=>pair.length===2&&pair.every(Number.isFinite))){paths.push(p);return;}
      }
      for(const key of ['steps','segments','walking','transit','buslines','railway'])if(node[key])visit(node[key],depth+1);
    }visit(value);return paths;
  }
  // Check whether the road ends well short of the POI. Never convert a gap to route time.
  function accessGap(paths,from,to){
    if(!paths.length)return false;
    const offset=(point,poi)=>{
      const [lng,lat]=poi.coordinates;
      return Math.hypot((point[0]-lng)*Math.cos(lat*Math.PI/180),point[1]-lat)*111320;
    };
    return offset(paths[0][0],from)>300||offset(paths.at(-1).at(-1),to)>300;
  }
  async function route(from,to,mode){
    if(!from?.poiId||!to?.poiId||![from,to].every(p=>Array.isArray(p.coordinates)&&p.coordinates.length===2&&p.coordinates.every(Number.isFinite)))return{status:'missing',mode,message:'请先确认两站的地图位置'};
    if(!['walk','drive','public'].includes(mode))return{status:'unavailable',mode,message:'请选择交通方式'};
    if(from.poiId===to.poiId&&from.coordinates.every((v,i)=>v===to.coordinates[i]))return{status:'same',mode,distanceMeters:0,durationSeconds:0,paths:[],source:'same-poi',queriedAt:new Date().toISOString()};
    const key=[mode,from.adcode,to.adcode,from.poiId,to.poiId,from.coordinates.join(','),to.coordinates.join(',')].join('|');
    if(routes.has(key)){
      const prior=routes.get(key),cached=await prior;
      const age=Date.now()-Date.parse(cached.queriedAt);
      if(cached.status!=='ok'||(age>=0&&age<30*60*1000))return cached;
      if(routes.get(key)===prior)routes.delete(key);
      else return route(from,to,mode);
    }
    if(mode==='public'&&from.adcode.slice(0,4)!==to.adcode.slice(0,4))return{status:'unavailable',mode,message:'跨城公共交通需另查城际班次'};
    const promise=(async()=>{
      const AMap=await routePlugins();
      const router=mode==='walk'?new AMap.Walking():mode==='public'?new AMap.Transfer({city:from.city||S().cityFor(from.area),cityd:to.city||S().cityFor(to.area)}):new AMap.Driving({policy:0});
      return new Promise(resolve=>{
        const timer=setTimeout(()=>resolve({status:'unavailable',mode,message:'交通查询超时'}),16000);
        router.search(from.coordinates,to.coordinates,(status,result)=>{
          clearTimeout(timer);const options=mode==='public'?result?.plans:result?.routes;
          const positive=v=>(typeof v==='number'||typeof v==='string')&&Number.isFinite(Number(v))&&Number(v)>0;
          const item=Array.isArray(options)&&options.find(r=>positive(r?.distance)&&positive(r?.time));
          if(status!=='complete'||!item){resolve({status:'unavailable',mode,message:'未查到可用的'+({walk:'步行',drive:'驾车',public:'公交'})[mode]+'方案'});return;}
          const paths=pathsOf(item);
          resolve({status:'ok',mode,distanceMeters:Number(item.distance),durationSeconds:Number(item.time),paths,
            needsAccess:mode!=='public'&&accessGap(paths,from,to),source:'AMap.'+({walk:'Walking',drive:'Driving',public:'Transfer'})[mode],queriedAt:new Date().toISOString()});
        });
      });
    })().catch(()=>({status:'unavailable',mode,message:'地图交通服务暂不可用'}));
    routes.set(key,promise);const result=await promise;if(result.status!=='ok'&&routes.get(key)===promise)routes.delete(key);return result;
  }
  async function recommend(from,to,transport,easy=false){
    if(transport==='drive')return route(from,to,'drive');
    if(transport==='public')return route(from,to,'public');
    const [drive,walking]=await Promise.all([route(from,to,'drive'),route(from,to,'walk')]);
    // Never turn a failed driving query into a multi-hour walking recommendation.
    const withinLimit=!walking.needsAccess&&walking.distanceMeters<=(easy?800:2000)&&walking.durationSeconds<=(easy?900:1800);
    const muchSlower=drive.status==='ok'&&walking.durationSeconds-drive.durationSeconds>600;
    if(walking.status==='same'||(walking.status==='ok'&&withinLimit&&!muchSlower))return{...walking,recommended:true};
    if(drive.status!=='ok'&&walking.status==='ok')return{...drive,message:'未查到驾车方案，步行路线需另行确认'};
    return{...drive,recommended:true};
  }
  const distance=n=>n>=1000?(n/1000).toFixed(1)+' 公里':Math.ceil(n)+' 米';
  const duration=n=>{const min=Math.max(1,Math.ceil(n/60));return min>=60?Math.floor(min/60)+'小时'+(min%60?min%60+'分钟':''):min+'分钟';};
  root.RoamJourneyRouting=Object.freeze({resolveSpot,route,recommend,queries,matches,district,issue:id=>issues.get(id),distance,duration,clear(){routes.clear();lookups.clear();issues.clear();}});
})(window);
