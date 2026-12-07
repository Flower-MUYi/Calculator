const { test } = require('node:test');
const assert = require('node:assert/strict');

const graph = import('../grapher.js');

function classList() {
    const values = new Set();
    return {
        add: (...names) => names.forEach(name => values.add(name)),
        remove: (...names) => names.forEach(name => values.delete(name)),
        contains: name => values.has(name),
        toggle(name, force = !values.has(name)) {
            if (force) values.add(name); else values.delete(name);
            return force;
        },
    };
}

class MockCanvas extends EventTarget {
    constructor() {
        super();
        this.classList = classList();
        this.captured = new Set();
    }
    getBoundingClientRect() {
        return { left: 35, top: 120, width: 320, height: 240, right: 355, bottom: 360 };
    }
    setPointerCapture(id) { this.captured.add(id); }
    hasPointerCapture(id) { return this.captured.has(id); }
    releasePointerCapture(id) { this.captured.delete(id); }
    send(type, id, x, y, pointerType = 'touch') {
        const { left, top } = this.getBoundingClientRect();
        const event = new Event('pointer' + type, { cancelable: true });
        Object.assign(event, { pointerId: id, pointerType, isPrimary: id === 1, button: type === 'move' ? -1 : 0,
            buttons: type === 'up' || type === 'cancel' ? 0 : 1, clientX: left + x, clientY: top + y });
        this.dispatchEvent(event);
        if (type === 'up' || type === 'cancel') this.releasePointerCapture(id);
    }
}

async function fixture() {
    const { InteractiveGrapher } = await graph;
    const canvas = new MockCanvas();
    const buttons = new Map();
    const g = Object.assign(Object.create(InteractiveGrapher.prototype), {
        width: 320, height: 240, dpr: 2,
        view: { cx: 0, cy: 0, sx: 40, sy: 40 },
        plotData: {
            layers: [{ id: 'root-layer', fn: x => x - 1.25, name: '一次曲线', color: '#38bdf8' }],
            points: [{ layerId: 'root-layer', x: 1.25, y: 0, name: '测试实根',
                latex: '(1.25, 0)', note: '实根说明' }],
            areas: [],
        },
        canvas,
        container: {
            querySelector(selector) {
                if (!buttons.has(selector)) buttons.set(selector, new EventTarget());
                return buttons.get(selector);
            },
        },
        tooltip: { style: { display: 'none' }, innerHTML: '', offsetWidth: 100, offsetHeight: 60 },
        readout: { classList: classList(), innerHTML: '' },
        pointers: new Map(),
        pinch: null,
        isDragging: false,
        requestRender() {},
        refreshIntersections() {},
    });
    g.initEvents();
    const point = () => [g.mathToScreenX(1.25), g.mathToScreenY(0)];
    const viewport = () => [g.screenToMathX(0), g.screenToMathX(320), g.screenToMathY(0), g.screenToMathY(240)];
    const tap = ([x, y]) => { canvas.send('down', 1, x, y); canvas.send('up', 1, x, y); };
    return { canvas, g, point, viewport, tap };
}

function assertPointShown(tooltip) {
    assert.equal(tooltip.style.display, 'block', 'a touch tap should open the point details');
    assert.match(tooltip.innerHTML, /测试实根/);
    assert.match(tooltip.innerHTML, /实根说明/);
    assert.match(tooltip.innerHTML, /1\.25/);
}

test('a touch tap displays a visible feature point on the existing canvas', async () => {
    const { canvas, g, point, tap, viewport } = await fixture();
    const before = viewport();
    tap(point());
    assertPointShown(g.tooltip);
    canvas.send('leave', 1, ...point()); // Mobile browsers may emit this after touch release.
    assertPointShown(g.tooltip);
    assert.deepEqual(viewport(), before);
});

test('a slightly off-center finger can still activate a visible point', async () => {
    const { g, point, tap } = await fixture();
    const [x, y] = point();
    tap([x + 14, y]);
    assertPointShown(g.tooltip);
});

test('a touch tap on empty graph space dismisses the details', async () => {
    const { canvas, g, point, tap, viewport } = await fixture();
    canvas.send('move', 1, ...point(), 'mouse');
    assertPointShown(g.tooltip); // Independently established via the existing mouse hover path.
    const before = viewport();
    tap([20, 20]);
    assert.equal(g.tooltip.style.display, 'none');
    assert.deepEqual(viewport(), before);
});

test('a few pixels of finger jitter remain a tap, not a pan', async () => {
    const { canvas, g, point, viewport } = await fixture();
    const before = viewport();
    const [x, y] = point();
    canvas.send('down', 1, x, y);
    canvas.send('move', 1, x + 2, y + 2);
    assert.deepEqual(viewport(), before, 'small movement should not move the viewport');
    canvas.send('up', 1, x + 2, y + 2);
    assertPointShown(g.tooltip);
    assert.deepEqual(viewport(), before);
});

test('a drag past the tap threshold pans and does not open point details on release', async () => {
    const { canvas, g, point, viewport } = await fixture();
    const before = viewport();
    const [x, y] = point();
    canvas.send('down', 1, x, y);
    canvas.send('move', 1, x + 24, y + 16);
    canvas.send('up', 1, x + 24, y + 16);
    const after = viewport();
    assert.ok(after[0] < before[0], 'the horizontal drag should pan right');
    assert.ok(after[2] > before[2], 'the vertical drag should pan down');
    assert.equal(g.tooltip.style.display, 'none', 'a drag release must not activate a point');
});

test('a two-finger pinch zooms without turning the last lift into a tap', async () => {
    const { canvas, g, point, viewport } = await fixture();
    const [x, y] = point();
    const [left, right] = viewport();
    canvas.send('down', 1, x, y);
    canvas.send('down', 2, x + 50, y);
    canvas.send('move', 2, x + 60, y);
    canvas.send('up', 2, x + 60, y);
    canvas.send('up', 1, x, y);
    const [newLeft, newRight] = viewport();
    assert.ok(newRight - newLeft < right - left, 'a pinch outward should zoom in');
    assert.equal(g.tooltip.style.display, 'none');
});

test('a cancelled finger never opens details; a fresh valid tap still works', async () => {
    const { canvas, g, point, tap } = await fixture();
    const [x, y] = point();
    canvas.send('down', 1, x, y);
    canvas.send('cancel', 1, x, y);
    assert.equal(g.tooltip.style.display, 'none');
    tap([x, y]);
    assertPointShown(g.tooltip);
});

