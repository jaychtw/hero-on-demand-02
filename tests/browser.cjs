// Node 22+. CHROME_PATH overrides the browser. CAPTURE_DIR enables JPEGs.
const fs = require('node:fs');
const {join} = require('node:path');
const {tmpdir} = require('node:os');
const {pathToFileURL} = require('node:url');
const {spawn} = require('node:child_process');
const {setTimeout: wait} = require('node:timers/promises');
const assert = require('node:assert/strict');

async function main() {
  const chrome = process.env.CHROME_PATH || [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'
  ].find(p => fs.existsSync(p)) || 'google-chrome';
  const dir = process.env.CAPTURE_DIR;
  if (dir) fs.mkdirSync(dir, {recursive:true});
  const profile = fs.mkdtempSync(join(tmpdir(), 'flight-test-'));
  const child = spawn(chrome, ['--headless=new', '--no-first-run', '--disable-sync',
    '--disable-background-networking', '--enable-unsafe-swiftshader', '--remote-debugging-port=0',
    '--user-data-dir=' + profile, 'about:blank'], {stdio:['ignore','ignore','pipe']});
  let log = '', ws, seq = 0, audio = false;
  const errors = [], calls = new Map();
  child.stderr.on('data', s => { log = (log + s).slice(-2000); });
  child.on('error', e => errors.push(e.message));
  const stopped = new Promise(resolve => child.once('close', resolve));
  async function until(label, check) {
    const limit = Date.now()+60000;
    while (Date.now() < limit) {
      if (errors.length) throw Error(errors.join('\n'));
      if (child.exitCode !== null || child.signalCode) throw Error('Chrome exited: '+log);
      const value = await check();
      if (value) return value;
      await wait(60);
    }
    throw Error('Timed out waiting for '+label);
  }
  try {
    const portFile = join(profile, 'DevToolsActivePort');
    const port = await until('Chrome', () => fs.existsSync(portFile) &&
      Number(fs.readFileSync(portFile, 'utf8').split('\n')[0]));
    const page = await until('new tab', async () => {
      const tabs = await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
      return tabs.find(t => t.type==='page');
    });
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve,reject) => {ws.onopen=resolve; ws.onerror=reject;});
    ws.onmessage = event => {
      const {id,result,error,method,params:p} = JSON.parse(event.data);
      if (id) { calls.get(id)?.(error,result); calls.delete(id); return; }
      if (method==='Runtime.exceptionThrown') errors.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text);
      if (method==='Runtime.consoleAPICalled' && p.type==='error') errors.push(p.args.map(a=>a.value||a.description).join(' '));
      if (method==='Network.loadingFailed' && !p.canceled) errors.push(p.type+' '+p.errorText);
      if (method?.startsWith('WebAudio.context') && p.context?.contextState==='running') audio=true;
    };
    const send = (method,params={}) => new Promise((resolve,reject) => {
      const id = ++seq;
      const alarm = setTimeout(()=>reject(Error('CDP timeout: '+method)),60000);
      calls.set(id,(error,result)=>{clearTimeout(alarm);error?reject(Error(error.message)):resolve(result);});
      ws.send(JSON.stringify({id,method,params}));
    });
    async function read(expression) {
      const r = await send('Runtime.evaluate',{expression,returnByValue:true});
      if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    }
    const button = name => until(name+' button',()=>read(`(() => {
      const b=document.querySelector('button[data-action="${name}"]');
      const r=b?.getBoundingClientRect();
      if (b && !b.disabled && r.width && r.height && getComputedStyle(b).visibility==='visible')
        return {x:r.x+r.width/2, y:r.y+r.height/2};
    })()`));
    const key = (code,key,windowsVirtualKeyCode,down=true) =>
      send('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',code,key,windowsVirtualKeyCode});
    async function press(code,number){
      await key(code,code,number);
      await key(code,code,number,false);
    }
    const label = name => read(`document.querySelector('[data-action="${name}"]')?.getAttribute('aria-label')`);
    async function checkSound(){
      assert.equal(await label('sound'),'Sound off');
      await tapButton('sound');
      assert.equal(await label('sound'),'Sound on');
      await tapButton('sound');
      assert.equal(await label('sound'),'Sound off');
    }
    async function capture(name) {
      if(!dir)return;
      const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:87});
      fs.writeFileSync(join(dir,name+'.jpg'),Buffer.from(data,'base64'));
    }
    for (const domain of ['Page','Runtime','Network','WebAudio']) await send(domain+'.enable');
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
    let target=join(__dirname,'..','index.html');
    if(process.env.PORTABLE){
      target=join(profile,'Hero on Demand (2).html');
      fs.copyFileSync(join(__dirname,'../dist/Hero-on-Demand-02.html'),target);
      await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    }
    const tapButton=async(name)=>{
      const pos=await button(name);
      for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,...pos,button:'left',clickCount:1});
    };
    await send('Page.navigate',{url:pathToFileURL(target).href});

    await button('start');
    await read('window.requestAnimationFrame=()=>0;cabinet.act("start");cabinet.act("skip");true');
    await wait(350);
      // Place a known tracer across K in projection but several metres behind
      // his back. It must change pixels beside him, never pixels on his coat.
      const depth=await read(`(()=>{
        const c=cabinet,w=c.world,g=c.game=new Flight();
        c.fx=new Effects();g.enemies=[];w.resize(1280);
        const reflect=w.reflecting;w.reflecting=false;c.draw();
        const v=w.hero.root.getObjectByName('Torso').localToWorld(new THREE.Vector3(0,.32,0));
        const aim=w.project(v.x,v.y,-v.z),eye=w.cam.position,depth=6;
        const k=(eye.z+depth)/(eye.z-v.z);v.sub(eye).multiplyScalar(k).add(eye);
        const gl=w.gl.getContext();
        const sample=(offset)=>{
          const x=Math.round(aim.x)+offset,y=Math.round(aim.y);
          const color=new Uint8Array(4);
          gl.readPixels(x,719-y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,color);
          return [...color,...c.c.getImageData(x,y,1,1).data];
        };
        const before=[sample(0),sample(-96)];
        g.bolts=[{x:v.x+3,y:v.y,d:depth,tail:{x:v.x-3,y:v.y,d:depth},arc:false}];
        c.draw();
        const after=[sample(0),sample(-96)];
        w.reflecting=reflect;
        return {before,after};
      })()`);
      assert.deepEqual(depth.before[0],depth.after[0],'Tracer drew on K');
      assert.notDeepEqual(depth.before[1],depth.after[1],'Tracer missing beside K');
      console.log('OK: the coat occludes the center of a visible tracer');
      
    for(const [name,x,vx,vy,zone] of [
      ['midright',3.9,0,0,1],['left',-2,-8.25,0,1],['right',2,8.25,0,1],
      ['rightedge',5.25,8.25,0,1],['return',4.95,-8.25,0,1],
      ['aimRight',5.25,0,0,3],['chain',1.5,6,0,3],['extreme',-4.95,8.25,0,1],['wait',3,0,0,1],
      ['portrait',-1.45,0,0,1]
    ]){
      let q=await read(`(()=>{
        const c=cabinet,g=c.game=new Flight(),w=c.world;
        c.fx=new Effects();g.enter(${zone});g.launch=w.launch;g.p.x=${x};c.events();w.resize(${name==='portrait'?1920:1280});
        g.enemies=${['portrait','cross'].includes(name)}?[]:g.enemies;
        for(let i=0;i<67;i++){
          g.p.vx=${vx};g.p.vy=${vy};g.p.x=${x};g.step(1/60,{x:${vx}/8.25,y:${vy}/6.42,fire:${name==='chain'?'i===60':name==='portrait'||name==='cross'?'false':'i>47'}});c.fx.step(1/60);c.events();
        }
        g.p.x=${x};g.p.vx=${vx};g.p.vy=${vy};
        if(${name==='climb'})g.p.y=4.4;
        if(${name==='cross'}){
          g.bolts=[{x:3.5,y:2.49,d:5.25,tail:{x:-2.5,y:2.49,d:5.25},arc:false}];
        }
        c.draw();
        return [w.gl.info.render.triangles,w.muzzle.toArray().map(s=>s.toFixed(2))];
      })()`);
      console.log('Triangles',name,q);await wait(135);
      let clip={x:0,y:0,width:1280,height:720,scale:.77};
      if (name==='portrait')clip={x:220,y:252,width:490,height:425,scale:1.5};
      const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:93,clip});
      for(const line of data.match(/.{1,3800}/g))console.log('IMG_'+name+' '+line);
    }
    assert.deepEqual(errors,[]);
  } finally {
    ws?.close();
    child.kill();
    await stopped;
    fs.rmSync(profile,{recursive:true,force:true,maxRetries:3});
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
