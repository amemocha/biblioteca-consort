/* Estudio MusicXML + audio. No altera las partituras ni sus vínculos. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[_-]+/g,' ').replace(/\s+/g,' ').trim();
const roles=[['segunda melodia','Segunda melodía'],['contramelodia','Contramelodía'],['melodia','Melodía'],['acompanamiento','Acompañamiento'],['contrabajo','Contrabajo'],['soprano','Soprano'],['alto','Alto'],['tenor','Tenor'],['bajo','Bajo'],['ritmo','Ritmo'],['general','General']];
function role(s){const v=norm(s);return roles.find(([k])=>new RegExp('\\b'+k+'\\b').test(v))?.[1]||''}
function folderRole(f){const v=norm(f?.name).replace(/^\d+[. )]+/,'').replace(/^(guitarra|voz)\s+/,'');return roles.find(([k])=>k===v)?.[1]||''}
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
panel.hidden=true;
panel.innerHTML='<div class="consort-xml-toolbar"><button type="button" class="primary" id="consortXmlListen" disabled>Escuchar MusicXML</button><strong>Partitura sincronizada</strong><span id="consortXmlPosition" aria-live="off">—</span><label><input id="consortXmlFollow" type="checkbox" checked> Desplazar con el audio</label><button type="button" id="consortXmlLocate">Volver al cursor</button></div><div class="consort-xml-toolbar consort-xml-view-tools"><label id="consortXmlVoiceControl" hidden>Voz del archivo <select id="consortXmlVoice"></select></label><label>Tamaño <select id="consortXmlZoom" aria-label="Tamaño de partitura"><option>60%</option><option>75%</option><option>85%</option><option selected>100%</option><option>125%</option><option>150%</option><option>200%</option></select></label></div><details class="consort-xml-adjust"><summary>Ajustar sincronización</summary><div class="consort-xml-toolbar"><label>Desfase (s) <input id="consortXmlOffset" type="number" step="0.05" value="0" style="width:84px"></label><label>Escala temporal <input id="consortXmlScale" type="number" step="0.001" min="0.25" max="4" value="1" style="width:84px"></label><button type="button" id="consortXmlAlign">Alinear posición actual</button><button type="button" id="consortXmlReset">Restablecer</button></div></details><p id="consortXmlStatus" class="small" role="status"></p>';
view.before(panel);
const mixer=document.createElement('details');
mixer.id='consortXmlMixer';
mixer.hidden=true;
mixer.innerHTML='<summary>Matizado por voz</summary><div id="consortXmlChannels"></div><div class="consort-xml-toolbar"><button type="button" id="consortXmlMixPlay">Escuchar con matizado</button><button type="button" id="consortXmlMixReset">Restablecer volúmenes</button></div><p class="small">Ajusta las voces mientras escuchas el audio generado desde MusicXML.</p>';
$('consortXmlStatus').before(mixer);
let folderContext=null, xmlState=null, generation=0, loader=null, raf=0;
// Optional, on-demand guitar tablature. Original MusicXML is never modified.
const tabToggle=document.createElement('button');
tabToggle.type='button';tabToggle.textContent='Ver tablatura';tabToggle.hidden=true;
tabToggle.setAttribute('aria-expanded','false');
$('consortXmlLocate').after(tabToggle);
function hideOptionalTab(){
 tabToggle.textContent='Ver tablatura';tabToggle.setAttribute('aria-expanded','false');tabToggle.hidden=true;
}
function combinedTab(source){
 const doc=new DOMParser().parseFromString(source,'application/xml');
 const root=doc.documentElement, tuning=[64,59,55,50,45,40],steps={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
 const make=(name,value)=>{const n=doc.createElement(name);if(value!==undefined)n.textContent=value;return n};
 for(const part of root.querySelectorAll(':scope > part')){
  if(part.querySelector('clef > sign')?.textContent==='TAB'||part.querySelector('clef > sign')&&[...part.querySelectorAll('clef > sign')].some(n=>n.textContent==='TAB'))continue;
  if([...part.querySelectorAll('staves')].some(n=>Number(n.textContent)>1))continue;
  let first=true;
  for(const measure of part.querySelectorAll(':scope > measure')){
   const originals=[...measure.children];let cursor=0;
   for(const n of originals){const d=Number(n.querySelector(':scope > duration')?.textContent||0);if(n.localName==='backup')cursor-=d;else if(n.localName==='forward'||n.localName==='note'&&!n.querySelector('chord,grace'))cursor+=d;}
   if(first){let attr=measure.querySelector(':scope > attributes');if(!attr){attr=make('attributes');measure.prepend(attr)}
    let st=attr.querySelector('staves');if(!st){st=make('staves',2);const before=attr.querySelector('part-symbol,instruments,clef,staff-details,transpose');attr.insertBefore(st,before)}else st.textContent='2';
    const clef=make('clef');clef.setAttribute('number','2');clef.append(make('sign','TAB'),make('line',5));attr.insertBefore(clef,attr.querySelector('staff-details,transpose'));
    const details=make('staff-details');details.setAttribute('number','2');details.append(make('staff-lines',6));attr.insertBefore(details,attr.querySelector('transpose'));first=false;
   }
   if(cursor>0){const back=make('backup');back.append(make('duration',cursor));measure.append(back)}
   const used=new Set();
   for(const n of originals){
    if(['backup','forward'].includes(n.localName)){measure.append(n.cloneNode(true));continue}
    if(n.localName!=='note')continue;
    const copy=n.cloneNode(true);let staff=copy.querySelector(':scope > staff');if(!staff){staff=make('staff',2);copy.insertBefore(staff,copy.querySelector('beam,notations,lyric,play,listen'))}else staff.textContent='2';
    let voice=copy.querySelector(':scope > voice');if(voice)voice.textContent='tab'+voice.textContent;
    if(!copy.querySelector('chord'))used.clear();
    const pitch=copy.querySelector('pitch');
    if(pitch){const midi=12*(Number(pitch.querySelector('octave')?.textContent)+1)+steps[pitch.querySelector('step')?.textContent]+Number(pitch.querySelector('alter')?.textContent||0);
     let string=Number(copy.querySelector('technical > string')?.textContent),fret=Number(copy.querySelector('technical > fret')?.textContent);
     if(!copy.querySelector('technical > fret')||string<1||string>6||!Number.isInteger(fret)||fret<0||fret>24){const options=tuning.map((p,i)=>({string:i+1,fret:midi-p})).filter(x=>Number.isInteger(x.fret)&&x.fret>=0&&x.fret<=24&&!used.has(x.string)).sort((a,b)=>a.fret-b.fret);string=options[0]?.string;fret=options[0]?.fret}
     if(string){used.add(string);let notation=copy.querySelector('notations');if(!notation){notation=make('notations');copy.insertBefore(notation,copy.querySelector('lyric,play,listen'))}let tech=notation.querySelector('technical');if(!tech){tech=make('technical');notation.append(tech)}tech.querySelector('string')?.remove();tech.querySelector('fret')?.remove();tech.append(make('string',string),make('fret',fret))}
    }
    measure.append(copy);
   }
  }
 }
 return new XMLSerializer().serializeToString(doc);
}
tabToggle.onclick=async()=>{
 const score=xmlState;if(!score)return;
 const show=tabToggle.getAttribute('aria-expanded')!=='true';
 tabToggle.disabled=true;
 try{
  const api=await loadRenderer();if(xmlState!==score)return;
  const host=document.createElement('div');host.className='consort-xml-paper';host.style.cssText='width:100%;min-width:0';
  const renderer=new api.OpenSheetMusicDisplay(host,{autoResize:false,backend:'svg',drawTitle:true,followCursor:false});
  await loadStudyScore(renderer,show?combinedTab(score.source):score.source);
  if(xmlState!==score)return;
  if(show){
   score.host.hidden=true;score.host.after(host);score.tabHost=host;score.tabRenderer=renderer;
   if(phoneLayout.matches){host.style.width='950px';renderer.EngravingRules.RenderXMeasuresPerLineAkaSystem=5;host.style.zoom=String(view.clientWidth/950)}
   renderer.render();
  }else{score.tabRenderer?.clear();score.tabHost?.remove();score.tabHost=null;score.tabRenderer=null;score.host.hidden=false;renderer.clear()}
  tabToggle.textContent=show?'Ocultar tablatura':'Ver tablatura';tabToggle.setAttribute('aria-expanded',String(show));
 }catch(e){score.tabHost?.remove();score.tabHost=null;score.host.hidden=false;status('No se pudo mostrar la tablatura: '+e.message)}
 finally{tabToggle.disabled=false}
};
let scrollTarget=null, drag=null, preferredZoom=null;
const follow=$('consortXmlFollow');
const zoom=$('consortXmlZoom');
const voiceSelect=$('consortXmlVoice');
const phoneLayout=matchMedia('(max-width: 720px), (pointer: coarse) and (max-width: 1000px)');
const measuresPerLine=5;
const studyAudioWorkerUrl=new URL('consorte-study-audio-worker.js?v=20261210-bright',document.currentScript.src);
const status=t=>$('consortXmlStatus').textContent=t;
function stopXML(){hideOptionalTab();scrollTarget=null;drag=null;view.classList.remove('consort-xml-dragging');generation++;cancelAnimationFrame(raf);raf=0;if(xmlState){try{xmlState.tabRenderer?.clear();xmlState.tabHost?.remove();xmlState.osmd.clear()}catch{}xmlState=null}panel.hidden=true;$('chooseStudyMusicXml').hidden=false;view.classList.remove('consort-xml-notation');$('consortXmlListen').disabled=true;for(const id of ['scorePrev','scoreNext','printScore'])if($(id))$(id).disabled=false}
const originalReset=resetScore;
resetScore=function(){
 if(String(state.audio?.id||'').startsWith('xml_generated_')){
  state.audio=null;
  player.pause();
  window.consorteStudyAudioMix?.clear();
  player.removeAttribute('src');
  player.load();
  if(state.audioUrl)URL.revokeObjectURL(state.audioUrl);
  state.audioUrl=null;
  $('audioName').textContent='Sin seleccionar';
 }
 stopXML();
 return originalReset.apply(this,arguments);
};
function audioKey(){return xmlState&&state.audio?'consort_xml_align_v1_'+xmlState.record.id+(xmlState.section?'_'+xmlState.section:'')+'_'+state.audio.id:''}
function readAlignment(){const key=audioKey();let a={};try{a=JSON.parse(localStorage.getItem(key)||'{}')}catch{}$('consortXmlOffset').value=Number.isFinite(a.offset)?a.offset:0;$('consortXmlScale').value=a.scale>0?a.scale:1;if(xmlState){xmlState.key=key;xmlState.index=-1}}
function values(){return {offset:Number($('consortXmlOffset').value)||0,scale:Math.min(4,Math.max(.25,Number($('consortXmlScale').value)||1))}}
function saveAlignment(){const k=audioKey();if(k&&!String(state.audio?.id||'').startsWith('xml_generated_'))try{localStorage.setItem(k,JSON.stringify(values()))}catch{};if(xmlState)xmlState.index=-1;sync()}
for(const id of ['consortXmlOffset','consortXmlScale'])$(id).addEventListener('change',saveAlignment);
$('consortXmlReset').onclick=()=>{$('consortXmlOffset').value=0;$('consortXmlScale').value=1;saveAlignment()};
$('consortXmlAlign').onclick=()=>{if(!xmlState||!state.audio)return;const {scale}=values(),idx=Math.max(0,xmlState.index);$('consortXmlOffset').value=(player.currentTime-xmlState.timeline[idx].time*scale).toFixed(3);saveAlignment()};
function loadRenderer(){if(window.opensheetmusicdisplay?.OpenSheetMusicDisplay)return Promise.resolve(window.opensheetmusicdisplay);if(!loader)loader=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/opensheetmusicdisplay@2.2.1/build/opensheetmusicdisplay.min.js';s.onload=()=>window.opensheetmusicdisplay?.OpenSheetMusicDisplay?resolve(window.opensheetmusicdisplay):reject(Error('Visor no disponible'));s.onerror=()=>reject(Error('No se pudo descargar el visor MusicXML'));document.head.append(s)}).catch(e=>{loader=null;throw e});return loader}
// Some Audiveris exports append each printed part after the full score,
// often reusing the last MusicXML part for all the appended pages.
function printedVoiceSections(document){
 const root=document.documentElement;
 const parts=[...root.querySelectorAll(':scope > part')].map(part=>({
  part,measures:[...part.querySelectorAll(':scope > measure')]
 }));
 const sections=new Map();
 if(parts.length<2)return sections;
 const headings=[...root.querySelectorAll(':scope > credit > credit-words')].map(word=>({
  voice:folderRole({name:word.textContent}),page:Number(word.parentElement.getAttribute('page')||1)
 })).filter(heading=>heading.voice&&heading.voice!=='General'&&Number.isInteger(heading.page)&&heading.page>1);
 const reference=parts[0].measures;
 const breaks=[0,...reference.flatMap((measure,index)=>index&&measure.querySelector('print[new-page="yes"]')?[index]:[])];
 for(const voice of new Set(headings.map(heading=>heading.voice))){
  const starts=[...new Set(headings.filter(heading=>heading.voice===voice).map(heading=>heading.page))];
  if(starts.length!==1)continue;
  const first=starts[0];
  const last=Math.min(...headings.filter(heading=>heading.page>first).map(heading=>heading.page));
  if(breaks[first-1]===undefined||(last!==Infinity&&breaks[last-1]===undefined))continue;
  const start=breaks[first-1],end=last===Infinity?reference.length:breaks[last-1];
  const candidates=parts.map(({part,measures})=>({part,measures:measures.slice(start,end)}))
   .filter(({measures})=>measures.some(measure=>measure.querySelector('note > pitch')));
  if(candidates.length===1&&candidates[0].measures.length===end-start)sections.set(voice,{...candidates[0],first,last});
 }
 return sections;
}
function selectPrintedVoice(document,sections,voice){
 const section=sections.get(voice);
 if(!section)return '';
 const {part,measures,first,last}=section;
 const root=document.documentElement;
 const parts=root.querySelectorAll(':scope > part');
 const credits=root.querySelectorAll(':scope > credit');
 const partList=root.querySelector(':scope > part-list');
 const entry=[...partList.querySelectorAll(':scope > score-part')].find(item=>item.getAttribute('id')===part.getAttribute('id'));
 const partName=entry?.querySelector('part-name');
 if(!partName)return '';
 partList.replaceChildren(entry);
 partName.textContent='Guitarra '+voice;
 part.replaceChildren(...measures);
 measures.forEach((measure,index)=>measure.setAttribute('number',String(index+1)));
 measures[0].querySelector('print')?.removeAttribute('new-page');
 for(const other of parts)if(other!==part)other.remove();
 for(const credit of credits){
  const page=Number(credit.getAttribute('page')||1);
  if(page<first||page>=last)credit.remove();
  else credit.setAttribute('page',String(page-first+1));
 }
 return voice;
}
async function xmlText(record,voice){
 const ready=await window.consorteEnsureCloudFile?.(record)||record;
 if(!(ready.blob instanceof Blob))throw Error('Partitura no disponible');
 let source;
 if(/\.mxl$/i.test(ready.name)){
  if(!window.JSZip)throw Error('No está disponible el lector MXL');
  const zip=await window.JSZip.loadAsync(await ready.blob.arrayBuffer());
  const container=zip.file('META-INF/container.xml');
  const manifest=container&&new DOMParser().parseFromString(await container.async('string'),'application/xml');
  const path=manifest?.getElementsByTagNameNS('*','rootfile')[0]?.getAttribute('full-path');
  const entry=(path&&zip.file(path))||Object.values(zip.files).find(file=>!file.dir&&!file.name.startsWith('META-INF/')&&/\.(xml|musicxml)$/i.test(file.name));
  if(!entry)throw Error('MXL sin partitura');
  source=await entry.async('string');
 }else{
  source=await ready.blob.text();
 }
 const document=new DOMParser().parseFromString(source,'application/xml');
 if(document.querySelector('parsererror')||document.documentElement.localName!=='score-partwise')throw Error('Se necesita MusicXML score-partwise válido');
 const sections=printedVoiceSections(document);
 const section=selectPrintedVoice(document,sections,voice);
 // Some OMR exports write zero-length rests that VexFlow cannot draw.
 const emptyRests=[...document.querySelectorAll('note')].filter(note=>note.querySelector('rest')&&note.querySelector('duration')?.textContent.trim()==='0');
 for(const rest of emptyRests)rest.remove();
 // First/second endings without any backward repeat can make the iterator
 // replay the same passage many times. Read those incomplete repeats linearly.
 const forward=document.querySelector('repeat[direction="forward"]');
 const incompleteRepeats=forward&&!document.querySelector('repeat[direction="backward"]')&&document.querySelector('ending');
 if(incompleteRepeats)for(const mark of document.querySelectorAll('barline > repeat, barline > ending'))mark.remove();
 if(section||emptyRests.length||incompleteRepeats)source=new XMLSerializer().serializeToString(document);
 return {source,ready,section,voices:[...sections.keys()]};
}
async function loadStudyScore(osmd,source){
 try{
  await osmd.load(source);
 }catch(error){
  if(!String(error).includes('The provided duration is not valid: u'))throw error;
  const document=new DOMParser().parseFromString(source,'application/xml');
  const rests=[...document.querySelectorAll('note')].filter(note=>note.querySelector('rest[measure="yes"]')&&!note.querySelector('type'));
  if(!rests.length)throw error;
  for(const rest of rests){
   const type=document.createElement('type');
   type.textContent='whole';
   rest.append(type);
  }
  await osmd.load(new XMLSerializer().serializeToString(document));
 }
}
function iteratorOf(c){return c.Iterator||c.iterator}
function fraction(x){return Number(x?.RealValue)}
function buildTimeline(osmd){
 const cursor=osmd.cursor;
 cursor.reset();
 const it=iteratorOf(cursor), points=[], starts=new Map(), indexKeys=new Map();
 let time=0,last=0,bpm=0,lastMeasure=null,lastMeasureBeat=-1;
 while(!it.EndReached&&points.length<60000){
  const beat=fraction(it.CurrentEnrolledTimestamp);
  if(!Number.isFinite(beat)||beat<last-1e-8)throw Error('No se pudo resolver el orden de reproducción de la partitura');
  if(bpm)time+=(beat-last)*240/bpm;
  const measure=it.CurrentMeasure;
  const relative=fraction(it.CurrentRelativeInMeasureTimestamp);
  const measureBeat=Number.isFinite(relative)?beat-relative:measure===lastMeasure?lastMeasureBeat:beat;
  let cursorTime=time;
  if(measure&&(measure!==lastMeasure||Math.abs(measureBeat-lastMeasureBeat)>1e-8)){
   // El inicio de un compás puede quedar antes de su primera nota escrita.
   cursorTime=Math.max(0,time-(beat-measureBeat)*240/(bpm||Number(it.CurrentBpm)||100));
   const key=String(measure.MeasureNumber??Number(it.CurrentMeasureIndex)+1);
   indexKeys.set(Number(it.CurrentMeasureIndex),key);
   if(!starts.has(key))starts.set(key,[]);
   starts.get(key).push(cursorTime);
   lastMeasure=measure;lastMeasureBeat=measureBeat;
  }
  last=beat;
  bpm=Number(it.CurrentBpm||measure?.TempoInBPM)||100;
  const entries=Array.from(it.CurrentVoiceEntries||[]);
  points.push({time,cursorTime,beat,bpm,measure:measure?.MeasureNumber??Number(it.CurrentMeasureIndex)+1,entries});
  it.moveToNext();
 }
 if(!points.length||!it.EndReached)throw Error('Partitura sin recorrido válido');
 cursor.reset();
 return {timeline:points,measureStarts:starts,indexKeys};
}

function voiceKey(entry){
 const voice=entry.ParentVoice;
 return JSON.stringify([voice.Parent.IdString,entry.ParentSourceStaffEntry?.ParentStaff?.Id,voice.VoiceId]);
}
function studyVoices(points){
 const voices=new Map();
 for(const {entries} of points)for(const entry of entries){
  const key=voiceKey(entry);
  if(!voices.has(key)&&entry.Notes.some(note=>!note.isRest()&&note.Pitch&&fraction(note.Length)>0)){
   voices.set(key,{key,name:entry.ParentVoice.Parent.Name?.trim()||'Instrumento'});
  }
 }
 const partIds=new Set([...voices.keys()].map(key=>JSON.parse(key)[0]));
 const groupsById=new Map();
 for(const {key,name} of voices.values()){
  // A separate instrument already represents a part of the arrangement.
  // Keep independent MusicXML voices when the file contains only one part.
  const id=partIds.size>1?JSON.parse(key)[0]:key;
  if(!groupsById.has(id))groupsById.set(id,{name,keys:[],volume:100});
  groupsById.get(id).keys.push(key);
 }
 const groups=[...groupsById.values()];
 const counts=new Map();
 for(const group of groups)counts.set(group.name,(counts.get(group.name)||0)+1);
 const order=new Map();
 for(const group of groups)if(counts.get(group.name)>1){
  const next=(order.get(group.name)||0)+1;
  order.set(group.name,next);
  group.name+=' · voz '+next;
 }
 return groups;
}
const guitarSemitones={Soprano:12,Alto:7,Tenor:0,Bajo:-5,Contrabajo:-12};
function studyNotes(points,channels,selectedRole=''){
 const notes=[];
 const heldNotes=new Map();
 const voiceIndices=new Map(channels.flatMap(({keys},index)=>keys.map(key=>[key,index])));
 let end=0;
 for(const [index,point] of points.entries()){
  for(const entry of point.entries){
   const channel=channels.length?voiceIndices.get(voiceKey(entry)):undefined;
   for(const note of entry.Notes){
    if(note.isRest()||!note.Pitch)continue;
    const length=fraction(note.Length);
    const instrumentRole=selectedRole||role(entry.ParentVoice.Parent.Name);
    const frequency=note.Pitch.Frequency*Math.pow(2,(guitarSemitones[instrumentRole]??0)/12);
    if(!(length>0)||!(frequency>0)||!Number.isFinite(frequency))continue;
    const finish=point.beat+length;
    let lo=index,hi=points.length;
    while(lo+1<hi){
     const mid=Math.floor((lo+hi)/2);
     if(points[mid].beat<=finish)lo=mid;
     else hi=mid;
    }
    const last=points[lo];
    const stop=last.time+(finish-last.beat)*240/last.bpm;
    const tie=note.NoteTie;
    const held=tie&&heldNotes.get(tie);
    const continues=held&&tie.Notes[held.noteIndex+1]===note
     &&held.event.frequency===frequency&&Math.abs(held.finish-point.beat)<1e-8;
    let event;
    if(continues){
     event=held.event;
     event.stop=stop;
    }else{
     event={start:point.time,stop,frequency,channel};
     notes.push(event);
    }
    if(tie)heldNotes.set(tie,{event,finish,noteIndex:tie.Notes.indexOf(note)});
    end=Math.max(end,stop);
   }
  }
 }
 if(!notes.length)throw Error('No se encontraron notas reproducibles');
 const rate=16000,total=Math.ceil((Math.max(end,points.at(-1).time)+0.12)*rate);
 if(total>rate*1800)throw Error('La partitura supera 30 minutos de reproducción');
 return {notes,rate,total,channels:channels.length};
}
async function renderStudyAudio(points,isCurrent,channels=[],selectedRole=''){
 const input=studyNotes(points,channels,selectedRole);
 if(!isCurrent())return null;
 const worker=new Worker(studyAudioWorkerUrl);
 return new Promise((resolve,reject)=>{
  const finish=(result,error)=>{
   clearInterval(cancel);
   worker.terminate();
   if(error)reject(error);
   else resolve(isCurrent()?result:null);
  };
  const cancel=setInterval(()=>{if(!isCurrent())finish(null)},150);
  worker.onmessage=({data})=>finish(data,data.error?Error(data.error):null);
  worker.onerror=()=>finish(null,Error('No se pudo iniciar el generador de audio'));
  try{worker.postMessage(input)}catch(error){finish(null,error)}
 });
}

const listen=$('consortXmlListen');
const mixPlay=$('consortXmlMixPlay');
function drawMixer(score){
 mixer.hidden=score.voices.length<2;
 mixer.open=false;
 const rows=$('consortXmlChannels');
 rows.replaceChildren();
 for(const [index,voice] of score.voices.entries()){
  const row=document.createElement('label');
  row.className='consort-xml-channel';
  const name=document.createElement('span');
  name.textContent=voice.name;
  const slider=document.createElement('input');
  slider.type='range';slider.min='0';slider.max='150';slider.step='1';slider.value=String(voice.volume);
  slider.setAttribute('aria-label','Volumen de '+voice.name);
  const value=document.createElement('output');
  value.textContent=voice.volume+'%';
  slider.oninput=()=>{
   voice.volume=Number(slider.value);
   value.textContent=voice.volume+'%';
   if(xmlState===score&&state.audio?.id===score.mixId)window.consorteStudyAudioMix.volume(index,voice.volume);
  };
  row.append(name,slider,value);rows.append(row);
 }
}
$('consortXmlMixReset').onclick=()=>{
 for(const slider of $('consortXmlChannels').querySelectorAll('input[type="range"]')){
  slider.value='100';
  slider.dispatchEvent(new Event('input'));
 }
};
const chooseMusicXml=$('chooseStudyMusicXml');
chooseMusicXml.hidden=false;
chooseMusicXml.onclick=()=>pickExisting('musicxml');
const directMusicXml=$('directStudyMusicXml');
directMusicXml.onchange=()=>{
 const file=directMusicXml.files?.[0];
 directMusicXml.value='';
 if(file)openLocalMusicXml(file);
};
function openLocalMusicXml(file){
 return chooseScore({id:'direct_'+file.name,name:file.name,blob:file,kind:'other'}).catch(error=>alert(error.message));
}
async function playStudyScore(withMix=false){
 const score=xmlState;
 if(!score||listen.disabled||(withMix&&score.voices.length<2))return;
 const selection=studySelection,audioRequest=studyAudioRequest;
 const visible=()=>score===xmlState&&selection===studySelection&&$('study').classList.contains('active');
 const current=()=>visible()&&audioRequest===studyAudioRequest;
 const id='xml_generated_pitch_v2_'+score.record.id+(score.section?'_'+score.section:'')+(withMix?'_matizado':'');
 if(state.audio?.id===id){
  if(score.pendingMeasure)await seekPendingMeasure(score);
  else await player.play().catch(()=>status('Pulsa Reproducir en el reproductor.'));
  return;
 }
 const {offset,scale}=values();
 const position=withMix&&state.audio?Math.max(0,(player.currentTime-offset)/scale):0;
 const speed=player.playbackRate;
 listen.disabled=true;
 mixPlay.disabled=true;
 status(withMix?'Preparando las voces de la partitura…':'Generando audio desde la partitura…');
 try{
  const routing=window.consorteStudyAudioMix;
  if(withMix&&!(await routing?.prepare()))throw Error('Activa el sonido en el navegador y vuelve a intentar.');
  if(!current())return;
  const rendered=await renderStudyAudio(score.timeline,current,withMix?score.voices:[],score.playbackRole);
  if(!rendered||!current())return;
  // Temporary audio belongs to this view. Use the existing player and its clock.
  await chooseAudio({id,blob:rendered.blob,name:(withMix?'Matizado · ':'Audio generado · ')+score.record.name,kind:'audio'},selection,rendered.tracks);
  if(!visible()||state.audio?.id!==id)return;
  if(withMix){
   routing.select(score.voices.map(voice=>voice.volume));
   score.mixId=id;
   player.playbackRate=speed;
   if(position>0)player.currentTime=Math.min(position,score.timeline.at(-1).time);
  }
  $('consortXmlOffset').value=0;
  $('consortXmlScale').value=1;
  saveAlignment();
  status(withMix?'Matizado activo. Puedes ajustar cada voz mientras suena.':score.section?'Audio de Guitarra '+score.section+' generado desde la transcripción. Revisa las notas contra el PDF.':'Audio generado desde este MusicXML.');
  if(score.pendingMeasure)await seekPendingMeasure(score);
  else await player.play().catch(()=>status('Audio listo. Pulsa Escuchar MusicXML para reproducir.'));
 }catch(error){if(xmlState===score)status((withMix?'No se pudo activar el matizado: ':'No se pudo generar audio: ')+error.message)}
 finally{if(xmlState===score){listen.disabled=false;mixPlay.disabled=false}}
}
listen.onclick=()=>playStudyScore();
mixPlay.onclick=()=>playStudyScore(true);

function measureAt(score,svg,event){
 try{
  const graphic=score.osmd.GraphicSheet;
  const pages=graphic.MusicPages||[];
  const svgs=[...score.host.querySelectorAll('svg[id^="osmdSvgPage"]')];
  const page=pages[svgs.indexOf(svg)]||pages[0];
  if(!page)return null;
  const point=svg.createSVGPoint();
  point.x=event.clientX;point.y=event.clientY;
  const matrix=svg.getScreenCTM();
  if(!matrix)return null;
  const hit=point.matrixTransform(matrix.inverse());
  const zoom=Number(score.osmd.Zoom)||1;
  let best=null,distance=Infinity;
  for(const system of page.MusicSystems||[]){
   for(const staff of system.StaffLines||[]){
    for(const m of staff.Measures||[]){
     const p=m.PositionAndShape,pos=p?.AbsolutePosition;
     const left=pos?.x*10*zoom,top=pos?.y*10*zoom;
     const width=p?.Size?.width*10*zoom;
     if(![left,top,width].every(Number.isFinite)||width<=0)continue;
     const right=left+width,bottom=top+40*zoom;
     const dx=Math.max(left-hit.x,0,hit.x-right),dy=Math.max(top-hit.y,0,hit.y-bottom);
     const d=dx*dx+dy*dy*4;
     if(d<distance){distance=d;best=m}
    }
   }
  }
  if(!best||distance>6400)return null;
  const index=(graphic.MeasureList||[]).findIndex(row=>Array.isArray(row)&&row.includes(best));
  const source=best.parentSourceMeasure||best.ParentSourceMeasure;
  const key=score.indexKeys.get(index)??String(source?.MeasureNumber??best.MeasureNumber);
  return score.measureStarts.has(key)?key:null;
 }catch(error){console.warn('Measure lookup',error);return null}
}
function seekPendingMeasure(score){
 const measure=score.pendingMeasure;
 if(!measure||score!==xmlState||!state.audio||view.hidden||!$('study').classList.contains('active'))return;
 if(player.readyState<1){player.play().catch(()=>{});return;}
 if(!score.measureStarts.get(measure)?.length)return;
 if(score.key!==audioKey())readAlignment();
 const {offset,scale}=values();
 const starts=score.measureStarts.get(measure).map(time=>time*scale+offset);
 // En un compás repetido, conserva la pasada más cercana al audio actual.
 const time=Math.max(0,starts.reduce((best,t)=>Math.abs(t-player.currentTime)<Math.abs(best-player.currentTime)?t:best));
 if(Number.isFinite(player.duration)&&time>=player.duration){
  status('El audio seleccionado termina antes de este compás.');
  return;
 }
 score.pendingMeasure=null;
 const request=++score.seekRequest,audio=state.audio;
 player.dispatchEvent(new CustomEvent('consort-measure-seek',{detail:{time}}));
 player.currentTime=time;
 follow.checked=true;
 update();
 status('Reproduciendo desde el compás '+measure+'.');
 return player.play().catch(()=>{
  if(xmlState===score&&score.seekRequest===request&&state.audio===audio)status('Pulsa Reproducir para escuchar desde el compás '+measure+'.');
 });
}
function playFromMeasure(score,measure){
 score.pendingMeasure=measure;
 status('Compás '+measure+' seleccionado · preparando reproducción…');
 if(listen.disabled)return;
 if(state.audio){seekPendingMeasure(score);return}
 playStudyScore();
}
player.addEventListener('loadedmetadata',()=>{if(xmlState)seekPendingMeasure(xmlState)});

function scrollScore(top,left){
 const next={
  top:Math.round(Math.max(0,Math.min(top,view.scrollHeight-view.clientHeight))),
  left:Math.round(Math.max(0,Math.min(left,view.scrollWidth-view.clientWidth)))
 };
 if(Math.abs(view.scrollTop-next.top)<1&&Math.abs(view.scrollLeft-next.left)<1)return;
 scrollTarget=next;
 view.scrollTo(next);
}
function moveToCursor(force=false){
 const cursor=xmlState?.osmd.cursor.cursorElement;
 if(!cursor||view.hidden||!$('study').classList.contains('active'))return;
 const rect=cursor.getBoundingClientRect(),frame=view.getBoundingClientRect();
 const top=frame.top+view.clientTop,left=frame.left+view.clientLeft;
 const bottom=top+view.clientHeight,right=left+view.clientWidth;
 if(!rect.height||!view.clientHeight)return;
 // Large systems can be taller than the viewport. Follow when the line
 // leaves the viewport instead of pulling back whenever an end is clipped.
 const vertical=force||rect.bottom<=top+12||rect.top>=bottom-12;
 const horizontal=force||rect.right<=left+12||rect.left>=right-12;
 if(vertical||horizontal)scrollScore(
  view.scrollTop+(vertical?rect.top-top-Math.max(12,(view.clientHeight-rect.height)/2):0),
  view.scrollLeft+(horizontal?rect.left-left-(view.clientWidth-rect.width)/2:0)
 );
}
function pauseAutoScroll(){
 if(xmlState)follow.checked=false;
}
for(const event of ['wheel','touchmove'])view.addEventListener(event,pauseAutoScroll,{passive:true});
view.addEventListener('keydown',event=>{
 if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','PageUp','PageDown','Home','End',' '].includes(event.key))pauseAutoScroll();
});
view.addEventListener('scroll',()=>{
 if(!xmlState)return;
 if(scrollTarget&&Math.abs(view.scrollTop-scrollTarget.top)<2&&Math.abs(view.scrollLeft-scrollTarget.left)<2){
  scrollTarget=null;
  return;
 }
 scrollTarget=null;
 pauseAutoScroll();
},{passive:true});
view.addEventListener('pointerdown',event=>{
 if(!xmlState)return;
 if(!event.isPrimary){if(drag)drag.moved=true;return}
 const svg=event.target.closest('svg[id^="osmdSvgPage"]')||[...xmlState.host.querySelectorAll('svg[id^="osmdSvgPage"]')].find(el=>{const r=el.getBoundingClientRect();return event.clientX>=r.left&&event.clientX<=r.right&&event.clientY>=r.top&&event.clientY<=r.bottom});
 if(event.button!==0||!svg||!xmlState.host.contains(svg))return;
 drag={id:event.pointerId,x:event.clientX,y:event.clientY,top:view.scrollTop,left:view.scrollLeft,svg,score:xmlState};
});
view.addEventListener('pointermove',event=>{
 if(!drag||event.pointerId!==drag.id)return;
 const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
 if(Math.hypot(dx,dy)>=(event.pointerType==='mouse'?5:12))drag.moved=true;
 if(event.pointerType!=='mouse')return;
 if(!(event.buttons&1)){drag=null;view.classList.remove('consort-xml-dragging');return}
 if(!drag.active&&Math.hypot(dx,dy)<4)return;
 if(!drag.active){
  drag.active=true;
  view.setPointerCapture(event.pointerId);
  view.classList.add('consort-xml-dragging');
  pauseAutoScroll();
 }
 view.scrollLeft=drag.left-dx;
 view.scrollTop=drag.top-dy;
});
for(const type of ['pointerup','pointercancel','lostpointercapture'])view.addEventListener(type,event=>{
 if(drag?.id!==event.pointerId)return;
 const gesture=drag;
 drag=null;view.classList.remove('consort-xml-dragging');
 if(type!=='pointerup'||gesture.active||gesture.moved||gesture.score!==xmlState||
   Math.hypot(event.clientX-gesture.x,event.clientY-gesture.y)>=(event.pointerType==='mouse'?5:12)||
   Math.abs(view.scrollTop-gesture.top)>2||Math.abs(view.scrollLeft-gesture.left)>2)return;
 const measure=measureAt(gesture.score,gesture.svg,event);
 if(measure){gesture.score.lastTap=Date.now();playFromMeasure(gesture.score,measure)}
});
view.addEventListener('click',event=>{
 const score=xmlState;if(!score||Date.now()-(score.lastTap||0)<450)return;
 const svg=event.target.closest?.('svg')||[...score.host.querySelectorAll('svg')].find(el=>{const r=el.getBoundingClientRect();return event.clientX>=r.left&&event.clientX<=r.right&&event.clientY>=r.top&&event.clientY<=r.bottom});
 if(!svg||!score.host.contains(svg))return;
 const measure=measureAt(score,svg,event);
 if(measure){score.lastTap=Date.now();playFromMeasure(score,measure)}
 else status('No se identificó el compás. Toca dentro del pentagrama.');
});
function locateCursor(){
 follow.checked=true;
 update();
 moveToCursor(true);
}
$('consortXmlLocate').onclick=locateCursor;
follow.onchange=()=>{if(follow.checked)locateCursor()};
function fitPhonePaper(score){
 const {host,osmd}=score;
 const graphic=osmd.GraphicSheet;
 clearTimeout(score.phoneRenderTimer);
 host.classList.add('consort-xml-phone-paper');
 osmd.Zoom=1;
 osmd.EngravingRules.RenderXMeasuresPerLineAkaSystem=measuresPerLine;
 // Calculate spacing without drawing a trial SVG for every width.
 graphic.GetCalculator.calculateXLayout(graphic,0);
 let groupWidth=0,widestGroup=0;
 for(const [index,staves] of graphic.MeasureList.entries()){
  groupWidth+=Math.max(0,...staves.map(staff=>staff?.minimumStaffEntriesWidth||0))*10;
  widestGroup=Math.max(widestGroup,groupWidth);
  if((index+1)%measuresPerLine===0)groupWidth=0;
 }
 let paperWidth=Math.max(950,Math.ceil(widestGroup*1.3+350));
 const large=graphic.MeasureList.length*graphic.MeasureList[0].length>=200;
 const engrave=()=>{
  host.style.width=paperWidth+'px';
  if(large)osmd.renderNext({measures:11});
  else osmd.render();
  const lines=graphic.MusicPages.flatMap(page=>page.MusicSystems);
  return lines.slice(0,-1).every(line=>line.StaffLines[0].Measures.length>=measuresPerLine);
 };
 for(let attempt=0;!engrave()&&attempt<3;attempt++){
  osmd.resetIncrementalRendering();
  paperWidth=Math.ceil(paperWidth*1.24);
 }
 score.phonePaperWidth=paperWidth;
 if(large)continuePhoneScore(score);
}
function continuePhoneScore(score){
 const {osmd}=score;
 if(osmd.IncrementalRenderingComplete)return;
 score.phoneRenderTimer=setTimeout(()=>{
  if(xmlState!==score||!score.layout?.mobile||osmd.IncrementalRenderingComplete)return;
  // Yield between batches so navigation and the player stay usable.
  try{
   osmd.renderNext({measures:15});
   continuePhoneScore(score);
  }catch(error){
   status('No se pudo terminar de dibujar la partitura: '+error.message);
  }
 },80);
}
function layoutStudyScore(score){
 score.graphicalIndices=null;
 const {host,osmd}=score;
 const mobile=phoneLayout.matches;
 const zoomValue=preferredZoom??(mobile?1:score.desktopZoom);
 const padding=getComputedStyle(view);
 const width=Math.floor(view.clientWidth-parseFloat(padding.paddingLeft)-parseFloat(padding.paddingRight));
 if(width<1||(score.layout?.mobile===mobile&&score.layout.width===width&&score.layout.zoom===zoomValue))return false;
 zoom.value=Math.round(zoomValue*100)+'%';
 if(mobile){
  if(score.layout?.mobile!==true){
   fitPhonePaper(score);
   score.index=-1;
  }
  const scale=width/score.phonePaperWidth*zoomValue;
  host.style.zoom=String(scale);
  host.style.setProperty('--consort-xml-cursor-width',2.5/scale+'px');
 }else{
  clearTimeout(score.phoneRenderTimer);
  host.classList.remove('consort-xml-phone-paper');
  host.style.removeProperty('width');
  host.style.removeProperty('zoom');
  host.style.removeProperty('--consort-xml-cursor-width');
  osmd.EngravingRules.RenderXMeasuresPerLineAkaSystem=0;
  osmd.Zoom=zoomValue;
  osmd.render();
  score.index=-1;
 }
 score.layout={mobile,width,zoom:zoomValue};
 return true;
}
function refreshStudyLayout(){
 if(!xmlState)return;
 const ratio=view.scrollTop/Math.max(1,view.scrollHeight);
 const left=view.scrollLeft;
 try{
  if(!layoutStudyScore(xmlState))return;
  scrollTarget={top:view.scrollTop,left:view.scrollLeft};
  update();
  if(follow.checked&&state.audio)moveToCursor();
  if(!follow.checked)scrollScore(view.scrollHeight*ratio,left);
 }catch(error){status('No se pudo cambiar el tamaño de la partitura: '+error.message)}
}
zoom.onchange=()=>{
 preferredZoom=parseInt(zoom.value,10)/100;
 refreshStudyLayout();
};
const studyResize=new ResizeObserver(refreshStudyLayout);
studyResize.observe(view);
phoneLayout.addEventListener('change',refreshStudyLayout);
voiceSelect.onchange=async()=>{
 if(!xmlState)return;
 const {record}=xmlState;
 const wasPlaying=String(state.audio?.id||'').startsWith('xml_generated_')&&!player.paused;
 await chooseScore(record,studySelection,voiceSelect.value).catch(()=>{});
 if(wasPlaying&&xmlState?.record.id===record.id)await playStudyScore();
};
function sync(){
 const x=xmlState;
 if(!x||state.score?.id!==x.record.id)return;
 if(x.key!==audioKey())readAlignment();
 const {offset,scale}=values(),t=(player.currentTime-offset)/scale;
 let lo=0,hi=x.timeline.length;
 while(lo<hi){
  const mid=(lo+hi)>>1;
  if(x.timeline[mid].cursorTime<=t+0.015)lo=mid+1;
  else hi=mid;
 }
 const target=Math.max(0,lo-1);
 if(target===x.index)return;
 const cursor=x.osmd.cursor;
 if(x.index<0||target<x.index){cursor.reset();x.index=0}
 const it=iteratorOf(cursor);
 while(x.index<target&&!it.EndReached){it.moveToNext();x.index++}
 cursor.show();
 $('consortXmlPosition').textContent='Compás '+x.timeline[target].measure;
 if(follow.checked&&state.audio)moveToCursor();
}
function frame(){raf=0;if(!xmlState||player.paused)return;try{sync()}catch(e){status('No se pudo seguir la partitura: '+e.message);$('consortXmlFollow').checked=false;return}raf=requestAnimationFrame(frame)}
function update(){if(!xmlState)return;try{sync()}catch(e){status('No se pudo seguir la partitura: '+e.message);$('consortXmlFollow').checked=false}}
for(const event of ['timeupdate','seeked','loadedmetadata','pause','ratechange'])player.addEventListener(event,update);
player.addEventListener('play',()=>{if(!raf&&xmlState)raf=requestAnimationFrame(frame)});
const oldChoose=chooseScore;
chooseScore=async function(r,selection=studySelection,voiceOverride){
 if(!isXML(r))return oldChoose(r,selection);
 const selectedFile=state.piece;
 const voice=voiceOverride??(folderRole(rec(r.parent))||(selectedFile?role(consortRecordVoice(selectedFile)):''));
 const request=++studyScoreRequest;resetScore();const token=generation;
 $('tabView').hidden=true;view.hidden=false;panel.hidden=false;mixer.hidden=true;$('consortXmlVoiceControl').hidden=true;follow.checked=true;status('Cargando MusicXML…');
 $('scoreName').textContent=r.name;view.textContent='Preparando partitura digital…';
 try{const [{source,ready,section,voices},api]=await Promise.all([xmlText(r,voice),loadRenderer()]);
 if(token!==generation||selection!==studySelection||request!==studyScoreRequest)return;
 view.replaceChildren();const host=document.createElement('div');host.className='consort-xml-paper';view.classList.add('consort-xml-notation');view.append(host);
 // Declaring the white page tells the renderer to layer its cursor above it.
 const osmd=new api.OpenSheetMusicDisplay(host,{
  autoResize:false,backend:'svg',drawTitle:true,followCursor:false,pageBackgroundColor:'#ffffff',
  cursorsOptions:[{type:1,color:'#1664e8',alpha:1,follow:false}]
 });
 await loadStudyScore(osmd,source);if(token!==generation||selection!==studySelection||request!==studyScoreRequest){osmd.clear();return}
 const score={host,osmd,source,record:ready,section,playbackRole:section||(!voices.length?(voice||role(r.instrument)||role(r.name)):'')||'',desktopZoom:voices.length&&!section?0.85:1,index:-1,key:null,seekRequest:0};
 layoutStudyScore(score);
 voiceSelect.replaceChildren(new Option('Partitura completa',''),...voices.map(name=>new Option('Guitarra '+name,name)));
 voiceSelect.value=section||'';
 $('consortXmlVoiceControl').hidden=!voices.length;
 Object.assign(score,buildTimeline(osmd));state.score=ready;state.marks=[];renderMarks();xmlState=score;tabToggle.hidden=false;for(const id of ['scorePrev','scoreNext','printScore'])if($(id))$(id).disabled=true;$('pageLabel').textContent='MusicXML';readAlignment();listen.disabled=false;chooseMusicXml.hidden=true;
 score.voices=studyVoices(score.timeline);
 mixPlay.disabled=false;drawMixer(score);
 if(section)$('scoreName').textContent='Guitarra '+section+' · Transcripción MusicXML';
 status(voices.length&&!section?'Toca un compás para escuchar desde ahí o elige una voz.':'Toca un compás para escuchar desde ahí.');update();if(!player.paused&&!raf)raf=requestAnimationFrame(frame);
 }catch(e){if(token===generation&&selection===studySelection){view.textContent='No se pudo mostrar MusicXML: '+e.message;status('Puedes seleccionar un PDF y seguir utilizando las marcas manuales.')}throw e}
};
const oldOpen=openLinkedPiece;
openLinkedPiece=async function(r){
 if(!r||r.type!=='file')return oldOpen(r);
 const currentFolder=rec(r.parent);
 const siblings=media(r.parent);
 const sameVoice=x=>{const a=role(r.instrument)||role(r.name)||folderRole(currentFolder),b=role(x.instrument)||role(x.name)||folderRole(currentFolder);return !a||!b||a===b};
 const sameSong=x=>x.id===r.id||(r.song&&x.song&&norm(r.song)===norm(x.song))||norm(x.name).replace(/\.[^.]+$/,'')===norm(r.name).replace(/\.[^.]+$/,'');
 const scores=siblings.filter(x=>isXML(x)&&sameVoice(x)&&sameSong(x));
 const audios=siblings.filter(x=>x.kind==='audio'&&sameVoice(x)&&sameSong(x));
 const explicitAudio=rec(r.audioId);
 const next={...r};
 // La función original conserva las asociaciones explícitas; usar candidatos únicos locales.
 if(r.kind!=='audio'&&!explicitAudio&&audios.length===1)next.audioId=audios[0].id;
 const opening=oldOpen(next);
 const selection=studySelection;
 await opening;
 if(selection!==studySelection||state.piece?.id!==r.id)return;
 if(!explicitAudio&&audios.length===1&&state.audio?.id!==audios[0].id&&r.kind!=='audio')await chooseAudio(audios[0],selection).catch(e=>{if(selection===studySelection)$('audioName').textContent=e.message });
 if(selection!==studySelection)return;
 const linked=rec(r.scoreId);
 const xml=isXML(r)?r:isXML(linked)?linked:scores.length===1?scores[0]:null;
 if(xml&&state.score?.id!==xml.id)await chooseScore(xml,selection).catch(()=>{});
 if(selection!==studySelection)return;
 if(!xmlState&&!isXML(state.score)&&['pdf','image'].includes(state.score?.kind)){
  $('scoreName').textContent=state.score.name+' · Por páginas';
 }
 folderContext=currentFolder?.id||null;drawVoices();
 return selection;
};
async function openVoice(folder,record=anchor(folder.id)){
 if(!record)return;
 const selection=await openLinkedPiece(record);
 if(!folderRole(folder)||selection!==studySelection||!$('study').classList.contains('active'))return;
 if(xmlState){
  await playStudyScore();
 }else if(!media(folder.id).some(isXML)){
  const message=document.createElement('small');
  message.textContent='Para ver la línea azul, pulsa Seguir con MusicXML y elige la partitura de esta voz.';
  control.append(message);
 }
}
window.consorteStudyRecord=r=>openLinkedPiece(r);
function goLibrary(id){state.folder=id??null;nav('library');renderLibrary()}
function drawVoices(){
 control.replaceChildren();const folder=rec(folderContext);if(!folder)return;
 const parent=folderRole(folder)?rec(folder.parent):folder;const options=parent?voiceFolders(parent.id).filter(f=>anchor(f.id)):[];
 if(options.length){const title=document.createElement('strong');title.textContent=parent.name+' · Voz';const select=document.createElement('select');select.setAttribute('aria-label','Voz para estudiar');if(anchor(parent.id))select.add(new Option('General / archivos de canción',parent.id));for(const f of options)select.add(new Option(f.name,f.id));select.value=folder.id;select.onchange=()=>{const folder=rec(select.value);if(folder)openVoice(folder).catch(e=>alert(e.message))};control.append(title,select)}
 control.append(createButton('Ver archivos de la canción',()=>goLibrary(parent?.id||folder.id)));if(parent&&parent.id!==folder.id)control.append(createButton('Archivos de esta voz',()=>goLibrary(folder.id)));
}
const oldOpenRecord=openRecord;
openRecord=async function(r){
 if(r?.type==='folder'&&!r.virtual){const subs=voiceFolders(r.id).filter(f=>anchor(f.id));const a=anchor(r.id);const chosen=folderRole(r)&&a?a:subs.length?(a||anchor((subs.find(f=>folderRole(f)==='General')||subs[0]).id)):null;if(chosen){consortePushNavigation(consorteCurrentPage(),r.id);state.folder=r.id;return openVoice(r,chosen)}}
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
const direct=$('directScore');if(direct){direct.accept=(direct.accept||'.pdf,image/*')+',.musicxml,.mxl,.xml';direct.addEventListener('change',e=>{const f=e.target.files?.[0];if(f&&/\.(mxl|musicxml|xml)$/i.test(f.name)){e.stopImmediatePropagation();openLocalMusicXml(f);direct.value=''}},true)}
})();
