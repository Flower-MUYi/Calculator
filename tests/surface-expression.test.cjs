const { test } = require('node:test');
const assert = require('node:assert/strict');
const parser = import('../surface-expression.js');

// MathLive 0.111.4 + Compute Engine emit these forms for z=sin(x)cos(y) and z=x²-y².
test('explicit two-variable waves and saddles provide a callable surface and sections', async () => {
    const { parseSurface } = await parser;
    const wave = parseSurface(['Equal', 'z', ['Multiply', ['Sin', 'x'], ['Cos', 'y']]]);
    assert.ok(Math.abs(wave.fn(Math.PI / 2, Math.PI) + 1) < 1e-12);
    assert.match(wave.latex, /^z=.*\\sin.*\\cos/);
    const saddle = parseSurface(['Equal', 'z', ['Add', ['Power', 'x', 2], ['Negate', ['Power', 'y', 2]]]]);
    assert.equal(saddle.fn(1, 2), -3);
    assert.equal(saddle.steps.length, 3);
    assert.match(saddle.steps[1].latex, /x=0.*=-y\^\{2\}/);
    assert.match(saddle.steps[2].latex, /y=0.*=x\^\{2\}/);
});

test('unrelated equations and unsupported operators fall back to the existing router', async () => {
    const { parseSurface } = await parser;
    const sum = ['Add', 'x', 'y'];
    for (const ast of [
        null, 0, sum, ['Equal', 'z', 3], ['Equal', 'z', 'x'], ['Equal', 'z', 'y'],
        ['Equal', 'y', sum], ['Equal', sum, 'z'], ['Equal', 'z', sum, 0],
        ['Equal', 'z', ['Add', sum, 'a']], ['Equal', 'z', ['Multiply', 'z', sum]],
        ['Equal', 'z', ['Unknown', sum]], ['Equal', 'z', ['Divide', sum]],
        ['Equal', 'z', ['Multiply', 'ImaginaryUnit', sum]],
        ['Equal', 'z', ['Integrate', sum, 'x']]
    ]) assert.equal(parseSurface(ast), null, JSON.stringify(ast));
});

test('invalid ordinates return NaN and undefined cross-sections are omitted', async () => {
    const { parseSurface } = await parser;
    const ratio = parseSurface(['Equal', 'z', ['Divide', 'x', 'y']]);
    assert.equal(ratio.fn(2, 4), .5);
    assert.ok(Number.isNaN(ratio.fn(1, 0)));
    assert.equal(ratio.steps.length, 2);
    assert.match(ratio.steps[1].latex, /x=0.*D_f/);
    const singular = parseSurface(['Equal', 'z', ['Divide', 1, ['Multiply', 'x', 'y']]]);
    assert.equal(singular.fn(-2, 4), -.125);
    assert.match(singular.steps[1].latex, /dom/);
    const hemisphere = parseSurface(['Equal', 'z', ['Sqrt', ['Subtract', 1, ['Add', ['Square', 'x'], ['Square', 'y']]]]]);
    assert.equal(hemisphere.fn(0, 0), 1);
    assert.ok(Number.isNaN(hemisphere.fn(2, 0)));
});
