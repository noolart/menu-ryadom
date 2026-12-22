
const tones={oats:'#d5a96c',milk:'#f2e7ca',eggs:'#efb439',apple:'#bb5354',curd:'#f1debe',rice:'#ead0a5',buck:'#a26344',pasta:'#e9aa4d',chicken:'#c87c44',turkey:'#ba704d',fish:'#df9d8a',potatoes:'#edc074',carrot:'#ee8347',onion:'#dbc6ab',cabbage:'#829a56',frozen:'#719261',tomatoes:'#b54b3e',lentils:'#bb784c',beans:'#7a3a43',bread:'#b67a46',banana:'#e6c369',flour:'#efdab6',cucumber:'#538953',yogurt:'#f4e3cd',mushroom:'#a88877',pepper:'#bf5542',cheese:'#e4ae59',smetana:'#efdfc3',garlic:'#ecd9b2',dill:'#4c7b50',walnut:'#b18353',lavash:'#dda962',soy:'#683e33',lemon:'#ecd062',sesame:'#d8c8a9',roundrice:'#e0bd8e',tuna:'#c78779',chickpea:'#cda665',coconut:'#f1e1c4'};
const swatches=[['#edb68d','#db9d7c','#6d302c'],['#b9bd8f','#858e69','#444e37'],['#d9b8a7','#c19088','#6a4147'],['#dada9d','#c2ad66','#4e5733'],['#c8bacf','#a59cbb','#55476a'],['#e1ba80','#c99462','#684834']];
const ink='#4c302d';
const mainSpices=new Set(['oil','maggi','teriyaki','mustard','paprika','adjika','khmeli','soy','honey','greentea','curry','cinnamon']);
const grains=new Set(['oats','rice','roundrice','buck','lentils','sesame']);
const fillets=new Set(['chicken','turkey','fish','tuna']);
export function dishArt(recipe){
 let seed=[...recipe.id].reduce((a,c)=>(Math.imul(a,31)+c.charCodeAt(0))>>>0,5533);
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const n=(v)=>Number(v.toFixed(1));
 const fac=(a,b)=>a+(b-a)*rand();
 const rgb=swatches[Math.floor(rand()*swatches.length)];
 const family=recipe.family??'';
 const style=/soup|stew/.test(family)?'bowl':/wrap|toast|flat|sandwich/.test(family)?'board':/oven|bake|pie|casserole|gratin/.test(family)?'bake':/salad|jar|oats|mug|curry/.test(family)?'bowl':/wok|pan|skillet|griddle|egg/.test(family)?'pan':'plate';
 const q=recipe.items, ingredients=Object.entries(q).filter(([k])=>!mainSpices.has(k)).sort((a,b)=>(b[0]==='eggs'?b[1]*50:b[1])-(a[0]==='eggs'?a[1]*50:a[1])).slice(0,8);
 const round=(w,cx,cy,fill,extra='')=>'<ellipse cx="'+n(cx)+'" cy="'+n(cy)+'" rx="'+n(w)+'" ry="'+n(w*.78)+'" fill="'+fill+'" '+extra+'/>';
 const group=(x,y,r,s)=>'<g transform="translate('+n(x)+' '+n(y)+') rotate('+n(r)+')">'+s+'</g>';
 const noise=Array.from({length:110},()=>'<path d="M'+n(fac(0,480))+' '+n(fac(0,300))+'h'+n(fac(1,8))+'" opacity="'+fac(.045,.15).toFixed(2)+'"/>').join('');
 const stroke='stroke="'+ink+'" stroke-opacity=".46" stroke-width="1.2" stroke-linejoin="round"';
 const foodShape=(k,c,size)=>{
  if(fillets.has(k))return '<path d="M-15-6Q-8-16 7-11q10 2 12 13-1 9-17 10-17 2-17-12Z" fill="'+c+'" '+stroke+'/><path d="M-11-3l11-6M-5 3l15-9m-6 13 10-5" fill="none" stroke="#743e2c" opacity=".58" stroke-linecap="round" stroke-width="1.5"/><path d="M-12 4q8 6 14 4" fill="none" stroke="#efb981" stroke-opacity=".9"/>';
  if(k==='eggs')return '<path d="M-17 0q1-14 17-13 12 1 17 10 5 10-6 14-14 6-24 0-5-3-4-11Z" fill="#fff2cf" '+stroke+'/><circle cx="2" cy="0" r="7" fill="'+c+'" stroke="#b8772d" stroke-width=".7"/><path d="M-1 -3q3-3 6 0" fill="none" stroke="#ffe483" stroke-linecap="round"/>';
  if(k==='pasta')return '<path d="M-8-5h14l4 4-5 6H-9l-3-5Z" fill="'+c+'" '+stroke+'/><path d="M-8-3h10M-8 0h11m-10 3H3" fill="none" stroke="#ad6936" opacity=".55" stroke-width=".7"/>';
  if(k==='lavash'||k==='bread')return '<path d="M-31-7q13-19 35-11 20 7 28 24l-4 9-56-1q-7-10-3-21Z" fill="'+c+'" '+stroke+'/><path d="M-30 4q16 4 22-4q18 5 36 11M-20-4l4-1m6-6h5m8 7 7 2m4 8h7" fill="none" stroke="#825237" opacity=".68" stroke-linecap="round"/>';
  if(k==='cucumber'||k==='lemon')return '<ellipse rx="10" ry="7" fill="'+c+'" '+stroke+'/><ellipse rx="7.5" ry="5.6" fill="'+(k==='lemon'?'#f7d990':'#aeb867')+'"/><path d="M-4 0h8M0-3v6" stroke="#f4e1b0" stroke-width=".9"/>';
  if(k==='mushroom')return '<path d="M-8-2Q-8-11 0-11T8-2Q7 2 4 2v7h-7V2q-4 0-5-4Z" fill="'+c+'" '+stroke+'/><path d="M-5-2h10" stroke="#e0b596" stroke-width="1.2"/>';
  if(k==='tomatoes'||k==='pepper'||k==='apple')return '<path d="M-9-5Q2-9 10-1L6 7q-9 2-15-6Z" fill="'+c+'" '+stroke+'/><path d="M-5-3q4 4 10 3" fill="none" stroke="#eca87f" opacity=".8"/>';
  if(k==='potatoes'||k==='carrot'||k==='cheese')return '<path d="M-9-4-4-9l11 1 5 8-7 7-9-1Z" fill="'+c+'" '+stroke+'/><path d="M-8-3 3-4l5 4M3-4l4-4" fill="none" stroke="#ffe3ad" stroke-opacity=".68" stroke-width="1.3"/>';
  if(k==='dill'||k==='cabbage'||k==='frozen')return '<path d="M-9 5Q-5-9 9-5q1 10-18 10Z" fill="'+c+'" '+stroke+'/><path d="M-8 5 6-4" stroke="#d4c77c" opacity=".7" stroke-width=".8"/>';
  return round(size,0,0,c,'stroke="'+ink+'" stroke-opacity=".28" stroke-width=".75"');
 };
 let place='';
 ingredients.forEach(([k],i)=>{
  const c=tones[k]??'#b4a57b'; const isGrain=grains.has(k), isBig=fillets.has(k)||k==='lavash'||k==='bread';
  const theta=2*Math.PI*i/ingredients.length-.8;
  const count=isGrain?31:isBig?6:k==='eggs'?Math.max(1,Math.min(3,Math.round(q.eggs))):i>=5?9:15;
  for(let j=0;j<count;j++){
   const mx=style==='bowl'?45:56,my=style==='bowl'?27:33;
   const cx=240+Math.cos(theta)*mx,cy=150+Math.sin(theta)*my;
   const x=cx+fac(isBig?-26:-38,isBig?26:38),y=cy+fac(-23,23);
   place+=group(x,y,k==='lavash'?fac(20,50):fac(-66,70),foodShape(k,c,fac(isGrain?1.4:3,isGrain?3.7:7)));
  }
 });
 const cloth=group(430,218,-23,'<rect x="-47" y="-69" width="70" height="175" rx="3" fill="'+rgb[2]+'" opacity=".65"/><path d="M-44-64v164m63-164v164m-52-161v158m41-158v158" stroke="#fae2ad" opacity=".5" stroke-dasharray="2 3" fill="none"/>');
 const fork=group(393,108,14,'<path d="M0 22v97m-7-111 1 23q6 8 12 0l1-23M0 8v22" stroke="'+ink+'" stroke-width="2.1" stroke-linecap="round" fill="none"/><path d="M1 43v65" stroke="#fff1cd" stroke-width=".85"/>');
 const rim=style==='pan'?'<path d="M333 127l78-30q16-2 17 8-3 7-11 10l-76 25Z" fill="#524246" '+stroke+'/>':'';
 const tray=style==='board'||style==='bake';
 const vessel=rim+(tray?'<rect x="116" y="58" width="248" height="185" rx="'+(style==='bake'?31:43)+'" fill="'+(style==='bake'?'#a56349':'#b57f54')+'" '+stroke+'/><rect x="128" y="69" width="224" height="162" rx="29" fill="'+(style==='bake'?'#d18b57':'#d6a36d')+'" stroke="#eed5a6" stroke-opacity=".7" stroke-width="1.5"/><path d="M147 87h182m-179 125h173" stroke="#805537" opacity=".3" stroke-width="2"/>':round(style==='bowl'?116:127,240,150,style==='pan'?'#594347':'#efe0b9','stroke="'+ink+'" stroke-opacity=".68" stroke-width="1.5"')+
 round(style==='bowl'?102:114,240,150,'none','stroke="'+(style==='pan'?'#956951':rgb[2])+'" stroke-width="2" stroke-opacity=".68" stroke-dasharray="'+(style==='pan'?'9 5':'1 3')+'"')+
 round(style==='bowl'?90:99,240,150,style==='pan'?'#76554a':style==='bowl'&&(q.tomatoes||recipe.items.curry)?'#c57754':'#f1deb1','stroke="#9a6748" stroke-opacity=".55" stroke-width="1.2"'));
 const clipped='<clipPath id="serving"><ellipse cx="240" cy="150" rx="'+(tray?113:style==='bowl'?89:101)+'" ry="'+(tray?77:style==='bowl'?67:75)+'"/></clipPath>';
 const arrows='<g stroke="'+ink+'" fill="none" opacity=".4"><path d="M24 24h45m-45 0v15m432 222h-45m45 0v-15M33 251h38m-19-9v18"/><circle cx="428" cy="42" r="16"/><path d="M428 21v42m-21-21h42"/></g>';
 return '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="300" viewBox="0 0 480 300"><defs><linearGradient id="mat" x2="1" y2="1"><stop stop-color="'+rgb[0]+'"/><stop offset="1" stop-color="'+rgb[1]+'"/></linearGradient><pattern id="grid" width="14" height="14" patternUnits="userSpaceOnUse"><path d="M14 0H0V14" fill="none" stroke="#fff4d2" stroke-opacity=".13"/></pattern>'+clipped+'</defs><rect width="480" height="300" fill="url(#mat)"/><rect width="480" height="300" fill="url(#grid)"/><g stroke="#402525">'+noise+'</g>'+arrows+cloth+fork+round(132,244,161,'#482b2c','opacity=".19"')+vessel+'<g clip-path="url(#serving)">'+place+'</g></svg>';
}
