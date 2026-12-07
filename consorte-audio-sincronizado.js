/* Biblioteca Consort – Reproductor de Estudio 2026-11-15.
   Usa el reloj del archivo de audio; para un MP3 sin mapa de pulsos es necesario
   ajustar BPM y alinear el primer pulso. No modifica ni borra archivos guardados. */
(function () {
  'use strict';
  function init() {
    const audio=document.getElementById('player');
    const card=audio&&audio.closest('.stickyAudio');
    const meter=document.getElementById('metronome');
    const bpm=document.getElementById('bpm');
    const beats=document.getElementById('beats');
    const speed=document.getElementById('speed');
    const speedText=document.getElementById('speedText');
    const lamp=document.getElementById('meterLamp');
    if(!audio||!card||!meter||!bpm||!beats||!speed||!speedText||!lamp||
       document.getElementById('consorte-player-plus'))return;

    const mount=document.getElementById('consortCompactAudioMount');
    if(mount)mount.append(card);
    card.classList.add('cp-top-audio');

    const ui=document.createElement('section');
    ui.id='consorte-player-plus';
    ui.className='consorte-player-plus';
    ui.setAttribute('aria-label','Reproductor de audio');
    ui.innerHTML=`
      <div class="cp-hero">
        <span class="cp-disc" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
        <div class="cp-titles"><strong id="cp-song">Selecciona un audio</strong><span id="cp-status"></span></div>
      </div>
      <div class="cp-transport">
        <button type="button" class="cp-skip" id="cp-back" aria-label="Retroceder 10 segundos" title="Retroceder 10 segundos">−10 <small>s</small></button>
        <button type="button" id="cp-play" class="cp-play" aria-label="Seleccionar audio" title="Seleccionar audio"><span aria-hidden="true"></span></button>
        <button type="button" class="cp-skip" id="cp-forward" aria-label="Adelantar 10 segundos" title="Adelantar 10 segundos">+10 <small>s</small></button>
      </div>
      <div class="cp-timeline">
        <input id="cp-progress" type="range" min="0" max="1000" value="0" aria-label="Posición de reproducción">
        <div class="cp-times"><span id="cp-current">0:00</span><span id="cp-duration">0:00</span></div>
      </div>
      <button type="button" class="cp-more" id="consortAudioMore" aria-label="Ajustes de audio y metrónomo" title="Ajustes de audio y metrónomo" aria-controls="cp-settings" aria-expanded="false"><span aria-hidden="true"></span></button>
      <a id="cpFloat" class="consort-float-link" hidden>Ventana flotante</a>
      <a id="cpAutoFloat" class="consort-float-link" hidden>Ventana automática</a>
      <div class="cp-settings" id="cp-settings" hidden>
        <section class="cp-settings-audio" aria-label="Ajustes de reproducción">
          <h3>Reproducción</h3>
          <div class="cp-row"><label>Volumen <input id="cp-volume" type="range" min="0" max="100" value="100"></label><button id="cp-mute" type="button" aria-pressed="false">Silenciar</button></div>
          <div class="cp-row cp-speed-shortcuts" role="group" aria-label="Velocidades predefinidas">
            <button type="button" data-speed="0.75" aria-pressed="false">0,75×</button>
            <button type="button" data-speed="1" aria-pressed="true">1×</button>
            <button type="button" data-speed="1.25" aria-pressed="false">1,25×</button>
          </div>
        </section>
      </div>`;
    const sourceRow=audio.previousElementSibling;
    const speedRow=speed.parentElement;
    const settings=ui.querySelector('#cp-settings');
    const audioSettings=ui.querySelector('.cp-settings-audio');
    if(sourceRow?.classList.contains('flex')){
      sourceRow.classList.add('cp-source-row');
      audioSettings.append(sourceRow);
    }
    if(speedRow){
      speedRow.classList.add('cp-row','cp-speed');
      audioSettings.insertBefore(speedRow,audioSettings.querySelector('.cp-speed-shortcuts'));
    }
    const more=ui.querySelector('#consortAudioMore');
    more.onclick=()=>{
      settings.hidden=!settings.hidden;
      more.setAttribute('aria-expanded',String(!settings.hidden));
    };

    card.insertBefore(ui,audio);
    audio.classList.add('cp-native-audio');
    audio.controls=false;

    speed.min='50'; speed.max='175'; speed.step='5';
    const meterCard=meter.closest('.card');
    if(meterCard&&meterCard!==card){
      meterCard.classList.add('cp-meter-card');
      settings.append(meterCard);
    }
    const meterInfo=document.createElement('div');
    meterInfo.className='cp-meter-info';
    meterInfo.innerHTML='<span id="cp-beat-indicator" class="cp-beat-indicator" aria-hidden="true"></span>'+
      '<strong id="cp-meter-state">Metrónomo en silencio</strong>'+
      '<div class="cp-row"><button type="button" id="cp-align">Alinear primer pulso aquí</button><label>Volumen clic <input id="cp-click-volume" type="range" min="0" max="100" value="50"></label></div>';
    meterCard.append(meterInfo);

    const $=id=>document.getElementById(id);
    const playBtn=$('cp-play'),progress=$('cp-progress'),current=$('cp-current'),duration=$('cp-duration');
    const back=$('cp-back'),forward=$('cp-forward'),sourceName=$('audioName');
    const presets=ui.querySelectorAll('[data-speed]');
    const status=$('cp-status'),song=$('cp-song'),meterState=$('cp-meter-state');
    const volume=$('cp-volume'),mute=$('cp-mute'),clickVolume=$('cp-click-volume');
    const indicator=$('cp-beat-indicator'),align=$('cp-align');
    const sample=(Number(localStorage.getItem('consorte_bpm')||'100')||100);
    bpm.value=String(Math.max(30,Math.min(260,sample)));
    let ctx=null,mediaSource=null,low=null,high=null,masterGain=null,graphReady=false,eq='natural';
    let voiceGraph=null;
    let audible=false,offset=0,lastScheduled=-1,timer=null,raf=null,nodes=[];
    let previousTime=-1,lastBeat=-2;
    const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
    const fmt=t=>Number.isFinite(t)?Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0'):'0:00';
    const interval=()=>60/clamp(Number(bpm.value)||100,30,260);
    const count=()=>clamp(Number(beats.value)||4,2,6);
    const actualRate=()=>audio.playbackRate||1;
    const playing=()=>!audio.paused&&!audio.ended&&!!audio.currentSrc;
    const setText=(node,text)=>{if(node.textContent!==text)node.textContent=text};
    const setAttr=(node,name,value)=>{if(node.getAttribute(name)!==value)node.setAttribute(name,value)};
    function updateUI(){
      const name=sourceName?.textContent.trim();
      const active=playing();
      const canSeek=Number.isFinite(audio.duration)&&audio.duration>0;
      const title=name&&name!=='Sin seleccionar'?name:'Selecciona un audio';
      setText(song,title);
      setAttr(song,'title',title);
      setText(current,fmt(audio.currentTime));
      setText(duration,fmt(audio.duration));
      const position=canSeek?String(Math.round(clamp(audio.currentTime/audio.duration,0,1)*1000)):'0';
      if(progress.value!==position)progress.value=position;
      const filled=Number(position)/10+'%';
      if(progress.style.getPropertyValue('--cp-played')!==filled)progress.style.setProperty('--cp-played',filled);
      setAttr(progress,'aria-valuetext',fmt(audio.currentTime)+' de '+fmt(audio.duration));
      progress.disabled=back.disabled=forward.disabled=!canSeek;
      ui.classList.toggle('cp-playing',active);
      const action=active?'Pausar':audio.currentSrc?'Reproducir':'Seleccionar audio';
      setAttr(playBtn,'aria-label',action);
      setAttr(playBtn,'title',action);
      const rate=Math.round(actualRate()*100);
      setText(status,audio.ended?'Pista terminada':active?'Reproduciendo · '+rate+'%':audio.currentSrc?'En pausa · '+rate+'%':'');
      for(const preset of presets)setAttr(preset,'aria-pressed',String(Number(preset.dataset.speed)*100===rate));
      setText(meterState,audible?'Metrónomo audible':'Metrónomo en silencio');
      setText(meter,audible?'Silenciar clic':'Escuchar clic');
      setAttr(meter,'aria-pressed',String(audible));
      meter.classList.toggle('cp-click-on',audible);
      const n=count();
      if(indicator.childElementCount!==n){
        indicator.replaceChildren(...Array.from({length:n},()=>document.createElement('span')));
        lastBeat=-2;
      }
      const beat=audio.currentTime-offset;
      const phase=beat/interval();
      const beatNum=Math.round(phase);
      const light=active&&beat>=0&&Math.abs(phase-beatNum)<0.13?beatNum%n:-1;
      if(light!==lastBeat){
        indicator.children[lastBeat]?.classList.remove('cp-beat-lit');
        indicator.children[light]?.classList.add('cp-beat-lit');
        lamp.classList.toggle('on',light===0);
        lastBeat=light;
      }
    }
    function cancelScheduled(){
      lastScheduled=-1;
      if(ctx){const now=ctx.currentTime;for(const node of nodes){try{node.stop(now)}catch(e){}}}
      nodes=[];
    }
    async function unlock(){
      const AudioCtx=window.AudioContext||window.webkitAudioContext;
      if(!AudioCtx)return false;
      if(!ctx)ctx=new AudioCtx();
      if(!graphReady){
        try{
          mediaSource=ctx.createMediaElementSource(audio);
          low=ctx.createBiquadFilter();low.type='lowshelf';low.frequency.value=270;
          high=ctx.createBiquadFilter();high.type='highshelf';high.frequency.value=3000;
          masterGain=ctx.createGain();masterGain.gain.value=Number(volume.value)/100;
          mediaSource.connect(low).connect(high).connect(masterGain).connect(ctx.destination);
          audio.volume=1;
          graphReady=true;
          applyEQ();
        }catch(err){console.warn('Ecualizador no disponible:',err)}
      }
      try{if(ctx.state==='suspended')await ctx.resume()}catch(err){console.warn('Audio bloqueado:',err)}
      return ctx.state==='running';
    }
    function clearVoiceMix(){
      if(!voiceGraph)return;
      mediaSource.disconnect();
      voiceGraph.splitter.disconnect();
      voiceGraph.gains.forEach(node=>node.disconnect());
      voiceGraph.compressor.disconnect();
      mediaSource.connect(low);
      voiceGraph=null;
    }
    window.consorteStudyAudioMix={
      async prepare(){
        return await unlock()&&graphReady;
      },
      select(levels){
        const splitter=ctx.createChannelSplitter(levels.length);
        const compressor=ctx.createDynamicsCompressor();
        compressor.threshold.value=-4;
        compressor.ratio.value=8;
        const gains=levels.map(level=>{
          const gain=ctx.createGain();
          gain.gain.value=level/100;
          return gain;
        });
        clearVoiceMix();
        mediaSource.disconnect();
        mediaSource.connect(splitter);
        gains.forEach((gain,index)=>{
          splitter.connect(gain,index).connect(compressor);
        });
        compressor.connect(low);
        voiceGraph={splitter,compressor,gains};
      },
      volume(index,level){
        voiceGraph?.gains[index]?.gain.setTargetAtTime(level/100,ctx.currentTime,.012);
      },
      clear:clearVoiceMix
    };
    function applyEQ(){
      if(!low||!high)return;
      low.gain.value=eq==='warm'?3:eq==='bright'?-1:0;
      high.gain.value=eq==='bright'?4:eq==='warm'?-2:0;
      document.querySelectorAll('#consorte-player-plus [data-eq]').forEach(b=>b.classList.toggle('cp-selected',b.dataset.eq===eq));
    }
    function chirp(when,index){
      if(!ctx||ctx.state!=='running'||!audible)return;
      const o=ctx.createOscillator(),g=ctx.createGain();
      o.type='sine';o.frequency.value=index%count()===0?1100:800;
      const gain=0.0005+Math.pow(Number(clickVolume.value)/100,1.4)*0.20;
      g.gain.setValueAtTime(0.0001,when);
      g.gain.exponentialRampToValueAtTime(Math.max(.0002,gain),when+.004);
      g.gain.exponentialRampToValueAtTime(.0001,when+.065);
      o.connect(g).connect(ctx.destination);
      o.onended=()=>{o.disconnect();g.disconnect();nodes=nodes.filter(x=>x!==o)};
      o.start(when);o.stop(when+.07);nodes.push(o);
    }
    function schedule(){
      if(!playing()||!audible||!ctx||ctx.state!=='running')return;
      const now=audio.currentTime,step=interval(),rate=actualRate(),lead=.12;
      let first=Math.max(0,Math.ceil((now-offset-.006)/step));
      let end=now+lead*rate;
      for(let i=first;i<first+4;i++){
        const t=offset+i*step;
        if(t>end)break;
        if(t<now-.045||i<=lastScheduled)continue;
        const when=ctx.currentTime+Math.max(.003,(t-now)/rate);
        chirp(when,i);lastScheduled=i;
      }
      if(previousTime>=0&&(now+0.12<previousTime||now-previousTime>1.0))cancelScheduled();
      previousTime=now;
    }
    function startClock(){
      if(timer)clearInterval(timer);
      timer=setInterval(schedule,25);
      if(raf)cancelAnimationFrame(raf);
      function animate(){updateUI();if(playing())raf=requestAnimationFrame(animate);else raf=null}
      raf=requestAnimationFrame(animate);
    }
    function pauseClock(){
      if(timer)clearInterval(timer);timer=null;
      if(raf)cancelAnimationFrame(raf);raf=null;
      cancelScheduled();updateUI();
    }
    function resetTrack(){
      audible=false;offset=0;previousTime=-1;cancelScheduled();updateUI();
    }
    playBtn.addEventListener('click',async()=>{
      if(!audio.currentSrc){document.getElementById('chooseAudio')?.click();return}
      if(playing()){audio.pause();return}
      const audioReady=unlock();
      try{await audio.play();await audioReady}catch(err){status.textContent='No se pudo reproducir el audio';console.warn(err)}
    });
    back.onclick=()=>{audio.currentTime=Math.max(0,audio.currentTime-10)};
    forward.onclick=()=>{if(Number.isFinite(audio.duration))audio.currentTime=Math.min(audio.duration,audio.currentTime+10)};
    progress.addEventListener('input',()=>{if(Number.isFinite(audio.duration)&&audio.duration>0){audio.currentTime=audio.duration*Number(progress.value)/1000;cancelScheduled();updateUI();}});
    function updateMute(){
      setText(mute,audio.muted?'Activar sonido':'Silenciar');
      setAttr(mute,'aria-pressed',String(audio.muted));
    }
    volume.oninput=()=>{const v=Number(volume.value)/100;if(masterGain)masterGain.gain.value=v;else audio.volume=v;updateMute();};
    mute.onclick=()=>{audio.muted=!audio.muted;updateMute();};
    ui.querySelectorAll('[data-eq]').forEach(b=>b.onclick=async()=>{await unlock();eq=b.dataset.eq;applyEQ()});
    presets.forEach(b=>b.onclick=()=>{
      const p=Math.round(Number(b.dataset.speed)*100);
      speed.value=String(p);speed.dispatchEvent(new Event('input',{bubbles:true}));
      audio.playbackRate=p/100;cancelScheduled();updateUI();
    });
    speed.addEventListener('input',()=>{audio.playbackRate=Number(speed.value)/100;speedText.textContent=speed.value+'%';cancelScheduled();updateUI();});
    meter.onclick=async()=>{
      if(!audio.currentSrc){document.getElementById('chooseAudio')?.click();return}
      await unlock();
      audible=!audible;cancelScheduled();schedule();updateUI();
    };
    bpm.addEventListener('change',()=>{
      bpm.value=String(clamp(Number(bpm.value)||100,30,260));
      try{localStorage.setItem('consorte_bpm',bpm.value)}catch(e){}
      cancelScheduled();updateUI();
    });
    beats.addEventListener('change',()=>{cancelScheduled();updateUI()});
    align.onclick=()=>{
      if(!audio.currentSrc)return;
      offset=audio.currentTime;
      cancelScheduled();schedule();updateUI();
      align.textContent='Primer pulso alineado';
      setTimeout(()=>{align.textContent='Alinear primer pulso aquí'},1600);
    };
    audio.addEventListener('play',()=>{previousTime=-1;startClock();});
    audio.addEventListener('pause',pauseClock);
    audio.addEventListener('ended',pauseClock);
    audio.addEventListener('error',()=>{pauseClock();setText(status,'No se pudo cargar el audio')});
    audio.addEventListener('seeking',()=>{cancelScheduled();previousTime=-1});
    audio.addEventListener('seeked',()=>{cancelScheduled();schedule();updateUI()});
    audio.addEventListener('ratechange',()=>{cancelScheduled();updateUI()});
    audio.addEventListener('loadedmetadata',updateUI);
    audio.addEventListener('loadstart',resetTrack);
    audio.addEventListener('emptied',resetTrack);
    audio.addEventListener('volumechange',updateMute);
    audio.addEventListener('timeupdate',updateUI);
    if(sourceName)new MutationObserver(updateUI).observe(sourceName,{childList:true,characterData:true,subtree:true});
    document.addEventListener('visibilitychange',()=>{if(document.hidden){if(raf)cancelAnimationFrame(raf);raf=null;}else if(playing())startClock()});
    updateUI();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
  else init();
})();
