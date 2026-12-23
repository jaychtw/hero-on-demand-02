/* Lost and Found — original score and patch bank. All audio is synthesized
   locally. AudioContext time is the transport; animation frames only refill
   a small look-ahead queue. No timers survive a paused game. */
(function(root){
  'use strict';
  const TAU=Math.PI*2, rate=24000, {sin,exp,min,max,abs,tanh}=Math;
  const hz=n=>440*2**((n-69)/12);
  const ramp=(t,a)=>min(1,t/a);
  const sweep=(t,lo,hi,k)=>TAU*(lo*t+(hi-lo)*(1-exp(-k*t))/k);
  const mix=(t,p)=>sin(p)+.36*sin(p*2)+.22*sin(p*3)+.11*sin(p*4);
  // Diatonic degrees relative to each cue's tonic. Negative degrees allow
  // bass inversions while the lead uses its own independent eight-bar phrase.
  const minor=[0,2,3,5,7,8,10], major=[0,2,4,5,7,9,11];
  const cues={
    1:[134,40,minor,[0,-2,2,-1,0,-2,3,-1]],
    2:[141,38,minor,[0,0,-1,-2,3,2,-2,-1]],
    3:[148,43,major,[0,4,5,3,0,4,1,3]],
    4:[151,37,[0,1,3,5,7,8,10],[0,1,0,-1,0,-2,1,-1]],
    boss:[159,38,[0,1,3,5,7,8,10],[0,0,1,0,3,-2,1,1]],
    home:[137,43,major,[0,2,3,4,5,4,3,4]]
  };
  const lines=[
    [[0,4],[3,6],[6,7],[10,9],[14,7]],
    [[0,6],[4,4],[7,2],[11,4]],
    [[2,4],[4,6],[6,7],[8,11],[12,9]],
    [[0,8],[7,6],[10,4]],
    [[0,7],[3,9],[6,11],[10,9],[12,7],[14,6]],
    [[0,4],[5,2],[9,4],[12,7]],
    [[2,5],[4,7],[6,9],[8,5],[14,4]],
    [[0,6],[4,4],[8,2],[12,3],[14,4]]
  ];
  const octaves=[0,4,7,9,4,7,11,9], accents=[1,.52,.84,.42,.78,.48,.92,.58];

  class Synth{
    constructor(){
      this.enabled=true;
      this.buffers=new Map();
      this.playing=new Set();
      this.last=Object.create(null);
      this.tick=0;
    }
    unlock(){
      if(!this.enabled)return;
      try{
        const AC=root.AudioContext||root.webkitAudioContext;
        if(!AC)return;
        if(!this.ctx){
          const c=this.ctx=new AC();
          this.out=c.createGain();
          const comp=c.createDynamicsCompressor();
          comp.threshold.value=-10;comp.ratio.value=5;comp.knee.value=9;
          comp.attack.value=.003;comp.release.value=.18;
          this.out.gain.value=.85;
          this.out.connect(comp);comp.connect(c.destination);
          this.music=c.createGain();this.music.gain.value=0;this.music.connect(this.out);
          // Short filtered slap on melodic voices. Keep the kick and radio dry.
          this.echo=c.createDelay(.5);this.echo.delayTime.value=.198;
          const filter=c.createBiquadFilter(),wet=c.createGain();
          filter.frequency.value=2900;wet.gain.value=.186;
          this.echo.connect(filter);filter.connect(wet);wet.connect(this.music);
          wet.connect(this.echo);
        }
        const c=this.ctx;
        if(c.state==='suspended'||c.state==='interrupted'){
          const resumed=c.resume();
          if(resumed)resumed.catch(()=>{});
        }
      }catch(e){this.enabled=false;}
    }
    set(value){
      this.enabled=!!value;
      if(this.enabled)this.unlock();
      if(!this.ctx||!this.out)return;
      const now=this.ctx.currentTime;
      this.fade(this.out,this.enabled?.85:0,now);
      if(!this.enabled){
        this.stopSong(now);
        for(const s of this.playing)s.stop(now+.025);
        this.last=Object.create(null);
      }
    }
    fade(bus,value,t){
      const g=bus.gain,v=g.value;
      g.cancelScheduledValues(t);g.setValueAtTime(v,t);g.linearRampToValueAtTime(value,t+.021);
    }
    sample(key,length,wave,loop=false){
      if(this.buffers.has(key))return this.buffers.get(key);
      const buf=this.ctx.createBuffer(1,Math.ceil(length*rate),rate),arr=buf.getChannelData(0);
      let seed=3397,prev=0,pink=0;
      for(let i=0;i<arr.length;i++){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        const t=i/rate,r=seed/2147483648-1;
        pink+=.086*(r-pink);
        const out=wave(t,r,r-prev,pink);
        const gate=loop?min(1,t*14,(length-t)*14):min(1,t*1400,(length-t)*86);
        arr[i]=out*gate;prev=r;
      }
      this.buffers.set(key,buf);
      return buf;
    }
    play(buf,t,v,music=false,pan=0,echo=false,pitch=1,loop=false){
      const c=this.ctx,s=c.createBufferSource(),amp=c.createGain();
      s.buffer=buf;s.playbackRate.value=pitch;s.loop=loop;s.music=music;
      amp.gain.value=v;s.connect(amp);
      const bus=music?this.music:this.out;
      if(pan&&c.createStereoPanner){
        const p=c.createStereoPanner();p.pan.value=pan;amp.connect(p);p.connect(bus);
      }else amp.connect(bus);
      if(echo)amp.connect(this.echo);
      this.playing.add(s);
      s.onended=()=>{this.playing.delete(s);s.disconnect();amp.disconnect()};
      s.start(t);
    }
    patch(name){
      switch(name){
        case 'kick': return this.sample(name,.31,(t,r)=>sin(sweep(t,50,187,47))*exp(-14*t)+r*.31*exp(-260*t));
        case 'snare':return this.sample(name,.25,(t,r,h,p)=>(
          (.62*r-.65*p)*exp(-9*t)+.42*sin(sweep(t,170,287,47))*exp(-21*t)) * min(1,(.25-t)*21));
        case 'hat':return this.sample(name,.087,(t,r,h)=>h*.5*exp(-49*t));
        case 'crash':return this.sample(name,.83,(t,r,h)=>h*.46*exp(-4.4*t));
        case 'air':return this.sample(name,3,(t,r,h,p)=>p*(.77+.16*sin(t*TAU))+.058*sin(t*TAU*88),true);
        case 'shot':return this.sample(name,.122,(t,r,h,p)=>(
          .55*sin(sweep(t,158,905,42))+.46*sin(sweep(t,87,360,27))+.48*(r-p)*exp(-54*t))*exp(-23*t));
        case 'arc':return this.sample(name,.54,(t,r,h,p)=>{
          const crack=abs(sin(t*116+1.87*sin(t*82)))**9;
          return exp(-6*t)*(.76*r*(.22+crack)+.4*sin(sweep(t,84,434,35)+.46*r)+
            .29*sin(sweep(t,201,1355,10))*sin(t*61));
        });
        case 'burst':return this.sample(name,.51,(t,r,h,p)=>(
          1.57*p+.24*r*exp(-12*t)+.71*sin(sweep(t,42,153,31)))*exp(-8.4*t));
        case 'hurt':return this.sample(name,.38,(t,r,h,p)=>(
          tanh(2.2*sin(sweep(t,70,367,14))+.8*sin(sweep(t,68,310,6)))*.7+.72*p)*exp(-6*t));
        case 'incoming':return this.sample(name,.27,t=>sin(sweep(t,485,138,12))*sin(Math.PI*t/.27));
        case 'signal':return this.sample(name,1.18,(t,r,h,p)=>
          (.13*r+.6*p+.27*sin(sweep(t,740,65,1.11)))*sin(Math.PI*t/1.18));
        case 'boss':return this.sample(name,1.3,(t,r,h,p)=>
          tanh(.8*sin(sweep(t,40,138,2))+.75*sin(sweep(t,61,200,2))+p)*ramp(t,.1)*exp(-1.7*t));
      }
    }
    instrument(name,note){
      const key=name+note;
      if(this.buffers.has(key))return this.buffers.get(key);
      const f=hz(note)*TAU;
      if(name==='bass')return this.sample(key,.179,t=>{
        const p=t*f;
        return (sin(p)*.72+tanh(mix(t,p*2)*1.52)*.36)*exp(-5.7*t);
      });
      if(name==='power')return this.sample(key,.64,t=>{
        const p=t*f;
        return ramp(t,.014)*tanh(.84*mix(t,p)+.63*mix(t,p*1.498)+.34*mix(t,p*2.006))*exp(-3.51*t);
      });
      if(name==='keys')return this.sample(key,.266,t=>
        (.72*sin(f*t+1.24*exp(-14*t)*sin(f*t*2))+.23*sin(f*t*2.006))*exp(-11*t));
      if(name==='lead')return this.sample(key,.37,t=>{
        const p=t*f+.11*sin(t*34)*ramp(t,.14);
        return ramp(t,.016)*(.61*mix(t,p)+.29*mix(t,p*1.006))*exp(-4.9*t);
      });
      return this.sample(key,.32,t=>ramp(t,.004)*(.81*sin(t*f)+.18*sin(t*f*2.006))*exp(-11*t));
    }
    step(ix,t){
      const id=this.cue,[,base,scale,roots]=cues[id],j=ix%16,bar=Math.floor(ix/16)%8;
      const root=roots[bar], note=d=>base+scale[(d%7+7)%7]+12*Math.floor(d/7);
      const boss=id==='boss',bright=id==='home'||id===3,heavy=boss||id===4;
      const drum=(k,v,pan)=>this.play(this.patch(k),t,v,true,pan);
      const play=(k,d,v,pan)=>this.play(this.instrument(k,note(d)),t,v,true,pan,k==='lead'||k==='keys');
      const first=ix===0,phrase=(ix>>7)%2;
      if(j===0||j===8||j===(bar%2?14:6)||(heavy&&j===10)||(boss&&j===2))drum('kick',.282);
      if(j===4||j===12||(bar===7&&(j===14||j===15)))drum('snare',.189,.07);
      if(!(j%2)||heavy&&j%4===3)drum('hat',j%4===2?.097:.061,-.34);
      if(!j&&(bar===0||bar===4))drum('crash',.097,.39);
      if(!(j%2)){
        const u=j/2;
        let d=(u===7&&bar%2===1)?4:(u===3||u===6)?7:0;
        if(boss&&u===3)d=1;
        play('bass',root+d,.151*accents[u]+.035,0);
        if(bright||phrase||bar>=2)play('keys',root+7+octaves[(u+(phrase?4:0))%8],
          bright?.056:.039,u%2?.41:-.38);
      }
      if(j===0||j===6||j===10||(heavy&&j===14)){
        play('power',root+7,heavy?.085:.061,-.28);
        if(bright||j===0)play('power',root+14,.032,.29);
      }
      if(!heavy||bar>1||phrase)for(const [offset,degree] of lines[(bar+(phrase?4:0))%8]){
        if(offset===j){
          play('lead',degree+14,bright?.109:.09,.08);
          if(bright&&offset===0)play('lead',degree+12,.039,-.26);
        }
      }
      if(first)this.play(this.patch('air'),t,.098,true,0,false,1,true);
    }
    stopSong(now){
      if(!this.running)return;
      this.fade(this.music,0,now);
      for(const s of this.playing)if(s.music)s.stop(now+.024);
      this.running=false;
    }
    update(zone,playing,arc,phase){
      if(!this.ctx||!this.enabled)return;
      const now=this.ctx.currentTime;
      if(!playing){this.stopSong(now);return}
      if(this.ctx.state!=='running')return;
      const cue=phase==='boss'?'boss':phase==='return'?'home':cues[zone]?zone:arc?3:1;
      if(this.cue!==cue){
        this.stopSong(now);this.cue=cue;this.tick=0;
      }
      if(!this.running){
        this.running=true;this.fade(this.music,.82,now);
        this.next=now+.028;
        if(this.tick)this.play(this.patch('air'),this.next,.098,true,0,false,1,true);
      }
      if(this.next<now-.04)this.next=now+.004;
      while(this.next<now+.135){
        this.step(this.tick++,this.next);
        this.next+=15/cues[cue][0];
      }
    }
    fx(type){
      if(!this.ctx||!this.enabled)return;
      const now=this.ctx.currentTime;
      const limits={burst:.074,arc:.17,shot:.067,incoming:.26,shield:.21,voice:.13,zone:.24};
      if(now-this.last[type]<(limits[type]||.055))return;
      this.last[type]=now;
      const sound=(k,v,pan=0,pitch=1)=>this.play(this.patch(k),now,v,false,pan,false,pitch);
      const bell=(notes,dt,v,patch='bell')=>notes.forEach((n,j)=>
        this.play(this.instrument(patch,n),now+j*dt,v,false,0));
      switch(type){
        case 'tap':bell([79],0,.079,'keys');break;
        case 'voice':bell([83,90],.075,.089);break;
        case 'shot':sound('shot',.126,.13,.93+Math.random()*.13);break;
        case 'arc':sound('arc',.246,-.05);break;
        case 'burst':sound('burst',.219,Math.random()*.52-.26,.79+Math.random()*.39);break;
        case 'incoming':sound('incoming',.044,-.11);break;
        case 'shield':bell([76,70],.055,.095,'keys');break;
        case 'hurt':sound('hurt',.279);break;
        case 'life':bell([64,59,52],.11,.147,'lead');break;
        case 'dead':bell([62,57,53,50,38],.17,.17,'power');break;
        case 'boss':sound('boss',.247);break;
        case 'signal':sound('signal',.229);bell([76,83,88],.17,.109);break;
        case 'weapon':bell([67,71,74,79,86],.072,.142,'keys');break;
        case 'drive':bell([74,79,83,86],.13,.146);break;
        case 'zone':bell([64,71,76],.084,.099,'keys');break;
        case 'finish':case 'victory':
          if(now-(this.winTime??-10)<1.2)return;
          this.winTime=now;
          bell([55,62,67,71,74,79],.105,.147,'lead');
          bell([43,50,55],.21,.09,'power');break;
      }
    }
  }
  root.Synth=Synth;
})(window);
