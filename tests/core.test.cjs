const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
const {test}=require('node:test');
const source=readFileSync('app.js','utf8');
function setup(initial=null){
 const elements=new Map(), events={};
 function element(){return {innerHTML:'',dataset:{},style:{},addEventListener(){},querySelector(){return element()},showModal(){this.open=true},close(){this.open=false}}}
 const doc={body:element(),querySelector:s=>{if(!elements.has(s))elements.set(s,element());return elements.get(s)},addEventListener(){},createElement:element};
 const memory=new Map();if(initial!==null)memory.set('realmwright.browser.v1',initial);
 const localStorage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
 const ctx=vm.createContext({document:doc,window:{addEventListener:(name,fn)=>events[name]=fn},localStorage,navigator:{},crypto:webcrypto,structuredClone,Blob,URL,alert(){},setTimeout:()=>0,clearTimeout,console});
 vm.runInContext(source,ctx);return {ctx,memory,localStorage,events,run:code=>vm.runInContext(code,ctx),doc};
}
const good=`({format:'realmwright-world',version:1,world:{id:'w',name:'World'},realms:[{id:'r',worldId:'w',name:'Realm',capitalId:'s'}],regions:[{id:'g',worldId:'w',name:'Region',realmId:'r'}],settlements:[{id:'s',worldId:'w',name:'Town',regionId:'g',realmId:'r'}]})`;
test('valid backups preserve related records and copies remap every reference',()=>{let {run}=setup();assert.equal(run(`validatePackage(${good}).world.name`),'World');assert.equal(run(`(()=>{let p=clonePackage(${good}); return p.world.id!=='w' && p.realms[0].worldId===p.world.id && p.settlements[0].regionId===p.regions[0].id && p.realms[0].capitalId===p.settlements[0].id})()`),true)});
test('rejects cycles, missing references, duplicates and malformed fields',()=>{let {run}=setup();assert.throws(()=>run(`(()=>{let p=${good};p.regions[0].parentId='g';return validatePackage(p)})()`),/cycle/);assert.throws(()=>run(`(()=>{let p=${good};p.settlements[0].regionId='missing';return validatePackage(p)})()`),/missing/);assert.throws(()=>run(`(()=>{let p=${good};p.realms[0].id='w';return validatePackage(p)})()`),/unique/);assert.throws(()=>run(`(()=>{let p=${good};p.world.modified='nope';return validatePackage(p)})()`),/date/);assert.throws(()=>run(`(()=>{let p=${good};p.world.description={};return validatePackage(p)})()`),/text field/)});
test('legacy library migrates on save without losing records',async()=>{const legacy=JSON.stringify({worlds:[{id:'a',name:'A'}],realms:[],regions:[],settlements:[]});const {run,memory}=setup(legacy);assert.equal(run('data.worlds[0].name'),'A');assert.equal(await run(`save(d=>d.worlds.push({id:'b',name:'B'}))`),true);let saved=JSON.parse(memory.get('realmwright.browser.v1'));assert.equal(saved.schemaVersion,2);assert.deepEqual(saved.data.worlds.map(w=>w.name),['A','B'])});
test('quota errors leave previous data and storage intact',async()=>{const {run,memory,localStorage}=setup();assert.equal(await run(`save(d=>d.worlds.push({id:'a',name:'A'}))`),true);let before=memory.get('realmwright.browser.v1');localStorage.setItem=()=>{throw Error('quota')};assert.equal(await run(`save(d=>d.worlds.push({id:'b',name:'B'}))`),false);assert.equal(memory.get('realmwright.browser.v1'),before);assert.equal(run('data.worlds.length'),1)});
test('stale tabs cannot overwrite a newer saved snapshot',async()=>{const {run,memory}=setup();memory.set('realmwright.browser.v1',JSON.stringify({worlds:[{id:'z',name:'Newer'}],realms:[],regions:[],settlements:[]}));assert.equal(await run(`save(d=>d.worlds.push({id:'a',name:'A'}))`),false);assert.match(memory.get('realmwright.browser.v1'),/Newer/)});
test('malformed and future-version stores remain untouched in recovery mode',async()=>{for(const raw of ['not json',JSON.stringify({schemaVersion:99,data:{}})]){const {run,memory,doc}=setup(raw);assert.equal(doc.body.dataset.readonly,'true');assert.equal(await run(`save(d=>d.worlds.push({id:'a',name:'A'}))`),false);assert.equal(memory.get('realmwright.browser.v1'),raw);assert.equal(run('recoveryRaw'),raw)}});
test('validation refuses orphaned records and duplicate IDs across worlds',()=>{const {run}=setup();assert.throws(()=>run(`validateStore({worlds:[{id:'w',name:'W'}],realms:[{id:'r',name:'R',worldId:'missing'}],regions:[],settlements:[]})`),/missing world/);assert.throws(()=>run(`validateStore({worlds:[{id:'w',name:'W'},{id:'w',name:'Other'}],realms:[],regions:[],settlements:[]})`),/unique/)});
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
