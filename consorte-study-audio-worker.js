/* Synthesis runs off the UI thread. Keep only a block of float samples in memory. */
'use strict';

function waveHeader(count, total, rate) {
 const block=count*2;
 const multi=count>1;
 const length=multi?68:44;
 const header=new DataView(new ArrayBuffer(length));
 for(const [offset,word] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[length-8,'data']]){
  for(let i=0;i<word.length;i++)header.setUint8(offset+i,word.charCodeAt(i));
 }
 for(const [offset,value] of [[4,length-8+total*block],[16,multi?40:16],[24,rate],[28,rate*block],[length-4,total*block]]){
  header.setUint32(offset,value,true);
 }
 for(const [offset,value] of [[20,multi?65534:1],[22,count],[32,block],[34,16]]){
  header.setUint16(offset,value,true);
 }
 if(multi){
  // Extensible PCM, without speaker positions: each channel is a score part.
  header.setUint16(36,22,true);
  header.setUint16(38,16,true);
  new Uint8Array(header.buffer,44,16).set([1,0,0,0,0,0,16,0,128,0,0,170,0,56,155,113]);
 }
 return header;
}

function writeBlock(buffers, frames, gain) {
 const count=buffers.length;
 const pcm=new DataView(new ArrayBuffer(frames*count*2));
 for(let frame=0;frame<frames;frame++){
  for(let channel=0;channel<count;channel++){
   pcm.setInt16((frame*count+channel)*2,Math.round(buffers[channel][frame]*gain),true);
  }
 }
 return new Blob([pcm]);
}

function render({notes, rate, total, channels}) {
 const blockSize=16384;
 const tail=.06;
 const decayStep=Math.exp(-0.95/rate);
 const brightStep=Math.exp(-5/rate);
 const score=notes.map(({start,stop,frequency,channel})=>{
  const first=Math.round(start*rate);
  const duration=stop-start+tail;
  const increment=2*Math.PI*frequency/rate;
  return {
   first, last:Math.min(total,first+Math.ceil(duration*rate)), duration, channel, increment,
   sinStep:Math.sin(increment), cosStep:Math.cos(increment),
   h2:frequency*2<rate*.46?1:0,h3:frequency*3<rate*.46?1:0,h4:frequency*4<rate*.46?1:0,h5:frequency*5<rate*.46?1:0
  };
 });
 const mix=new Float32Array(blockSize);
 const mono=[mix];
 const stems=Array.from({length:channels},()=>new Float32Array(blockSize));
 function forEachBlock(run) {
  let index=0, active=[];
  for(let first=0;first<total;first+=blockSize){
   const last=Math.min(total,first+blockSize);
   mix.fill(0);
   for(const stem of stems)stem.fill(0);
   active=active.filter(note=>note.last>first);
   while(index<score.length&&score[index].first<last)active.push(score[index++]);
   for(const note of active){
    const start=Math.max(first,note.first);
    const stop=Math.min(last,note.last);
    const stem=stems[note.channel];
    const phase=(start-note.first)*note.increment;
    let sin=Math.sin(phase), cos=Math.cos(phase);
    let decay=Math.exp(-0.95*(start-note.first)/rate);
    let bright=Math.exp(-5*(start-note.first)/rate);
    for(let sample=start;sample<stop;sample++){
     const time=(sample-note.first)/rate;
     const envelope=Math.min(1,time/.003)*decay*Math.min(1,(note.duration-time)/tail);
     // Nylon-string pluck: upper partials decay faster than the fundamental.
     const h2=2*sin*cos, h3=sin*(3-4*sin*sin);
     const h4=2*h2*(1-2*sin*sin), h5=sin*(5-20*sin*sin+16*sin**4);
     const value=(sin+note.h2*(.32+.38*bright)*h2+note.h3*(.15+.25*bright)*h3+note.h4*(.06+.14*bright)*h4+note.h5*(.03+.09*bright)*h5)*envelope;
     mix[sample-first]+=value;
     if(stem)stem[sample-first]+=value;
     const nextSin=sin*note.cosStep+cos*note.sinStep;
     cos=cos*note.cosStep-sin*note.sinStep;
     sin=nextSin;
     decay*=decayStep;
     bright*=brightStep;
    }
   }
   run(last-first);
  }
 }

 let peak=1, stemPeak=1;
 forEachBlock(frames=>{
  for(let frame=0;frame<frames;frame++)peak=Math.max(peak,Math.abs(mix[frame]));
  for(const stem of stems)for(let frame=0;frame<frames;frame++){
   stemPeak=Math.max(stemPeak,Math.abs(stem[frame]));
  }
 });
 const type='audio/wav';
 const monoBlocks=[waveHeader(1,total,rate)];
 const stemBlocks=channels?[waveHeader(channels,total,rate)]:null;
 const gain=30000/peak;
 const stemGain=30000/Math.max(peak,stemPeak);
 forEachBlock(frames=>{
  monoBlocks.push(writeBlock(mono,frames,gain));
  if(stemBlocks)stemBlocks.push(writeBlock(stems,frames,stemGain));
 });
 return {blob:new Blob(monoBlocks,{type}),tracks:stemBlocks?new Blob(stemBlocks,{type}):null};
}

self.onmessage=({data})=>{
 try{self.postMessage(render(data))}
 catch(error){self.postMessage({error:error.message||'Error al generar el audio'})}
};
