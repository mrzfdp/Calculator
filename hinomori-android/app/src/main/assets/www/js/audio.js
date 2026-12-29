window.H3 = window.H3 || {};
/* Hinomori - procedural sound effects & ambient music (Web Audio API, no assets) */
H3.Audio = function () {
    this.ctx = null;
    this.ready = false;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.musicTimer = 0;
    this.musicStep = 0;
    this.musicScene = null;
};

H3.Audio.prototype.init = function () {
    if (this.ready) return;
    try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.9;
        this.master.connect(this.ctx.destination);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = 0.8;
        this.sfxGain.connect(this.master);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = 0.0;
        this.musicGain.connect(this.master);

        this.ready = true;
    } catch (e) { this.ready = false; }
};

H3.Audio.prototype.resume = function () {
    if (this.ready && this.ctx.state === 'suspended') this.ctx.resume();
};

/* --- tiny synth helpers --- */
H3.Audio.prototype._noise = function (dur, freq, q, gain, type) {
    if (!this.ready) return;
    var ctx = this.ctx;
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource();
    src.buffer = buf;
    var flt = ctx.createBiquadFilter();
    flt.type = type || 'bandpass';
    flt.frequency.value = freq;
    flt.Q.value = q || 1;
    var g = ctx.createGain();
    g.gain.value = gain;
    src.connect(flt); flt.connect(g); g.connect(this.sfxGain);
    src.start();
    return { src: src, flt: flt, g: g };
};

H3.Audio.prototype._tone = function (f0, f1, dur, gain, type, delay) {
    if (!this.ready) return;
    var ctx = this.ctx;
    var t = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
};

H3.Audio.prototype._hit = function (gain, decay, freq) {
    if (!this.ready) return;
    var n = this._noise(decay || 0.12, freq || 900, 0.7, gain || 0.5, 'lowpass');
    this._tone(180, 50, decay || 0.12, (gain || 0.4) * 0.8, 'sine');
};

/* --- named SFX --- */
H3.Audio.prototype.swoosh = function () {
    if (!this.ready) return;
    var n = this._noise(0.16, 2600, 1.2, 0.28, 'bandpass');
    if (n) n.flt.frequency.exponentialRampToValueAtTime(700, this.ctx.currentTime + 0.14);
};

H3.Audio.prototype.swing = function () {
    if (!this.ready) return;
    var n = this._noise(0.12, 3200, 2, 0.22, 'bandpass');
    if (n) n.flt.frequency.exponentialRampToValueAtTime(1100, this.ctx.currentTime + 0.1);
};

H3.Audio.prototype.hit = function () { this._hit(0.55, 0.1, 700); };
H3.Audio.prototype.cut = function () {
    this._hit(0.6, 0.14, 1400);
    this._tone(520, 180, 0.1, 0.25, 'triangle');
};
H3.Audio.prototype.guardClang = function () {
    this._tone(1400, 900, 0.1, 0.35, 'square');
    this._tone(2100, 1500, 0.08, 0.2, 'square', 0.01);
    this._noise(0.08, 4000, 2, 0.2, 'bandpass');
};
H3.Audio.prototype.finisher = function () {
    if (!this.ready) return;
    this._tone(90, 40, 0.5, 0.5, 'sawtooth');
    this._noise(0.45, 500, 0.5, 0.4, 'lowpass');
    this._tone(700, 150, 0.35, 0.22, 'triangle', 0.05);
};
H3.Audio.prototype.perfect = function () {
    if (!this.ready) return;
    this._tone(1600, 2200, 0.09, 0.35, 'triangle');
    this._tone(2400, 3200, 0.12, 0.25, 'sine', 0.04);
    this._noise(0.1, 5000, 2, 0.3, 'bandpass');
};
H3.Audio.prototype.dash = function () { this._noise(0.18, 1800, 0.8, 0.25, 'highpass'); };
H3.Audio.prototype.jump = function () { this._tone(300, 620, 0.1, 0.14, 'sine'); };
H3.Audio.prototype.hurt = function () {
    this._tone(220, 90, 0.2, 0.4, 'sawtooth');
    this._noise(0.15, 300, 0.6, 0.3, 'lowpass');
};
H3.Audio.prototype.ash = function () { this._noise(0.5, 1600, 0.4, 0.3, 'bandpass'); };
H3.Audio.prototype.bossRoar = function () {
    if (!this.ready) return;
    this._tone(120, 55, 0.9, 0.55, 'sawtooth');
    this._tone(80, 40, 1.0, 0.4, 'square', 0.05);
    this._noise(0.8, 220, 0.5, 0.35, 'lowpass');
};
H3.Audio.prototype.bossHit = function () { this._hit(0.6, 0.16, 500); };
H3.Audio.prototype.arrow = function () { this._noise(0.1, 3800, 2, 0.18, 'bandpass'); };
H3.Audio.prototype.qteOk = function () {
    this._tone(780, 780, 0.08, 0.3, 'square');
    this._tone(1170, 1170, 0.14, 0.28, 'square', 0.08);
};
H3.Audio.prototype.qteFail = function () { this._tone(300, 90, 0.5, 0.4, 'sawtooth'); };
H3.Audio.prototype.menuMove = function () { this._tone(520, 600, 0.05, 0.16, 'square'); };
H3.Audio.prototype.menuSelect = function () {
    this._tone(660, 660, 0.07, 0.22, 'square');
    this._tone(990, 990, 0.12, 0.2, 'square', 0.07);
};
H3.Audio.prototype.victory = function () {
    var notes = [523, 659, 784, 1046];
    for (var i = 0; i < notes.length; i++) this._tone(notes[i], notes[i], 0.5, 0.25, 'triangle', i * 0.16);
};
H3.Audio.prototype.defeat = function () {
    this._tone(330, 80, 1.2, 0.4, 'sawtooth');
    this._tone(165, 40, 1.4, 0.3, 'square', 0.1);
};

