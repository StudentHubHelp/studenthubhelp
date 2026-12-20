import { readFile } from 'node:fs/promises';
import { RULES, CATEGORIES, pageStateKey } from './seo-page-eligibility.mjs';

const BASE='https://studenthubhelp.in';
const manifest=JSON.parse(await readFile('seo-generated-manifest.json','utf8'));
const areaGuideData=JSON.parse(await readFile('data/city-area-guides.json','utf8').catch(()=>'{"cities":[]}'));
const state=JSON.parse(await readFile('data/seo-page-state.json','utf8'));
const sitemap=await readFile('sitemap-pages.xml','utf8');
const sitemapUrls=new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match=>match[1].trim()));
const redirectPaths=new Set((await readFile('_redirects','utf8')).split(/\r?\n/)
  .map(line=>line.trim().split(/\s+/)[0])
  .filter(path=>path&&path.startsWith('/')));
function isRedirectUrl(value){
  const pathname=new URL(value,BASE).pathname;
  const normalized=pathname.length>1?pathname.replace(/\/+$/,''):'/';
  return [pathname,normalized,normalized==='/'?'/':normalized+'/'].some(path=>redirectPaths.has(path));
}
const generated=(manifest.generated||[]).map(value=>new URL(value,BASE)).filter(url=>!isRedirectUrl(url.href));
const generatedPaths=new Set(generated.map(url=>url.pathname));
const known=[];
const errors=[];
const unique={title:new Map(),h1:new Map(),description:new Map()};
const noindexPaths=new Set();

