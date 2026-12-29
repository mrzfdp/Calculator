/* Full render-loop test: real three.js, stubbed WebGL renderer + canvas.
   Runs the complete Game3 (including _initThree, render(), mesh sync,
   animation, fx, UI overlay drawing) through title -> victory, catching
   runtime errors that only occur in the browser path. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const WW = '/home/user/Calculator/hinomori-android/app/src/main/assets/www';

// ---- canvas / ctx stubs ----
function makeCtx() {
    const target = {};
    return new Proxy(target, {
        get(t, prop) {
            if (prop in t) return t[prop];
            return function () { return { addColorStop() {} }; };
        },
        set(t, prop, v) { t[prop] = v; return true; }
    });
}
function makeCanvas() {
    return {
        width: 0, height: 0, style: {},
        getContext: () => makeCtx(),
        addEventListener: () => {}
    };
}

let rafCallback = null;
const listeners = {};

global.window = global;
global.window.innerWidth = 1280;
global.window.innerHeight = 720;
global.window.devicePixelRatio = 1;
global.document = {
    readyState: 'complete',
    getElementById: (id) => (id === 'game3d' || id === 'overlay' || id === 'touch') ? makeCanvas() : null,
    querySelectorAll: () => [],
    createElement: () => ({ style: {}, appendChild() {}, classList: { add() {}, remove() {} } }),
    addEventListener: () => {}
};
global.addEventListener = (type, fn) => { listeners[type] = fn; };
global.requestAnimationFrame = (cb) => { rafCallback = cb; return 1; };

// ---- load real three.js, then stub the WebGL renderer ----
vm.runInThisContext(fs.readFileSync(path.join(WW, 'vendor/three.min.js'), 'utf8'), { filename: 'three.min.js' });
if (!global.THREE) throw new Error('THREE did not load');
global.THREE.WebGLRenderer = function (opts) {
    this.domElement = opts && opts.canvas;
    this.setPixelRatio = () => {};
    this.setSize = () => {};
    this.render = () => {};
    this.setClearColor = () => {};
    this.dispose = () => {};
};
console.log('THREE r' + THREE.REVISION + ' with stubbed WebGLRenderer');

for (const f of ['audio.js', 'input3d.js', 'actors3d.js', 'world3d.js', 'game3d.js']) {
    vm.runInThisContext(fs.readFileSync(path.join(WW, 'js', f), 'utf8'), { filename: f });
}

const game = global.HinomoriGame.game;
if (!game) throw new Error('boot failed');
if (!game.three) throw new Error('expected three mode');
console.log('boot ok (three mode), renderer initialized');

let frame = 0, ts = 0;
const errors = [];

function stepFrames(n) {
    for (let i = 0; i < n; i++) {
        frame++; ts += 16.7;
        try {
            drive();
            if (rafCallback) rafCallback(ts);
        } catch (e) {
            errors.push(`frame ${frame}: ${e.message}\n${e.stack.split('\n').slice(0, 5).join('\n')}`);
            return false;
        }
    }
    return true;
}

function press(a) { game.input._pressed[a] = true; }
function nearestEnemy() {
    let best = null, bd = 1e9;
    for (const e of game.enemies) {
        if (e.state === 'dead') continue;
        const d = Math.hypot(e.pos.x - game.player.pos.x, e.pos.z - game.player.pos.z);
        if (d < bd) { bd = d; best = e; }
    }
    return best;
}

function drive() {
    const p = game.player, inp = game.input;
    inp.move.x = 0; inp.move.z = 0;

    if (game.state === 'title') { game.selectMenu(); return; }
    if (game.state === 'qte') { game.qteSuccess(); return; }
    if (game.state === 'victory' || game.state === 'defeat') {
        if (frame % 30 === 0) game.toTitle();
        return;
    }
    if (game.state !== 'playing') return;

    if (p.hp < p.maxHp * 0.5) p.hp = p.maxHp;
    const boss = game.boss;
    const target = boss && !boss.dead ? boss : nearestEnemy();

    if (target) {
        const dx = target.pos.x - p.pos.x, dz = target.pos.z - p.pos.z;
        const dist = Math.hypot(dx, dz);
        const th = game.camYaw;
        let mx = Math.cos(th) * dx - Math.sin(th) * dz;
        let mz = Math.sin(th) * dx + Math.cos(th) * dz;
        const mlen = Math.hypot(mx, mz);
        if (dist > 4.2 && mlen > 0.05) { inp.move.x = mx / mlen; inp.move.z = mz / mlen; }
        const facing = ((Math.sin(p.yaw) * dx + Math.cos(p.yaw) * dz) / (dist + 0.001)) > 0.5;
        if (dist <= 4.4 && facing && frame % 12 === 0) press('attack');
        if (boss && (boss.state === 'combo' || boss.state === 'lunge' || boss.state === 'dash') && dist < 5) inp.down.guard = true;
    }
    if (frame % 300 === 0) for (const e of game.enemies) if (e.state !== 'dead') e.takeDamage(30, game);
    if (frame % 40 === 0) press('jump');
    if (frame % 55 === 0 && target) {
        if (Math.hypot(target.pos.x - p.pos.x, target.pos.z - p.pos.z) > 10) press('dash');
    }
}

if (!stepFrames(300)) { console.error('FAILED during early frames'); process.exit(1); }
console.log(`300 frames ok: state=${game.state}, scene=${game.scene ? game.scene.id : '-'}, enemies=${game.enemies.length}`);

let bossSpawned = false, phase2 = false, victory = false;
while (frame < 14000) {
    if (game.boss && !bossSpawned) { bossSpawned = true; console.log(`boss at frame ${frame}`); }
    if (game.boss && game.boss.phase2 && !phase2) { phase2 = true; console.log(`phase 2 at frame ${frame}`); }
    if (game.state === 'victory') { victory = true; break; }
    if (!stepFrames(1)) break;
    if (game.boss && !game.boss.dead && frame % 200 === 0) game.boss.takeDamage(25, game);
}

console.log(`\nframes=${frame} final=${game.state} boss=${bossSpawned} phase2=${phase2} victory=${victory}`);

if (errors.length) {
    console.error('\nRENDER LOOP ERRORS:\n' + errors.join('\n---\n'));
    process.exit(1);
}
if (!victory) { console.error('FAIL: no victory'); process.exit(1); }
console.log('\nFULL RENDER LOOP TEST PASSED');