/* --- ambient looping music, one pattern per scene --- */
H3.Audio.prototype.startMusic = function (scene) {
    if (!this.ready || this.musicScene === scene) return;
    this.stopMusic(true);
    this.musicScene = scene;
    this.musicStep = 0;
    this.musicTimer = 0;
    var self = this;
    this.musicGain.gain.setTargetAtTime(0.5, this.ctx.currentTime, 1.5);
    this._musicLoop();
};

H3.Audio.prototype.stopMusic = function (immediate) {
    if (!this.ready) return;
    if (immediate) {
        this.musicGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.2);
    } else {
        this.musicGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.8);
    }
    this.musicScene = null;
    // stop the drone oscillator from the previous loop
    if (this._drone) {
        try {
            this._drone.osc.stop();
        } catch (e) { /* already stopped */ }
        this._drone = null;
    }
};

H3.Audio.prototype._musicLoop = function () {
    if (!this.ready || this.musicScene === null) return;
    var self = this;
    var scales = {
        village:  [220.0, 261.6, 329.6, 392.0, 440.0],
        bamboo:   [196.0, 246.9, 293.7, 369.9, 440.0],
        temple:   [174.6, 220.0, 261.6, 329.6, 392.0],
        boss:     [146.8, 185.0, 220.0, 293.7, 349.2]
    };
    var scale = scales[this.musicScene] || scales.village;
    var ctx = this.ctx;

    // drone (stop any leftover drone from a previous loop)
    if (this._drone) {
        try { this._drone.osc.stop(); } catch (e) { /* noop */ }
    }
    var drone = ctx.createOscillator();
    drone.type = 'triangle';
    drone.frequency.value = scale[0] / 2;
    var dg = ctx.createGain();
    dg.gain.value = 0.07;
    drone.connect(dg); dg.connect(this.musicGain);
    drone.start();
    this._drone = { osc: drone, gain: dg };

    function tick() {
        if (!self.ready || self.musicScene === null) return;
        var step = self.musicStep;
        var s = scale[step % scale.length];
        var oct = step % 8 < 4 ? 1 : 2;
        var osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = s * oct;
        var g = ctx.createGain();
        var t = ctx.currentTime;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.12, t + 0.3);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
        osc.connect(g); g.connect(self.musicGain);
        osc.start(t);
        osc.stop(t + 1.8);
        if (step % 4 === 0) {
            // soft taiko pulse
            var n = self._noise(0.25, 120, 0.7, 0.25, 'lowpass');
            if (n) n.g.gain.gain.setTargetAtTime(0.0001, t, 0.2);
        }
        self.musicStep++;
        self.musicTimer = setTimeout(tick, 850);
    }
    tick();
};
