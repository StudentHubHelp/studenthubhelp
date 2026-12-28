(function(window){
  'use strict';
  if (typeof window.ranked !== 'function') {
    const norm = value => {
      const raw = String(value ?? '');
      const normalized = window.normalizeLocationText
        ? window.normalizeLocationText(raw)
        : raw.normalize('NFKD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().replace(/[^\\p{L}\\p{N}₹]+/gu,' ').replace(/\\s+/g,' ').trim();
      return normalized;
    };
    window.ranked = function(rows, query) {
      const q = norm(query);
      const tokens = q.split(/\\s+/).filter(Boolean);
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
  window.StudentHubDashboardSearch = {search,version:'1.0.0'};
})(window);
