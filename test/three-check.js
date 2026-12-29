/* Verifies the THREE-dependent code paths (mesh builders, world building,
   animation) against the real three.js r128 library, headless. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const WW = '/home/user/Calculator/hinomori-android/app/src/main/assets/www';

global.window = global;

// load real three.js (UMD attaches to global)
vm.runInThisContext(fs.readFileSync(path.join(WW, 'vendor/three.min.js'), 'utf8'), { filename: 'three.min.js' });
if (!global.THREE) throw new Error('THREE did not attach to global');
console.log('THREE r' + THREE.REVISION + ' loaded');

// minimal document stub for scripts that touch it at load time (none should)
global.document = { querySelectorAll: () => [], getElementById: () => null, addEventListener: () => {}, createElement: () => ({ style: {}, appendChild() {}, classList: { add() {} } }), readyState: 'complete' };
global.addEventListener = () => {};
global.requestAnimationFrame = () => 1;

for (const f of ['audio.js', 'input3d.js', 'actors3d.js', 'world3d.js', 'game3d.js']) {
    vm.runInThisContext(fs.readFileSync(path.join(WW, 'js', f), 'utf8'), { filename: f });
}

const errors = [];
function check(name, fn) {
    try {
        fn();
        console.log('OK   ' + name);
    } catch (e) {
        errors.push(name + ': ' + e.message);
        console.error('FAIL ' + name + ': ' + e.message);
    }
}

// fake scene recording adds
const fakeScene = { add() {}, remove() {} };
const fakeGame = {
    three: true,
    scene3d: fakeScene,
    lights: [],
    worldGroup: null,
    particles: { burst() {}, spawn() {}, update() {}, clear() {} },
    spawnSlashFxAt() {}, spawnTelegraph() {}
};

check('createSamurai', () => {
    const a = H3.createSamurai({ kimono: 0x2f4257, helmet: true });
    if (!a.group || !a.legL || !a.armR || !a.katana || !a.materials.length) throw new Error('missing parts');
});

check('createEnemy (all types)', () => {
    for (const t of ['bandit', 'guard', 'archer']) {
        const a = H3.createEnemy(t);
        if (!a.group) throw new Error('missing group for ' + t);
    }
});

check('createBoss', () => {
    const a = H3.createBoss();
    if (!a.group) throw new Error('missing boss group');
});

check('animateActor states', () => {
    const a = H3.createSamurai({});
    for (const st of ['idle', 'run', 'jump', 'dash', 'guard', 'hurt', 'attack1', 'attack2', 'attack3', 'counter', 'finisher']) {
        H3.animateActor(a, st, 1.2, { swing: 0.5, speed: 1 });
    }
});

check('makeShadow', () => {
    const s = H3.makeShadow();
    if (!s) throw new Error('no shadow');
});

check('buildWorld village', () => {
    H3.buildWorld(fakeGame, 'village');
});
check('buildWorld bamboo', () => {
    H3.buildWorld(fakeGame, 'bamboo');
});
check('buildWorld temple', () => {
    H3.buildWorld(fakeGame, 'temple');
});

check('Particles3 pool', () => {
    fakeGame.scene3d = fakeScene;
    const p = new H3.Particles3(20);
    p.setScene(fakeScene);
    p.burst(0, 1, 0, 10, { color: 0xffffff });
    p.update(0.05);
    p.clear();
});

if (errors.length) {
    console.error('\nTHREE CHECK FAILED:\n' + errors.join('\n'));
    process.exit(1);
}
console.log('\nTHREE API CHECK PASSED');
