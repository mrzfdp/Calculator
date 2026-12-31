/* Headless test for hinomori.html single-file game.
   Loads three.min.js + game code in a stubbed DOM/window, runs the game
   loop through title -> playing -> combat, asserting no runtime errors. */
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var ROOT = path.join(__dirname, '..', 'hinomori-web');
var html = fs.readFileSync(path.join(ROOT, 'hinomori.html'), 'utf8');

// extract script blocks
var re = /<script>([\s\S]*?)<\/script>/g;
var blocks = [], m;
while ((m = re.exec(html)) !== null) blocks.push(m[1]);
var threeCode = blocks[0];
var gameCode = blocks[1];

// ---- stub THREE minimal (we use the real three.min.js) ----
// We'll actually use the real three.min.js in a WebGL-free way:
// THREE works headless for scene graph; WebGLRenderer needs a canvas.
// We stub WebGLRenderer so the game can construct it.

var rafQueue = [];
var winListeners = {};

function makeCanvas() {
  return {
    width: 800, height: 600, style: {},
    getContext: function (type) {
      if (type === '2d') return new Stub2D();
      return new StubGL();
    },
    addEventListener: function () {},
    getBoundingClientRect: function () { return { left: 0, top: 0, width: 800, height: 600 }; }
  };
}

function Stub2D() {}
['fillRect','strokeRect','clearRect','fillText','strokeText','beginPath','closePath',
 'moveTo','lineTo','arc','ellipse','fill','stroke','save','restore','translate','rotate',
 'scale','setTransform','drawImage','putImageData','getImageData','bezierCurveTo','quadraticCurveTo',
 'rect','setLineDash','clip','measureText','createPattern'].forEach(function (k) {
  Stub2D.prototype[k] = function () {};
});
Stub2D.prototype.createLinearGradient = function () { return { addColorStop: function () {} }; };
Stub2D.prototype.createRadialGradient = function () { return { addColorStop: function () {} }; };
Stub2D.prototype.fillStyle = '';
Stub2D.prototype.strokeStyle = '';
Stub2D.prototype.lineWidth = 1;
Stub2D.prototype.font = '';
Stub2D.prototype.textAlign = 'left';
Stub2D.prototype.globalAlpha = 1;

function StubGL() {}
StubGL.prototype.getExtension = function () { return null; };
StubGL.prototype.getParameter = function () { return 0; };
StubGL.prototype.createShader = function () { return {}; };
StubGL.prototype.shaderSource = function () {};
StubGL.prototype.compileShader = function () {};
StubGL.prototype.createProgram = function () { return {}; };
StubGL.prototype.attachShader = function () {};
StubGL.prototype.linkProgram = function () {};
StubGL.prototype.useProgram = function () {};
StubGL.prototype.getShaderParameter = function () { return true; };
StubGL.prototype.createBuffer = function () { return {}; };
StubGL.prototype.bindBuffer = function () {};
StubGL.prototype.bufferData = function () {};
StubGL.prototype.createTexture = function () { return {}; };
StubGL.prototype.bindTexture = function () {};
StubGL.prototype.texImage2D = function () {};
StubGL.prototype.viewport = function () {};
StubGL.prototype.clear = function () {};
StubGL.prototype.clearColor = function () {};
StubGL.prototype.enable = function () {};
StubGL.prototype.disable = function () {};
StubGL.prototype.drawElements = function () {};
StubGL.prototype.drawArrays = function () {};
StubGL.prototype.vertexAttribPointer = function () {};
StubGL.prototype.enableVertexAttribArray = function () {};
StubGL.prototype.uniformMatrix4fv = function () {};
StubGL.prototype.uniform1f = function () {};
StubGL.prototype.uniform2f = function () {};
StubGL.prototype.uniform3f = function () {};
StubGL.prototype.uniform1i = function () {};
StubGL.prototype.getUniformLocation = function () { return {}; };
StubGL.prototype.getAttribLocation = function () { return 0; };
StubGL.prototype.blendFunc = function () {};
StubGL.prototype.depthFunc = function () {};

var documentEl = {
  body: { classList: { add: function(){}, remove: function(){} } },
  getElementById: function (id) {
    if (id === 'game') return makeCanvas();
    if (id === 'pad' || id === 'btns' || id === 'touchLayer')
      return { style: {}, addEventListener: function () {}, classList: { add: function(){}, remove: function(){} } };
    if (id === 'knob' || id === 'padBase') return { style: {} };
    if (id === 'btnLight' || id === 'btnHeavy' || id === 'btnDodge' || id === 'btnBlock' || id === 'btnStance')
      return { classList: { add: function(){}, remove: function(){} }, addEventListener: function () {} };
    // generic UI elements
    return {
      style: { display: '', width: '', opacity: '', transform: '', color: '' },
      textContent: '', classList: { add: function(){}, remove: function(){} },
      addEventListener: function () {}, value: '1', checked: false
    };
  },
  addEventListener: function () {},
  readyState: 'complete',
  createElement: function (tag) {
    if (tag === 'canvas') return makeCanvas();
    return { style: {}, getContext: function () { return new StubGL(); }, width: 0, height: 0 };
  },
  hidden: false
};

