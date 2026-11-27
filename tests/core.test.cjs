const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
const {test}=require('node:test');
const elements=new Map();
function element(){return {innerHTML:'',dataset:{},style:{},addEventListener(){},querySelector(){return element()},showModal(){this.open=true},close(){this.open=false}}}
const doc={body:element(),querySelector:s=>{if(!elements.has(s))elements.set(s,element());return elements.get(s)},addEventListener(){},createElement:element};
const memory=new Map(),ctx=vm.createContext({document:doc,localStorage:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)},navigator:{},crypto:webcrypto,structuredClone,Blob,URL,alert(){},setTimeout,clearTimeout,console});
vm.runInContext(readFileSync('app.js','utf8'),ctx);
function run(code){return vm.runInContext(code,ctx)}
const good=`({format:'realmwright-world',version:1,world:{id:'w',name:'World'},realms:[{id:'r',worldId:'w',name:'Realm',capitalId:'s'}],regions:[{id:'g',worldId:'w',name:'Region',realmId:'r'}],settlements:[{id:'s',worldId:'w',name:'Town',regionId:'g',realmId:'r'}]})`;
test('valid backups preserve their related records',()=>{assert.equal(run(`validatePackage(${good}).world.name`),'World')});
test('copies remap identifiers and associations',()=>{assert.equal(run(`(()=>{let p=clonePackage(${good}); return p.world.id!=='w' && p.realms[0].worldId===p.world.id && p.settlements[0].regionId===p.regions[0].id && p.realms[0].capitalId===p.settlements[0].id})()`),true)});
test('rejects cycles, broken references and duplicate IDs',()=>{assert.throws(()=>run(`(()=>{let p=${good};p.regions[0].parentId='g';return validatePackage(p)})()`),/cycle/);assert.throws(()=>run(`(()=>{let p=${good};p.settlements[0].regionId='missing';return validatePackage(p)})()`),/missing/);assert.throws(()=>run(`(()=>{let p=${good};p.realms[0].id='w';return validatePackage(p)})()`),/unique/)});
test('save writes a complete snapshot and keeps existing data on storage failure',()=>{assert.equal(run(`save(d=>d.worlds.push({id:'a',name:'A'}))`),true);assert.match(memory.get('realmwright.browser.v1'),/"name":"A"/);ctx.localStorage.setItem=()=>{throw Error('quota')};assert.equal(run(`save(d=>d.worlds.push({id:'b',name:'B'}))`),false);assert.equal(run(`data.worlds.length`),1)});
