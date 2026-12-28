(function(window){
  'use strict';
  if (typeof window.ranked !== 'function') {
    const norm = value => {
      const raw = String(value ?? '');
      return window.normalizeLocationText
        ? window.normalizeLocationText(raw)
        : raw.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}₹]+/gu,' ').replace(/\s+/g,' ').trim();
    };
    window.ranked = function(rows, query) {
      const q = norm(query);
      const tokens = q.split(/\s+/).filter(Boolean);
      return (Array.isArray(rows) ? rows : []).map(row => {
        const name = norm(row.name || row.property_name || row.title || row.service_name || '');
        const location = norm([row.area,row.city,row.address,row.locality,row.location,row.landmark,row.nearby_coaching].filter(Boolean).join(' '));
        const details = norm([row.description,row.facilities,row.features,row.timing,row.food_type,row.meal_type].filter(Boolean).join(' '));
        let score = 0;
        if (q && name === q) score += 180;
        else if (q && name.includes(q)) score += 120;
        if (q && location.includes(q)) score += 70;
        if (q && details.includes(q)) score += 20;
        for (const token of tokens) {
          if (name.includes(token)) score += 24;
          else if (location.includes(token)) score += 14;
          else if (details.includes(token)) score += 5;
        }
        return {...row,__score:score};
      }).sort((a,b)=>(Number(b.__score)||0)-(Number(a.__score)||0)||(Number(b.rating)||0)-(Number(a.rating)||0));
    };
  }
  const categoryByTable = {hostels:'hostel',tiffins:'tiffin',libraries:'library',cafes:'cafe',bookstores:'bookstore'};
  function search(records, query, selectedCategory) {
    const rows = (Array.isArray(records) ? records : [])
      .filter(row => selectedCategory === 'all' || row.table === selectedCategory)
      .map(row => ({...row,__category:categoryByTable[row.table] || row.__category || ''}));
    const q = String(query ?? '').trim();
    if (!q) return rows;
    if (window.StudentHubUniversalSearch && typeof window.ranked === 'function') {
      return window.StudentHubUniversalSearch.search(rows,q,window.ranked);
    }
    return window.ranked(rows,q).filter(row => Number(row.__score) > 0);
  }

  function escape(value) {
    return String(value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  }
  function attachSuggestions(inputId, handlerName) {
    const input = document.getElementById(inputId);
    if (!input || !input.parentElement) return;
    const wrapper = input.parentElement;
    wrapper.style.position = 'relative';
    const box = document.createElement('div');
    box.className = 'shh-student-search-suggestions';
    box.id = inputId + 'Suggestions';
    box.hidden = true;
    box.setAttribute('role','listbox');
    wrapper.appendChild(box);
    input.setAttribute('role','combobox');
    input.setAttribute('aria-autocomplete','list');
    input.setAttribute('aria-controls',box.id);
    input.setAttribute('aria-expanded','false');
    let timer = 0, selected = -1, rows = [];
    const close = () => { box.hidden=true; box.innerHTML=''; selected=-1; input.setAttribute('aria-expanded','false'); input.removeAttribute('aria-activedescendant'); };
    const choose = index => {
      const row = rows[index];
      if (!row) return;
      const name = row.name || row.property_name || row.title || row.service_name || '';
      input.value = name;
      close();
      if (typeof window[handlerName] === 'function') window[handlerName](name);
    };
    const render = query => {
      if (!query || !window.getStudentDashboardSearchResults) { close(); return; }
      rows = window.getStudentDashboardSearchResults(query).slice(0,6);
      if (!rows.length) { close(); return; }
      box.innerHTML = rows.map((row,index) => {
        const name = row.name || row.property_name || row.title || row.service_name || 'Listing';
        const category = row.__category || '';
        const place = row.area || row.locality || row.city || row.address || 'Location not specified';
        return '<button type="button" class="shh-student-search-option" role="option" aria-selected="false" data-index="' + index + '"><span class="shh-student-search-option-title">' + escape(name) + '</span><span class="shh-student-search-option-meta">' + escape(category) + ' · ' + escape(place) + '</span></button>';
      }).join('');
      box.hidden = false;
      input.setAttribute('aria-expanded','true');
      box.querySelectorAll('[data-index]').forEach(button => button.addEventListener('click',() => choose(Number(button.dataset.index))));
    };
    input.addEventListener('input',() => {
      clearTimeout(timer);
      const query = input.value.trim();
      if (!query) { close(); return; }
      timer = setTimeout(async () => {
        try {
          if (typeof window.ensureStudentDashboardSearchData === 'function') await window.ensureStudentDashboardSearchData();
          render(query);
        } catch (error) { close(); }
      },180);
    });
    input.addEventListener('keydown',event => {
      if (box.hidden) return;
      const options = [...box.querySelectorAll('[data-index]')];
      if (event.key === 'ArrowDown') {
        event.preventDefault(); event.stopImmediatePropagation();
        selected = Math.min(options.length - 1,selected + 1);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault(); event.stopImmediatePropagation();
        selected = Math.max(0,selected - 1);
      } else if (event.key === 'Enter' && selected >= 0) {
        event.preventDefault(); event.stopImmediatePropagation(); choose(selected); return;
      } else if (event.key === 'Escape') {
        event.preventDefault(); event.stopImmediatePropagation(); close(); return;
      } else return;
      options.forEach((option,index) => {
        const active = index === selected;
        option.setAttribute('aria-selected',String(active));
        if (active) {
          option.id = box.id + '-' + index;
          input.setAttribute('aria-activedescendant',option.id);
        }
      });
    },true);
    document.addEventListener('click',event => { if (!wrapper.contains(event.target)) close(); });
  }
  function installSuggestionStyles() {
    if (document.getElementById('shh-student-search-suggestion-styles')) return;
    const style = document.createElement('style');
    style.id = 'shh-student-search-suggestion-styles';
    style.textContent = '.shh-student-search-suggestions{position:absolute;z-index:120;top:calc(100% + 8px);left:0;right:0;max-height:340px;overflow:auto;padding:6px;border:1px solid #dce8e1;border-radius:14px;background:#fff;box-shadow:0 16px 38px rgba(15,60,45,.16)}.shh-student-search-suggestions[hidden]{display:none}.shh-student-search-option{display:flex;width:100%;flex-direction:column;gap:3px;padding:10px 12px;border:0;border-radius:10px;background:#fff;text-align:left;cursor:pointer}.shh-student-search-option:hover,.shh-student-search-option[aria-selected=true]{background:#eef7f1}.shh-student-search-option-title{font-size:13px;font-weight:800;color:#102d22}.shh-student-search-option-meta{font-size:11px;color:#65766c}';
    document.head.appendChild(style);
  }
  installSuggestionStyles();
  attachSuggestions('overviewSearchInput','handleOverviewSearch');
  attachSuggestions('exploreSearchInput','handleExploreSearch');
  window.StudentHubDashboardSearch = {search,version:'1.1.0'};
})(window);
