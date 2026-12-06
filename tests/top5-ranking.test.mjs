import assert from 'node:assert/strict';
import {
  buildCityAliases, canonicalCity, accommodationKinds, accommodationGender,
  categoryMatches, isPublicListing, listingCompletenessScore, rankListings,
  classifyArea, areaMatches, candidateAreaNames, selectTopFive
} from '../scripts/top5-ranking.mjs';

const aliases = buildCityAliases({canonicalCities:[
  {name:'Sikar',slug:'sikar',state:'Rajasthan',seoAliases:['SIKAR'],searchAliases:['Sikar City']},
  {name:'Jaipur',slug:'jaipur',state:'Rajasthan',seoAliases:[],searchAliases:['Pink City']}
]});
assert.equal(canonicalCity('SIKAR',aliases).slug,'sikar');
assert.equal(canonicalCity('Pink City',aliases).name,'Jaipur');

const boys = {name:'Boys Hostel One',slug:'boys-hostel-one',type:'BOY HOSTEL',status:'active',verified:true,address:'Piprali Road, Sikar',area:'Piprali Rd',description:'A complete provider profile with room and facility details for students.',image:'https://example.com/hostel.jpg',facilities:'Wi-Fi, meals',phone:'1234567890'};
const girls = {...boys,name:'Girls Hostel One',slug:'girls-hostel-one',type:'GIRL HOSTEL',verified:false};
const pg = {...boys,name:'Boys PG One',slug:'boys-pg-one',type:'BOY PG'};
const unclassified = {...boys,name:'Unknown accommodation',slug:'unknown-accommodation',type:''};
assert.deepEqual(accommodationKinds(boys),{hostel:true,pg:false});
assert.deepEqual(accommodationKinds(pg),{hostel:false,pg:true});
assert.equal(accommodationGender(boys),'boys');
assert.equal(accommodationGender(girls),'girls');
assert.equal(accommodationGender({...boys,type:'Boys and Girls Hostel'}),'unisex');
assert.equal(accommodationGender({
  name:'Apex Girls Hostel & Library 02',
  type:'Girls Hostel',
  rules:'Only for female students; outside persons/men are prohibited; 24x7 CCTV surveillance.'
}),'girls');
assert.equal(accommodationGender({
  name:'Student Hostel',
  type:'Hostel',
  rules:'Only for female students; men are not permitted.'
}),'girls');
assert.equal(accommodationGender({
  name:'Boys Residence',
  type:'Boys Hostel',
  rules:'Women and female visitors are prohibited.'
}),'boys');
assert.equal(categoryMatches(unclassified,'hostel'),false);
assert.equal(categoryMatches(unclassified,'pg'),false);
assert.equal(isPublicListing({...boys,status:'inactive'}),false);
assert.equal(isPublicListing({...boys,status:'published'}),true);
assert.ok(listingCompletenessScore(boys,'hostel') > listingCompletenessScore(girls,'hostel'));

const rows = Array.from({length:7},(_,index)=>({
  ...boys,
  id:index+1,
  slug:'hostel-'+index,
  name:'Hostel '+index,
  verified:index%2===0,
  image:index<3?'https://example.com/image.jpg':null,
  description:index<4?'Complete profile description with enough detail to be useful to a student.':''
}));
assert.equal(rankListings(rows,'hostel').length,7);
assert.equal(selectTopFive(rows,'hostel').length,5);
assert.equal(rankListings([rows[0],rows[0]],'hostel').length,1);

assert.equal(classifyArea('Piprali Rd, Sikar, Rajasthan','Sikar','Rajasthan'),'Piprali Rd');
assert.equal(areaMatches({area:'Vikas Colony',address:'Vikas Colony, Piprali Road, Sikar'},'Piprali Road'),true);
assert.equal(areaMatches({area:'Charan Singh Nagar',address:'Sikar, Rajasthan'},'Piprali Road'),false);
assert.ok(candidateAreaNames([
  {area:'Charan Singh Nagar',address:'Sikar'},
  {area:'Vikas Colony',address:'Piprali Road, Sikar'}
],'Sikar','Rajasthan').includes('Piprali Road'));
console.log('Top 5 ranking and locality tests passed.');
