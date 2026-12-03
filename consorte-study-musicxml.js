/* Estudio MusicXML + audio. No altera las partituras ni sus vínculos. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[_-]+/g,' ').replace(/\s+/g,' ').trim();
const roles=[['segunda melodia','Segunda melodía'],['contramelodia','Contramelodía'],['melodia','Melodía'],['acompanamiento','Acompañamiento'],['contrabajo','Contrabajo'],['soprano','Soprano'],['alto','Alto'],['tenor','Tenor'],['bajo','Bajo'],['ritmo','Ritmo'],['general','General']];
function role(s){const v=norm(s);return roles.find(([k])=>new RegExp('\\b'+k+'\\b').test(v))?.[1]||''}
function folderRole(f){const v=norm(f?.name).replace(/^guitarra\s+/,'');return roles.find(([k])=>k===v)?.[1]||''}
const isXML=r=>/\.(musicxml|mxl|xml)$/i.test(r?.name||'');
const isScore=r=>isXML(r)||['pdf','image'].includes(r?.kind)&&!/tablatura|\btab\b/i.test(r.name||'');
const isMedia=r=>r?.type==='file'&&(isScore(r)||r.kind==='audio');
const children=id=>state.records.filter(r=>(r.parent??null)===(id??null));
const media=id=>children(id).filter(isMedia);
const voiceFolders=id=>children(id).filter(r=>r.type==='folder'&&folderRole(r));
const anchor=id=>{const m=media(id);return m.find(isXML)||m.find(isScore)||m.find(r=>r.kind==='audio')};
const player=$('player'), view=$('scoreview');
if(!player||!view)return;
const control=document.createElement('section');
control.id='consortStudyVoices';
control.style.cssText='display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:8px 0';
$('studyPieceName').after(control);
const panel=document.createElement('section');
panel.id='consortXmlSync';
panel.style.cssText='padding:10px;margin:8px 0;border:1px solid #dce5ef;border-radius:10px;background:var(--card,#fff)';
panel.hidden=true;
panel.innerHTML='<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center"><strong>Partitura sincronizada</strong><span id="consortXmlPosition" aria-live="off">—</span><label><input id="consortXmlFollow" type="checkbox" checked> Seguir partitura</label></div><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px"><label>Desfase (s) <input id="consortXmlOffset" type="number" step="0.05" value="0" style="width:84px"></label><label>Escala temporal <input id="consortXmlScale" type="number" step="0.001" min="0.25" max="4" value="1" style="width:84px"></label><button type="button" id="consortXmlAlign">Alinear posición actual</button><button type="button" id="consortXmlReset">Restablecer</button></div><p id="consortXmlStatus" class="small" style="margin:5px 0"></p>';
view.before(panel);
let folderContext=null, xmlState=null, generation=0, loader=null, raf=0;
const status=t=>$('consortXmlStatus').textContent=t;
function stopXML(){generation++;cancelAnimationFrame(raf);raf=0;if(xmlState){try{xmlState.osmd.clear()}catch{}xmlState=null}panel.hidden=true;for(const id of ['scorePrev','scoreNext','printScore'])if($(id))$(id).disabled=false}
const originalReset=resetScore;
resetScore=function(){stopXML();return originalReset.apply(this,arguments)};
function audioKey(){return xmlState&&state.audio?'consort_xml_align_v1_'+xmlState.record.id+'_'+state.audio.id:''}
function readAlignment(){const key=audioKey();let a={};try{a=JSON.parse(localStorage.getItem(key)||'{}')}catch{}$('consortXmlOffset').value=Number.isFinite(a.offset)?a.offset:0;$('consortXmlScale').value=a.scale>0?a.scale:1;if(xmlState){xmlState.key=key;xmlState.index=-1}}
function values(){return {offset:Number($('consortXmlOffset').value)||0,scale:Math.min(4,Math.max(.25,Number($('consortXmlScale').value)||1))}}
function saveAlignment(){const k=audioKey();if(k)try{localStorage.setItem(k,JSON.stringify(values()))}catch{};if(xmlState)xmlState.index=-1;sync()}
for(const id of ['consortXmlOffset','consortXmlScale','consortXmlFollow'])$(id).addEventListener('change',saveAlignment);
$('consortXmlReset').onclick=()=>{$('consortXmlOffset').value=0;$('consortXmlScale').value=1;saveAlignment()};
$('consortXmlAlign').onclick=()=>{if(!xmlState||!state.audio)return;const {scale}=values(),idx=Math.max(0,xmlState.index);$('consortXmlOffset').value=(player.currentTime-xmlState.timeline[idx].time*scale).toFixed(3);saveAlignment()};
function loadRenderer(){if(window.opensheetmusicdisplay?.OpenSheetMusicDisplay)return Promise.resolve(window.opensheetmusicdisplay);if(!loader)loader=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/opensheetmusicdisplay@2.2.1/build/opensheetmusicdisplay.min.js';s.onload=()=>window.opensheetmusicdisplay?.OpenSheetMusicDisplay?resolve(window.opensheetmusicdisplay):reject(Error('Visor no disponible'));s.onerror=()=>reject(Error('No se pudo descargar el visor MusicXML'));document.head.append(s)}).catch(e=>{loader=null;throw e});return loader}
async function xmlText(record){const ready=await window.consorteEnsureCloudFile?.(record)||record;if(!(ready.blob instanceof Blob))throw Error('Partitura no disponible');let source;if(/\.mxl$/i.test(ready.name)){if(!window.JSZip)throw Error('No está disponible el lector MXL');const zip=await window.JSZip.loadAsync(await ready.blob.arrayBuffer());const c=zip.file('META-INF/container.xml');let path='';if(c){const d=new DOMParser().parseFromString(await c.async('string'),'application/xml');path=d.getElementsByTagNameNS('*','rootfile')[0]?.getAttribute('full-path')||''}const entry=zip.file(path)||Object.values(zip.files).find(x=>!x.dir&&!x.name.startsWith('META-INF/')&&/\.(xml|musicxml)$/i.test(x.name));if(!entry)throw Error('MXL sin partitura');source=await entry.async('string')}else source=await ready.blob.text();const d=new DOMParser().parseFromString(source,'application/xml');if(d.querySelector('parsererror')||d.documentElement.localName!=='score-partwise')throw Error('Se necesita MusicXML score-partwise válido');return {source,ready}}
function iteratorOf(c){return c.Iterator||c.iterator}
function fraction(x){return Number(x?.RealValue)}
function buildTimeline(osmd){const c=osmd.cursor;c.reset();const it=iteratorOf(c);let time=0,last=0,bpm=0;const points=[];let count=0;while(!it.EndReached&&count++<60000){const t=fraction(it.CurrentEnrolledTimestamp);if(!Number.isFinite(t)||t<last-1e-8)throw Error('No se pudo resolver el orden de reproducción de la partitura');if(bpm)time+=(t-last)*240/bpm;last=t;bpm=Number(it.CurrentBpm||it.CurrentMeasure?.TempoInBPM)||100;points.push({time,measure:it.CurrentMeasure?.MeasureNumber??Number(it.CurrentMeasureIndex)+1});it.moveToNext()}if(!points.length||count>=60000)throw Error('Partitura sin recorrido válido');c.reset();return points}
function sync(){const x=xmlState;if(!x||state.score?.id!==x.record.id)return;if(x.key!==audioKey())readAlignment();if(!$('consortXmlFollow').checked)return;const {offset,scale}=values(),t=(player.currentTime-offset)/scale;let lo=0,hi=x.timeline.length;while(lo<hi){const m=(lo+hi)>>1;if(x.timeline[m].time<=t+0.015)lo=m+1;else hi=m}const target=Math.max(0,lo-1);if(target===x.index)return;const c=x.osmd.cursor;if(x.index<0||target<x.index){c.reset();x.index=0}const it=iteratorOf(c);while(x.index<target&&!it.EndReached){it.moveToNext();x.index++}c.update();c.show();$('consortXmlPosition').textContent='Compás '+x.timeline[target].measure;const el=c.cursorElement;if(el&&document.getElementById('study')?.classList.contains('active')){const rect=el.getBoundingClientRect(),vr=view.getBoundingClientRect();if(rect.top<Math.max(0,vr.top)||rect.bottom>Math.min(innerHeight,vr.bottom))el.scrollIntoView({block:'center',inline:'nearest',behavior:'auto'})}}
function frame(){raf=0;if(!xmlState||player.paused)return;try{sync()}catch(e){status('No se pudo seguir la partitura: '+e.message);$('consortXmlFollow').checked=false;return}raf=requestAnimationFrame(frame)}
function update(){if(!xmlState)return;try{sync()}catch(e){status('No se pudo seguir la partitura: '+e.message);$('consortXmlFollow').checked=false}}
for(const event of ['timeupdate','seeked','loadedmetadata','pause','ratechange'])player.addEventListener(event,update);
player.addEventListener('play',()=>{if(!raf&&xmlState)raf=requestAnimationFrame(frame)});
const oldChoose=chooseScore;
chooseScore=async function(r,selection=studySelection){
 if(!isXML(r))return oldChoose(r,selection);
 const request=++studyScoreRequest;resetScore();const token=generation;
 $('tabView').hidden=true;view.hidden=false;panel.hidden=false;status('Cargando MusicXML…');
 $('scoreName').textContent=r.name;view.textContent='Preparando partitura digital…';
 try{const [{source,ready},api]=await Promise.all([xmlText(r),loadRenderer()]);
 if(token!==generation||selection!==studySelection||request!==studyScoreRequest)return;
 view.replaceChildren();const host=document.createElement('div');host.style.cssText='position:relative;width:100%;background:white';view.append(host);
 const osmd=new api.OpenSheetMusicDisplay(host,{autoResize:true,backend:'svg',drawTitle:true,followCursor:false,cursorsOptions:[{type:0,color:'#3975df',alpha:0.28,follow:false}]});
 await osmd.load(source);if(token!==generation||selection!==studySelection||request!==studyScoreRequest){osmd.clear();return}
 osmd.render();const timeline=buildTimeline(osmd);state.score=ready;state.marks=[];renderMarks();xmlState={osmd,timeline,record:ready,index:-1,key:null};for(const id of ['scorePrev','scoreNext','printScore'])if($(id))$(id).disabled=true;$('pageLabel').textContent='MusicXML';readAlignment();status('El cursor sigue el reloj del audio. Usa el mismo arreglo y tempo; ajusta el desfase o la escala si hace falta.');if(!state.audio)status('Partitura cargada. Selecciona el audio correspondiente para sincronizar.');update();if(!player.paused&&!raf)raf=requestAnimationFrame(frame);
 }catch(e){if(token===generation&&selection===studySelection){view.textContent='No se pudo mostrar MusicXML: '+e.message;status('Puedes seleccionar un PDF y seguir utilizando las marcas manuales.')}throw e}
};
const oldOpen=openLinkedPiece;
openLinkedPiece=async function(r){
 if(!r||r.type!=='file')return oldOpen(r);
 const currentFolder=rec(r.parent);
 const siblings=media(r.parent);
 const sameVoice=x=>{const a=role(r.instrument)||role(r.name)||folderRole(currentFolder),b=role(x.instrument)||role(x.name)||folderRole(currentFolder);return !a||!b||a===b};
 const scores=siblings.filter(x=>isXML(x)&&sameVoice(x));
 const audios=siblings.filter(x=>x.kind==='audio'&&sameVoice(x));
 const explicitAudio=rec(r.audioId);
 const next={...r};
 // La función original conserva las asociaciones explícitas; usar candidatos únicos locales.
 if(!explicitAudio&&audios.length===1)next.audioId=audios[0].id;
 await oldOpen(next);
 if(state.piece?.id!==r.id)return;
 const selection=studySelection;
 if(!explicitAudio&&audios.length===1&&state.audio?.id!==audios[0].id&&r.kind!=='audio')await chooseAudio(audios[0],selection).catch(e=>{ $('audioName').textContent=e.message });
 const xml=isXML(r)?r:scores.length===1?scores[0]:null;
 if(xml&&state.score?.id!==xml.id)await chooseScore(xml,selection).catch(()=>{});
 if(selection!==studySelection)return;
 folderContext=currentFolder?.id||null;drawVoices();
};
window.consorteStudyRecord=r=>openLinkedPiece(r);
function goLibrary(id){state.folder=id??null;nav('library');renderLibrary()}
function drawVoices(){
 control.replaceChildren();const folder=rec(folderContext);if(!folder)return;
 const parent=folderRole(folder)?rec(folder.parent):folder;const options=parent?voiceFolders(parent.id).filter(f=>anchor(f.id)):[];
 if(options.length){const title=document.createElement('strong');title.textContent=parent.name+' · Voz';const select=document.createElement('select');select.setAttribute('aria-label','Voz para estudiar');if(anchor(parent.id))select.add(new Option('General / archivos de canción',parent.id));for(const f of options)select.add(new Option(f.name,f.id));select.value=folder.id;select.onchange=()=>{const a=anchor(select.value);if(a)openLinkedPiece(a).catch(e=>alert(e.message))};control.append(title,select)}
 control.append(createButton('Ver archivos de la canción',()=>goLibrary(parent?.id||folder.id)));if(parent&&parent.id!==folder.id)control.append(createButton('Archivos de esta voz',()=>goLibrary(folder.id)));
}
const oldOpenRecord=openRecord;
openRecord=async function(r){
 if(r?.type==='folder'&&!r.virtual){const subs=voiceFolders(r.id).filter(f=>anchor(f.id));const a=anchor(r.id);const chosen=folderRole(r)&&a?a:subs.length?(a||anchor((subs.find(f=>folderRole(f)==='General')||subs[0]).id)):null;if(chosen){consortePushNavigation(consorteCurrentPage(),r.id);state.folder=r.id;return openLinkedPiece(chosen)}}
 return oldOpenRecord(r)
};
const oldRender=renderLibrary;
renderLibrary=function(){
 const result=oldRender.apply(this,arguments);
 const old=$('consortOrganizeVoices');if(old)old.remove();
 const folder=rec(state.folder);if(!folder||!consortCanEdit()||folderRole(folder))return result;
 const direct=media(folder.id).filter(x=>role(x.instrument)||role(x.name));if(!direct.length)return result;
 const b=createButton('Organizar voces',async()=>{
 const groups=new Map();for(const x of direct){const v=role(x.instrument)||role(x.name);if(!groups.has(v))groups.set(v,[]);groups.get(v).push(x)}
 if(!confirm('Crear o reutilizar '+groups.size+' subcarpeta(s) y mover '+direct.length+' archivo(s) reconocidos por voz? Los archivos sin voz quedan intactos.'))return;
 b.disabled=true;try{for(const [v,files] of groups){let dest=voiceFolders(folder.id).find(f=>folderRole(f)===v);if(!dest){dest={id:uid(),parent:folder.id,type:'folder',name:v,created:Date.now()};await putRecord(dest)}for(const file of files)await putRecord({...file,parent:dest.id})}await refresh();notify('Voces organizadas sin modificar los archivos.')}catch(e){alert('Organización parcial: '+e.message);await refresh()}finally{b.disabled=false}
 });b.id='consortOrganizeVoices';$('items').before(b);return result;
};
// Permite escoger un XML desde el dispositivo sin convertirlo a PDF.
const direct=$('directScore');if(direct){direct.accept=(direct.accept||'.pdf,image/*')+',.musicxml,.mxl,.xml';direct.addEventListener('change',e=>{const f=e.target.files?.[0];if(f&&/\.(mxl|musicxml|xml)$/i.test(f.name)){e.stopImmediatePropagation();chooseScore({id:'direct_'+f.name,name:f.name,blob:f,kind:'other'}).catch(e=>alert(e.message));direct.value=''}},true)}
})();
