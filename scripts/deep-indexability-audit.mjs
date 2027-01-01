// Final unique-title audit after generated-property disambiguation.
// Final post-deployment audit: city aliases, unit codes and static titles.
// SEO quality remediation live verification: 2027-01-01.
import { mkdir, writeFile } from 'node:fs/promises';

const BASE = 'https://studenthubhelp.in/';
const TIMEOUT_MS = 25000;
const CONCURRENCY = 10;
const MAX_BODY = 4_000_000;
const sleep = ms => new Promise(r => setTimeout(r, ms));

function decode(s='') { return s.replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n))).replace(/&#x([\da-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16))); }
function strip(s='') { return decode(s.replace(/<!--[\s\S]*?-->/g,' ').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim()); }
function attr(tag,name) { for (const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) if (m[1].toLowerCase()===name.toLowerCase()) return decode(m[2]??m[3]??''); return ''; }
function tags(html,name) { return [...html.matchAll(new RegExp('<'+name+'\\b[^>]*>([\\s\\S]*?)<\\/'+name+'\\s*>','gi'))]; }
function meta(html,key) { for(const m of html.matchAll(/<meta\b[^>]*>/gi)){const t=m[0];if((attr(t,'name')||attr(t,'property')).toLowerCase()===key.toLowerCase()) return attr(t,'content');} return ''; }
function canonical(html) { const a=[]; for(const m of html.matchAll(/<link\b[^>]*>/gi)){if(attr(m[0],'rel').toLowerCase().split(/\s+/).includes('canonical')) a.push(attr(m[0],'href'));} return a; }
function esc(v) { return '"'+String(v??'').replace(/"/g,'""')+'"'; }
function wordCount(s) { return (s.match(/[\p{L}\p{N}]+/gu)||[]).length; }
async function get(url) { const c=new AbortController(), timer=setTimeout(()=>c.abort(),TIMEOUT_MS); try { const t=Date.now(); const r=await fetch(url,{redirect:'follow',signal:c.signal,headers:{'user-agent':'StudentHubHelp-Indexability-Deep-Audit/1.0'}}); const body=await r.text(); return {r,body:body.slice(0,MAX_BODY),ms:Date.now()-t}; } finally {clearTimeout(timer);} }

const sm = await get(new URL('sitemap.xml',BASE).href);
if(!sm.r.ok) throw new Error('Sitemap index HTTP '+sm.r.status);
const children=[...sm.body.matchAll(/<loc>([\s\S]*?)<\/loc>/gi)].map(m=>decode(m[1].trim()));
const urls=[];
for(const u of children){const x=await get(u);if(!x.r.ok)throw new Error('Child sitemap HTTP '+x.r.status+' '+u);urls.push(...[...x.body.matchAll(/<loc>([\s\S]*?)<\/loc>/gi)].map(m=>decode(m[1].trim())));}
const unique=[...new Set(urls)];
if(unique.length!==1193) console.log('NOTICE: sitemap URL count is '+unique.length+' (previously 1,193).');
const results=new Array(unique.length); let cursor=0;
async function worker(){while(true){const i=cursor++;if(i>=unique.length)return;const url=unique[i];const row={url,status:0,finalUrl:'',redirect:false,responseMs:0,contentType:'',title:'',titleLength:0,description:'',descriptionLength:0,h1Count:0,h1:'',wordCount:0,canonicalCount:0,canonical:'',robots:'',xRobots:'',internalLinks:0,images:0,imagesMissingAlt:0,jsonLdBlocks:0,jsonLdInvalid:0,issues:[],error:''};
try{const {r,body,ms}=await get(url);row.status=r.status;row.finalUrl=r.url;row.redirect=r.url!==url;row.responseMs=ms;row.contentType=r.headers.get('content-type')||'';row.title=decode(tags(body,'title')[0]?.[1]?.trim()||'');row.titleLength=row.title.length;row.description=meta(body,'description');row.descriptionLength=row.description.length;const hs=tags(body,'h1');row.h1Count=hs.length;row.h1=strip(hs[0]?.[1]||'').slice(0,240);const visible=strip(body);row.wordCount=wordCount(visible);const cs=canonical(body);row.canonicalCount=cs.length;row.canonical=cs.join(' | ');row.robots=[meta(body,'robots'),meta(body,'googlebot')].filter(Boolean).join(' | ');row.xRobots=r.headers.get('x-robots-tag')||'';
for(const m of body.matchAll(/<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)){const href=decode(m[1]??m[2]??m[3]??'');try{const dest=new URL(href,url);if(dest.hostname===new URL(BASE).hostname)row.internalLinks++;}catch{}}
for(const m of body.matchAll(/<img\b[^>]*>/gi)){row.images++;if(!/\balt\s*=/i.test(m[0]))row.imagesMissingAlt++;}
for(const m of body.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){row.jsonLdBlocks++;try{JSON.parse(m[1].trim());}catch{row.jsonLdInvalid++;}}
const add=x=>row.issues.push(x);
if(!r.ok)add('HTTP_'+r.status);if(!row.contentType.toLowerCase().includes('text/html'))add('NON_HTML');if(row.redirect)add('REDIRECT');if(!row.title)add('MISSING_TITLE');if(row.titleLength>60)add('TITLE_OVER_60');if(row.titleLength<20)add('TITLE_TOO_SHORT');if(!row.description)add('MISSING_DESCRIPTION');if(row.descriptionLength>160)add('DESCRIPTION_OVER_160');if(row.descriptionLength<70)add('DESCRIPTION_TOO_SHORT');if(row.h1Count===0)add('MISSING_H1');if(row.h1Count>1)add('MULTIPLE_H1');if(row.canonicalCount!==1)add('CANONICAL_COUNT_'+row.canonicalCount);if(row.canonical && row.canonical!==url)add('CANONICAL_MISMATCH');if(/\b(noindex|none)\b/i.test(row.robots+' '+row.xRobots))add('NOINDEX');if(row.jsonLdInvalid)add('INVALID_JSONLD');if(row.imagesMissingAlt)add('IMAGES_MISSING_ALT_'+row.imagesMissingAlt);
const p=new URL(url).pathname;if(!/\/properties\//.test(p) && row.wordCount<180)add('LOW_TEXT_CONTENT');if(/\/properties\//.test(p)&&row.wordCount<100)add('THIN_PROPERTY_CONTENT');if(row.internalLinks===0)add('NO_INTERNAL_LINKS');
}catch(e){row.error=e?.name==='AbortError'?'TIMEOUT':String(e?.message||e);row.issues.push('FETCH_ERROR');}results[i]=row;if((i+1)%100===0||i+1===unique.length)console.log('Deep-audited '+(i+1)+'/'+unique.length);}}
await Promise.all(Array.from({length:Math.min(CONCURRENCY,unique.length)},worker));
const groups=new Map();for(const r of results){for(const [k,v] of [['title',r.title],['description',r.description]]){if(!v)continue;const key=k+'|'+v.toLowerCase().trim();if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r.url);}}
for(const r of results){for(const k of ['title','description']){const a=groups.get(k+'|'+r[k].toLowerCase().trim())||[];if(r[k]&&a.length>1)r.issues.push('DUPLICATE_'+k.toUpperCase()+'_'+a.length);}}
const summary={total:results.length,withIssues:results.filter(r=>r.issues.length).length,clean:results.filter(r=>!r.issues.length&&!r.error).length,issueCounts:{},errors:results.filter(r=>r.error).length};
for(const r of results)for(const issue of r.issues)summary.issueCounts[issue]=(summary.issueCounts[issue]||0)+1;
await mkdir('artifacts',{recursive:true});
const headers=Object.keys(results[0]||{});const csv=[headers.join(','),...results.map(r=>headers.map(k=>esc(Array.isArray(r[k])?r[k].join('; '):r[k])).join(','))].join('\n');
await writeFile('artifacts/deep-indexability-audit.csv',csv+'\n');
await writeFile('artifacts/deep-indexability-audit.json',JSON.stringify({generatedAt:new Date().toISOString(),sitemapIndex:'https://studenthubhelp.in/sitemap.xml',sitemapChildren:children,summary,results},null,2));
console.log(JSON.stringify(summary,null,2));
