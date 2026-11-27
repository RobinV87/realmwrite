const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
const {test}=require('node:test');
const source=readFileSync('app.js','utf8');
function setup(initial=null){
 const elements=new Map(), events={};
 function element(){return {innerHTML:'',dataset:{},style:{},handlers:{},addEventListener(name,fn){this.handlers[name]=fn},querySelector(){return element()},showModal(){this.open=true},close(){this.open=false}}}
 const doc={body:element(),querySelector:s=>{if(!elements.has(s))elements.set(s,element());return elements.get(s)},addEventListener:(name,fn)=>events['document:'+name]=fn,createElement:element};
 const memory=new Map();if(initial!==null)memory.set('realmwright.browser.v1',initial);
 const localStorage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
 const ctx=vm.createContext({document:doc,window:{addEventListener:(name,fn)=>events[name]=fn},localStorage,navigator:{},crypto:webcrypto,structuredClone,Blob,URL,alert(){},setTimeout:()=>0,clearTimeout,console});
 vm.runInContext(source,ctx);return {ctx,memory,localStorage,events,run:code=>vm.runInContext(code,ctx),doc};
}
const good=`({format:'realmwright-world',version:1,world:{id:'w',name:'World'},realms:[{id:'r',worldId:'w',name:'Realm',capitalId:'s'}],regions:[{id:'g',worldId:'w',name:'Region',realmId:'r'}],settlements:[{id:'s',worldId:'w',name:'Town',regionId:'g',realmId:'r'}]})`;
test('valid backups preserve related records and copies remap every reference',()=>{let {run}=setup();assert.equal(run(`normalizePackage(${good}).world.name`),'World');assert.equal(run(`(()=>{let p=clonePackage(${good}); return p.world.id!=='w' && p.realms[0].worldId===p.world.id && p.settlements[0].regionId===p.regions[0].id && p.realms[0].capitalId===p.settlements[0].id})()`),true)});
test('rejects cycles, missing references, duplicates and malformed fields',()=>{let {run}=setup();assert.throws(()=>run(`(()=>{let p=${good};p.regions[0].parentId='g';return normalizePackage(p)})()`),/cycle/);assert.throws(()=>run(`(()=>{let p=${good};p.settlements[0].regionId='missing';return normalizePackage(p)})()`),/missing/);assert.throws(()=>run(`(()=>{let p=${good};p.realms[0].id='w';return normalizePackage(p)})()`),/unique/);assert.throws(()=>run(`(()=>{let p=${good};p.world.modified='nope';return normalizePackage(p)})()`),/date/);assert.throws(()=>run(`(()=>{let p=${good};p.world.description={};return normalizePackage(p)})()`),/text field/)});
test('legacy library migrates on save without losing records',async()=>{const legacy=JSON.stringify({worlds:[{id:'a',name:'A'}],realms:[],regions:[],settlements:[]});const {run,memory}=setup(legacy);assert.equal(run('data.worlds[0].name'),'A');assert.equal(await run(`save(d=>d.worlds.push({id:'b',name:'B'}))`),true);let saved=JSON.parse(memory.get('realmwright.browser.v1'));assert.equal(saved.schemaVersion,4);assert.deepEqual(saved.data.worlds.map(w=>w.name),['A','B'])});
test('quota errors leave previous data and storage intact',async()=>{const {run,memory,localStorage}=setup();assert.equal(await run(`save(d=>d.worlds.push({id:'a',name:'A'}))`),true);let before=memory.get('realmwright.browser.v1');localStorage.setItem=()=>{throw Error('quota')};assert.equal(await run(`save(d=>d.worlds.push({id:'b',name:'B'}))`),false);assert.equal(memory.get('realmwright.browser.v1'),before);assert.equal(run('data.worlds.length'),1)});
test('stale tabs cannot overwrite a newer saved snapshot',async()=>{const {run,memory}=setup();memory.set('realmwright.browser.v1',JSON.stringify({worlds:[{id:'z',name:'Newer'}],realms:[],regions:[],settlements:[]}));assert.equal(await run(`save(d=>d.worlds.push({id:'a',name:'A'}))`),false);assert.match(memory.get('realmwright.browser.v1'),/Newer/)});
test('malformed and future-version stores remain untouched in recovery mode',async()=>{for(const raw of ['not json',JSON.stringify({schemaVersion:99,data:{}})]){const {run,memory,doc}=setup(raw);assert.equal(doc.body.dataset.readonly,'true');assert.equal(await run(`save(d=>d.worlds.push({id:'a',name:'A'}))`),false);assert.equal(memory.get('realmwright.browser.v1'),raw);assert.equal(run('recoveryRaw'),raw)}});
test('validation refuses orphaned records and duplicate IDs across worlds',()=>{const {run}=setup();assert.throws(()=>run(`validateStore(normalizeLegacy({worlds:[{id:'w',name:'W'}],realms:[{id:'r',name:'R',worldId:'missing'}],regions:[],settlements:[]}))`),/missing world/);assert.throws(()=>run(`validateStore(normalizeLegacy({worlds:[{id:'w',name:'W'},{id:'w',name:'Other'}],realms:[],regions:[],settlements:[]}))`),/unique/)});
test('locks serialize concurrent tabs so only the first snapshot commits',async()=>{
 const first=setup(),second=setup();second.ctx.localStorage=first.localStorage;
 let queue=Promise.resolve();const locks={request:(_name,callback)=>{const task=queue.then(callback);queue=task.then(()=>{},()=>{});return task}};
 first.ctx.navigator.locks=locks;second.ctx.navigator.locks=locks;
 const results=await Promise.all([first.run(`save(d=>d.worlds.push({id:'a',name:'First'}))`),second.run(`save(d=>d.worlds.push({id:'b',name:'Second'}))`)]);
 assert.deepEqual(results,[true,false]);assert.equal(JSON.parse(first.memory.get('realmwright.browser.v1')).data.worlds[0].name,'First');
});
test('storage notifications block saves even if contents later appear unchanged',async()=>{
 const {run,events}=setup();events.storage({key:'realmwright.browser.v1',newValue:'different'});assert.equal(await run(`save(d=>d.worlds.push({id:'a',name:'A'}))`),false);
});
const connected=JSON.stringify({worlds:[{id:'w',name:'Home'},{id:'other',name:'Elsewhere'}],realms:[{id:'r',worldId:'w',name:'The Realm',capitalId:'s',modified:'2026-03-01T00:00:00Z'},{id:'r2',worldId:'w',name:'Other Realm',capitalId:'s'},{id:'foreign-r',worldId:'other',name:'Foreign'}],regions:[{id:'p',worldId:'w',name:'Parent',realmId:'r',modified:'2026-02-01T00:00:00Z'},{id:'g',worldId:'w',name:'Child',parentId:'p',realmId:'r',modified:'2026-04-01T00:00:00Z'},{id:'foreign-g',worldId:'other',name:'Foreign Region',realmId:'foreign-r'}],settlements:[{id:'s',worldId:'w',name:'Capital',realmId:'r',regionId:'g',modified:'2026-05-01T00:00:00Z'},{id:'foreign-s',worldId:'other',name:'Foreign Settlement',realmId:'foreign-r'}]});
test('realm overview derives capital and directly associated entries within its world',()=>{
 const {run}=setup(connected);run(`current='w'`);assert.equal(run(`relatedFor('realms',data.realms[0]).capital.name`),'Capital');
 assert.equal(run(`relatedFor('realms',data.realms[0]).regions.map(x=>x.id).join(',')`),'p,g');assert.equal(run(`relatedFor('realms',data.realms[0]).settlements.map(x=>x.id).join(',')`),'s');
 assert.equal(run(`recentForRealm(data.realms[0],relatedFor('realms',data.realms[0])).map(x=>x.item.id).join(',')`),'s,g,r,p');
});
test('region and settlement relationships navigate in both directions, including capital without ownership',()=>{
 const {run}=setup(connected);run(`current='w'`);
 assert.equal(run(`relatedFor('regions',data.regions[1]).parent.id`),'p');assert.equal(run(`relatedFor('regions',data.regions[0]).children[0].id`),'g');
 assert.equal(run(`relatedFor('regions',data.regions[1]).settlements[0].id`),'s');
 assert.equal(run(`relatedFor('settlements',data.settlements[0]).capitalOf.map(x=>x.id).join(',')`),'r,r2');
});
test('empty relationships and omitted dates remain empty; names are escaped in links',()=>{
 const {run}=setup(connected);run(`current='w'`);assert.equal(run(`relatedFor('realms',data.realms[1]).regions.length`),0);
 assert.equal(run(`recentForRealm(data.realms[1],relatedFor('realms',data.realms[1])).length`),0);
 const html=run(`linkRecord('regions',{id:'x"y',name:'<script>bad</script>'})`);assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/);assert.match(html,/x&quot;y/);
});
test('detail navigation keeps a trail without crossing worlds',()=>{
 const {run}=setup(connected);run(`current='w';openDetail('realms','r');openDetail('regions','g',{push:true})`);
 assert.equal(run('detailTrail.length'),2);assert.equal(run('detailTrail[0].id'),'r');assert.equal(run('detailTrail[1].id'),'g');
 run(`openDetail('realms','foreign-r',{push:true})`);assert.equal(run('detailTrail.length'),2);
});
test('related buttons open records and return to the previous entry',async()=>{
 const {run,events}=setup(connected);run(`current='w';openDetail('realms','r')`);
 const click=async dataset=>events['document:click']({target:{closest:()=>({dataset,matches:()=>false})}});
 await click({related:'regions',id:'g'});assert.equal(run('detailTrail.at(-1).id'),'g');
 await click({related:'settlements',id:'s'});assert.equal(run('detailTrail.at(-1).id'),'s');
 await click({relatedBack:''});assert.equal(run('detailTrail.at(-1).id'),'g');
 await click({relatedBack:''});assert.equal(run('detailTrail.at(-1).id'),'r');assert.equal(run('detailTrail.length'),1);
});
const newWorld=`({format:'realmwright-world',version:3,locations:[],eras:[],events:[],maps:[],markers:[],world:{id:'w',name:'A world'},realms:[{id:'r',worldId:'w',name:'Harbor'}],regions:[],settlements:[],characters:[{id:'c',worldId:'w',name:'Aster',type:'Explorer'}],factions:[{id:'f',worldId:'w',name:'The Cartographers'}],cultures:[{id:'u',worldId:'w',name:'Islander'}],languages:[{id:'l',worldId:'w',name:'Shore tongue'}],links:[{id:'link1',worldId:'w',fromKind:'characters',fromId:'c',toKind:'realms',toId:'r',label:'travels in'},{id:'link2',worldId:'w',fromKind:'characters',fromId:'c',toKind:'languages',toId:'l',label:'speaks'}]})`;
test('old schema 2 library migrates on save and retains its worlds',async()=>{
 const old=JSON.stringify({schemaVersion:2,data:{worlds:[{id:'w',name:'Old'}],realms:[],regions:[],settlements:[]}}),{run,memory}=setup(old);
 assert.equal(run(`data.worlds[0].name`),'Old');assert.equal(run(`data.characters.length`),0);assert.equal(await run(`save(d=>d.characters.push({id:'c',worldId:'w',name:'Aster'}))`),true);
 const stored=JSON.parse(memory.get('realmwright.browser.v1'));assert.equal(stored.schemaVersion,4);assert.equal(stored.data.worlds[0].name,'Old');assert.equal(stored.data.characters[0].name,'Aster');
});
test('new world backups preserve all record types and links when copied',()=>{
 const {run}=setup();assert.equal(run(`validatePackage(${newWorld}).links.length`),2);
 assert.equal(run(`(()=>{const p=clonePackage(${newWorld});return p.world.id!=='w'&&p.links[0].fromId===p.characters[0].id&&p.links[0].toId===p.realms[0].id&&p.links[1].toId===p.languages[0].id&&p.links[0].worldId===p.world.id&&p.factions.length===1&&p.cultures.length===1})()`),true);
});
test('links are bidirectional, preserve descriptions, and cannot cross worlds or duplicate',()=>{
 const {run}=setup();run(`data=blank();addPackage(data,${newWorld});current='w'`);
 assert.equal(run(`linksFor('characters','c').length`),2);assert.equal(run(`linksFor('realms','r')[0].label`),'travels in');
 assert.throws(()=>run(`(()=>{let p=${newWorld};p.links[0].toId='missing';validatePackage(p)})()`),/missing/);
 assert.throws(()=>run(`(()=>{let p=${newWorld};p.links[0].worldId='different';validatePackage(p)})()`),/invalid/);
 assert.throws(()=>run(`(()=>{let p=${newWorld};p.links.push({...p.links[0],id:'another',fromKind:'realms',fromId:'r',toKind:'characters',toId:'c'});validatePackage(p)})()`),/duplicated/);
});
test('new entries expose links and names are escaped in connection markup',()=>{
 const {run}=setup();run(`data=blank();addPackage(data,${newWorld});current='w';data.characters[0].name='<script>bad</script>';openDetail('realms','r')`);
 const html=run(`document.querySelector('#modalBody').innerHTML`);assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>bad/);assert.match(html,/data-related="characters"/);
});
test('version 1 backups migrate while unsupported new versions remain rejected',()=>{
 const {run}=setup();assert.equal(run(`normalizePackage(${good}).version`),3);assert.equal(run(`normalizePackage(${good}).characters.length`),0);
 assert.throws(()=>run(`normalizePackage({format:'realmwright-world',version:99})`),/not a supported/);
});
test('connection editor saves and removes a two-way link without deleting either record',async()=>{
 const {run,ctx,events}=setup();run(`data=blank();addPackage(data,${newWorld});data.links=[];localStorage.setItem('realmwright.browser.v1',JSON.stringify({schemaVersion:3,data}));loadedRaw=localStorage.getItem('realmwright.browser.v1');current='w';openDetail('characters','c');connectionEditor('characters','c')`);
 // Realm is first in the available target list; submit the same values a browser form provides.
 ctx.FormData=class {get(k){return {target:'0',label:'visits'}[k]}};
 await run(`document.querySelector('#connectionForm').handlers.submit({preventDefault(){},currentTarget:{}})`);
 assert.equal(run(`linksFor('characters','c').length`),1);assert.equal(run(`linksFor('realms','r')[0].label`),'visits');
 const linkId=run('data.links[0].id');
 const click=async dataset=>events['document:click']({target:{closest:()=>({dataset,matches:()=>false})}});
 await click({unlink:linkId});await click({confirmUnlink:linkId});
 assert.equal(run('data.links.length'),0);assert.equal(run('data.realms.length'),1);assert.equal(run('data.characters.length'),1);
});
test('records with connections are protected from deletion',()=>{
 const {run}=setup();run(`data=blank();addPackage(data,${newWorld});current='w';confirmDelete('characters',data.characters[0])`);
 const html=run(`document.querySelector('#modalBody').innerHTML`);assert.match(html,/referenced by 2/);assert.doesNotMatch(html,/data-confirm-delete/);
});
test('importing a conflicting world copies all new records and preserves links',async()=>{
 const {run}=setup();assert.equal(await run(`save(d=>addPackage(d,${newWorld}))`),true);
 run(`importPreview(${newWorld})`);assert.match(run(`document.querySelector('#modalBody').innerHTML`),/separate copies/);
 await run(`document.querySelector('#confirmImport').onclick()`);
 assert.equal(run('data.worlds.length'),2);assert.equal(run('data.characters.length'),2);assert.equal(run('data.links.length'),4);
 assert.equal(run(`(()=>{let copy=data.characters.find(x=>x.worldId!==data.worlds[0].id);let link=data.links.find(l=>l.fromId===copy.id&&l.toKind==='languages');return !!link&&data.languages.some(x=>x.id===link.toId&&x.worldId===copy.worldId)})()`),true);
});
test('whole library version 1 imports and extends existing entries',async()=>{
 const {run}=setup();run(`importPreview({format:'realmwright-library',version:1,data:{worlds:[{id:'w',name:'Old'}],realms:[],regions:[],settlements:[]}})`);
 await run(`document.querySelector('#confirmImport').onclick()`);assert.equal(run(`data.worlds[0].name`),'Old');assert.equal(run(`data.characters.length`),0);
});
const atlasWorld=`(()=>{let p=structuredClone(${newWorld});p.world.public=true;p.world.notes='WORLD_SECRET';p.world.description='Visible world';p.realms[0].public=true;p.realms[0].privateNotes='REALM_SECRET';p.realms[0].capitalId='hidden-town';p.characters[0].public=true;p.characters[0].notes='CHAR_SECRET';p.languages[0].public=false;p.settlements.push({id:'hidden-town',worldId:'w',name:'HIDDEN_TOWN',public:false});p.locations.push({id:'spot',worldId:'w',name:'Public place',public:true});p.events.push({id:'event',worldId:'w',name:'Public event',year:42,public:true,privateNotes:'EVENT_SECRET'});p.eras.push({id:'era',worldId:'w',name:'Hidden era',year:1,public:false});p.links[0].public=true;p.links[1].public=true;p.maps.push({id:'map',worldId:'w',name:'Map',image:'data:image/png;base64,YWJj',public:true});p.markers.push({id:'mark',worldId:'w',mapId:'map',name:'Spot',targetKind:'locations',targetId:'spot',x:.5,y:.25,public:true});return p})()`;
test('player-safe export contains only opted-in data and no creator notes or dangling references',()=>{
 const {run}=setup();run(`data=blank();addPackage(data,${atlasWorld});current='w'`);const result=JSON.parse(run(`JSON.stringify(playerSafePackage('w'))`));const text=JSON.stringify(result);
 for(const secret of ['WORLD_SECRET','REALM_SECRET','CHAR_SECRET','EVENT_SECRET','HIDDEN_TOWN','hidden-town','Hidden era','Shore tongue'])assert.equal(text.includes(secret),false,secret);
 assert.equal(result.events[0].name,'Public event');assert.equal(result.links.length,1);assert.equal(result.markers.length,1);assert.equal(result.realms[0].capitalId,undefined);
 assert.equal(run(`validatePackage(playerSafePackage('w')).format`),'realmwright-world');
});
test('sharing requires an explicitly public world; unmarked map or marker remains private',()=>{
 const {run}=setup();run(`data=blank();addPackage(data,${atlasWorld});current='w';data.worlds[0].public=false`);assert.throws(()=>run(`playerSafePackage('w')`),/Mark the world as public/);
 run(`data.worlds[0].public=true;data.maps[0].public=false`);assert.equal(run(`playerSafePackage('w').markers.length`),0);assert.equal(run(`playerSafePackage('w').maps.length`),0);
});
test('map and marker backup duplication remaps all references and retains image',()=>{
 const {run}=setup();assert.equal(run(`(()=>{let p=clonePackage(${atlasWorld});return p.markers[0].mapId===p.maps[0].id&&p.markers[0].targetId===p.locations[0].id&&p.maps[0].worldId===p.world.id&&p.maps[0].image==='data:image/png;base64,YWJj'})()`),true);
 assert.throws(()=>run(`(()=>{let p=${atlasWorld};p.markers[0].targetId='missing';validatePackage(p)})()`),/marker/);
 assert.throws(()=>run(`(()=>{let p=${atlasWorld};p.maps[0].image='data:image/svg+xml;base64,YWJj';validatePackage(p)})()`),/image/);
});
test('chronicle sorts dated records chronologically and undated records last',()=>{
 const {run}=setup();run(`data=blank();addPackage(data,${atlasWorld});current='w';data.events.push({id:'old',worldId:'w',name:'Earliest event',year:-20},{id:'undated',worldId:'w',name:'No year'});`);
 const html=run('renderChronicle()');assert.ok(html.indexOf('Earliest event')<html.indexOf('Hidden era'));assert.ok(html.indexOf('Hidden era')<html.indexOf('Public event'));assert.ok(html.indexOf('Public event')<html.indexOf('No year'));
});
test('schema 3 worlds upgrade without introducing public visibility',async()=>{
 const old={schemaVersion:3,data:{worlds:[{id:'w',name:'Old'}],realms:[],regions:[],settlements:[],characters:[],factions:[],cultures:[],languages:[],links:[]}};const {run,memory}=setup(JSON.stringify(old));assert.equal(run('data.maps.length'),0);assert.equal(run('data.worlds[0].public'),undefined);assert.equal(await run(`save(d=>d.events.push({id:'e',worldId:'w',name:'A date',year:-5}))`),true);assert.equal(JSON.parse(memory.get('realmwright.browser.v1')).schemaVersion,4);
});
test('a conflicting backup imports a separate atlas and remaps its markers',async()=>{
 const {run}=setup();assert.equal(await run(`save(d=>addPackage(d,${atlasWorld}))`),true);run(`importPreview(${atlasWorld})`);await run(`document.querySelector('#confirmImport').onclick()`);
 assert.equal(run('data.maps.length'),2);assert.equal(run('data.markers.length'),2);assert.equal(run(`(()=>{const m=data.markers[1],map=data.maps.find(x=>x.id===m.mapId),place=data.locations.find(x=>x.id===m.targetId);return !!map&&!!place&&map.worldId===m.worldId&&place.worldId===m.worldId})()`),true);
});
test('player-safe export removes private connections even when their endpoints are public',()=>{
 const {run}=setup();run(`data=blank();addPackage(data,${atlasWorld});current='w';data.links[0].public=false`);assert.equal(run(`playerSafePackage('w').links.length`),0);
});
test('chronicle events can connect to factions and are retained in backups',()=>{
 const {run}=setup();run(`data=blank();addPackage(data,${atlasWorld});current='w';data.links.push({id:'event-link',worldId:'w',fromKind:'events',fromId:'event',toKind:'factions',toId:'f',label:'involved',public:false})`);
 assert.equal(run(`linksFor('events','event')[0].toId`),'f');assert.equal(run(`validatePackage(packageWorld('w')).events.length`),1);assert.equal(run(`packageWorld('w').links.length`),3);
});
test('version 2 worlds upgrade without marking any data public',()=>{
 const {run}=setup();assert.equal(run(`(()=>{let p=structuredClone(${newWorld});p.version=2;delete p.maps;delete p.markers;delete p.locations;delete p.eras;delete p.events;let n=normalizePackage(p);return n.version===3&&n.world.public===undefined&&n.maps.length===0&&n.characters[0].name==='Aster'})()`),true);
});