var sandbox = {
  console: console, setTimeout: setTimeout, setInterval: function () { return 0; },
  clearTimeout: clearTimeout, Math: Math, Date: Date, Array: Array, Object: Object,
  String: String, Number: Number, parseInt: parseInt, parseFloat: parseFloat, isNaN: isNaN,
  JSON: JSON, Error: Error, RegExp: RegExp,
  requestAnimationFrame: function (cb) { rafQueue.push(cb); return rafQueue.length; },
  cancelAnimationFrame: function () {},
  document: documentEl,
  localStorage: { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} },
  window: null
};
sandbox.window = sandbox;
sandbox.window.innerWidth = 800;
sandbox.window.innerHeight = 600;
sandbox.window.devicePixelRatio = 1;
sandbox.window.addEventListener = function (type, fn) { (winListeners[type] = winListeners[type] || []).push(fn); };
sandbox.window.AudioContext = function () {
  return {
    state: 'running', currentTime: 0, sampleRate: 44100, destination: {},
    createGain: function () { return { gain: { value: 1, setValueAtTime: function () {}, exponentialRampToValueAtTime: function () {} }, connect: function () {} }; },
    createOscillator: function () { return { frequency: { setValueAtTime: function () {}, exponentialRampToValueAtTime: function () {} }, type: '', connect: function () {}, start: function () {}, stop: function () {} }; },
    createBuffer: function (ch, len, sr) { return { getChannelData: function () { return new Float32Array(len); } }; },
    createBufferSource: function () { return { buffer: null, connect: function () {}, start: function () {}, stop: function () {} }; },
    createBiquadFilter: function () { return { type: '', frequency: { value: 0 }, Q: { value: 0 }, connect: function () {} }; },
    resume: function () {}
  };
};

var ctx = vm.createContext(sandbox);

// Load real three.min.js
vm.runInContext(threeCode, ctx, { filename: 'three.min.js' });
// Stub WebGLRenderer to avoid real GL
ctx.THREE.WebGLRenderer = function (opts) {
  this.domElement = makeCanvas();
  this.setPixelRatio = function () {};
  this.setSize = function () {};
  this.render = function () {};
  this.shadowMap = { enabled: false, type: 0 };
  this.setClearColor = function () {};
};
// Stub canvas getContext('webgl2') check used in init
makeCanvas();

// Load game code
try {
  vm.runInContext(gameCode, ctx, { filename: 'game.js' });
} catch (e) {
  console.error('GAME CODE ERROR:', e.message);
  process.exit(1);
}
console.log('PASS: game code loaded without error');

// Simulate: init runs on DOMContentLoaded (readyState complete) so it already ran.
// Click start button -> startGame. The game's startBtn handler calls startGame.
// We need to invoke it. Since we can't easily reach the closure, trigger via the
// DOM element click by re-dispatching: we stored addEventListener stubs, so instead
// we manually drive by calling requestAnimationFrame loop + simulating input.
// The title screen is shown; state='title'. We need to start the game.
// Trick: find the start button handler by re-invoking init is not possible.
// Instead, we directly call into the game by simulating a click on startBtn.
// Our document.getElementById('startBtn') returns a stub with addEventListener that
// we captured. Let's capture handlers.

var handlers = {};
var origGetById = documentEl.getElementById;
documentEl.getElementById = function (id) {
  var el = origGetById(id);
  if (el && !handlers[id]) {
    var origAdd = el.addEventListener || function () {};
    el.addEventListener = function (type, fn) {
      handlers[id] = handlers[id] || {};
      handlers[id][type] = fn;
      origAdd(type, fn);
    };
  }
  return el;
};

// Re-run init to capture handlers (re-run game code)
try {
  vm.runInContext(gameCode, ctx, { filename: 'game.js' });
} catch (e) {
  console.error('RE-RUN ERROR:', e.message);
  process.exit(1);
}

// Now trigger start
if (handlers['startBtn'] && handlers['startBtn']['click']) {
  handlers['startBtn']['click']({ preventDefault: function () {} });
  console.log('PASS: startGame triggered');
} else {
  console.error('FAIL: could not trigger start');
  process.exit(1);
}

// Drive frames
var ts = 0, dt = 1 / 60, frames = 0, maxFrames = 400, errors = [];
function step() {
  ts += dt * 1000;
  var cb = rafQueue.shift();
  if (cb) {
    try { cb(ts); } catch (e) { errors.push('frame ' + frames + ': ' + e.message); }
  }
  frames++;
  if (frames > maxFrames) {
    if (errors.length) { console.error('ERRORS:', errors.slice(0, 5)); process.exit(1); }
    console.log('PASS: ran ' + frames + ' frames with ZERO runtime errors');
    process.exit(0);
  }
  setImmediate(step);
}
step();
