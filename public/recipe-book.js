
'use strict';
const $=id=>document.getElementById(id);
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const external=u=>{try{const p=new URL(u);return p.protocol==='https:'?p.href:'';}catch{return '';}};
const kind=k=>k==='meat'||k==='fish'?k:'other';
const cap={meat:'Мясо и птица',fish:'Рыба и морепродукты',other:'Другие блюда'};
const safeImage=u=>String(u??'').match(/^\/(?:photos|external-photos|approved-photos|sourced-photos|dish)\/[a-zA-Z0-9._-]+$/)?u:external(u);
const link=(url,caption,cls='')=>external(url)?'<a '+(cls?'class="'+e(cls)+'" ':'')+'href="'+e(external(url))+'" target="_blank" rel="noopener noreferrer">'+e(caption)+' ↗</a>':'';
const normalize=s=>String(s??'').toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9]+/g,' ').trim();
const root=q=>q.length>=5?q.replace(/(?:иями|ами|ями|ому|ыми|ами|ого|ьем|ем|ой|ая|ый|ый|ые|ом|ую|ые|ами|ов|ей|ы|а|и|у|е|ь)$/u,''):q;
const buildBookText=r=>normalize([r.title,r.name,r.originalTitle,r.provider,r.area,r.category,r.keywords,cap[kind(r.kind)],(r.items??[]).map(x=>x.name).join(' ')].filter(Boolean).join(' '));
function displayOrder(rows){
 const groups={meat:[],fish:[],other:[]};
 for(const r of rows)groups[kind(r.kind)].push(r);
 const result=[];
 while(result.length<rows.length)for(const k of ['meat','fish','meat','meat','fish','meat','meat','other'])if(groups[k].length)result.push(groups[k].shift());
 return result;
}
const bookGrid=$('bookGrid'), data={approved:null,web:null,local:null,fresh:null};
let mode='approved', limit=24, seq=0, matched=[];
function media(row,web){
 const src=safeImage(row.image);
 const credit=web?(row.provider??row.attribution??'Сайт-источник'):row.photo?.credit;
 return '<figure>'+(src?'<img src="'+e(src)+'" width="480" height="300" alt="'+e('Блюдо: '+(row.title??row.name))+'" loading="lazy" decoding="async" referrerpolicy="no-referrer">':'')+
 '<div class="image-missing"'+(src?' hidden':'')+'>Фото сейчас недоступно. Его можно открыть в источнике.</div>'+
 '<figcaption>'+(credit?'Фото: '+(link(row.photoSource??row.photo?.source??row.source,credit,'book-image-source')||e(credit))+(row.photo?.licenseName?' · '+(link(row.photo.license,row.photo.licenseName)||e(row.photo.licenseName)):''):(web?'Фото сайта-источника':'Иллюстрация к рецепту'))+'</figcaption></figure>';
}
function webCard(row){
 return '<article class="book-card">'+media(row,true)+'<div class="book-body"><p>'+e(cap[kind(row.kind)])+'</p><h2>'+e(row.title??row.originalTitle)+'</h2>'+
 (row.originalTitle&&row.originalTitle!==row.title?'<p lang="en">'+e(row.originalTitle)+'</p>':'')+
 link(row.source,'Открыть рецепт')+(row.originalSource&&row.originalSource!==row.source?'<p>'+link(row.originalSource,'Первоисточник')+'</p>':'')+'</div></article>';
}
function localCard(row){
 const refs=x=>Object.entries(x.links??{}).map(([k,r])=>link(r.url,k==='pyat'?'Пятёрочка':'ВкусВилл')).filter(Boolean).join(' · ');
 return '<article class="book-card">'+media(row,false)+'<div class="book-body"><p>'+e(cap[kind(row.kind)])+' · '+e(row.min)+' мин</p><h2>'+e(row.name)+'</h2>'+(row.description?'<p>'+e(row.description)+'</p>':'')+(row.source?'<p>'+link(row.source,'Рецепт-источник')+'</p>':'')+
 '<details><summary>'+(row.sourceSummary?'Ингредиенты и подсказки':'Ингредиенты и шаги')+'</summary><ul>'+row.items.map(i=>'<li>'+e(i.name)+' · '+e(i.qty)+' '+e(i.unit)+'<br>'+refs(i)+'</li>').join('')+'</ul><ol>'+
 row.steps.map(step=>'<li>'+e(step)+'</li>').join('')+'</ol></details></div></article>';
}
function render(reset=true){
 if(!data[mode])return;
 const query=normalize($('bookQuery').value).split(' ').filter(Boolean);
 const group=$('bookKind').value;
 const prior=bookGrid.children.length;
 matched=data[mode].filter(r=>(!group||kind(r.kind)===group)&&(!$('bookExternalOnly').checked||!!r.source)&&query.every(w=>r.search.includes(w)||r.search.includes(root(w))));
 const n=matched.length;
 $('bookStatus').textContent=n?'Найдено: '+n+(n>limit?' · показано '+limit:''):'Ничего не найдено. Попробуй другое название или категорию.';
 $('bookMore').hidden=n<=limit;$('bookShowAll').hidden=n<=limit;
 const html=matched.slice(reset?0:prior,limit).map(mode==='web'?webCard:localCard).join('');
 if(reset)bookGrid.innerHTML=html;else bookGrid.insertAdjacentHTML('beforeend',html);
}
async function select(next){
 const thisSeq=++seq;
 mode=next; limit=24;
 $('bookApproved').setAttribute('aria-pressed',mode==='approved');
 $('bookWeb').setAttribute('aria-pressed',mode==='web');
 $('bookLocal').setAttribute('aria-pressed',mode==='local');
 $('bookFresh').setAttribute('aria-pressed',mode==='fresh');
 bookGrid.replaceChildren();$('bookMore').hidden=true;$('bookShowAll').hidden=true;
 $('bookStatus').textContent='Открываю коллекцию…';
 try{
  if(!data[next]){
    const res=await fetch('/api/'+(next==='web'?'recipe-photos':next==='approved'?'recipes?approved=1':next==='fresh'?'recipes?fresh=1':'recipes'),{signal:AbortSignal.timeout(6000)});
    if(!res.ok)throw Error('Не удалось загрузить книгу. Обнови страницу или перезапусти Start.cmd.');
    const rows=await res.json(); if(!Array.isArray(rows))throw Error('Коллекция недоступна.');
    data[next]=(next==='web'?displayOrder(rows):rows).map(r=>({...r,search:buildBookText(r)}));
  }
  if(thisSeq!==seq)return;
  $('bookCount').textContent=data[next].length;$('bookProtein').textContent=data[next].filter(r=>r.kind==='meat'||r.kind==='fish').length+' с мясом или рыбой';
  if(thisSeq===seq)render();
 }catch(err){if(thisSeq===seq)$('bookStatus').textContent=err.message;}
}
bookGrid.addEventListener('error',({target})=>{
 if(target.tagName!=='IMG')return;
 target.hidden=true;target.nextElementSibling.hidden=false;
},true);
$('bookQuery').addEventListener('input',()=>{limit=24;render();});
$('bookKind').addEventListener('change',()=>{limit=24;render();});
$('bookExternalOnly').addEventListener('change',()=>{limit=24;render();});
$('bookApproved').addEventListener('click',()=>select('approved'));
$('bookWeb').addEventListener('click',()=>select('web'));
$('bookLocal').addEventListener('click',()=>select('local'));
$('bookFresh').addEventListener('click',()=>select('fresh'));
$('bookMore').addEventListener('click',()=>{limit+=24;render(false);});
$('bookShowAll').addEventListener('click',()=>{limit=matched.length;render(false);});
const collection=new URLSearchParams(location.search).get('collection');
select(['local','fresh'].includes(collection)?collection:'approved');
