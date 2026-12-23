'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../src/flight.js');
const {Flight} = globalThis;
const dt = 1/60;

for (const arcade of [false, true]) {
  const mode = arcade ? 'Arcade' : 'Casual';
  const manual = arcade;

  test(mode + ' • launch to extraction, ' + (manual ? 'manual' : 'automatic') + ' return', t => {
    const flight = new Flight(arcade);
    const zones = [], pickups = [], kills = new Set();
    let input, broken = 0, bossHP, bonusStart;

    // A repeating four-direction weave, with no knowledge of enemy positions.
    // The only non-controller calls are the two dialogue choices.
    for (let tick=0; tick<60*270 && flight.phase!=='complete'; tick++) {
      if (tick%6===0) {
        const beat = tick*dt*1.25;
        input = {fire:true, x:.707*Math.sign(Math.cos(beat)), y:.707*Math.sign(Math.cos(2*beat))};
      }
      flight.step(dt, input);
      assert.notEqual(flight.phase, 'dead', 'Lost the last life in zone ' + flight.zone);
      for (const event of flight.events.splice(0)) {
        switch(event.type) {
          case 'zone': zones.push(flight.zone); break;
          case 'burst':
            kills.add(event.e.kind);
            if (event.e.kind === 'segment') {
              assert.ok(event.e.armor, 'A non-armour segment took damage');
              broken++;
            }
            if (event.e.kind === 'boss') assert.ok(flight.open && broken===4);
            break;
          case 'shot': assert.ok(flight.zone<3); break;
          case 'chain': assert.ok(flight.zone>=3); break;
          case 'boss': bossHP=flight.boss.hp; break;
          case 'weapon':
            assert.equal(flight.zone, 2);
            assert.equal(flight.phase, 'brief');
            assert.equal(flight.arc, false);
            pickups.push(event.type);
            flight.enter(3);
            assert.equal(flight.arc, true);
            break;
          case 'drive':
            assert.equal(flight.phase, 'brief');
            assert.ok(kills.has('boss'));
            pickups.push(event.type);
            bonusStart = flight.score;
            flight.home(manual);
            break;
        }
      }
      if (flight.phase==='boss') {
        if (!flight.open) assert.equal(flight.boss.hp, bossHP, 'The guardian took damage while shielded');
        bossHP=flight.boss.hp;
      }
    }
    assert.equal(flight.phase, 'complete');
    assert.deepEqual(zones,[1,2,3,4,4,3,2,1]);
    assert.deepEqual(pickups,['weapon','drive']);
    assert.deepEqual([...kills].sort(), ['boss','drake','head','ray','ring','segment','walker']);
    assert.ok(flight.bestChain>=5);
    assert.equal(flight.continues,0);
    assert.equal(flight.score,bonusStart+5000);
    flight.step(dt, input);
    assert.equal(flight.score,bonusStart+5000,'Extraction bonus awarded twice');
    t.diagnostic(`${flight.t.toFixed(1)}s, ${flight.frags} kills, best chain ×${flight.bestChain}, ${flight.lives} lives, ${flight.score} points`);
  });

  test(mode + ' • Arc waits for lock, releases on held fire and forgets old taps', () => {
    for (const held of [false,true]) {
      const f=new Flight(arcade);
      f.enter(3);
      f.enemies=[];
      f.add('pillar',f.p.x,2.35,42,0);
      for(let i=0;i<15;i++) f.step(dt,{fire:held,tap:i===0});
      assert.equal(f.lock,null);
      assert.equal(f.shots,0);
      assert.equal(f.bolts.length,0);
      assert.equal(f.cd,0);
      assert.ok(!f.events.some(e=>e.type==='arc'));
      const target=f.add('walker',f.p.x,1.52,30);
      const hp=target.hp;
      f.step(dt,{fire:held});
      assert.equal(f.lock,target);
      assert.equal(f.chains,held?1:0);
      assert.equal(target.hp,hp-(held?5:0));
      assert.equal(f.cd>0,held);
    }
  });

  test(mode + ' • armor chains skip the core but direct fire still tests its shield', () => {
    const f=new Flight(arcade);
    f.enter(4);
    f.guardian();
    const plates=f.plates.filter(e=>e.armor);
    f.step(dt,{fire:true});
    const chain=f.events.find(e=>e.type==='chain');
    assert.ok(plates.includes(f.lock));
    assert.equal(chain.list.length,4);
    assert.ok(plates.every(p=>chain.list.includes(p)));
    assert.equal(f.bestChain,4);
    assert.ok(!f.events.some(e=>e.type==='shield'));
    assert.equal(f.boss.hp,f.boss.max);

    // Finish the plates, then fire once in each core phase.
    for(const p of plates) f.hit(p,p.hp);
    for(let i=0;i<240;i++) f.step(dt);
    f.events.length=0;
    f.step(dt,{tap:true});
    assert.equal(f.lock,f.boss);
    assert.ok(f.events.some(e=>e.type==='shield' && e.e===f.boss));
    assert.equal(f.boss.hp,f.boss.max);
    for(let i=0;i<150;i++) f.step(dt);
    f.step(dt,{tap:true});
    assert.ok(f.open);
    assert.equal(f.boss.hp,f.boss.max-5);
  });

  test(mode + ' • defeat freezes the world and enforces the continue rule', () => {
    const f = new Flight(arcade);
    for(let tick=0; tick<60*200 && f.phase!=='dead'; tick++) {
      // Score points at launch, then fly straight into the incoming fire.
      f.step(dt,{fire:tick<120});
      f.events.length=0;
    }
    assert.equal(f.phase,'dead');
    assert.ok(f.score>0);
    const before = [f.t,f.distance,f.score,f.zone];
    f.step(dt,{fire:true,x:1});
    assert.deepEqual([f.t,f.distance,f.score,f.zone],before);
    f.resume();
    assert.deepEqual([f.t,f.distance,f.score,f.zone],before);
    assert.equal(f.continues,arcade?0:1);
    if (arcade) {
      assert.equal(f.phase,'dead');
      assert.equal(f.lives,0);
    } else {
      assert.equal(f.phase,'fly');
      assert.ok(f.lives>0 && f.inv>0);
      assert.equal(f.hp,f.maxHP);
      assert.equal(f.danger.length,0);
    }
  });
}

