(function(){
'use strict';

const menu=document.getElementById('consortLibraryMenu');
const menuContent=document.getElementById('consortLibraryMenuContent');
if(!menu||!menuContent)return;

const genericFolders=new Set(['general','partituras','villancicos','audios','sin clasificar','bajo','guitarra bajo']);
const normalize=consortStudyNormalize;
let libraryPromise,downloadUrl='',generation=0;

function fileName(record){
 const name=record.name||'';
 try{return decodeURIComponent(name)}catch{return name}
}

function bassScores(records){
 const byId=new Map(records.map(record=>[record.id,record]));
 const tabIds=new Set(records.map(record=>record.tabId).filter(Boolean));
 const scores=[];
 for(const record of records){
  if(record.type!=='file')continue;
  const name=fileName(record);
  if((record.kind!=='pdf'&&!/\.pdf$/i.test(name))||tabIds.has(record.id)||
     /\b(?:tab|tablaturas?)\b/i.test(normalize(name)))continue;
  if(consortRecordVoice({...record,name},records)!=='bajo')continue;
  const ancestors=[],visited=new Set([record.id]);
  for(let id=record.parent;id&&!visited.has(id);id=byId.get(id)?.parent){
   visited.add(id);
   const folder=byId.get(id);
   if(folder?.type==='folder')ancestors.push(folder.name);
  }
  const fromName=name.replace(/\.pdf$/i,'').replace(/_/g,' ')
   .replace(/\s*(?:-\s*)?(?:Guitarra\s+)?Bajo(?:\s*\(\d+\))?$/i,'').trim();
  const title=[record.song,...ancestors,fromName].find(value=>value&&!genericFolders.has(normalize(value)))||name;
  scores.push({record,title,christmas:ancestors.some(folder=>normalize(folder)==='villancicos')});
 }
 return scores.sort((a,b)=>Number(b.christmas)-Number(a.christmas)||a.title.localeCompare(b.title,'es')||
  fileName(a.record).localeCompare(fileName(b.record),'es'));
}

function loadPdfLibrary(){
 if(window.PDFLib?.PDFDocument)return Promise.resolve(window.PDFLib);
 if(!libraryPromise)libraryPromise=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src='https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js';
  script.integrity='sha384-weMABwrltA6jWR8DDe9Jp5blk+tZQh7ugpCsF3JwSA53WZM9/14PjS5LAJNHNjAI';
  script.crossOrigin='anonymous';
  const fail=()=>{
   script.remove();
   reject(Error('No se pudo cargar el generador de PDF. Comprueba tu conexión y reintenta.'));
  };
  script.onerror=fail;
  script.onload=()=>window.PDFLib?.PDFDocument?resolve(window.PDFLib):fail();
  document.head.append(script);
 }).catch(error=>{libraryPromise=null;throw error});
 return libraryPromise;
}

async function addIndex(book,entries,PDFLib){
 const {StandardFonts,rgb,PDFName}=PDFLib;
 const regular=await book.embedFont(StandardFonts.Helvetica);
 const bold=await book.embedFont(StandardFonts.HelveticaBold);
 const ink=rgb(.12,.19,.29),muted=rgb(.30,.36,.43);
 const allowed=new Set(regular.getCharacterSet());
 const printable=value=>Array.from(String(value),c=>allowed.has(c.codePointAt(0))?c:'?').join('');
 const indexPages=Math.ceil(entries.length/37);
 const seen=new Map();
 for(let index=0;index<indexPages;index++){
  const page=book.insertPage(index,[595.28,841.89]);
  const heading=index?'Índice de partituras':'Partituras de Guitarra Bajo';
  page.drawText('Biblioteca Consort',{x:49,y:786,size:11,font:regular,color:muted});
  page.drawText(heading,{x:49,y:748,size:25,font:bold,color:ink});
  page.drawText(entries.length+' partituras · índice de páginas',{x:49,y:723,size:11,font:regular,color:muted});
  let y=691,lastSection=null;
  for(const entry of entries.slice(index*37,index*37+37)){
   if(entry.christmas!==lastSection){
    if(lastSection!==null)y-=6;
    page.drawText(entry.christmas?'Villancicos':'Repertorio',{x:49,y,size:12,font:bold,color:ink});
    y-=20;lastSection=entry.christmas;
   }
   const key=normalize(entry.title);
   const version=(seen.get(key)||0)+1;
   seen.set(key,version);
   let title=printable(entry.title+(version>1?' ('+version+')':''));
   if(regular.widthOfTextAtSize(title,11)>440){
    while(regular.widthOfTextAtSize(title+'…',11)>440)title=title.slice(0,-1);
    title+='…';
   }
   const number=String(entry.firstPage+indexPages);
   page.drawText(title,{x:52,y,size:11,font:regular,color:ink});
   page.drawText(number,{x:543-regular.widthOfTextAtSize(number,11),y,size:11,font:regular,color:muted});
   const link=book.context.obj({Type:'Annot',Subtype:'Link',Rect:[49,y-3,546,y+11],
    Border:[0,0,0],Dest:[entry.destination,PDFName.of('Fit')]});
   page.node.addAnnot(book.context.register(link));
   y-=15;
  }
 }
}

