const { test } = require('node:test');
const assert = require('node:assert/strict');
const graph = import('../grapher.js');

class RecordingPath {
    constructor() { this.commands = []; }
    moveTo(x, y) { this.commands.push(['M', x, y]); }
    lineTo(x, y) { this.commands.push(['L', x, y]); }
}
globalThis.Path2D = RecordingPath;

async function fixture(fns, view = {}) {
    const { InteractiveGrapher } = await graph;
    const g = Object.create(InteractiveGrapher.prototype);
    const strokes = [];
    Object.assign(g, {
        width: 320,
        height: 240,
        view: { cx: 0, cy: 0, sx: 40, sy: 40, ...view },
        plotData: { layers: fns.map((fn, index) => ({ fn, color: '#38bdf8', label: String(index) })), points: [], areas: [] },
        ctx: { save() {}, restore() {}, setLineDash() {}, stroke(path) { strokes.push(path); } }
    });
    return { g, strokes };
}

function crosses(commands, x) {
    return commands.some((command, i) => command[0] === 'L' && commands[i - 1]?.[1] < x && x < command[1]);
}

test('a visible step is not connected by a false vertical stroke', async () => {
    const at = 0.137;
    const { g, strokes } = await fixture([x => x < at ? -1 : 1]);
    g.drawLayers(1);
    const commands = strokes.at(-1).commands;
    assert.ok(commands.some(c => c[0] === 'L'));
    assert.equal(crosses(commands, g.x2s(at)), false);
});

test('an offset pole is not crossed during quick and settled drawing', async () => {
    const at = 0.137;
    const { g, strokes } = await fixture([x => 0.001 / (x - at)]);
    for (const dragging of [true, false]) {
        g.isDragging = dragging;
        g.drawLayers(1);
        const commands = strokes.at(-1).commands;
        assert.ok(commands.some(c => c[0] === 'L'));
        assert.equal(crosses(commands, g.x2s(at)), false);
    }
});

test('a steep continuous line remains visible across the viewport', async () => {
    const { g, strokes } = await fixture([x => 500 * (x - 0.137)]);
    g.drawLayers(1);
    const commands = strokes.at(-1).commands;
    assert.ok(crosses(commands, g.x2s(0.137)));
});

test('hover-only redraws reuse curve samples; changes of view resample', async () => {
    let calls = 0;
    const { g } = await fixture([x => { calls++; return Math.sin(x); }]);
    g.drawLayers(1);
    const first = calls;
    assert.ok(first > 0);
    g.hoveredCurve = { layer: g.plotData.layers[0] };
    g.drawLayers(1);
    assert.equal(calls, first);
    g.view.sx *= 2;
    g.drawLayers(1);
    assert.ok(calls > first);
});

test('animated and ordinary redraw requests share one frame', async () => {
    const { g } = await fixture([]);
    const realRaf = globalThis.requestAnimationFrame;
    const queue = [];
    globalThis.requestAnimationFrame = cb => (queue.push(cb), queue.length);
    try {
        let renders = 0;
        g.render = () => renders++;
        g.refreshIntersections = () => {};
        g.viewAnim = { t0: 0, dur: 100, from: { ...g.view }, to: { ...g.view, sx: 80, sy: 80 } };
        g.requestRender();
        g.startLoop();
        g.requestRender();
        assert.equal(queue.length, 1);
        queue.shift()(50);
        assert.equal(renders, 1);
        assert.equal(queue.length, 1);
        queue.shift()(100);
        assert.equal(renders, 2);
        assert.equal(queue.length, 0);
        assert.ok(Math.abs(g.view.sx - 80) < 1e-9);
    } finally { globalThis.requestAnimationFrame = realRaf; }
});

test('immediate fit cannot be overwritten by a prior zoom animation', async () => {
    const { g } = await fixture([x => x * x]);
    g.requestRender = () => {};
    g.refreshIntersections = () => {};
    g.viewAnim = { t0: 0, dur: 200, from: { ...g.view }, to: { ...g.view, sx: 80 } };
    g.autoFit(false);
    assert.equal(g.viewAnim, null);
});

test('step crossings are excluded while steep, real intersections remain', async () => {
    const at = 0.137;
    const { g } = await fixture([x => x < at ? -1 : 1, () => 0]);
    g.detectIntersections();
    assert.equal(g.detectedIntersections.length, 0);
    g.plotData.layers[0].fn = x => 500 * (x - at);
    g.detectIntersections();
    assert.equal(g.detectedIntersections.length, 1);
    assert.ok(Math.abs(g.detectedIntersections[0].x - at) < 1e-6);
});

test('wheel zoom keeps its cursor anchor', async () => {
    const { g } = await fixture([x => x], { cx: 1, cy: -2, sx: 24, sy: 36 });
    g.requestRender = () => {};
    g.refreshIntersections = () => {};
    const x = g.s2x(63), y = g.s2y(91);
    g.setZoomAt(63, 91, 61, 94);
    assert.ok(Math.abs(g.s2x(63) - x) < 1e-12);
    assert.ok(Math.abs(g.s2y(91) - y) < 1e-12);
});

test('a single curve gets axis markers even at off-grid tangencies', async () => {
    const { g } = await fixture([x => (x - .137)**2]);
    g.detectIntersections();
    assert.equal(g.axisPoints.length, 2);
    assert.ok(g.axisPoints.some(p=>p.x===0 && p.y===.137**2));
    assert.ok(g.axisPoints.some(p=>Math.abs(p.x-.137)<1e-7 && !p.y));
    g.plotData.layers[0].visible=false;
    g.detectIntersections();
    assert.deepEqual(g.getVisiblePoints(), []);
});

test('intersections include tangencies and exclude poles', async () => {
    const { g } = await fixture([x=>1+(x-.137)**2, ()=>1]);
    g.detectIntersections();
    assert.equal(g.detectedIntersections.length,1);
    assert.ok(Math.abs(g.detectedIntersections[0].x-.137)<1e-7);
    g.plotData.layers = [{fn:x=>1/(x-.137)}];
    g.detectIntersections();
    assert.ok(!g.axisPoints.some(p=>p.y===0));
});