test('Plasma still fires without a target lock', () => {
  const f=new Flight();
  f.enemies=[];
  f.step(dt,{tap:true});
  assert.equal(f.lock,null);
  assert.equal(f.bolts.length,1);
  assert.ok(f.cd>0);
});

test('Plasma has travel time and hits one target per bolt', () => {
  const f = new Flight();
  const formation=f.enemies.slice(), hp = formation.map(e=>e.hp);
  f.step(dt,{tap:true});
  assert.equal(f.shots,1);
  assert.equal(f.bolts.length,1);
  assert.deepEqual(formation.map(e=>e.hp),hp);
  for(let tick=0;tick<45;tick++) f.step(dt);
  assert.equal(f.bolts.length,0);
  assert.equal(f.shots,1);
  assert.equal(formation.filter((e,i)=>e.hp!==hp[i]).length,1);
  assert.equal(f.chains,0);
});

test('The first discharge chains to the entire storm formation, skips scenery and must recharge', () => {
  const f = new Flight();
  f.enter(3);
  const targets=f.enemies.slice();
  const pillar=f.add('pillar',0,2.35,19,0);
  const hp=targets.map(e=>e.hp);
  f.step(dt,{fire:true});
  const chain=f.events.find(e=>e.type==='chain');
  assert.ok(chain && chain.list[0]===f.lock);
  assert.equal(chain.list.length,targets.length);
  assert.equal(new Set(chain.list).size,targets.length);
  assert.ok(targets.every((e,i)=>e.hp<hp[i]));
  assert.equal(pillar.hp,Infinity);
  assert.equal(f.chains,1);
  for(let i=0;i<30;i++)f.step(dt,{fire:true});
  assert.equal(f.shots,1);
  for(let i=0;i<35;i++)f.step(dt,{fire:true});
  assert.equal(f.shots,2);
});

test('High flight clears an indestructible pillar, low flight collides only once', () => {
  for(const high of [false,true]) {
    const f = new Flight();
    f.enemies=[];
    const pillar=f.add('pillar',f.p.x,2.35,38,0);
    for(let i=0;i<108;i++)f.step(dt,{y:high?1:0,fire:true});
    assert.ok(pillar.passed);
    assert.equal(pillar.dead,false);
    assert.equal(f.hp,f.maxHP-(high?0:1));
  }
});

test('Manual flight responds to the pilot during extraction and auto-flight follows its own path', () => {
  for (const manual of [true,false]) {
    const left=new Flight(),right=new Flight();
    for(const f of [left,right]){ f.enter(4); f.home(manual); }
    for(let i=0;i<60;i++){ left.step(dt,{x:-1});right.step(dt,{x:1}); }
    assert.equal(left.p.x<right.p.x,manual);
    if(!manual) assert.deepEqual(left.p,right.p);
  }
});

// Exercise the actual rig without constructing a WebGL context.
test('K banks both ways, turns back into the lane, and fires from his moving blaster', () => {
  const THREE=require('../vendor/three.min.js');
  const win=globalThis.window;
  globalThis.window={THREE};
  try{
    require('../src/hero.js');
    require('../src/world.js');
    const hero=window.createHero(),head=hero.root.getObjectByName('Head');
    const rig={hero,muzzle:new THREE.Vector3(),pose:window.World.prototype.pose};
    for(const dir of [-1,1]){
      const g=new Flight();
      g.p.x=dir*1.5;g.p.vx=dir*8.25;
      g.launch=game=>{
        rig.pose(game,true);
        return {x:rig.muzzle.x,y:rig.muzzle.y,d:-rig.muzzle.z};
      };
      g.step(dt,{x:dir,fire:true});
      rig.pose(g);
      const b=g.bolts[0],p=new THREE.Vector3();
      assert.ok((head.getWorldPosition(p).x-g.p.x)*dir>.25,'Pilot leans into the turn');
      assert.ok(rig.muzzle.distanceTo(p.set(b.x,b.y,-b.d))<1e-6);
      assert.deepEqual(b.tail,{x:b.x,y:b.y,d:b.d});
      const start={...b.tail};
      g.step(dt,{x:-dir});
      assert.deepEqual(b.tail,start,'A strafe must not drag a fired bolt');
      assert.ok(b.d>start.d);
      g.p.x=dir*5.25;g.p.vx=dir*8.25;g.lock=null;
      rig.pose(g);
      const gaze=p.set(0,0,-1).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()));
      assert.ok(gaze.x*dir<-.3 && gaze.z<0,'Pilot looks down the lane at the boundary');
    }
  }finally{
    if(win===undefined)delete globalThis.window;
    else globalThis.window=win;
  }
});
