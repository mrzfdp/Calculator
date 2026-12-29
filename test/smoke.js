/* Headless smoke test for the Hinomori 3D engine.
   Stubs the DOM + Canvas, loads all game scripts WITHOUT three.js (engine
   runs in headless logic mode), then drives the loop with scripted input
   through title -> levels -> boss -> phase 2 -> victory. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const WW = '/home/user/Calculator/hinomori-android/app/src/main/assets/www';

// ---- stub environment ----
const ctxStub = new Proxy({}, {
    get(target, prop) {
        if (prop in target) return target[prop];
        return function () { return { addColorStop() {} }; };
    },
    set(target, prop, value) { target[prop] = value; return true; }
});

const canvasStub = {
    width: 0, height: 0, style: {},
    getContext: () => ctxStub,
    addEventListener: () => {}
};

let rafCallback = null;

global.window = global;
global.document = {
    readyState: 'complete',
    getElementById: (id) => (id === 'game3d' || id === 'overlay' || id === 'touch') ? canvasStub : null,
    querySelectorAll: () => [],
    createElement: () => ({ style: {}, appendChild() {}, classList: { add() {} } }),
    addEventListener: () => {}
};
global.addEventListener = () => {};
global.requestAnimationFrame = (cb) => { rafCallback = cb; return 1; };

// ---- load scripts (three.js intentionally absent -> headless mode) ----
for (const f of ['audio.js', 'input3d.js', 'actors3d.js', 'world3d.js', 'game3d.js']) {
    const code = fs.readFileSync(path.join(WW, 'js', f), 'utf8');
    vm.runInThisContext(code, { filename: f });
}

const game = global.HinomoriGame.game;
if (!game) throw new Error('boot did not create window.HinomoriGame');
if (game.three) throw new Error('expected headless mode (THREE absent)');
console.log('boot ok (headless mode), starting scenario...');

let frame = 0;
let ts = 0;
let errors = [];

function stepFrames(n) {
    for (let i = 0; i < n; i++) {
        frame++;
        ts += 16.7;
        try {
            driveInput();
            if (rafCallback) rafCallback(ts);
        } catch (e) {
            errors.push(`frame ${frame}: ${e.message}\n${e.stack.split('\n').slice(0, 4).join('\n')}`);
            return false;
        }
    }
    return true;
}

function press(action) { game.input._pressed[action] = true; }

function nearestEnemy() {
    let best = null, bd = 1e9;
    for (const e of game.enemies) {
        if (e.state === 'dead') continue;
        const d = Math.hypot(e.pos.x - game.player.pos.x, e.pos.z - game.player.pos.z);
        if (d < bd) { bd = d; best = e; }
    }
    return best;
}

function driveInput() {
    const p = game.player;
    const inp = game.input;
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
        const dx = target.pos.x - p.pos.x;
        const dz = target.pos.z - p.pos.z;
        const dist = Math.hypot(dx, dz);
        // world direction -> joystick (camera space), camYaw = PI in tests
        const th = game.camYaw;
        let mx = Math.cos(th) * dx - Math.sin(th) * dz;
        let mz = Math.sin(th) * dx + Math.cos(th) * dz;
        const mlen = Math.hypot(mx, mz);
        if (dist > 4.2) {
            if (mlen > 0.05) { inp.move.x = mx / mlen; inp.move.z = mz / mlen; }
        } else if (dist > 0.1) {
            // stop and face the target
            inp.move.x = 0; inp.move.z = 0;
        }
        const facing = ((Math.sin(p.yaw) * dx + Math.cos(p.yaw) * dz) / (dist + 0.001)) > 0.5;
        if (dist <= 4.4 && facing && frame % 12 === 0) press('attack');
        if (boss && (boss.state === 'combo' || boss.state === 'lunge' || boss.state === 'dash') && dist < 5) {
            inp.down.guard = true;
        }
    }
    // de-stall safety
    if (frame % 300 === 0) {
        for (const e of game.enemies) if (e.state !== 'dead') e.takeDamage(30, game);
    }
    if (frame % 40 === 0) press('jump');
    if (frame % 55 === 0 && target) {
        const d = Math.hypot(target.pos.x - p.pos.x, target.pos.z - p.pos.z);
        if (d > 10) press('dash');
    }
}

if (!stepFrames(200)) { console.error('FAILED early'); process.exit(1); }
console.log(`after 200 frames: state=${game.state}, scene=${game.scene ? game.scene.id : '-'}, enemies=${game.enemies.length}`);

let maxFrames = 14000;
let bossSpawned = false, phase2 = false, victory = false;
while (frame < maxFrames) {
    if (game.boss && !bossSpawned) {
        bossSpawned = true;
        console.log(`boss appeared at frame ${frame}, hp=${game.boss.hp}`);
    }
    if (game.boss && game.boss.phase2 && !phase2) {
        phase2 = true;
        console.log(`boss entered phase 2 at frame ${frame}, hp=${game.boss.hp}`);
    }
    if (game.state === 'victory') { victory = true; break; }
    if (!stepFrames(1)) break;
    if (game.boss && !game.boss.dead && frame % 200 === 0) game.boss.takeDamage(25, game);
}

console.log(`\nframes=${frame} final state=${game.state}`);
console.log(`bossSpawned=${bossSpawned} phase2=${phase2} victory=${victory}`);
console.log(`score=${game.score}, scene=${game.scene ? game.scene.id : '-'}`);

if (errors.length) {
    console.error('\nRUNTIME ERRORS:\n' + errors.join('\n---\n'));
    process.exit(1);
}
if (!bossSpawned) { console.error('FAIL: boss never spawned'); process.exit(1); }
if (!phase2) { console.error('FAIL: boss never reached phase 2'); process.exit(1); }
if (!victory) { console.error('FAIL: game never reached victory'); process.exit(1); }
console.log('\nSMOKE TEST PASSED');
