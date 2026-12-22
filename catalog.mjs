import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {ingredient,sourceURL} from './data.mjs';
import {norm,price} from './planner.mjs';
import {pyatSnapshot,pyatCheckedOn} from './pyat-prices.mjs';
const exec=promisify(execFile), ua='MenuRyadom/1.0 (desktop meal planner; user-initiated maps)';
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const minutes=60e3;
const storesState={
  pyat:{offers:pyatSnapshot,state:'idle',snapshotDate:pyatCheckedOn,note:'Ориентировочные демонстрационные цены; наличие не проверено. Можно внести свою цену.'},
  vkus:{offers:{},state:'idle',note:'Можно обновить цены с публичных карточек товаров.'}
};

export async function getPublic(url,maxSeconds=10) {
  const u=new URL(url);
  const allow=['vkusvill.ru','nominatim.openstreetmap.org','ovp.dresel.systems','maps.vk.com','photon.komoot.io'];
  if(u.protocol!=='https:'||u.port||!allow.includes(u.hostname))throw Error('Источник не поддерживается.');
  try {
    // No browser impersonation, redirect, cookies, or retries past an access denial.
    const {stdout}=await exec(process.platform==='win32'?'curl.exe':'curl',
      ['--silent','--show-error','--proto','=https','--max-time',String(maxSeconds),
       '--user-agent',ua,'--write-out','\n%{http_code}','--',u.href],
      {encoding:'utf8',timeout:(maxSeconds+2)*1000,maxBuffer:4*1024*1024,windowsHide:true});
    const last=stdout.lastIndexOf('\n'), status=Number(stdout.slice(last+1));
    if(status!==200){const e=Error('Источник вернул HTTP '+status);e.status=status;throw e;}
    return stdout.slice(0,last);
  }catch(e){if(e.status)throw e;throw Error('Источник не ответил или сеть недоступна.');}
}
export function parseProduct(html,expected,pack,clock=()=>new Date()) {
  const isType=(v,t)=>[v].flat().some(x=>String(x).split('/').at(-1)===t);
  const pick=(v)=>Array.isArray(v)?v.flatMap(pick):!v||typeof v!=='object'?[]:
    isType(v['@type'],'Product')?[v]:pick(v['@graph']);
  for(const m of html.matchAll(/<script\b(?=[^>]*\btype\s*=\s*['"]application\/ld\+json['"])[^>]*>([\s\S]*?)<\/script\s*>/gi)){
    let prods;try{prods=pick(JSON.parse(m[1].trim()));}catch{continue;}
    for(const p of prods)for(const offer of [p.offers].flat()){
      if(!offer||offer.priceCurrency!=='RUB')continue;
      if(offer.url) {
        try{const u=new URL(offer.url,expected), w=new URL(expected);
          if(u.hostname!==w.hostname||u.pathname.replace(/\/$/,'')!==w.pathname.replace(/\/$/,''))continue;
        }catch{continue;}
      }
      const state=/\/(?:OutOfStock|SoldOut|Discontinued)$/i.test(String(offer.availability))?'no':'public';
      const n=Number(String(offer.price??'').replace(',','.'));
      if(state!=='no'&&(!Number.isFinite(n)||n<=0||n>1e5))continue;
      return {type:'public',state,price:state==='no'?null:price(n),pack,time:clock().toISOString(),
        publicAvailable:/\/InStock$/i.test(String(offer.availability)),
        product:String(p.name??'').slice(0,120),url:expected};
    }
  }
  return null;
}
export function catalog(chain) {
  const x=storesState[chain];if(!x)throw Error('Неизвестный магазин.');
  const fresh=(o)=>Date.now()-Date.parse(o.time)<12*60*minutes;
  const offers=Object.fromEntries(Object.entries(x.offers).filter(([,o])=>o.type==='snapshot'||fresh(o)));
  return {...x,offers,readable:Object.keys(offers).length};
}
export function refresh(chain) {
  const x=storesState[chain];
  if(!x)throw Error('Неизвестный магазин.');
  if(chain==='pyat'||x.state==='loading'||Date.now()<(x.retryAt??0))return catalog(chain);
  const keys=Object.keys(ingredient).filter(k=>ingredient[k][6]);
  const start=Date.now();x.checked=0;x.expected=keys.length;x.errors=0;x.state='loading';
  x.note='Читаю публичные карточки ВкусВилла. Остатки конкретной точки не проверяются.';
  x.retryAt=start+15*minutes;
  (async()=>{
    for(const k of keys){
      const url=sourceURL(chain,k);
      try{
        const html=await getPublic(url,8), item=parseProduct(html,url,ingredient[k][4]);
        if(item)x.offers[k]=item; else x.errors++;
      }catch(e){
        x.errors++;
        if([401,403,429].includes(e.status)){
          x.state='blocked';x.retryAt=Date.now()+60*minutes;
          x.note='Сайт ограничил доступ (HTTP '+e.status+'). Автозагрузка приостановлена; прошлые цены отмечены временем.';
          return;
        }
        if(x.checked<3&&x.errors>=3){x.state='error';x.note='Не удалось подключиться к каталогу. Можно планировать по оценкам или ввести цены.';return;}
      }
      x.checked++;
      if(x.checked<keys.length)await sleep(1100);
    }
    x.state=x.errors?'partial':'ready';x.finishedAt=new Date().toISOString();
    x.note=x.errors?'Не все карточки прочитались. Непроверенные цены отмечены отдельно.':
      'Публичные цены обновлены. Это не остатки выбранного магазина и не цена доставки до адреса.';
  })().catch(()=>{
    x.state='error';x.note='Не удалось обновить каталог.';
  });
  return catalog(chain);
}

const geoCache=new Map(), shopCache=new Map();
let geoQueue=Promise.resolve(), mapQueue=Promise.resolve(),lastGeo=0,lastPhoton=0,lastMap=0;
function keep(map,key,value){if(map.size>=60)map.delete(map.keys().next().value);map.set(key,{value,ts:Date.now()});}
function recall(map,key,ttl){const e=map.get(key);return e&&Date.now()-e.ts<ttl?e.value:undefined;}
const moscowBox=[36.75,56.04,38.04,55.12]; // west, north, east, south; Moscow and outskirts
export const validMoscow=(lat,lon)=>Number.isFinite(lat)&&Number.isFinite(lon)&&
 lat>=moscowBox[3]&&lat<=moscowBox[1]&&lon>=moscowBox[0]&&lon<=moscowBox[2];

export function cleanAddress(address){
 return String(address??'').trim().replace(/^(?:г(?:ород)?\.?\s*)?москва\s*[, ]*|[, ]+москва$/gi,'')
   .replace(/^(?:магазин\s+)?(?:пят[её]рочка|вкусвилл)[ ,:]+/i,'')
   .replace(/(^|[ ,])(?:д(?:ом)?\.?)(?=\s*\d)/gi,'$1').replace(/(^|[ ,])ул\s*\.\s*/gi,'$1')
   .replace(/^(?:м\.\s*|станция метро\s+)/i,'метро ').replace(/[\s,]+(?:корпус|корп\.?|к\.?)\s*(\d+)/gi,' к$1')
   .replace(/[\s,]+(?:строение|стр\.?)\s*(\d+)/gi,' с$1').replace(/\s+/g,' ').replace(/\s+,/g,',').trim();
}
function houseKey(v){return norm(v).replace(/корпус|корп/g,'к').replace(/строение|стр/g,'с').replace(/\s/g,'');}
export function streetKey(v){return norm(v).split(' ').filter(z=>!['ул','улица','проспект','просп','пр','переулок','пер','проезд','бул','бульвар','шоссе','ш','набережная','наб','площадь','пл','аллея','тупик'].includes(z)).join(' ');}
export async function locate(address) {
  const str=String(address??'').trim();
  if(str.length<3||str.length>140)throw Error('Введи улицу, дом или ориентир в Москве.');
  const coords=str.match(/^(\d{2}\.\d+)[,; ]+\s*(\d{2}\.\d+)$/);
  if(coords){const [lat,lon]=coords.slice(1).map(Number);if(!validMoscow(lat,lon))throw Error('Координаты вне Москвы.');return [{lat,lon,label:'Точка по координатам '+lat+', '+lon,match:true,kind:'coordinates'}];}
  const clean=cleanAddress(str), key=norm(str), cached=recall(geoCache,key,24*60*minutes);if(cached)return cached;
  const call=geoQueue.catch(()=>{}).then(async()=>{
    const early=recall(geoCache,key,24*60*minutes);if(early)return early;
    const wanted=clean.match(/(?:^|[ ,])(\d+[а-яa-z]?(?:[/]\d+)?(?:\s+[кс]\d+)?)$/i)?.[1];
    const inputStreet=wanted?clean.slice(0,-wanted.length).replace(/[ ,]+$/g,''):'';
    const keyStreet=streetKey(inputStreet); const typedStreet=/(?:^|[ ,])(?:ул\.|улица)(?=\s)/i.test(str); const typedSquare=/(?:^|[ ,])(?:пл\.|площадь)(?=\s)/i.test(str);
    const found=new Map();
    async function read(q){
      await sleep(Math.max(0,lastGeo+1200-Date.now()));lastGeo=Date.now();
      const params=new URLSearchParams({q,format:'jsonv2',limit:'8',addressdetails:'1',countrycodes:'ru',bounded:'1',viewbox:moscowBox.join(','),'accept-language':'ru'});
      const result=JSON.parse(await getPublic('https://nominatim.openstreetmap.org/search?'+params,8));
      for(const x of result){
        const lat=Number(x.lat),lon=Number(x.lon),a=x.address??{};
        if(!validMoscow(lat,lon)||![a.city,a.state,a.municipality,a.city_district,...String(x.display_name??'').split(',')].some(z=>String(z??'').trim()==='Москва'))continue;
        const street=a.road??a.pedestrian??a.square??a.residential,house=a.house_number;
        const rightStreet=!!keyStreet&&keyStreet===streetKey(street)&&(!typedStreet||(!a.square&&!/(?:^| )площадь(?: |$)/i.test(street??'')))&&(!typedSquare||!!a.square||/(?:^| )площадь(?: |$)/i.test(street??''));
        const rightNumber=!!wanted&&houseKey(wanted)===houseKey(house);
        const sameBuilding=!!wanted&&houseKey(house).startsWith(houseKey(wanted))&&/^[кс]\d/.test(houseKey(house).slice(houseKey(wanted).length));
        const short=street&&house?street+', '+house+(a.suburb?', '+a.suburb:''):'';
        const label=short||String(x.display_name??'').slice(0,200);
        const k=norm(short)||lat.toFixed(5)+','+lon.toFixed(5);
        const score=rightStreet?rightNumber?4:sameBuilding?3:2:0;
        if(!found.has(k))found.set(k,{lat,lon,label,house:house??'',match:score===4,score,kind:house?'house':x.addresstype??''});
      }
    }
    let firstError=null;
    try{await read('Москва, '+clean);}catch(e){if([401,403,429].includes(e.status))throw e;firstError=e;}
    if(!firstError&&wanted&&![...found.values()].some(p=>p.match)){
      const alt=inputStreet+(keyStreet===norm(inputStreet)?' улица':'')+' '+wanted;
      if(alt!==clean)try{await read('Москва, '+alt);}catch(e){if([401,403,429].includes(e.status)&&!found.size)throw e;}
    }
    if(!found.size||wanted&&![...found.values()].some(p=>p.score>=2)){
      try{
        await sleep(Math.max(0,lastPhoton+1500-Date.now()));lastPhoton=Date.now();
        const p=new URLSearchParams({q:clean+', Москва',limit:'8',lat:'55.7558',lon:'37.6176',bbox:[moscowBox[0],moscowBox[3],moscowBox[2],moscowBox[1]].join(',')});
        const doc=JSON.parse(await getPublic('https://photon.komoot.io/api/?'+p,7));
        for(const x of doc.features??[]){
          const a=x.properties??{}, [lon,lat]=x.geometry?.coordinates??[]; if(!validMoscow(lat,lon)||!['Москва', 'Moscow'].some(v=>[a.city,a.state,a.county].includes(v)))continue;
          const street=a.street??(a.type==='street'?a.name:''), house=a.housenumber??'';
          const same=!!keyStreet&&streetKey(street)===keyStreet, exact=!!wanted&&same&&houseKey(wanted)===houseKey(house);
          if(wanted&&!same)continue;
          const label=(street&&house?street+', '+house:a.name??street)+(a.district?', '+a.district:'');if(!label)continue;
          const k=norm(label);if(!found.has(k))found.set(k,{lat,lon,label:label.slice(0,200),house,match:exact,score:exact?4:same?2:0,kind:a.type??'',provider:'Photon'});
        }
      }catch(e){if(!found.size&&firstError)throw firstError;}
    }
    if(!found.size&&firstError)throw firstError;
    let valid=[...found.values()].sort((a,b)=>b.score-a.score||Number(!!b.house)-Number(!!a.house));
    if(wanted){if(valid.some(p=>p.match))valid=valid.filter(p=>p.match);else if(valid.some(p=>p.score>=2))valid=valid.filter(p=>p.score>=2);}
    const result=valid.slice(0,8).map(({score,...v})=>v);
    if(result.length)keep(geoCache,key,result);return result;
  });
  geoQueue=call;return call;
}
export function distance(lat,lon,bLat,bLon) {
  const rad=x=>x*Math.PI/180;
  const a=Math.sin(rad(bLat-lat)/2)**2+Math.cos(rad(lat))*Math.cos(rad(bLat))*Math.sin(rad(bLon-lon)/2)**2;
  return Math.round(6371000*2*Math.asin(Math.min(1,Math.sqrt(Math.max(0,a)))));
}
export function nearby(lat,lon,radius){const p=mapQueue.catch(()=>{}).then(()=>nearbyCore(lat,lon,radius));mapQueue=p;return p;}
async function nearbyCore(lat,lon,radius) {
  if(!validMoscow(lat,lon)||![600,1000,1500,2500,4000].includes(radius))throw Error('Нужны координаты Москвы и допустимый радиус.');
  const key=[lat.toFixed(5),lon.toFixed(5),radius].join(','); const cached=recall(shopCache,key,15*minutes);
  if(cached)return cached;
  await sleep(Math.max(0,lastMap+3500-Date.now()));
  lastMap=Date.now();
  const around='(around:'+radius+','+lat.toFixed(6)+','+lon.toFixed(6)+')';
  const reg='~"Вкус[Вв]илл|Пят[её]рочка|VkusVill|Pyaterochka",i';
  const query='[out:json][timeout:10];(nwr'+around+'["shop"~"supermarket|convenience"]["name"'+reg+'];nwr'+around+'["shop"~"supermarket|convenience"]["brand"'+reg+'];);out center;';
  const params=new URLSearchParams({data:query});
  const read=async(url)=>JSON.parse(await getPublic(url+'?'+params,12));
  const checked=async url=>{const doc=await read(url);if(!Array.isArray(doc.elements)||(doc.remark&&/error|timed out/i.test(doc.remark)))throw Error('Карта не закончила поиск; попробуй меньший радиус.');return doc;};
  let doc;
  try {doc=await checked('https://ovp.dresel.systems/api/interpreter');}
  catch(e) {
    if([401,403,429].includes(e.status))throw e;
    doc=await checked('https://maps.vk.com/osm/tools/overpass/api/interpreter');
  }
  if(!Array.isArray(doc.elements))throw Error('Карта не вернула список точек.');
  if(doc.remark&&/error|timed out/i.test(doc.remark))throw Error('Карта не закончила поиск; попробуй меньший радиус.');
  const seen=new Set(), results=[];
  for(const x of doc.elements){
    const t=x.tags??{}, n=norm((t.brand??'')+' '+(t.name??''));
    const chain=/(вкусвилл|vkusvill)/.test(n)?'vkus':/(пятерочка|pyaterochka)/.test(n)?'pyat':null;
    const la=Number(x.lat??x.center?.lat), lo=Number(x.lon??x.center?.lon);
    if(!chain||!validMoscow(la,lo)||!['node','way','relation'].includes(x.type)||!Number.isSafeInteger(x.id))continue;
    const away=distance(lat,lon,la,lo);if(away>radius+40)continue;
    const addr=t['addr:full']||[t['addr:street']||t['contact:street']||t['addr:place'],
      t['addr:housenumber']||t['contact:housenumber']].filter(Boolean).join(', ');
    const unique=chain+'|'+(addr||la.toFixed(4)+','+lo.toFixed(4));if(seen.has(unique))continue;seen.add(unique);
    results.push({chain,id:x.type+'/'+x.id,label:String(t.name??t.brand??'').slice(0,100),
      address:String(addr??'').slice(0,130),distance:away,lat:la,lon:lo,
      map:'https://www.openstreetmap.org/'+x.type+'/'+x.id});
  }
  results.sort((a,b)=>a.distance-b.distance);
  const value={stores:['pyat','vkus'].flatMap(c=>results.filter(x=>x.chain===c).slice(0,24)).sort((a,b)=>a.distance-b.distance),updatedAt:doc.osm3s?.timestamp_osm_base??null};
  keep(shopCache,key,value);return value;
}
