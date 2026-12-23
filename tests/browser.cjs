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
    await button('start');await wait(450);await capture('title');
    if(process.env.PORTABLE)assert.equal(0,await read('performance.getEntriesByType("resource").filter(e=>/^(file|https?):/.test(e.name)).length'));
    await tapButton('sound');await checkSound();await tapButton('sound');
    await tapButton('mode');assert.equal(await label('mode'),'ARCADE MODE');await tapButton('mode');
    await tapButton('lang');await wait(120);await capture('chinese');await tapButton('lang');
    await tapButton('help');await capture('how');await tapButton('back');
    await tapButton('start');await button('skip');await wait(180);await capture('opening');
    await tapButton('lang');await wait(180);await capture('briefTC');
    assert.equal(await read('document.documentElement.lang'),'zh-Hant');
    assert.ok(await read('document.querySelector(".dialogue p").textContent.includes("次元跳躍引擎")'));
    assert.ok(await read('document.fonts.check("20px FlightTC","繁中")'));
    await tapButton('lang');
    await press('Enter',13);assert.equal(await read('cabinet.line'),1);
    await tapButton('skip');await button('pause');
    await until('audio',()=>read('cabinet.audio.ctx?.state==="running"'));
    await key('ArrowRight','ArrowRight',39);await key('Space',' ',32);
    await until('movement and plasma',()=>read('cabinet.game.p.x>-.5 && cabinet.game.shots>=2'));
    await key('ArrowRight','ArrowRight',39,false);await capture('act1');await key('Space',' ',32,false);
    await press('Escape',27);await button('resume');await capture('pause');
    const a=await read('cabinet.game.t');await wait(220);assert.equal(a,await read('cabinet.game.t'));
    await tapButton('settings');await tapButton('calm');await tapButton('calm');await tapButton('back');
    await tapButton('resume');await until('resume',()=>read('cabinet.game.t>'+a));
    console.log('OK: boot, audio, menus, story, keyboard, flight, fire and pause');
    if(!process.env.PORTABLE){
      // Freeze only the frame scheduler, then render deterministic cuts from gameplay.
      await read('window.requestAnimationFrame=()=>0; true');await wait(500);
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
          return [...color];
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
      await capture('depth');
      for(const z of [1,2,3,4]){
        console.log('Triangles',await read(`(()=>{
           const app=cabinet,g=app.game=new Flight();app.fx=new Effects();g.launch=app.world.launch;
           g.enter(${z});if(g.zone===4)g.guardian();app.events();
           for(let i=0;i<(${z}===4?174:${z}===2?530:60);i++){g.step(1/60,{fire:${z}===3?i===55:${z}===1&&i>48});app.fx.step(1/60);app.events()}
           app.draw();return app.world.gl.info.render.triangles;
        })()`));
        await wait(350);await capture('zone'+z);
      }
      await read('(()=>{const c=cabinet,g=c.game=new Flight();g.enter(2);g.retrieve("weapon");c.fx=new Effects();c.events();for(let i=0;i<178;i++)g.step(1/60);c.draw();return true})()');
      await wait(250);await capture('weapon');
      const finishPickup = async name => {
        await read('(()=>{const c=cabinet;for(let i=0;i<35;i++)c.game.step(1/60);c.events();c.tick(5000);return true})()');
        assert.equal(await read('cabinet.story'),name);
        await tapButton('skip');
      };
      await finishPickup('weapon');
      assert.equal(await read('cabinet.game.arc'),true);
      await read('(()=>{const c=cabinet,g=c.game;g.enter(4);g.retrieve("drive");c.events();for(let i=0;i<178;i++)g.step(1/60);c.draw();return true})()');
      await wait(250);await capture('drive');
      await finishPickup('drive');
      await tapButton('auto');await button('takeover');await tapButton('takeover');
      assert.equal(await read('cabinet.game.manual'),true);
      await read('(()=>{const c=cabinet,g=c.game;for(let i=0;i<220;i++)g.step(1/60,{x:-.3,y:.2});c.events();c.draw();return true})()');
      assert.equal(await read('cabinet.game.enemies.length'),0);
      await wait(250);await capture('extraction');
      await read('(()=>{const c=cabinet,g=c.game;for(let i=0;i<930;i++)g.step(1/60);c.events();c.tick(6000);return true})()');
      await tapButton('skip');await button('again');
      assert.equal(await read('cabinet.state'),'win');
      console.log('OK: palette changes, weapon, lightning, guardian and manual takeover');
    }
    await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
    await send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:true});
    await send('Page.reload');
    await until('new title',()=>read('window.cabinet?.state==="title"'));
    await tapButton('start');await tapButton('skip');await button('pause');
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x:140,y:260},{id:2,x:720,y:310}]});
    await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:1,x:195,y:215},{id:2,x:720,y:310}]});
    await until('multi-touch',()=>read('cabinet.game.p.x>-.5&&cabinet.game.p.y>2.7&&cabinet.game.shots>0'));
    const knobY=()=>read(`(()=>{
      const center=el=>{const r=el.getBoundingClientRect();return r.top+r.height/2};
      const stick=document.getElementById('stick');
      return center(stick.firstElementChild)-center(stick);
    })()`);
    assert.ok(await knobY() < -1,'Standard pitch should show the upward drag');
    await capture('phone');
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    console.log('OK: phone thumbstick plus held fire');
    await tapButton('pause');await tapButton('settings');await tapButton('inverted');
    await tapButton('back');await tapButton('resume');
    assert.equal(await read('cabinet.inverted'),true);
    const drag=(type,y)=>send('Input.dispatchTouchEvent',{type,touchPoints:[{id:1,x:140,y}]});
    await drag('touchStart',260);
    await drag('touchMove',215);
    await until('inverted descent',()=>read('cabinet.game.p.vy < -1'));
    assert.ok(await knobY() < -1,'Dragging up should move the knob up during descent');
    await drag('touchMove',305);
    await until('inverted climb',()=>read('cabinet.game.p.vy > 1'));
    assert.ok(await knobY() > 1,'Dragging down should move the knob down during ascent');
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await until('stick centered',async()=>Math.abs(await knobY())<1);
    console.log('OK: inverted pitch reverses flight while the knob tracks the finger');
    assert.deepEqual(errors,[]);
  } finally {
    ws?.close();
    child.kill();
    await stopped;
    fs.rmSync(profile,{recursive:true,force:true,maxRetries:3});
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
