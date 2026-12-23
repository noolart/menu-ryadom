import {bulkRecipes} from './recipe-roll-02.mjs';
import http from 'node:http'; import {spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ingredient,recipes,stores,meals,diets,tags,profiles,equipment,baseEquipment,productDetails,makerLinks} from './data.mjs';
import {buildOffers,plan,replaceMeal,manualChoices,dislikeLabels} from './planner.mjs';
import {catalog,refresh,locate,nearby} from './catalog.mjs';
import {productReferences} from './product-links.mjs';
import {dishArt} from './dish-art.mjs';
import {credits,reading} from './recipe-media.mjs';
import {approvedRecipes} from './approved-recipes.mjs';
const photos=new Map(Object.values(credits).map(p=>[p.url,readFileSync(new URL('./public'+p.url,import.meta.url))]));
const images=new Map(recipes.map(r=>['/dish/'+r.id+'.svg',dishArt(r)]));
const externalRecipes=JSON.parse(readFileSync(new URL('./external-recipes.json',import.meta.url),'utf8'));
const externalPhotos=new Map(externalRecipes.flatMap(r=>/^\/external-photos\/[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp)$/.test(r.image)?[[r.image,{bytes:readFileSync(new URL('./public'+r.image,import.meta.url)),type:'image/'+(r.image.endsWith('png')?'png':r.image.endsWith('webp')?'webp':'jpeg')}]]:[]));
const approvedPhotos=new Map(approvedRecipes.flatMap(r=>{
  const url=r.photo?.url;
  if(!/^\/approved-photos\/[a-z0-9-]+\.(?:jpg|png|webp)$/.test(url??''))return [];
  const type=url.endsWith('.png')?'image/png':url.endsWith('.webp')?'image/webp':'image/jpeg';
  return [[url,{bytes:readFileSync(new URL('./public'+url,import.meta.url)),type}]];
}));
const sourcedPhotos=new Map(recipes.flatMap(r=>{
  const url=r.photo?.url;
  if(!/^\/sourced-photos\/[a-z0-9-]+\.(?:jpg|jpeg|png|webp)$/.test(url??''))return [];
  return [[url,{bytes:readFileSync(new URL('./public'+url,import.meta.url)),type:photoType(url)}]];
}));
function photoType(url){return url.endsWith('.webp')?'image/webp':url.endsWith('.png')?'image/png':'image/jpeg';}
const productMedia=loadProductPhotos();
function loadProductPhotos(){
  let manifest={};
  try { manifest=JSON.parse(readFileSync(new URL('./product-photos.json',import.meta.url),'utf8')); }
  catch(e){if(e.code!=='ENOENT')throw e;}
  const files=new Map(), byStore={pyat:{},vkus:{}};
  for(const chain of Object.keys(byStore))for(const [key,p] of Object.entries(manifest[chain]??{})){
    if(!/^\/product-photos\/[a-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/.test(p.path??'')||!sameShop(chain,p.source))continue;
    try{files.set(p.path,{bytes:readFileSync(new URL('./public'+p.path,import.meta.url)),type:photoType(p.path)});byStore[chain][key]=p;}
    catch(e){if(e.code!=='ENOENT')throw e;}
  }
  return {files,byStore};
}
function sameShop(chain,url){
  try{const u=new URL(url),root=chain==='pyat'?'5ka.ru':'vkusvill.ru';
      return u.protocol==='https:'&&(u.hostname===root||u.hostname.endsWith('.'+root));}catch{return false;}
}
function matchPath(url){
  try{const u=new URL(url);return u.hostname.replace(/^www\./,'')+u.pathname.replace(/\/$/,'');}catch{return '';}
}
function decorateCart(result,chain){
  if(!result.ok)return result;
  for(const line of result.cart){
    if(line.type==='pantry'||line.type==='manual')continue;
    const p=productMedia.byStore[chain][line.key];if(!p)continue;
    const exact=matchPath(p.source)===matchPath(line.url);
    if(exact||line.type==='estimate')line.photo={path:p.path,name:p.name,source:p.source,kind:exact?'exact':'reference'};
  }
  return result;
}
export const uiVersion=14;
const appId=createHash('sha256').update(fileURLToPath(new URL('.',import.meta.url)).toLowerCase()).update(readFileSync(new URL('./public/styles.css',import.meta.url))).update(JSON.stringify(bulkRecipes)).digest('hex').slice(0,20);
const health={app:'menu-ryadom',appId,uiVersion};
const web=Object.fromEntries(Object.entries({'/':'index.html','/recipes':'recipe-book.html','/products':'products.html','/products.js':'products.js','/products.css':'products.css','/recipe-book.js':'recipe-book.js','/recipe-book.css':'recipe-book.css','/app.js':'app.js','/manual-menu.js':'manual-menu.js','/manual-menu.css':'manual-menu.css','/styles.css':'styles.css','/tokens.css':'tokens.css','/base.css':'base.css','/fonts/Unbounded-VF.ttf':'fonts/Unbounded-VF.ttf','/surreal.css':'surreal.css','/surreal.js':'surreal.js','/fonts/samizdat-display/rubikiso/RubikIso-Regular.ttf':'fonts/samizdat-display/rubikiso/RubikIso-Regular.ttf','/fonts/samizdat-display/shantellsans/hand.ttf':'fonts/samizdat-display/shantellsans/hand.ttf','/fonts/samizdat-specimens/golostext/text.ttf':'fonts/samizdat-specimens/golostext/text.ttf','/motion.js':'motion.js','/icon.svg':'icon.svg','/pantry.svg':'pantry.svg','/kitchen-orbit.svg':'kitchen-orbit.svg'}).map(([k,v])=>[k,{type:v.split('.').at(-1),bytes:readFileSync(new URL('./public/'+v,import.meta.url))}]));
const mime={html:'text/html',js:'application/javascript',css:'text/css',svg:'image/svg+xml',gif:'image/gif',ttf:'font/ttf',webp:'image/webp'};
function send(res,code,body,type='application/json',useRecipePhotos=false) {
  res.writeHead(code,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
    'Content-Security-Policy':"default-src 'self'; img-src 'self' https://upload.wikimedia.org https://thumb.wikimedia.org"+(useRecipePhotos?" https://www.themealdb.com https://themealdb.com":"")+"; script-src 'self'; style-src 'self'; connect-src 'self'; frame-src https://www.openstreetmap.org; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"});
  res.end(type==='application/json'?JSON.stringify(body):body);
}
async function body(req) {
  if(!String(req.headers['content-type']??'').startsWith('application/json'))throw Error('Ожидается JSON.');
  let size=0;const bufs=[];
  for await(const b of req){size+=b.length;if(size>64*1024)throw Error('Слишком много данных.');bufs.push(b);}
  const x=JSON.parse(Buffer.concat(bufs).toString('utf8'));if(!x||typeof x!=='object'||Array.isArray(x))throw Error('Некорректный запрос.');
  return x;
}
function chainKey(v){if(v!=='vkus'&&v!=='pyat')throw Error('Выбери магазин.');return v;}
export function createApp(){
  return http.createServer(async(req,res)=>{
    // Loopback only; foreign Host/Origin cannot invoke the local app.
    if(!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(req.headers.host??'')||
       (req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)){
      return send(res,403,{error:'Локальный доступ.'});
    }
    try{
      const u=new URL(req.url,'http://127.0.0.1');
      if(req.method==='GET'){
        if(Object.hasOwn(web,u.pathname)){
          const f=web[u.pathname];return send(res,200,f.bytes,mime[f.type],u.pathname==='/recipes');
        }
        const recipePhoto=approvedPhotos.get(u.pathname)??externalPhotos.get(u.pathname)??sourcedPhotos.get(u.pathname)??productMedia.files.get(u.pathname);
        if(recipePhoto)return send(res,200,recipePhoto.bytes,recipePhoto.type);
        if(photos.has(u.pathname))return send(res,200,photos.get(u.pathname),'image/jpeg');
        if(images.has(u.pathname))return send(res,200,images.get(u.pathname),'image/svg+xml');
        if(u.pathname==='/api/health')return send(res,200,health);
        if(u.pathname==='/api/config')return send(res,200,{uiVersion,dislikeLabels,ingredient,stores,meals,diets,tags,profiles,equipment,baseEquipment,productDetails,makerLinks,productReferences,recipes:recipes.length,approvedCount:recipes.length,approvedPhotoCount:recipes.filter(r=>r.photo?.url).length});
        if(u.pathname==='/api/recipe-photos')return send(res,200,externalRecipes);
        if(u.pathname==='/api/recipes'){
          const onlyApproved=u.searchParams.get('approved')==='1', fresh=u.searchParams.get('fresh')==='1';
          const rows=recipes.filter(r=>(!onlyApproved||r.approved)&&(!fresh||r.id.startsWith('web-roll-')&&r.source)).map(r=>({id:r.id,name:r.name,kind:r.style==='any'?'meat':r.style==='pesc'?'fish':'other',meal:r.meal,min:r.min,description:r.description??'',sourceSummary:r.sourceSummary===true,items:Object.entries(r.items).map(([k,q])=>({key:k,name:ingredient[k][0],qty:q,unit:ingredient[k][1],links:{pyat:productReferences.pyat[k],vkus:productReferences.vkus[k]}})),steps:r.steps,source:r.source??null,reading:reading[r.id]??null,photo:credits[r.id]??r.photo??null,image:credits[r.id]?.url??r.photo?.url??'/dish/'+r.id+'.svg'})).reverse();
          if(onlyApproved)rows.sort((a,b)=>Number(!!b.photo)-Number(!!a.photo));
          return send(res,200,rows);
        }
        if(u.pathname==='/api/catalog')return send(res,200,catalog(chainKey(u.searchParams.get('chain'))));
        if(u.pathname==='/api/products'){
          const chain=chainKey(u.searchParams.get('chain')), current=catalog(chain);
          const offers=Object.values(buildOffers(chain,{live:current.offers}));
          const products=decorateCart({ok:true,cart:offers},chain).cart;
          return send(res,200,{chain,store:stores[chain].name,note:current.note,products});
        }
      }
      if(req.method==='POST'&&u.pathname.startsWith('/api/')){
        const x=await body(req);
        if(u.pathname==='/api/refresh')return send(res,200,refresh(chainKey(x.chain)));
        if(u.pathname==='/api/locate')return send(res,200,await locate(x.address));
        if(u.pathname==='/api/nearby')return send(res,200,await nearby(x.lat,x.lon,x.radius));
        if(u.pathname==='/api/choices'||u.pathname==='/api/plan'||u.pathname==='/api/replace'){
          const chain=chainKey(x.chain), opts={scope:x.scope,manual:x.manual,live:catalog(chain).offers};
          const offers=buildOffers(chain,opts);
          if(u.pathname==='/api/choices')return send(res,200,manualChoices(x.settings,offers,x.meal));
          return send(res,200,{result:decorateCart(u.pathname==='/api/replace'?replaceMeal(x.settings,offers,x.swap):plan(x.settings,offers),chain),offers});
        }
      }
      send(res,404,{error:'Страница не найдена.'});
    }catch(e){if(!res.headersSent)send(res,400,{error:e instanceof SyntaxError?'Внешний источник вернул неожиданные данные.':String(e.message).slice(0,200)});}
  });
}
function bind(server,port){return new Promise((ok,fail)=>{
  const failure=e=>{server.off('listening',ready);fail(e);};
  const ready=()=>{server.off('error',failure);ok(server.address().port);};
  server.once('error',failure);server.once('listening',ready);server.listen(port,'127.0.0.1');
});}
async function probe(port){
  try{const res=await fetch('http://127.0.0.1:'+port+'/api/health',{signal:AbortSignal.timeout(650),redirect:'error'});
    if(!res.ok||!(res.headers.get('content-type')??'').startsWith('application/json'))return false;
    const length=Number(res.headers.get('content-length')); if(length>1024)return false;
    const info=await res.json();return info.app===health.app&&info.appId===health.appId&&info.uiVersion===health.uiVersion;
  }catch{return false;}
}
export async function acquire(preferred=8732){
  const base=Number.isInteger(preferred)&&preferred>=1024&&preferred<=65535?preferred:8732;
  const ports=[base,...Array.from({length:11},(_,i)=>8733+i).filter(p=>p!==base),0];
  for(const port of ports){
    const server=createApp();
    try{return {server,port:await bind(server,port),reused:false};}
    catch(e){if(!['EADDRINUSE','EACCES'].includes(e.code))throw e; if(e.code==='EADDRINUSE'&&await probe(port))return {server:null,port,reused:true};}
  }
  throw Error('Не удалось запустить локальный сервер.');
}
function openBrowser(url){
  if(!process.argv.includes('--open')||process.platform!=='win32'||process.env.MENU_NO_BROWSER==='1')return;
  const child=spawn('explorer.exe',[url],{stdio:'ignore',windowsHide:true,detached:true});
  child.on('error',()=>console.log('Open the link above in your browser.'));child.unref();
}
if(process.argv[1]&&resolve(fileURLToPath(import.meta.url)).toLowerCase()===resolve(process.argv[1]).toLowerCase()){
  try{
    const {server,port,reused}=await acquire(Number(process.env.PORT??8732));
    const url='http://127.0.0.1:'+port+'/';
    console.log((reused?'Already running: ':'Menu Ryadom is ready: ')+url);
    if(server)console.log('Keep this window open while using the app. Ctrl+C stops it.');
    openBrowser(url);
  }catch(e){console.error('Could not start Menu Ryadom:',e.message);process.exitCode=1;}
}
