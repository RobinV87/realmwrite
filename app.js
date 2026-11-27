const KEY='realmwright.browser.v1';
const $=s=>document.querySelector(s), app=$('#app'), modal=$('#modal'), modalBody=$('#modalBody');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const id=()=>crypto.randomUUID(), now=()=>new Date().toISOString();
const KINDS=['realms','regions','settlements','characters','factions','cultures','languages'];
const NEW_KINDS=['characters','factions','cultures','languages'];
const blank=()=>Object.fromEntries(['worlds',...KINDS,'links'].map(k=>[k,[]]));
function normalizeLegacy(o){if(!o||typeof o!=='object')return o;const copy=structuredClone(o);for(const k of [...NEW_KINDS,'links'])if(!(k in copy))copy[k]=[];return copy;}
const TEXT_FIELDS=['description','genre','notes','coverUri','calendar','type','government','geography','currency','founding','status','publicNotes','privateNotes','terrain','climate','resources','economy','landmarks'];
const REF_FIELDS=['worldId','realmId','regionId','parentId','capitalId'];
let data, current=null, tab='overview', search='', showArchived=false, detailTrail=[];
// Keep the exact source snapshot to detect changes made by another tab before writing.
let loadedRaw=null, recoveryRaw=null, storageError=null, stale=false;
try {
  loadedRaw=localStorage.getItem(KEY);
  const stored=loadedRaw===null?blank():JSON.parse(loadedRaw);
  if(stored && Object.prototype.hasOwnProperty.call(stored,'schemaVersion')) {
    if(![2,3].includes(stored.schemaVersion)) throw Error('This library was saved by an unsupported version of Realmwright.');
    data=stored.schemaVersion===2?normalizeLegacy(stored.data):stored.data;
  } else data=normalizeLegacy(stored); // Original version 1 format: migrated on the first successful save.
  validateStore(data);
} catch(e) {
  recoveryRaw=loadedRaw; storageError=e.message||'Browser storage is unavailable.'; data=blank();
  document.body.dataset.readonly='true';
}
function validStore(o){try{validateStore(o);return true;}catch{return false;}}
async function save(mutator){
  if(document.body.dataset.readonly){notify('Saving is disabled until the storage problem is resolved.');return false;}
  const commit=()=>{try {
    if(stale || localStorage.getItem(KEY)!==loadedRaw){stale=true;notify('This library changed in another tab. Copy any unsaved text, then reload before saving.');return false;}
    const next=structuredClone(data);mutator(next);validateStore(next);
    const serialized=JSON.stringify({schemaVersion:3,data:next});
    localStorage.setItem(KEY,serialized);loadedRaw=serialized;data=next;return true;
  } catch(e){notify('Could not save: '+(e.message||'browser storage unavailable'));return false;}};
  try {return navigator.locks ? await navigator.locks.request('realmwright-library-write',commit) : commit();}
  catch(e){notify('Could not save: '+(e.message||'browser storage unavailable'));return false;}
}
window.addEventListener('storage',e=>{if(e.key===KEY&&e.newValue!==loadedRaw){stale=true;notify('Your library changed in another tab. Copy unsaved text, then reload this page.');}});
function notify(message){let el=$('#toast');el.textContent=message;el.style.display='block';clearTimeout(notify.timer);notify.timer=setTimeout(()=>el.style.display='none',4500);}
function date(d){return d?new Date(d).toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric'}):'—';}
function realmCount(w){return data.realms.filter(x=>x.worldId===w.id&&!x.archived).length;}
function match(x,q){return Object.values(x).some(v=>typeof v==='string'&&v.toLocaleLowerCase().includes(q.toLocaleLowerCase()));}
function title(k){return {worlds:'World',realms:'Realm',regions:'Region',settlements:'Settlement',characters:'Character',factions:'Faction',cultures:'Culture',languages:'Language'}[k];}
function world(){return data.worlds.find(x=>x.id===current);}
function byWorld(k){return data[k].filter(x=>x.worldId===current);}
function nameFor(k,v){return data[k].find(x=>x.id===v)?.name||'—';}
function showModal(html){modalBody.innerHTML=html;modal.showModal();}
function close(){if(modal.open)modal.close();}
function header(k,action='Create'){return `<div class="modal-header"><p class="eyebrow">THE WORLDBUILDING WORKSHOP</p><h2>${action} ${k.toLowerCase()}</h2></div>`;}
function field(label,key,value='',type='text',required=false,full=false){return `<label class="field ${full?'full':''}">${label}${required?' *':''}${type==='textarea'?`<textarea name="${key}">${esc(value)}</textarea>`:`<input name="${key}" type="${type}" value="${esc(value)}" ${required?'required':''} ${type==='number'?'min="0" step="1"':''}>`}</label>`;}
function select(label,key,value,options){return `<label class="field">${label}<select name="${key}"><option value="">None</option>${options.map(x=>`<option value="${esc(x.id)}" ${x.id===value?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label>`;}
function editor(kind,item=null){const v=item||{}, edit=!!item; let body=field('Name','name',v.name,'text',true,true)+field('Description','description',v.description,'textarea',false,true);
 if(kind==='worlds') body+=field('Genre','genre',v.genre)+field('Notes','notes',v.notes,'textarea',false,true);
 if(kind==='realms') body+=field('Realm type','type',v.type)+field('Government','government',v.government)+field('Geography','geography',v.geography,'textarea',false,true)+select('Capital','capitalId',v.capitalId,byWorld('settlements'))+field('Estimated population','population',v.population,'number')+field('Currency','currency',v.currency)+field('Founding date or era','founding',v.founding)+field('Status','status',v.status)+field('Cultural and historical notes','publicNotes',v.publicNotes,'textarea',false,true)+field('Private creator notes','privateNotes',v.privateNotes,'textarea',false,true);
 if(kind==='regions') body+=select('Realm','realmId',v.realmId,byWorld('realms'))+select('Parent region','parentId',v.parentId,byWorld('regions').filter(x=>x.id!==v.id))+field('Terrain','terrain',v.terrain)+field('Climate','climate',v.climate)+field('Estimated population','population',v.population,'number')+field('Natural resources','resources',v.resources)+field('Notes','notes',v.notes,'textarea',false,true);
 if(kind==='settlements') body+=field('Settlement type','type',v.type)+field('Estimated population','population',v.population,'number')+select('Realm','realmId',v.realmId,byWorld('realms'))+select('Region','regionId',v.regionId,byWorld('regions'))+field('Government','government',v.government)+field('Economic specialization','economy',v.economy)+field('Primary resources','resources',v.resources)+field('Important landmarks','landmarks',v.landmarks)+field('Notes','notes',v.notes,'textarea',false,true);
 if(NEW_KINDS.includes(kind)) body+=field(kind==='characters'?'Role or occupation':kind==='factions'?'Kind of faction':kind==='cultures'?'Cultural identity':'Language family or type','type',v.type)+field('Notes','notes',v.notes,'textarea',false,true)+field('Private creator notes','privateNotes',v.privateNotes,'textarea',false,true);
 showModal(`${header(title(kind),edit?'Edit':'Create')}<form id="editor"><div class="modal-content"><div class="fields">${body}</div><p class="error" id="formError" role="alert"></p></div><div class="modal-footer">${edit?`<button type="button" class="danger left" data-delete="${kind}" data-id="${esc(v.id)}">Delete</button>`:''}<button type="button" class="secondary" data-close>Cancel</button><button class="primary">Save ${title(kind).toLowerCase()}</button></div></form>`);
 $('#editor').addEventListener('submit',async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.currentTarget));f.name=f.name.trim();if(!f.name){$('#formError').textContent='Please enter a name.';return;} for(const key of ['realmId','regionId','parentId','capitalId'])if(key in f&&!f[key])f[key]=null;if('population'in f){if(f.population!==''&&(!Number.isSafeInteger(Number(f.population))||Number(f.population)<0)){ $('#formError').textContent='Population must be a whole number of zero or more.';return;} f.population=f.population===''?null:Number(f.population);}
 if(kind==='regions'&&f.parentId){let seen=new Set([v.id]);let p=f.parentId;while(p){if(seen.has(p)){$('#formError').textContent='A region cannot be its own ancestor.';return;}seen.add(p);p=byWorld('regions').find(x=>x.id===p)?.parentId;}}
 const ok=await save(d=>{let entry=edit?d[kind].find(x=>x.id===v.id):null;if(!edit){entry={id:id(),created:now(),...(kind!=='worlds'?{worldId:current}:{}),...(kind==='worlds'||kind==='realms'?{archived:false}:{})};d[kind].push(entry);}Object.assign(entry,f,{modified:now()});if(kind!=='worlds'){let w=d.worlds.find(x=>x.id===current);if(w)w.modified=now();}});if(ok){close();render();notify(`${title(kind)} saved.`);}});
}
function confirmDelete(kind,item){let children=kind==='worlds'?KINDS.flatMap(k=>data[k]).filter(x=>x.worldId===item.id).length:kind==='realms'?[...data.regions,...data.settlements].filter(x=>x.realmId===item.id).length:kind==='regions'?[...data.regions.filter(x=>x.parentId===item.id),...data.settlements.filter(x=>x.regionId===item.id)].length:kind==='settlements'?data.realms.filter(x=>x.capitalId===item.id).length:0;
 children+=data.links.filter(l=>l.fromId===item.id||l.toId===item.id).length;
 showModal(`${header(title(kind),'Delete')}<div class="modal-content"><p>Delete <strong>${esc(item.name)}</strong>? This cannot be undone.</p>${children?`<p class="error">This entry is referenced by ${children} other record(s). Reassign them or remove their connections first.</p>`:''}</div><div class="modal-footer"><button class="secondary" data-close>Cancel</button>${children?'':`<button class="danger" data-confirm-delete="${kind}" data-id="${esc(item.id)}">Delete permanently</button>`}</div>`);}
function render(){if(storageError){app.innerHTML=`<div class="page-head"><div><p class="eyebrow">RECOVERY MODE</p><h1>Your library needs attention</h1><p class="intro">The saved library could not be opened. Nothing has been changed or deleted.</p></div></div><p class="error">${esc(storageError)}</p><p class="intro">Download the original stored data before taking further steps. Keep this file safe; it may contain private notes. You can also open Realmwright in another browser and import a previous backup there.</p><div class="actions" style="margin-top:24px">${recoveryRaw!==null?'<button class="primary" data-recovery>Download stored data</button>':''}<button class="secondary" data-reload>Try again</button></div>`;return;}if(current&&!world())current=null; if(!current){let list=data.worlds.filter(w=>(showArchived||!w.archived)&&match(w,search));app.innerHTML=`<div class="page-head"><div><p class="eyebrow">YOUR WORLDS, YOUR STORIES</p><h1>The world library</h1><p class="intro">Every great story starts somewhere. Make a world worth exploring.</p></div><button class="primary" data-new="worlds">＋ &nbsp; Create a world</button></div><div class="toolbar"><label class="search"><span class="sr-only"></span><input id="search" aria-label="Search worlds" placeholder="Search your worlds..." value="${esc(search)}"></label><label class="check"><input id="archived" type="checkbox" ${showArchived?'checked':''}> Show archived</label><button class="secondary" data-import>Import</button><button class="secondary" data-export-all>Back up all</button></div><div class="section-top"><span class="section-label">YOUR COLLECTION</span><span class="count">${list.length} ${list.length===1?'world':'worlds'}</span></div>${list.length?`<div class="world-grid">${list.map(w=>`<button class="world-card" data-open="${esc(w.id)}"><div class="card-art"><span>✧</span><span>${esc(w.genre||'A WORLD OF YOUR OWN')}</span></div><div class="card-body"><h3>${esc(w.name)}</h3><p>${esc(w.description||'A world waiting to be explored.')}</p><div class="card-meta"><span>${realmCount(w)} ${realmCount(w)===1?'realm':'realms'} ${w.archived?'· Archived':''}</span><span>Edited ${date(w.modified)}</span></div></div></button>`).join('')}</div>`:`<div class="empty"><div class="compass">✧</div><h2>${data.worlds.length?'Nothing found':'A blank page is a beginning'}</h2><p>${data.worlds.length?'Try a different search or show archived worlds.':'Create your first world and begin giving shape to the places, people and histories within it.'}</p><button class="primary" data-new="worlds">＋ &nbsp; Create a world</button></div>`}`;
 }else{const w=world(), rows=tab==='overview'?[]:byWorld(tab).filter(x=>match(x,search));app.innerHTML=`<button class="back" data-back>← &nbsp; World library</button><div class="page-head"><div><p class="eyebrow">${esc(w.genre||'YOUR WORLD')}</p><h1>${esc(w.name)}</h1><p class="intro">${esc(w.description||'A world waiting to be explored.')}</p></div><div class="actions"><button class="secondary" data-edit="worlds" data-id="${esc(w.id)}">Edit world</button><button class="secondary" data-export="${esc(w.id)}">Export</button></div></div><div class="actions"><button class="secondary" data-duplicate="${esc(w.id)}">Duplicate</button><button class="secondary" data-archive="${esc(w.id)}">${w.archived?'Unarchive':'Archive'}</button><button class="secondary" data-delete="worlds" data-id="${esc(w.id)}">Delete</button></div><nav class="tabs" aria-label="World sections">${[['overview','Overview'],['realms','Realms'],['regions','Regions'],['settlements','Settlements'],['characters','Characters'],['factions','Factions'],['cultures','Cultures'],['languages','Languages']].map(([k,v])=>`<button class="tab ${tab===k?'active':''}" data-tab="${k}">${v}${k==='overview'?'':` <span class="muted">${byWorld(k).length}</span>`}</button>`).join('')}</nav>${tab==='overview'?`<div class="section-top"><span class="section-label">WORLD AT A GLANCE</span><span class="count">Last edited ${date(w.modified)}</span></div><div class="detail"><div class="fact"><span>Realms</span>${byWorld('realms').length}</div><div class="fact"><span>Regions</span>${byWorld('regions').length}</div><div class="fact"><span>Settlements</span>${byWorld('settlements').length}</div></div><p class="section-label">WORLD NOTES</p><p class="intro">${esc(w.notes||'No notes yet. Edit your world to add some.')}</p><p class="section-label" style="margin-top:35px">BEGIN EXPLORING</p><div class="actions"><button class="secondary" data-new="realms">＋ Realm</button><button class="secondary" data-new="regions">＋ Region</button><button class="secondary" data-new="settlements">＋ Settlement</button></div>`:`<div class="toolbar"><label class="search"><input id="search" aria-label="Search ${tab}" placeholder="Search ${tab}..." value="${esc(search)}"></label><button class="primary" data-new="${tab}">＋ ${title(tab)}</button></div>${rows.length?rows.map(x=>entry(tab,x)).join(''):`<div class="empty"><div class="compass">✧</div><h2>No ${tab} found</h2><p>Add a ${title(tab).toLowerCase()} or try another search.</p><button class="primary" data-new="${tab}">＋ ${title(tab)}</button></div>`}`}`;}
 let input=$('#search');if(input){input.addEventListener('input',e=>{let pos=e.target.selectionStart;search=e.target.value;render();let n=$('#search');n?.focus();n?.setSelectionRange(pos,pos);});}$('#archived')?.addEventListener('change',e=>{showArchived=e.target.checked;render();});}
function entry(k,x){let detail=k==='realms'?[x.type,x.government,x.population!=null?`${Number(x.population).toLocaleString()} people`:null,x.archived?'Archived':null]:k==='regions'?[x.terrain,x.climate,x.realmId?nameFor('realms',x.realmId):null,x.parentId?`Within ${nameFor('regions',x.parentId)}`:null]:[x.type,x.realmId?nameFor('realms',x.realmId):null,x.regionId?nameFor('regions',x.regionId):null,x.population!=null?`${Number(x.population).toLocaleString()} people`:null];return `<div class="entry"><div><span class="badge">${esc(title(k))}</span><h3>${esc(x.name)}</h3><p>${esc(detail.filter(Boolean).join(' · ')||x.description||'No details added yet.')}</p></div><button class="secondary" data-view="${k}" data-id="${esc(x.id)}">Open</button></div>`;}
// Relationship views are derived from the existing IDs; no data migration is needed.
function relatedFor(kind,x){
 const realms=byWorld('realms'), regions=byWorld('regions'), settlements=byWorld('settlements');
 if(kind==='realms')return {
   capital:settlements.find(s=>s.id===x.capitalId)||null,
   regions:regions.filter(r=>r.realmId===x.id),
   settlements:settlements.filter(s=>s.realmId===x.id)
 };
 if(kind==='regions')return {
   realm:realms.find(r=>r.id===x.realmId)||null,
   parent:regions.find(r=>r.id===x.parentId)||null,
   children:regions.filter(r=>r.parentId===x.id),
   settlements:settlements.filter(s=>s.regionId===x.id)
 };
 return {
   realm:realms.find(r=>r.id===x.realmId)||null,
   region:regions.find(r=>r.id===x.regionId)||null,
   capitalOf:realms.filter(r=>r.capitalId===x.id)
 };
}
function recentForRealm(realm,related){
 // This is a snapshot of latest modification times, not an event log.
 return [{kind:'realms',item:realm},...related.regions.map(item=>({kind:'regions',item})),...related.settlements.map(item=>({kind:'settlements',item}))]
   .filter(x=>x.item.modified||x.item.created)
   .sort((a,b)=>new Date(b.item.modified||b.item.created)-new Date(a.item.modified||a.item.created))
   .slice(0,8);
}
function linkRecord(kind,x){return `<button type="button" class="relation-link" data-related="${kind}" data-id="${esc(x.id)}"><span>${esc(x.name)}</span><span aria-hidden="true">↗</span></button>`;}
function relationSection(label,kind,records,empty){return `<section class="relation-section"><h3>${esc(label)}</h3>${records.length?`<div class="relation-list">${records.map(x=>linkRecord(kind,x)).join('')}</div>`:`<p class="relation-empty">${esc(empty)}</p>`}</section>`;}
function factGrid(facts){return `<div class="detail">${facts.filter(([,v])=>v!==null&&v!==undefined&&v!=='').map(([k,v])=>`<div class="fact"><span>${esc(k)}</span>${esc(v)}</div>`).join('')}</div>`;}
function openDetail(kind,id,{push=false}={}){
 if(!KINDS.includes(kind))return;
 const item=byWorld(kind).find(x=>x.id===id);if(!item)return;
 if(!push)detailTrail=[];
 detailTrail.push({kind,id});
 if(modal.open)close();
 detail(kind,item);
}
function linksFor(kind,itemId){return byWorld('links').filter(l=>(l.fromKind===kind&&l.fromId===itemId)||(l.toKind===kind&&l.toId===itemId));}
function connectionSection(kind,item){
 const links=linksFor(kind,item.id);
 const rows=links.map(l=>{const targetKind=l.fromId===item.id?l.toKind:l.fromKind;const targetId=l.fromId===item.id?l.toId:l.fromId;const target=byWorld(targetKind).find(x=>x.id===targetId);return `<div class="connection-row"><div class="connection-info">${linkRecord(targetKind,target)}<span class="relation-empty">${esc(title(targetKind))}${l.label?' · '+esc(l.label):''}</span></div><button type="button" class="secondary" data-unlink="${esc(l.id)}" aria-label="Remove connection to ${esc(target.name)}">Remove</button></div>`;}).join('');
 return `<section class="relation-section"><h3>Connections</h3><p class="relation-empty">Connect this entry to people, groups, cultures, languages, and places in this world.</p>${links.length?`<div class="relation-list">${rows}</div>`:'<p class="relation-empty">No connections yet.</p>'}<button type="button" class="secondary add-connection" data-connect="${kind}" data-id="${esc(item.id)}">＋ Add connection</button></section>`;
}
function returnToDetail(){const last=detailTrail.pop();close();if(last)openDetail(last.kind,last.id,{push:true});else render();}
function connectionEditor(kind,itemId){
 const source=byWorld(kind).find(x=>x.id===itemId);if(!source)return;
 const existing=new Set(linksFor(kind,itemId).map(l=>l.fromId===itemId?l.toId:l.fromId));
 const targets=KINDS.flatMap(k=>byWorld(k).filter(x=>x.id!==itemId&&!existing.has(x.id)).map(item=>({kind:k,item})));
 close();showModal(`${header('connection','Add')}<form id="connectionForm"><div class="modal-content"><p class="intro">Connect <strong>${esc(source.name)}</strong> to another entry. Both entries will show the connection.</p>${targets.length?`<label class="field connection-field">Entry<select name="target" required><option value="">Choose an entry</option>${targets.map((x,i)=>`<option value="${i}">${esc(title(x.kind))} · ${esc(x.item.name)}</option>`).join('')}</select></label>${field('Connection note (optional)','label','','text',false,true)}`:'<p class="relation-empty">Create another entry in this world before adding a connection.</p>'}<p class="error" id="connectionError" role="alert"></p></div><div class="modal-footer"><button type="button" class="secondary" data-connection-cancel>Cancel</button>${targets.length?'<button class="primary">Add connection</button>':''}</div></form>`);
 $('#connectionForm').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.currentTarget),selected=f.get('target');if(selected===''||selected===null)return;const target=targets[Number(selected)];if(!target){$('#connectionError').textContent='Choose a valid entry.';return;}const label=String(f.get('label')||'').trim();
 const ok=await save(d=>{if(d.links.some(l=>(l.fromId===itemId&&l.toId===target.item.id)||(l.toId===itemId&&l.fromId===target.item.id)))throw Error('These entries are already connected.');d.links.push({id:id(),worldId:current,fromKind:kind,fromId:itemId,toKind:target.kind,toId:target.item.id,label,created:now()});const w=d.worlds.find(x=>x.id===current);if(w)w.modified=now();});
 if(ok){returnToDetail();notify('Connection added.');}});
}
function confirmUnlink(linkId){const link=byWorld('links').find(l=>l.id===linkId);if(!link)return;close();showModal(`${header('connection','Remove')}<div class="modal-content"><p>Remove this connection? Both entries will remain in your world.</p></div><div class="modal-footer"><button class="secondary" data-connection-cancel>Cancel</button><button class="danger" data-confirm-unlink="${esc(linkId)}">Remove connection</button></div>`);}
function detail(kind,x){
 const related=relatedFor(kind,x);
 const facts=kind==='realms'?[['Type',x.type],['Government',x.government],['Population',x.population],['Geography',x.geography],['Currency',x.currency],['Founding',x.founding],['Status',x.status],['Cultural and historical notes',x.publicNotes],['Private creator notes',x.privateNotes]]:kind==='regions'?[['Terrain',x.terrain],['Climate',x.climate],['Resources',x.resources],['Population',x.population],['Notes',x.notes]]:kind==='settlements'?[['Type',x.type],['Population',x.population],['Government',x.government],['Economy',x.economy],['Resources',x.resources],['Landmarks',x.landmarks],['Notes',x.notes]]:[['Type or role',x.type],['Notes',x.notes],['Private creator notes',x.privateNotes]];
 let connections;
 if(kind==='realms'){
   const recent=recentForRealm(x,related);
   connections=relationSection('Capital','settlements',related.capital?[related.capital]:[],'No capital selected.')+
     relationSection('Regions','regions',related.regions,'No regions associated with this realm.')+
     relationSection('Settlements','settlements',related.settlements,'No settlements associated with this realm.')+
     `<section class="relation-section"><h3>Recently edited</h3><p class="relation-empty">Latest saved changes to this realm and its associated regions and settlements.</p>${recent.length?`<div class="recent-list">${recent.map(({kind,item})=>`<div class="recent-entry">${linkRecord(kind,item)}<span>${esc(title(kind))} · ${esc(date(item.modified||item.created))}</span></div>`).join('')}</div>`:'<p class="relation-empty">No edit dates available.</p>'}</section>`;
 }else if(kind==='regions'){
   connections=relationSection('Realm','realms',related.realm?[related.realm]:[],'No realm associated.')+
     relationSection('Parent region','regions',related.parent?[related.parent]:[],'No parent region.')+
     relationSection('Child regions','regions',related.children,'No child regions.')+
     relationSection('Settlements','settlements',related.settlements,'No settlements associated with this region.');
 }else if(kind==='settlements'){
   connections=relationSection('Realm','realms',related.realm?[related.realm]:[],'No realm associated.')+
     relationSection('Region','regions',related.region?[related.region]:[],'No region associated.')+
     relationSection('Capital of','realms',related.capitalOf,'Not selected as a capital.');
 }else connections='';
 connections+=connectionSection(kind,x);
 showModal(`${header(title(kind),kind==='realms'?'Overview':'Explore')}<div class="modal-content">${detailTrail.length>1?'<button type="button" class="detail-back" data-related-back>← Back to previous entry</button>':''}<h2 class="detail-title">${esc(x.name)}${x.archived?' <span class="archive-tag">Archived</span>':''}</h2><p class="intro">${esc(x.description||'No description yet.')}</p>${factGrid(facts)}${connections}<p class="muted detail-edited">Last edited ${esc(date(x.modified))}</p></div><div class="modal-footer"><button class="danger left" data-delete="${kind}" data-id="${esc(x.id)}">Delete</button>${kind==='realms'?`<button class="secondary" data-archive-realm="${esc(x.id)}">${x.archived?'Unarchive':'Archive'}</button>`:''}<button class="secondary" data-close>Close</button><button class="primary" data-edit="${kind}" data-id="${esc(x.id)}">Edit</button></div>`);
}
function packageFromStore(store,wid){return {format:'realmwright-world',version:2,exportedAt:now(),world:store.worlds.find(x=>x.id===wid),...Object.fromEntries([...KINDS,'links'].map(k=>[k,store[k].filter(x=>x.worldId===wid)]))};}
function packageWorld(wid){return packageFromStore(data,wid);}
function downloadText(content,filename){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([content],{type:'application/json'}));a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function download(wid){const pkg=packageWorld(wid);downloadText(JSON.stringify(pkg,null,2),(pkg.world.name.replace(/[^\w-]+/g,'-').replace(/^-|-$/g,'')||'world')+'.realmwright.json');}
function downloadLibrary(){validateStore(data);downloadText(JSON.stringify({format:'realmwright-library',version:2,exportedAt:now(),data},null,2),'realmwright-library-'+now().slice(0,10)+'.json');}

function validateRecord(x,ids){
 if(!x||typeof x!=='object'||Array.isArray(x)||typeof x.id!=='string'||!x.id||typeof x.name!=='string'||!x.name.trim()||ids.has(x.id))throw Error('Each record must have a unique ID and a name.');
 ids.add(x.id);
 for(const k of TEXT_FIELDS)if(x[k]!=null&&typeof x[k]!=='string')throw Error('A text field has an invalid value.');
 for(const k of REF_FIELDS)if(x[k]!=null&&typeof x[k]!=='string')throw Error('A relationship has an invalid value.');
 for(const k of ['created','modified'])if(x[k]!=null&&!((typeof x[k]==='string'||typeof x[k]==='number')&&Number.isFinite(new Date(x[k]).getTime())))throw Error('A date has an invalid value.');
 if(x.archived!=null&&typeof x.archived!=='boolean')throw Error('An archive status is invalid.');
 if(x.population!=null&&(!Number.isSafeInteger(x.population)||x.population<0))throw Error('A population value is invalid.');
}
function normalizePackage(p){
 if(!p||p.format!=='realmwright-world'||![1,2].includes(p.version))throw Error('This is not a supported Realmwright world backup.');
 let pkg=structuredClone(p);if(pkg.version===1){for(const k of [...NEW_KINDS,'links'])if(!(k in pkg))pkg[k]=[];pkg.version=2;}
 validatePackage(pkg);return pkg;
}
function validatePackage(p){
 if(!p||p.format!=='realmwright-world'||p.version!==2)throw Error('This is not a supported Realmwright world backup.');
 if(!p.world||![...KINDS,'links'].every(k=>Array.isArray(p[k])))throw Error('The backup is missing required records.');
 let ids=new Set();for(const x of [p.world,...KINDS.flatMap(k=>p[k])]){validateRecord(x,ids);if(x!==p.world&&x.worldId!==p.world.id)throw Error('A record belongs to another world.');}
 const realms=new Set(p.realms.map(x=>x.id)),settlements=new Set(p.settlements.map(x=>x.id)),regions=new Map(p.regions.map(x=>[x.id,x]));
 for(const r of p.realms)if(r.capitalId&&!settlements.has(r.capitalId))throw Error('A capital points to a missing settlement.');
 for(const r of p.regions)if((r.realmId&&!realms.has(r.realmId))||(r.parentId&&!regions.has(r.parentId)))throw Error('A region has a missing parent or realm.');
 const checked=new Set();for(const r of p.regions){let chain=new Set(),cur=r.id;while(cur&&!checked.has(cur)){if(chain.has(cur))throw Error('The region hierarchy contains a cycle.');chain.add(cur);cur=regions.get(cur)?.parentId;}for(const id of chain)checked.add(id);}
 for(const s of p.settlements)if((s.realmId&&!realms.has(s.realmId))||(s.regionId&&!regions.has(s.regionId)))throw Error('A settlement points to a missing realm or region.');
 const pairs=new Set();for(const l of p.links){
   if(!l||typeof l.id!=='string'||!l.id||ids.has(l.id)||l.worldId!==p.world.id||!KINDS.includes(l.fromKind)||!KINDS.includes(l.toKind)||typeof l.fromId!=='string'||typeof l.toId!=='string'||typeof l.label!=='string')throw Error('A connection is invalid.');
   ids.add(l.id);if(l.fromId===l.toId||!p[l.fromKind].some(x=>x.id===l.fromId)||!p[l.toKind].some(x=>x.id===l.toId))throw Error('A connection points to a missing or invalid record.');
   const pair=JSON.stringify([l.fromId,l.toId].sort());if(pairs.has(pair))throw Error('A connection is duplicated.');pairs.add(pair);
 }
 return p;
}
function validateStore(store){
 if(!store||typeof store!=='object'||!['worlds',...KINDS,'links'].every(k=>Array.isArray(store[k])))throw Error('The library is missing required records.');
 const ids=new Set(),worldIds=new Set();for(const k of ['worlds',...KINDS])for(const x of store[k]){validateRecord(x,ids);if(k==='worlds')worldIds.add(x.id);}
 for(const k of [...KINDS,'links'])for(const x of store[k])if(!worldIds.has(x.worldId))throw Error('A record points to a missing world.');
 for(const w of store.worlds){const p=packageFromStore(store,w.id);validatePackage(p);for(const l of p.links){if(ids.has(l.id))throw Error('Each record must have a unique ID.');ids.add(l.id);}}
 return store;
}
function packageRecords(p){return [p.world,...KINDS.flatMap(k=>p[k]),...p.links];}
function clonePackage(input){const p=input.version===1?normalizePackage(input):input;const map=new Map(packageRecords(p).map(x=>[x.id,id()]));let clone=structuredClone(p);for(const x of packageRecords(clone)){x.id=map.get(x.id);for(const k of ['worldId','realmId','regionId','parentId','capitalId','fromId','toId'])if(x[k])x[k]=map.get(x[k]);}return clone;}
function addPackage(d,input){const p=input.version===1?normalizePackage(input):input;d.worlds.push(p.world);for(const k of [...KINDS,'links'])d[k].push(...p[k]);}
function importPreview(p){try{
 let incoming;
 if(p?.format==='realmwright-library'){
   if(![1,2].includes(p.version))throw Error('This library backup version is not supported.');
   const store=p.version===1?normalizeLegacy(p.data):p.data;validateStore(store);incoming=store.worlds.map(w=>packageFromStore(store,w.id));
 }else incoming=[normalizePackage(p)];
 const existing=new Set(['worlds',...KINDS,'links'].flatMap(k=>data[k]).map(x=>x.id));
 const conflictCount=incoming.filter(pkg=>packageRecords(pkg).some(x=>existing.has(x.id))).length;
 const count=incoming.length;
 showModal(`${header('backup','Import')}<div class="modal-content"><p>Ready to import <strong>${count===1?esc(incoming[0].world.name):`${count} worlds`}</strong>.</p><p class="intro">${incoming.reduce((n,x)=>n+x.realms.length,0)} realms · ${incoming.reduce((n,x)=>n+x.regions.length,0)} regions · ${incoming.reduce((n,x)=>n+x.settlements.length,0)} settlements · ${incoming.reduce((n,x)=>n+NEW_KINDS.reduce((m,k)=>m+x[k].length,0),0)} worldbuilding entries · ${incoming.reduce((n,x)=>n+x.links.length,0)} connections</p><p class="intro">${conflictCount?`${conflictCount} world(s) contain existing IDs and will be imported as separate copies. Nothing is overwritten.`:'Existing worlds will not be overwritten.'}</p><p class="intro">Backups can contain private creator notes. Only import files you trust.</p></div><div class="modal-footer"><button class="secondary" data-close>Cancel</button><button class="primary" id="confirmImport">Import</button></div>`);
 $('#confirmImport').onclick=async ()=>{const ids=new Set(['worlds',...KINDS,'links'].flatMap(k=>data[k]).map(x=>x.id));const packages=incoming.map(pkg=>{const conflict=packageRecords(pkg).some(x=>ids.has(x.id));const result=conflict?clonePackage(pkg):pkg;for(const x of packageRecords(result))ids.add(x.id);return result;});if(await save(d=>packages.forEach(pkg=>addPackage(d,pkg)))){close();current=packages.length===1?packages[0].world.id:null;tab='overview';search='';render();notify('Backup imported.');}};
 }catch(e){showModal(`${header('backup','Unable to import')}<div class="modal-content"><p class="error">${esc(e.message)}</p></div><div class="modal-footer"><button class="secondary" data-close>Close</button></div>`);}}
$('#importFile').addEventListener('change',async e=>{let file=e.target.files[0];e.target.value='';if(!file)return;try{if(file.size>25*1024*1024)throw Error('This file exceeds the 25 MB import limit.');importPreview(JSON.parse(await file.text()));}catch(err){showModal(`${header('backup','Unable to import')}<div class="modal-content"><p class="error">${esc(err instanceof SyntaxError?'The file is not valid JSON.':err.message)}</p></div><div class="modal-footer"><button class="secondary" data-close>Close</button></div>`);}});
document.addEventListener('click',async e=>{const el=e.target.closest('button, a.brand');if(!el)return;const d=el.dataset;if(el.matches('a.brand')||el.id==='homeBtn'){e.preventDefault();current=null;search='';tab='overview';close();render();return;}if(el.id==='importBtn'||'import'in d){$('#importFile').click();return;}if('close'in d){close();return;}if('recovery'in d){downloadText(recoveryRaw,'realmwright-recovery.json');return;}if('reload'in d){location.reload();return;}if('exportAll'in d){try{downloadLibrary();}catch(err){notify('Backup failed: '+err.message);}return;}if(d.open){current=d.open;tab='overview';search='';render();return;}if('back'in d){current=null;search='';render();return;}if(d.tab){tab=d.tab;search='';render();return;}if(d.new){editor(d.new);return;}if(d.view){openDetail(d.view,d.id);return;}if(d.connect){connectionEditor(d.connect,d.id);return;}if('connectionCancel'in d){returnToDetail();return;}if(d.unlink){confirmUnlink(d.unlink);return;}if(d.confirmUnlink){if(await save(store=>{store.links=store.links.filter(l=>l.id!==d.confirmUnlink);const w=store.worlds.find(x=>x.id===current);if(w)w.modified=now();})){returnToDetail();notify('Connection removed.');}return;}if(d.related){openDetail(d.related,d.id,{push:true});return;}if('relatedBack'in d){if(detailTrail.length>1){detailTrail.pop();const previous=detailTrail.pop();openDetail(previous.kind,previous.id,{push:true});}return;}if(d.edit){let x=data[d.edit].find(v=>v.id===d.id);if(x){close();editor(d.edit,x);}return;}if(d.delete){let x=data[d.delete].find(v=>v.id===d.id);if(x){close();confirmDelete(d.delete,x);}return;}if(d.confirmDelete){let kind=d.confirmDelete;if(await save(s=>{s[kind]=s[kind].filter(x=>x.id!==d.id);})){if(kind==='worlds')current=null;close();render();notify('Entry deleted.');}return;}if(d.export){download(d.export);return;}if(d.archive){if(await save(s=>{let w=s.worlds.find(x=>x.id===d.archive);w.archived=!w.archived;w.modified=now();})){current=null;render();notify('World updated.');}return;}if(d.archiveRealm){if(await save(s=>{let r=s.realms.find(x=>x.id===d.archiveRealm);r.archived=!r.archived;r.modified=now();})){close();render();notify('Realm updated.');}return;}if(d.duplicate){let p=clonePackage(packageWorld(d.duplicate));p.world.name+=' (copy)';p.world.created=p.world.modified=now();p.world.archived=false;if(await save(s=>addPackage(s,p))){current=p.world.id;tab='overview';render();notify('World duplicated.');}}});
render();
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
