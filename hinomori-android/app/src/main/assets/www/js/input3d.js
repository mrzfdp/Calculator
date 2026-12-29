/* Hinomori 3D - keyboard, virtual joystick and touch buttons */
window.H3 = window.H3 || {};

H3.Input = function (joystickLayer, canvas) {
    this.layer = joystickLayer;
    this.canvas = canvas;
    this.screenW = (typeof window.innerWidth === 'number') ? window.innerWidth : 1280;
    this.down = {};
    this._pressed = {};
    this.move = { x: 0, z: 0 };   // camera-space: x=right, z=forward(-1)
    this.dragDX = 0;               // accumulated camera-drag delta (consumed by game)

    var self = this;

    this.map = {
        ArrowLeft: 'left', KeyA: 'left',
        ArrowRight: 'right', KeyD: 'right',
        ArrowUp: 'forward', KeyW: 'forward',
        ArrowDown: 'back', KeyS: 'back',
        KeyJ: 'attack', KeyZ: 'attack',
        KeyK: 'dash', KeyX: 'dash',
        KeyL: 'guard', KeyC: 'guard',
        KeyF: 'jump', Space: 'jump',
        Escape: 'pause', KeyP: 'pause'
    };

    window.addEventListener('keydown', function (e) {
        var act = self.map[e.code];
        if (act) {
            if (!self.down[act]) self._pressed[act] = true;
            self.down[act] = true;
            if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].indexOf(e.code) !== -1) e.preventDefault();
        }
    }, { passive: false });
    window.addEventListener('keyup', function (e) {
        var act = self.map[e.code];
        if (act) self.down[act] = false;
    });
    window.addEventListener('blur', function () { self.down = {}; });

    this._keyboardMove = function () {
        var mx = 0, mz = 0;
        if (self.down.left) mx -= 1;
        if (self.down.right) mx += 1;
        if (self.down.forward) mz -= 1;
        if (self.down.back) mz += 1;
        return { x: mx, z: mz };
    };

    this._bindButtons();
    this._bindJoystick();
    this._bindDrag();
};

H3.Input.prototype._bindButtons = function () {
    var self = this;
    var buttons = document.querySelectorAll('[data-action]');
    Array.prototype.forEach.call(buttons, function (btn) {
        var act = btn.getAttribute('data-action');
        function press(e) {
            if (e) { e.preventDefault(); e.stopPropagation(); }
            if (!self.down[act]) self._pressed[act] = true;
            self.down[act] = true;
            btn.classList.add('active');
        }
        function release(e) {
            if (e) { e.preventDefault(); e.stopPropagation(); }
            self.down[act] = false;
            btn.classList.remove('active');
        }
        btn.addEventListener('pointerdown', press, { passive: false });
        btn.addEventListener('pointerup', release, { passive: false });
        btn.addEventListener('pointercancel', release, { passive: false });
        btn.addEventListener('pointerleave', release, { passive: false });
    });
};

H3.Input.prototype._bindJoystick = function () {
    var self = this;
    var base = null, knob = null, id = null;
    var cx = 0, cy = 0;

    function start(e) {
        if (id !== null) return;
        if (e.clientX > self.screenW * 0.45) return; // right side is camera-drag
        id = e.pointerId;
        var rect = self.layer.getBoundingClientRect();
        cx = e.clientX; cy = e.clientY;
        base = document.createElement('div');
        base.className = 'joy-base';
        knob = document.createElement('div');
        knob.className = 'joy-knob';
        base.appendChild(knob);
        base.style.left = (e.clientX - rect.left - 40) + 'px';
        base.style.top = (e.clientY - rect.top - 40) + 'px';
        self.layer.appendChild(base);
        move(e);
    }
    function move(e) {
        if (id === null || e.pointerId !== id) return;
        var dx = e.clientX - cx;
        var dy = e.clientY - cy;
        var len = Math.sqrt(dx * dx + dy * dy);
        var max = 46;
        if (len > max) { dx = dx / len * max; dy = dy / len * max; }
        if (knob) { knob.style.transform = 'translate(' + (dx) + 'px,' + (dy) + 'px)'; }
        var norm = Math.min(1, Math.sqrt(dx * dx + dy * dy) / max);
        self.move.x = dx / max;
        self.move.z = -dy / max; // up = forward
        if (norm < 0.12) { self.move.x = 0; self.move.z = 0; }
    }
    function end(e) {
        if (id === null || e.pointerId !== id) return;
        id = null;
        self.move.x = 0; self.move.z = 0;
        if (base && base.parentNode) base.parentNode.removeChild(base);
        base = null; knob = null;
    }
    window.addEventListener('pointerdown', start, { passive: false });
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', end, { passive: false });
    window.addEventListener('pointercancel', end, { passive: false });
};

H3.Input.prototype._bindDrag = function () {
    var self = this;
    var dragging = false, lastX = 0;
    this.canvas.addEventListener('pointerdown', function (e) {
        if (e.clientX < self.screenW * 0.45) return;
        dragging = true; lastX = e.clientX;
    });
    window.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        self.dragDX += (e.clientX - lastX);
        lastX = e.clientX;
    });
    window.addEventListener('pointerup', function () { dragging = false; });
};

H3.Input.prototype.isDown = function (act) { return !!this.down[act]; };

H3.Input.prototype.consume = function (act) {
    if (this._pressed[act]) { this._pressed[act] = false; return true; }
    return false;
};

H3.Input.prototype.getMove = function () {
    var k = this._keyboardMove();
    if (Math.abs(this.move.x) > 0.1 || Math.abs(this.move.z) > 0.1) return this.move;
    return k;
};
