/* Resources Hub: client-side search and filters; no API or database calls. */
(function(){
  'use strict';
  var root=document.querySelector('[data-resources-hub]');
  if(!root)return;
  var search=root.querySelector('#resourceSearch');
  var category=root.querySelector('#resourceCategory');
  var kind=root.querySelector('#resourceType');
  var sort=root.querySelector('#resourceSort');
  var cards=Array.prototype.slice.call(root.querySelectorAll('[data-resource-card]'));
  var count=root.querySelector('#resourceCount');
  var empty=root.querySelector('#resourceEmpty');
  var grid=root.querySelector('#resourceGrid');
  var categoryButtons=Array.prototype.slice.call(root.querySelectorAll('[data-category-filter]'));
  var activeCategory='all';
  function normalize(value){return String(value||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();}
  function apply(){
    var term=normalize(search.value);
    var selected=category.value||'all';
    var selectedType=kind.value||'all';
    var visible=[];
    cards.forEach(function(card){
      var matchesText=!term||normalize(card.getAttribute('data-search')).indexOf(term)!==-1;
      var matchesCategory=selected==='all'||card.getAttribute('data-category')===selected;
      var matchesType=selectedType==='all'||card.getAttribute('data-type')===selectedType;
      var show=matchesText&&matchesCategory&&matchesType;
      card.hidden=!show;
      if(show)visible.push(card);
    });
    if(sort.value==='az'){
      visible.sort(function(a,b){return a.getAttribute('data-title').localeCompare(b.getAttribute('data-title'));});
      visible.forEach(function(card){grid.appendChild(card);});
    }else{
      visible.sort(function(a,b){return Number(a.getAttribute('data-order'))-Number(b.getAttribute('data-order'));});
      visible.forEach(function(card){grid.appendChild(card);});
    }
    count.textContent=visible.length+' resource'+(visible.length===1?'':'s');
    empty.style.display=visible.length?'none':'block';
  }
  [search,category,kind,sort].forEach(function(control){control.addEventListener('input',apply);control.addEventListener('change',apply);});
  categoryButtons.forEach(function(button){
    button.addEventListener('click',function(){
      var value=button.getAttribute('data-category-filter');
      category.value=value;
      categoryButtons.forEach(function(item){item.classList.toggle('is-active',item===button);item.setAttribute('aria-pressed',item===button?'true':'false');});
      apply();
      var target=root.querySelector('#all-resources');
      if(target)target.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
    });
  });
  root.querySelectorAll('[data-clear-filters]').forEach(function(button){
    button.addEventListener('click',function(){
      search.value='';category.value='all';kind.value='all';sort.value='recommended';
      categoryButtons.forEach(function(item){var active=item.getAttribute('data-category-filter')==='all';item.classList.toggle('is-active',active);item.setAttribute('aria-pressed',active?'true':'false');});
      apply();search.focus();
    });
  });
  var menu=root.querySelector('#resourceMenu');
  var nav=root.querySelector('#resourceNav');
  if(menu&&nav)menu.addEventListener('click',function(){
    var open=menu.getAttribute('aria-expanded')!=='true';
    menu.setAttribute('aria-expanded',String(open));
    nav.classList.toggle('is-open',open);
  });
  if(nav)nav.addEventListener('click',function(event){
    if(event.target.closest('a')){nav.classList.remove('is-open');if(menu)menu.setAttribute('aria-expanded','false');}
  });
  apply();
})();