const dialog=document.createElement('dialog');
dialog.id='consortBassBook';
dialog.style.width='min(92vw, 460px)';
const heading=document.createElement('h2');
heading.textContent='Partituras de Guitarra Bajo';
dialog.setAttribute('aria-labelledby','consortBassBookTitle');
heading.id='consortBassBookTitle';
const progress=document.createElement('p');
progress.setAttribute('role','status');
const retry=createButton('Reintentar',prepareBook);
const download=document.createElement('a');
download.className='primary';
download.style.display='inline-block';
download.textContent='Descargar PDF';
download.download='Biblioteca-Consort-Partituras-Guitarra-Bajo.pdf';
const close=createButton('Cerrar',()=>dialog.close());
const actions=document.createElement('div');
actions.className='flex';
actions.append(download,retry,close);
dialog.append(heading,progress,actions);
document.body.append(dialog);
menuContent.append(createButton('PDF de Guitarra Bajo',()=>{
 menu.open=false;
 dialog.showModal();
 prepareBook();
}));
dialog.addEventListener('close',()=>{
 generation++;
 if(downloadUrl)URL.revokeObjectURL(downloadUrl);
 downloadUrl='';
});

async function prepareBook(){
 const ticket=++generation;
 download.hidden=true;
 download.style.display='none';
 retry.hidden=true;
 progress.textContent='Consultando el repertorio de Biblioteca Consort…';
 try{
  const sync=await window.consortePrepareCloudBackup?.();
  if(ticket!==generation)return;
  if(sync?.notSignedIn||consortAccessRole()==='guest')throw Error('Inicia sesión en Biblioteca Consort para preparar el PDF.');
  if(sync?.offline||sync?.pull?.error||sync?.pull?.failed||sync?.pull?.busy){
   throw Error('No se pudo consultar el repertorio completo. Comprueba tu conexión y reintenta.');
  }
  const scores=bassScores(state.records);
  if(!scores.length)throw Error('No hay partituras en PDF de Guitarra Bajo en esta biblioteca.');
  const PDFLib=await loadPdfLibrary();
  const book=await PDFLib.PDFDocument.create();
  book.setTitle('Partituras de Guitarra Bajo · Biblioteca Consort');
  const entries=[],hashes=new Set();
  for(const [index,score] of scores.entries()){
   if(ticket!==generation)return;
   progress.textContent='Preparando '+(index+1)+' de '+scores.length+' · '+score.title;
   try{
    const blob=await window.consorteReadFileForBackup(score.record);
    const data=await blob.arrayBuffer();
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',data));
    const hash=Array.from(digest,byte=>byte.toString(16).padStart(2,'0')).join('');
    if(hashes.has(hash))continue;
    const source=await PDFLib.PDFDocument.load(data);
    const pages=await book.copyPages(source,source.getPageIndices());
    if(!pages.length)throw Error('PDF vacío');
    entries.push({...score,firstPage:book.getPageCount()+1,destination:pages[0].ref});
    for(const page of pages)book.addPage(page);
    hashes.add(hash);
   }catch(error){
    throw Error('No se pudo abrir «'+fileName(score.record)+'». '+error.message);
   }
  }
  if(ticket!==generation)return;
  await addIndex(book,entries,PDFLib);
  const bytes=await book.save();
  if(ticket!==generation)return;
  downloadUrl=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
  download.href=downloadUrl;
  download.hidden=false;
  download.style.display='inline-block';
  progress.textContent='PDF listo · '+entries.length+' partituras y '+book.getPageCount()+' páginas con índice.';
 }catch(error){
  if(ticket!==generation)return;
  progress.textContent=error.message;
  retry.hidden=false;
 }
}
})();
