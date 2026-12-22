(() => {
  const by=id=>document.getElementById(id);
  const option=(value,text)=>new Option(text,value);
  window.createMenuPicker=({settings,mealNames,invalidate,choices,replace})=>{
    const dlg=by('menu-picker'), rows=by('picker-rows'), note=by('picker-status'), day=by('picker-day'), meal=by('picker-meal'), search=by('picker-search'), save=by('picker-save'), summary=by('manual-pins');
    const fixed=new Map();
    let mode, card, pending=new Map(), recipes=[], version=0, focus, busy=false;
    const key=(d,m)=>d+'-'+m;
    const normalize=s=>String(s??'').toLocaleLowerCase('ru').replace(/ё/g,'е').trim();
    const pins=()=>{
      const s=settingsSafe();
      return [...fixed.values()].filter(z=>z.day<=s.days&&s.meals.includes(z.meal)).map(({day,meal,id})=>({day,meal,id}));
    };
    // Read form slots directly here to avoid recursing through app settings → pins.
    const settingsSafe=()=>({days:Number(by('days').value),meals:[...document.querySelectorAll('input[name=meal]:checked')].map(e=>e.value)});
    const summaryText=()=>{const n=pins().length; summary.textContent=n?'Выбрано вручную: '+n+'. Остальные блюда подберутся автоматически.':'';};
    function render(){
      const hosts=mode==='breakfasts'?Array.from({length:Number(day.options.length)},(_,i)=>[i+1,'breakfast']):[[Number(day.value),meal.value]];
      const q=normalize(search.value);
      const hits=recipes.filter(r=>normalize(r.name).includes(q));
      rows.replaceChildren();
      for(const [d,m] of hosts){
        const id=key(d,m), selected=pending.get(id)?.id;
        const list=[...hits];
        const keep=recipes.find(r=>r.id===selected)??pending.get(id);
        if(keep&&!list.some(r=>r.id===selected))list.unshift(keep);
        const label=document.createElement('label');
        label.className='field';
        label.append(mode==='breakfasts'?'Завтрак · день '+d:'Блюдо');
        const select=document.createElement('select');
        select.append(option('',mode==='replace'?'Выбери рецепт':'Подобрать автоматически'));
        for(const r of list)select.append(option(r.id,r.name+' · '+r.min+' мин'));
        select.value=selected??'';
        select.addEventListener('change',()=>{
          const recipe=recipes.find(r=>r.id===select.value)??(keep?.id===select.value?keep:null);
          if(recipe)pending.set(id,{...recipe,meal:m,day:d});else pending.delete(id);
          save.disabled=mode==='replace'&&!recipe;
        });
        label.append(select);rows.append(label);
      }
      note.textContent=hits.length?'Подходит рецептов: '+hits.length:recipes.length?'По этому запросу ничего не найдено.':'Нет рецептов под текущие ограничения.';
      save.disabled=mode==='replace'&&!pending.has(key(day.value,meal.value));
    }
    async function load(){
      const rev=++version;
      note.textContent='Подбираю список рецептов…';save.disabled=true;rows.replaceChildren();recipes=[];
      try{
        const next=await choices(meal.value,card);
        if(rev!==version||!dlg.open)return;
        recipes=next;render();
      }catch(e){if(rev===version&&dlg.open){note.textContent=e.message;save.disabled=true;}}
    }
    function open(which,selectedCard){
      if(dlg.open)return;
      const s=settingsSafe();
      if(!Number.isInteger(s.days)||s.days<1||s.days>7){by('days').reportValidity();by('days').focus();return;}
      if(which==='breakfasts'&&!s.meals.includes('breakfast')){
        const check=document.querySelector('input[name=meal][value=breakfast]');
        check.checked=true;check.dispatchEvent(new Event('change',{bubbles:true}));
        s.meals.unshift('breakfast');
      }
      if(!s.meals.length){by('formNote').textContent='Отметь хотя бы один приём пищи.';return;}
      mode=which;card=selectedCard;focus=null;pending=mode==='replace'?new Map():new Map(fixed);search.value='';busy=false;
      day.replaceChildren(...Array.from({length:s.days},(_,i)=>option(String(i+1),'День '+(i+1))));
      meal.replaceChildren(...s.meals.map(m=>option(m,mealNames[m])));
      if(card){day.value=card.dataset.day;meal.value=card.dataset.meal;}
      if(mode==='breakfasts')meal.value='breakfast';
      by('picker-slot').hidden=mode!=='single';
      by('picker-title').textContent=mode==='breakfasts'?'Выбрать завтраки на все дни':'Выбрать блюдо самому';
      by('picker-guide').textContent=mode==='breakfasts'?'Выбери отдельный завтрак на каждый день. Пустые дни заполнятся автоматически.':mode==='replace'?'Изменится только это блюдо и его корзина.':'Выбери день и приём пищи. Настройки действуют при следующей сборке меню.';
      save.textContent=mode==='replace'?'Поставить в меню':'Сохранить выбор';
      dlg.showModal();load();
    }
    meal.addEventListener('change',load);day.addEventListener('change',()=>{if(rows.children.length)render();});
    search.addEventListener('input',()=>{if(rows.children.length)render();});
    dlg.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
    dlg.addEventListener('submit',e=>{if(busy)e.preventDefault();});
    dlg.addEventListener('close',()=>{version++;focus?.();focus=null;});
    save.addEventListener('click',async ()=>{
      if(busy)return;
      if(mode!=='replace'){
        fixed.clear();for(const [k,v] of pending)fixed.set(k,v);
        summaryText();invalidate();dlg.close();return;
      }
      const z=pending.get(key(day.value,meal.value));if(!z)return;
      busy=true;save.disabled=true;note.textContent='Пересчитываю корзину…';
      try{focus=await replace(z.id,card);dlg.close();}catch(e){note.textContent=e.message;}finally{busy=false;save.disabled=false;}
    });
    by('choose-meal').addEventListener('click',()=>open('single'));
    by('choose-breakfasts').addEventListener('click',()=>open('breakfasts'));
    by('settings').addEventListener('change',summaryText);
    return {pins,open};
  };
})();
