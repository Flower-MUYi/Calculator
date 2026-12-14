const { test } = require('node:test');
const assert = require('node:assert/strict');

async function createPlot() {
    const { SurfacePlot } = await import('../surface.js');
    const plot = Object.create(SurfacePlot.prototype);
    plot.play = { setAttribute() {} };
    plot.update = () => {};
    return plot;
}

test('the plotted surface uses the stated domain and reuses samples during view changes', async () => {
    const plot = await createPlot();
    let calls = 0;
    const plane = (x,y) => { calls++; return x + y; };
    plot.setData(plane);
    const samples = calls;
    assert.ok(plot.mesh.length > 0);
    assert.equal(plot.vertices[0].x, -Math.PI);
    assert.equal(plot.vertices.at(-1).y, Math.PI);
    const angle = plot.angle;
    plot.zoom(2);
    plot.angle += .25;
    plot.spin(true);
    plot.setData(plane);
    assert.equal(plot.scale, 2);
    plot.reset();
    assert.equal(plot.angle, angle);
    assert.equal(plot.scale, 1);
    assert.equal(plot.playing, false);
    assert.equal(calls, samples);
});

test('the surface mesh does not bridge a missing line or an abrupt step', async () => {
    const plot = await createPlot();
    for (const [f,side] of [
        [(x,y) => x/y, p => p.y > 0],
        [x => x < .03 ? 0 : 1, p => p.x < .03]
    ]) {
        plot.setData(f);
        assert.ok(plot.mesh.length);
        for (const { corners } of plot.mesh) {
            assert.ok(corners.every(p => Number.isFinite(p.z)));
            assert.ok(corners.every(p => side(p) === side(corners[0])));
        }
    }
});

test('a new empty or out-of-range surface clears all old geometry', async () => {
    const plot = await createPlot();
    for (const f of [null, () => NaN, x => x * 5e307]) {
        plot.setData(() => 2);
        assert.ok(plot.mesh.length);
        plot.setData(f);
        assert.equal(plot.mesh.length, 0);
        assert.equal(plot.vertices.length, 0);
    }
});