const readPage=async path=>readFile(path,'utf8').catch(()=>null);
const fileForUrl=url=>{
  let path=decodeURIComponent(url.pathname).replace(/^\//,'');
  if(!path||path.endsWith('/')) path+='index.html';
  return path;
};
const textOf=value=>String(value||'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/\s+/g,' ').trim();
const getTag=(html,regex)=>html.match(regex)?.[1]?.trim()||'';
const robotsOf=html=>(html.match(/<meta\s+name=["']robots["']\s+content=["']([^"']+)["']/i)?.[1]||'').toLowerCase();
const canonicalOf=html=>html.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["'][^>]*>/i)?.[1]||html.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*rel=["']canonical["'][^>]*>/i)?.[1]||'';

function pageIdentity(url){
  const parts=url.pathname.split('/').filter(Boolean);
  if(parts.length===1 && parts[0]==='student-cities.html') return {type:'studentCitiesHub',citySlug:'all'};
  if(parts.length===1 && !parts[0].endsWith('.html')) return {type:'cityHub',citySlug:parts[0]};
  if(parts.length===2 && CATEGORIES.includes(parts[1])) return {type:'cityCategory',citySlug:parts[0],categorySlug:parts[1]};
  if(parts.length===2) return {type:'areaHub',citySlug:parts[0],areaSlug:parts[1]};
  if(parts.length===3 && CATEGORIES.includes(parts[1])) return {type:'areaCategory',citySlug:parts[0],categorySlug:parts[1],areaSlug:parts[2]};
  return null;
}
function stateFor(identity){
  return identity ? state.pages?.[pageStateKey(identity)] : null;
}
function recordUnique(kind,value,url){
  const key=value.toLowerCase();
  if(!key) return;
  const previous=unique[kind].get(key);
  if(previous) errors.push('Duplicate '+kind+': '+url+' matches '+previous);
  else unique[kind].set(key,url);
}

for(const url of generated){
  const path=fileForUrl(url);
  const html=await readPage(path);
  if(!html){errors.push('Generated index URL has no HTML file: '+url.href+' ('+path+')');continue;}
  const identity=pageIdentity(url);
  if(!identity) continue;
  const pageState=stateFor(identity);
  if(!pageState || pageState.status!=='index') errors.push('Generated URL is not in index state: '+url.href);
  const title=textOf(getTag(html,/<title>([\s\S]*?)<\/title>/i));
  const description=textOf(getTag(html,/<meta\s+name=["']description["']\s+content=["']([^"']*)["']/i));
  const h1=textOf(getTag(html,/<h1\b[^>]*>([\s\S]*?)<\/h1>/i));
  const canonical=canonicalOf(html);
  const robots=robotsOf(html);
  if(!title) errors.push('Missing title: '+url.href);
  const fixedTitle=/^Best Hostels, PGs, Libraries, Cafes & Tiffin Services in .+ \| StudentHubHelp$/.test(title);
  const categoryLabels={hostel:'Hostels & PGs',library:'Libraries',cafe:'Cafes',tiffin:'Tiffin Services',bookstore:'Bookstores'};
  const expectedPrefix=identity?.type==='cityHub'||identity?.type==='areaHub'
    ? 'Best Hostels, PGs, Libraries, Cafes & Tiffin Services in '
    : identity?.type==='cityCategory'||identity?.type==='areaCategory'
      ? 'Best '+(categoryLabels[identity.categorySlug]||'')+' in '
      : null;
  if(expectedPrefix && (!title.startsWith(expectedPrefix)||!title.endsWith(' | StudentHubHelp'))) errors.push('Title does not match fixed page-type format: '+url.href+' -> '+title);
  const fixedCategoryTitle=/^Best (?:Hostels & PGs|Libraries|Cafes|Tiffin Services|Bookstores) in .+ \| StudentHubHelp$/.test(title);
  if(title.length>60 && !fixedTitle && !fixedCategoryTitle) errors.push('Title exceeds 60 characters ('+title.length+'): '+url.href);
  const metaContent=tag=>tag?.match(/\bcontent=["']([^"']*)["']/i)?.[1]||'';
  const ogTitle=textOf(metaContent(html.match(/<meta\b[^>]*property=["']og:title["'][^>]*>/i)?.[0]));
  const twitterTitle=textOf(metaContent(html.match(/<meta\b[^>]*name=["']twitter:title["'][^>]*>/i)?.[0]));
  if(ogTitle!==title) errors.push('OG title mismatch: '+url.href+' | title='+JSON.stringify(title)+' | og='+JSON.stringify(ogTitle));
  if(twitterTitle!==title) errors.push('Twitter title mismatch: '+url.href+' | title='+JSON.stringify(title)+' | twitter='+JSON.stringify(twitterTitle));
  if(!description) errors.push('Missing meta description: '+url.href);
  if(description.length>160) errors.push('Meta description exceeds 160 characters ('+description.length+'): '+url.href);
  if(!h1) errors.push('Missing H1: '+url.href);
  if(canonical!==url.href) errors.push('Canonical mismatch: '+url.href+' -> '+canonical);
  if(robots.includes('noindex')) errors.push('Noindex page listed as generated index URL: '+url.href);
  recordUnique('title',title,url.href);
  recordUnique('h1',h1,url.href);
  recordUnique('description',description,url.href);

  const metrics=pageState?.metrics||{};
  if(identity.type==='cityHub' && metrics.listingCount<RULES.rules.cityHub.minListings && pageState.reason!=='hysteresis-buffer') errors.push('City hub below threshold but indexable: '+url.href);
  if(identity.type==='cityCategory' && metrics.listingCount<RULES.rules.cityCategory.minListings && pageState.reason!=='hysteresis-buffer') errors.push('City-category below threshold but indexable: '+url.href);
  if(identity.type==='areaCategory'){
    if(metrics.listingCount<RULES.rules.areaCategory.minListings && pageState.reason!=='hysteresis-buffer') errors.push('Area-category below threshold: '+url.href);
    if(metrics.verifiedCount<(RULES.rules.areaCategory.minVerified||0)) errors.push('Area-category below configured verification requirement: '+url.href);
    if(RULES.rules.areaCategory.needsAreaProfile && metrics.profileComplete!==true) errors.push('Area-category has no complete editorial profile: '+url.href);
  }
  if(identity.type==='areaHub' && metrics.listingCount<RULES.rules.areaHub.minListings && pageState.reason!=='hysteresis-buffer') errors.push('Area hub below the configured active-listing threshold: '+url.href);
  if(['cityCategory','areaCategory','areaHub'].includes(identity.type) && /Loading(?:\s|…|\.\.\.)/i.test(html)) errors.push('Indexable listing page contains Loading placeholder: '+url.href);
  if(['cityCategory','areaCategory','areaHub'].includes(identity.type)){
    const cards=(html.match(/class=["'][^"']*(?:listing-card|property-card)[^"']*["']/g)||[]).length;
    if(cards===0) errors.push('Indexable listing page has no server-rendered listing cards: '+url.href);
  }
  if(!sitemapUrls.has(url.href)) errors.push('Indexable page missing from sitemap-pages.xml: '+url.href);
  known.push({url,html,identity,path});
}

for(const relativePath of manifest.expected||[]){
  const path=relativePath.replace(/^\.\//,'');
  const html=await readPage(path);
  if(!html) continue;
  const normalizedPath='/'+path.replace(/index\.html$/,'').replace(/\/+/g,'/');
  const pathParts=normalizedPath.split('/').filter(Boolean);
  const isRedirectPage=/<meta\s+http-equiv=[\"']refresh/i.test(html) || html.includes('window.location.replace');
  const areaPage=!isRedirectPage && pathParts.length===2 && !CATEGORIES.includes(pathParts[1]);
  const areaCategoryPage=!isRedirectPage && pathParts.length===3 && CATEGORIES.includes(pathParts[1]);
  if(areaPage||areaCategoryPage){
    const title=textOf(getTag(html,/<title>([\s\S]*?)<\/title>/i));
    const canonical=canonicalOf(html);
    const h1=textOf(getTag(html,/<h1\b[^>]*>([\s\S]*?)<\/h1>/i));
    if(!title || !h1 || !canonical) errors.push('Area landing page is missing title, H1 or canonical: '+path);
    const areaUrl=new URL(normalizedPath,BASE);
    if(isRedirectUrl(areaUrl.href)){
      if(sitemapUrls.has(areaUrl.href)) errors.push('Redirecting area URL is present in sitemap: '+areaUrl.href);
      continue;
    }
    const areaIsIndexable=generatedPaths.has(areaUrl.pathname);
    if(areaIsIndexable && robotsOf(html).includes('noindex')) errors.push('Indexable area page is incorrectly noindex: '+path);
    if(!areaIsIndexable && !robotsOf(html).includes('noindex')) errors.push('Non-indexable area page must explicitly be noindex: '+path);
    if(canonical!==new URL(normalizedPath,BASE).href) errors.push('Area page canonical mismatch: '+path+' -> '+canonical);
    if(!html.includes('BreadcrumbList') || !html.includes('StudentHubHelp')) errors.push('Area page is missing breadcrumb or site branding: '+path);
    if(areaPage && !html.includes('area-overview') && !html.includes('area-editorial-profile')) errors.push('Area hub is missing its locality overview: '+path);
    if(!/class=["'][^"']*property-card/.test(html) && !html.includes('area-empty-state')) errors.push('Area page has neither server-rendered listing cards nor an honest empty state: '+path);
  }
  if(robotsOf(html).includes('noindex')){
    const url=new URL('/'+path.replace(/index\.html$/,''),BASE);
    noindexPaths.add(url.pathname);
    if(sitemapUrls.has(url.href)) errors.push('Noindex page is present in sitemap: '+url.href);
  }
}

// Host-level redirect sources must not be treated as indexable internal-link targets.
for(const path of redirectPaths) noindexPaths.add(path);

// Legacy city .html aliases must not be used as internal links.
for(const city of ['sikar','jaipur','jhunjhunu','kota','delhi','gurugram','bengaluru','patna','chennai','pune','coimbatore','lucknow','ahmedabad','hyderabad']){
  noindexPaths.add('/'+city+'.html');
}
// Published locality evidence guides are indexable and included in sitemap.xml.
for(const page of known){
  for(const match of page.html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>/gi)){
    const href=match[1];
    if(!href||href.startsWith('#')||/^(?:mailto:|tel:|javascript:|data:)/i.test(href)) continue;
    let target;
    try{target=new URL(href,page.url);}catch{continue;}
    if(target.origin!==BASE) continue;
    if(noindexPaths.has(target.pathname)){
      // Area hubs are intentionally reachable as visitor navigation pages while
      // they remain noindex. City/category pages must still never link to thin
      // city hubs or other non-area noindex destinations.
      const targetParts=target.pathname.split('/').filter(Boolean);
      const isAreaGuide=!isRedirectUrl(target.href) && (targetParts.length===2 || (targetParts.length===3 && CATEGORIES.includes(targetParts[1])));
      if(!isAreaGuide) errors.push('Indexable page links to a noindex URL: '+page.url.href+' -> '+target.href);
    }
  }
}

const studentCities=await readPage('student-cities.html');
if(studentCities){
  const eState=state.pages?.[pageStateKey({type:'studentCitiesHub',citySlug:'all'})];
  if(eState?.status!=='index') errors.push('Student Cities hub is not in index state.');
  if(!sitemapUrls.has(BASE+'/student-cities.html')) errors.push('Student Cities hub missing from sitemap.');
}
if(errors.length){
  console.error('SEO architecture validation failed:');
  for(const error of errors) console.error(' - '+error);
  process.exitCode=1;
}else{
  console.log('SEO architecture validation passed for '+known.length+' indexable page(s).');
}
