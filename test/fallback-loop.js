/* Headless test for the guaranteed 2D fallback game.
   Loads audio + input3d + fallback2d + game3d (WITHOUT three.min.js, so the
   3D path is skipped and the fallback is forced), stubs the canvas/2D
   context and window, then drives the fallback engine through
   title -> combat -> boss -> victory, asserting no runtime errors. */
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var ROOT = path.join(__dirname, '..', 'hinomori-android', 'app', 'src', 'main', 'assets', 'www');

// ---- stub 2D canvas context ----
function Ctx() {
    var s = { fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '10px', textAlign: 'left', globalAlpha: 1 };
    this.createLinearGradient = function () { return { addColorStop: function () {} }; };
    ['fillRect', 'strokeRect', 'clearRect', 'fillText', 'strokeText',
        'beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'ellipse',
        'fill', 'stroke', 'save', 'restore', 'translate', 'rotate',
        'scale', 'setTransform'].forEach(function (k) { this[k] = function () {}; }, this);
    Object.keys(s).forEach(function (k) {
        this[k] = function (v) { if (arguments.length) s[k] = v; return s[k]; };
    }, this);
}

function makeCanvas() {
    var listeners = {};
    return {
        width: 1280, height: 720, style: {},
        getContext: function () { return new Ctx(); },
        addEventListener: function (type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
        fire: function (type, ev) { (listeners[type] || []).forEach(function (fn) { fn(ev || {}); }); },
        getBoundingClientRect: function () { return { left: 0, top: 0, width: 1280, height: 720 }; }
    };
}

var rafQueue = [];
var sandbox = {
    console: console, setTimeout: setTimeout, setImmediate: setImmediate,
    Math: Math, Date: Date, Array: Array, Object: Object, String: String,
    Number: Number, parseInt: parseInt, parseFloat: parseFloat, isNaN: isNaN,
    JSON: JSON,
    requestAnimationFrame: function (cb) { rafQueue.push(cb); return rafQueue.length; },
    document: {
        getElementById: function (id) {
            if (id === 'game3d' || id === 'overlay') return makeCanvas();
            if (id === 'touch') return { addEventListener: function () {}, getBoundingClientRect: function () { return { left: 0, top: 0, width: 1280, height: 720 }; } };
            return null;
        },
        addEventListener: function () {},
        readyState: 'complete',
        createElement: function () { return { className: '', style: {}, appendChild: function () {}, addEventListener: function () {}, setAttribute: function () {}, getBoundingClientRect: function () { return { left: 0, top: 0 }; } }; },
        querySelectorAll: function () { return []; }
    },
    window: null
};
sandbox.window = sandbox;
sandbox.window.innerWidth = 1280;
sandbox.window.innerHeight = 720;
sandbox.window.devicePixelRatio = 1;
sandbox.window.addEventListener = function () {};
sandbox.window.querySelectorAll = sandbox.document.querySelectorAll;

var ctx = vm.createContext(sandbox);

function load(rel) {
    var code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
}

// NOTE: three.min.js is intentionally NOT loaded -> forces the 2D fallback.
load('js/audio.js');
load('js/input3d.js');
load('js/fallback2d.js');
load('js/game3d.js');

var game = sandbox.window.HinomoriGame && sandbox.window.HinomoriGame.game;
if (!game || !game.fbGame) {
    console.error('FAIL: fallback engine was not delegated');
    process.exit(1);
}
console.log('PASS: WebGL unavailable -> delegated to 2D fallback engine');
var fb = game.fbGame;

// ---- scripted driver ----
var dt = 1 / 60;
var ts = 0, frames = 0, guard = 0, maxFrames = 30000;
var errors = [];
var lastState = fb.state;
var rngS = 12345;
function rng() { rngS = (rngS * 1664525 + 1013904223) >>> 0; return rngS / 4294967296; }
function press(act) { fb.input.down[act] = true; fb.input._pressed[act] = true; }
function release(act) { fb.input.down[act] = false; }

function nearestTarget() {
    var tgt = null, best = 1e9;
    fb.enemies.forEach(function (e) {
        if (e.state === 'dead') return;
        var d = Math.abs(e.x - fb.player.x);
        if (d < best) { best = d; tgt = e; }
    });
    if (fb.boss && !fb.boss.dead) {
        var bd = Math.abs(fb.boss.x - fb.player.x);
        if (bd < best) { best = bd; tgt = fb.boss; }
    }
    return { tgt: tgt, d: best };
}

function step() {
    ts += dt * 1000;
    var cb = rafQueue.shift();
    if (cb) {
        try { cb(ts); } catch (e) { errors.push('frame ' + frames + ': ' + (e && e.message)); }
    }
    frames++;
    guard++;

    if (fb.state === 'title') {
        game.canvas3d.fire('pointerdown', {});
    } else if (fb.state === 'playing') {
        var t = nearestTarget();
        // is any enemy about to hit us right now?
        var threat = false;
        fb.enemies.forEach(function (e) {
            if (e.state === 'telegraph' || e.state === 'attack') {
                if (Math.abs(e.x - fb.player.x) < 130) threat = true;
            }
        });
        if (fb.boss && !fb.boss.dead) {
            var bs = fb.boss.state;
            if ((bs === 'combo' || bs === 'lunge' || bs === 'telegraph_dash' || bs === 'telegraph') &&
                Math.abs(fb.boss.x - fb.player.x) < 200) threat = true;
        }
        if (threat || fb.player.hp < 30) {
            release('left'); release('right');
            press('guard');
            if (rng() < 0.15) { press('dash'); } else release('dash');
        } else if (t.tgt) {
            if (t.d > 85) {
                if (t.tgt.x > fb.player.x) { release('left'); press('right'); }
                else { release('right'); press('left'); }
                release('guard'); release('attack');
            } else {
                release('left'); release('right'); release('guard');
                if (rng() < 0.55) press('attack'); else release('attack');
                if (rng() < 0.08) press('dash'); else release('dash');
            }
        } else {
            release('left'); release('right'); release('attack'); release('guard');
        }
    } else if (fb.state === 'qte') {
        game.canvas3d.fire('pointerdown', {});
    }

    if (fb.state !== lastState) {
        console.log('  state ' + lastState + ' -> ' + fb.state + ' at frame ' + frames);
        lastState = fb.state;
    }
    if (fb.state === 'victory' || fb.state === 'defeat') {
        if (errors.length) {
            console.error('FAIL with runtime errors:');
            errors.slice(0, 10).forEach(function (e) { console.error('  ' + e); });
            origExit(1);
        }
        console.log('RESULT: state=' + fb.state + ' frames=' + frames + ' hp=' + Math.round(fb.player.hp));
        console.log('PASS: fallback engine ran title->combat->' + fb.state + ' in ' + frames + ' frames with ZERO runtime errors');
        origExit(0);
    }
    if (guard > maxFrames) {
        console.error('TIMEOUT after ' + maxFrames + ' frames, state=' + fb.state);
        origExit(1);
    }
    if (frames % 3000 === 0) console.log('  progress frame ' + frames + ' state=' + fb.state + ' hp=' + Math.round(fb.player.hp));
    setImmediate(step);
}

var origExit = process.exit;
process.exit = function (code) { origExit(code); };

step();
