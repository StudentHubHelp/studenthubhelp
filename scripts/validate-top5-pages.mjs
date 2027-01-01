import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { constants } from 'node:fs';

const base = 'https://studenthubhelp.in';
const manifest = JSON.parse(await readFile('top5-generated-manifest.json','utf8'));
assert.equal(manifest.version,1,'Unsupported Top 5 manifest version');
assert.ok(Array.isArray(manifest.generated),'Top 5 manifest must contain generated pages');
assert.ok(manifest.generated.length > 0,'No Top 5 pages were generated');

const urls = new Set();
const paths = new Set();
const sitemap = await readFile('sitemap-pages.xml','utf8');
let checked = 0;
for (const item of manifest.generated) {
  assert.ok(item.url && item.path && item.title,'Manifest entry is missing URL, path or title');
  assert.ok(!urls.has(item.url),'Duplicate Top 5 canonical URL: '+item.url);
  assert.ok(!paths.has(item.path),'Duplicate Top 5 output path: '+item.path);
  urls.add(item.url); paths.add(item.path);
  assert.ok(item.listingCount >= 5,'Top 5 page below five-listing threshold: '+item.path);
  assert.equal(item.topFiveCount,5,'Every published Top 5 page must have five overall featured records');
  const html = await readFile(item.path,'utf8');
  assert.ok(html.includes('<meta name="studenthubhelp-top5-directory" content="true">'),'Missing Top 5 generated marker: '+item.path);
  assert.ok(html.includes('data-shh-chat-category="'),'Missing page-aware chatbot category context: '+item.path);
  assert.ok(html.includes('data-shh-chat-city="'),'Missing page-aware chatbot city context: '+item.path);
  assert.ok(html.includes('data-shh-chat-title="'),'Missing page-aware chatbot title context: '+item.path);
  assert.ok(html.includes('chatbot/chatbot.js'),'Missing shared chatbot script: '+item.path);
  assert.ok(html.includes('<meta name="robots" content="index,follow">'),'Top 5 page must be index,follow: '+item.path);
  assert.ok(!html.includes('mobile.css'),'Top 5 page must not depend on mobile.css: '+item.path);
  assert.ok(html.includes('<link rel="canonical" href="'+item.url+'">'),'Canonical mismatch: '+item.path);
  const titleMatch=html.match(/<title>([\\s\\S]*?)<\\/title>/i);
  const actualTitle=titleMatch?titleMatch[1].replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>'):'';
  assert.equal(actualTitle,item.title,'SEO title mismatch: '+item.path);
  assert.ok(html.includes('<h1>Top 5 '),'Missing student-focused H1: '+item.path);
  assert.ok(item.title.length <= 60,'SEO title exceeds 60 characters: '+item.path);
  assert.ok(html.includes('QUICK ANSWER') && html.includes('direct-answer'),'Missing direct answer section: '+item.path);
  assert.ok(html.includes('Quick Comparison') && html.includes('comparison-table'),'Missing comparison table: '+item.path);
  assert.ok(html.includes('top5-map') && html.includes('LOCAL AREA MAP'),'Missing location map section: '+item.path);
  assert.ok(html.includes('Overall Top 5 '),'Missing combined Top 5 section: '+item.path);
  assert.ok(html.includes('More '),'Missing remaining listings section: '+item.path);
  assert.ok(html.includes('Frequently Asked Questions'),'Missing visible FAQ section: '+item.path);
  assert.ok(html.includes('local-snapshot'),'Missing page-specific local directory snapshot: '+item.path);
  assert.ok(html.includes('At a glance: '),'Missing answer-first local summary: '+item.path);
  assert.ok(html.includes('Provider-marked verified'),'Missing transparent listing data signals: '+item.path);
  assert.ok(html.includes('og:locale" content="en_IN"'),'Missing India locale metadata: '+item.path);
  assert.ok(html.includes('og:image:alt'),'Missing descriptive social image alt: '+item.path);
  assert.ok(!/<meta property="og:image" content="https:\/\/studenthubhelp\.in\/logo\.png/i.test(html),'Top 5 social preview must use its category or listing image, not the site logo: '+item.path);
  assert.ok(html.includes('site-footer'),'Missing premium footer: '+item.path);
  assert.ok(!html.includes('Sample Hostel') && !html.includes('Example Hostel'),'Placeholder listing detected: '+item.path);

  const topSection = html.match(/<section class="ranked-section content-section" id="top-five">([\s\S]*?)<\/section>/);
  assert.ok(topSection,'Combined Top 5 section is not present as static HTML: '+item.path);
  const topCards = (topSection[1].match(/class="property-card"/g)||[]).length;
  assert.equal(topCards,5,'Combined Top 5 section must contain exactly five static cards: '+item.path);
  const propertyLinks = [...new Set([...topSection[1].matchAll(/href="(https:\/\/studenthubhelp\.in\/properties\/[^"]+)"/g)].map(match=>match[1]))];
  assert.equal(propertyLinks.length,5,'Top 5 must link to five canonical property details pages: '+item.path);
  for (const propertyUrl of propertyLinks) {
    const pathname = new URL(propertyUrl).pathname.replace(/^\/+|\/+$/g,'');
    const parts = pathname.split('/');
    assert.equal(parts.length,3,'Invalid canonical property URL in Top 5 card: '+propertyUrl);
    await access(parts.join('/')+'/index.html',constants.F_OK);
  }

  const schemaTag = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(schemaTag,'Missing JSON-LD schema: '+item.path);
  const schema = JSON.parse(schemaTag[1]);
  const graph = schema['@graph'] || [];
  assert.ok(graph.some(node=>node['@type']==='CollectionPage'),'Missing CollectionPage schema: '+item.path);
  const collection = graph.find(node=>node['@type']==='CollectionPage');
  assert.equal(collection.url,item.url,'CollectionPage URL mismatch: '+item.path);
  assert.equal(collection.mainEntity?.['@type'],'ItemList','Missing ItemList schema: '+item.path);
  assert.equal(collection.mainEntity?.numberOfItems,item.listingCount,'ItemList must describe every published eligible listing: '+item.path);
  assert.equal(collection.mainEntity?.itemListElement?.length,item.listingCount,'ItemList entries must match the visible directory dataset: '+item.path);
  assert.ok(collection.spatialCoverage?.['@type']==='Place','Missing grounded city/area geographic entity: '+item.path);
  assert.ok(collection.audience?.['@type']==='EducationalAudience','Missing student audience context: '+item.path);
  assert.ok(graph.some(node=>node['@type']==='WebSite'),'Missing WebSite entity: '+item.path);
  assert.ok(graph.some(node=>node['@type']==='Organization'),'Missing publisher Organization entity: '+item.path);
  assert.ok(graph.some(node=>node['@type']==='BreadcrumbList'),'Missing BreadcrumbList schema: '+item.path);
  const faqNode=graph.find(node=>node['@type']==='FAQPage');
  assert.ok(faqNode,'Missing FAQPage schema: '+item.path);
  assert.equal(faqNode.mainEntity?.length,8,'FAQ schema must match eight visible, page-specific answers: '+item.path);
  const visibleFaqCount=(html.match(/class="faq-item"/g)||[]).length;
  assert.equal(visibleFaqCount,8,'Every Top 5 page must render eight visible FAQs: '+item.path);
  assert.ok(sitemap.includes('<loc>'+item.url+'</loc>'),'Top 5 URL missing from sitemap-pages.xml: '+item.url);
  checked++;
}
console.log('Top 5 page validation passed: '+checked+' canonical pages, static five-card sections, real property links, metadata, schema, FAQ, footer and sitemap coverage.');
