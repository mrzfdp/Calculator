// Combat-focused test: drive player attacks/dodge/stance against spawned enemies
const fs = require('fs'), path = require('path'), vm = require('vm');
const html = fs.readFileSync('hinomori-web/hinomori.html', 'utf8');
const re = /<script>([\s\S]*?)<\/script>/g; const blocks = []; let m;
while ((m = re.exec(html)) !== null) blocks.push(m[1]);
const threeCode = blocks[0], gameCode = blocks[1];

function StubGL() {}
["getExtension","getParameter","createShader","shaderSource","compileShader","createProgram","attachShader","linkProgram","useProgram","getShaderParameter","createBuffer","bindBuffer","bufferData","createTexture","bindTexture","texImage2D","viewport","clear","clearColor","enable","disable","drawElements","drawArrays","vertexAttribPointer","enableVertexAttribArray","uniformMatrix4fv","uniform1f","uniform2f","uniform3f","uniform1i","getUniformLocation","getAttribLocation","blendFunc","depthFunc"].forEach(k => StubGL.prototype[k] = function(){});
function Stub2D() {}
["fillRect","strokeRect","clearRect","fillText","strokeText","beginPath","closePath","moveTo","lineTo","arc","ellipse","fill","stroke","save","restore","translate","rotate","scale","setTransform","drawImage","putImageData","getImageData","bezierCurveTo","quadraticCurveTo","rect","setLineDash","clip","measureText","createPattern"].forEach(k => Stub2D.prototype[k] = function(){});
Stub2D.prototype.createLinearGradient = () => ({ addColorStop(){} });
Stub2D.prototype.createRadialGradient = () => ({ addColorStop(){} });
Stub2D.prototype.fillStyle = ""; Stub2D.prototype.strokeStyle = ""; Stub2D.prototype.lineWidth = 1;
Stub2D.prototype.font = ""; Stub2D.prototype.textAlign = "left"; Stub2D.prototype.globalAlpha = 1;

function makeCanvas() { return { width:800, height:600, style:{}, getContext(t){ return t==="2d" ? new Stub2D() : new StubGL(); }, addEventListener(){}, getBoundingClientRect(){ return {left:0,top:0,width:800,height:600}; } }; }

var rafQueue = [], handlers = {};
var documentEl = {
  body: { classList: { add(){}, remove(){} } },
  getElementById(id) {
    if (id === 'game') return makeCanvas();
    if (id === 'pad' || id === 'btns' || id === 'touchLayer') return { style:{}, addEventListener(){}, classList:{ add(){}, remove(){} } };
    if (id === 'knob' || id === 'padBase') return { style:{} };
    if (id.startsWith('btn')) return { classList:{ add(){}, remove(){} }, addEventListener(t,f){ handlers[id]=handlers[id]||{}; handlers[id][t]=f; } };
    return { style:{display:"",width:"",opacity:"",transform:"",color:""}, textContent:"", classList:{add(){},remove(){}}, addEventListener(t,f){ handlers[id]=handlers[id]||{}; handlers[id][t]=f; }, value:"1", checked:false };
  },
  addEventListener(){}, readyState:'complete',
  createElement(t){ if(t==='canvas') return makeCanvas(); return { style:{}, getContext(){ return new StubGL(); }, width:0, height:0 }; },
  hidden:false
};

var sandbox = {
  console, setTimeout, setInterval(){ return 0; }, clearTimeout, Math, Date, Array, Object, String, Number, parseInt, parseFloat, isNaN, JSON, Error, RegExp,
  requestAnimationFrame(cb){ rafQueue.push(cb); return rafQueue.length; }, cancelAnimationFrame(){},
  document: documentEl, localStorage: { getItem(){ return null; }, setItem(){}, removeItem(){} },
  window: null
};
sandbox.window = sandbox;
sandbox.window.innerWidth = 800;
sandbox.window.innerHeight = 600;
sandbox.window.devicePixelRatio = 1;
sandbox.window.addEventListener = function(){};
sandbox.window.AudioContext = function(){ return { state:'running', currentTime:0, sampleRate:44100, destination:{},
  createGain(){ return { gain:{ value:1, setValueAtTime(){}, exponentialRampToValueAtTime(){} }, connect(){} }; },
  createOscillator(){ return { frequency:{ setValueAtTime(){}, exponentialRampToValueAtTime(){} }, type:'', connect(){}, start(){}, stop(){} }; },
  createBuffer(c,l,s){ return { getChannelData(){ return new Float32Array(l); } }; },
  createBufferSource(){ return { buffer:null, connect(){}, start(){}, stop(){} }; },
  createBiquadFilter(){ return { type:'', frequency:{ value:0 }, Q:{ value:0 }, connect(){} }; },
  resume(){}
}; };

var ctx = vm.createContext(sandbox);
vm.runInContext(threeCode, ctx, { filename:'three.min.js' });
ctx.THREE.WebGLRenderer = function(){ this.domElement = makeCanvas(); this.setPixelRatio = function(){}; this.setSize = function(){}; this.render = function(){}; this.shadowMap = { enabled:false, type:0 }; this.setClearColor = function(){}; };
vm.runInContext(gameCode, ctx, { filename:'game.js' });

handlers['startBtn']['click']({ preventDefault(){} });
console.log('PASS: startGame triggered (enemies should spawn on wave 1)');

var ts = 0, dt = 1/60, frames = 0, errors = [];
function step() {
  ts += dt * 1000;
  var cb = rafQueue.shift();
  if (cb) { try { cb(ts); } catch(e) { errors.push('frame '+frames+': '+e.message); } }
  frames++;
  if (frames % 30 === 0 && handlers['btnLight'] && handlers['btnLight']['touchstart']) handlers['btnLight']['touchstart']({ preventDefault(){} });
  if (frames % 45 === 0 && handlers['btnDodge'] && handlers['btnDodge']['touchstart']) handlers['btnDodge']['touchstart']({ preventDefault(){} });
  if (frames % 60 === 0 && handlers['btnStance'] && handlers['btnStance']['touchstart']) handlers['btnStance']['touchstart']({ preventDefault(){} });
  if (frames > 600) {
    if (errors.length) { console.error('ERRORS:', errors.slice(0,8)); process.exit(1); }
    console.log('PASS: combat test ran ' + frames + ' frames (attacks+dodge+stance) with ZERO runtime errors');
    process.exit(0);
  }
  setImmediate(step);
}
step();
