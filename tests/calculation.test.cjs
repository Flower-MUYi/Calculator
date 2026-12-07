// Run with Node.js 22+: node --test tests/calculation.test.cjs
const assert = require('node:assert/strict');
const { test } = require('node:test');
const MC = import('../mathcore.js');
const normalize = import('../normalize.js');
const router = import('../router.js');
const solvers = import('../solvers.js');

// Browser-independent stand-in for the minimal CE box API used by these
// MathJSON cases. The route below is the same export used in calculator.html.
async function route(ast) {
    const { routeCalculation } = await router;
    const math = await MC;
    const ce = {
        box(json) {
            return {
                json,
                toLatex: () => math.astToLatex(json),
                simplify() { return this; },
                evaluate() { return this; }
            };
        }
    };
    return routeCalculation(ast, ce);
}

test('routes numeric zero as a real expression, not an empty input', async () => {
    const zero = await route(0);
    assert.equal(zero.resultLatex, '0');
    assert.equal(zero.type, '化简求值');
    assert.equal((await route(null)).resultLatex, '');
});

test('nonzero tiny values survive rational guessing and display formatting', async () => {
    const { toFrac, numAst, describeNumber } = await MC;
    const { normalizeLatex } = await normalize;
    assert.deepEqual(toFrac(0), { num: 0, den: 1 });
    assert.equal(toFrac(1e-12), null);
    assert.equal(numAst(-1e-12), -1e-12);
    assert.equal(describeNumber(1e-12).exact, false);
    for (const [input, expected] of [
        ['0.0000000123456789', '1.234568 \\times 10^{-8}'],
        ['\\frac{0.0000000123456789}{2}', '\\frac{1.234568 \\times 10^{-8}}{2}'],
        ['0.0000000123456789e2', '1.234568 \\times 10^{-6}']
    ]) {
        assert.equal(normalizeLatex(input), expected);
        assert.equal(normalizeLatex(expected), expected);
    }
});

test('display cleanup does not change a powered zero term into a power on its neighbor', async () => {
    const { normalizeLatex } = await normalize;
    const { tidyLatex } = await solvers;
    assert.equal(normalizeLatex('x+0^{2}'), 'x + 0^{2}');
    assert.equal(tidyLatex('x+0^{2}'), 'x+0^{2}');
    assert.equal(normalizeLatex('x\\cdot 1^{2}'), 'x\\cdot 1^{2}');
    assert.equal(normalizeLatex('x+0'), 'x');
});

test('numeric scan includes the final endpoint and an isolated exact root', async () => {
    const { scanRoots } = await MC;
    assert.deepEqual(scanRoots(x => x - 2, -2, 2, 20).roots, [2]);
    assert.deepEqual(scanRoots(x => Math.sqrt(-Math.abs(x)), -1, 1, 20).roots, [0]);
    assert.deepEqual(scanRoots(x => 1 / x, -1, 1, 20).roots, []);
});

test('numeric scan distinguishes tangent roots from nearby nonzero minima', async () => {
    const { scanRoots } = await MC;
    const roots = scanRoots(x => (x - 0.1234) ** 2, -1, 1, 100).roots;
    assert.equal(roots.length, 1);
    assert.ok(Math.abs(roots[0] - 0.1234) < 1e-9);
    assert.deepEqual(scanRoots(x => (x - 0.1234) ** 2 + 5e-8, -1, 1, 100).roots, []);
    assert.deepEqual(scanRoots(() => 1e-10, -1, 1, 10).roots, []);
});

test('weak inequalities retain equality intervals but not poles', async () => {
    const { solveSignIntervals, intervalsLatex } = await MC;
    assert.equal(intervalsLatex(solveSignIntervals(() => 0, '<=', [], [])), '(-\\infty, +\\infty)');
    assert.deepEqual(solveSignIntervals(() => 0, '<', [], []), []);
    const withHole = solveSignIntervals(x => x === 0 ? NaN : 0, '>=', [], [0]);
    assert.equal(withHole.length, 2);
    assert.equal(withHole[0].rc, false);
    assert.equal(withHole[1].lc, false);
    assert.match((await route(['LessEqual', 'x', 'x'])).resultLatex, /infty/);
});

test('finite-window inequalities verify boundaries and keep valid isolated endpoints', async () => {
    const { solveSignIntervals } = await MC;
    const window = { lo: 0, hi: 1 };
    const segment = solveSignIntervals(x => x * (1 - x), '>', [], [], [], window);
    assert.deepEqual(segment, [{ l: 0, r: 1, lc: false, rc: false }]);
    const isolated = solveSignIntervals(x => x - 1, '>=', [1], [], [], window);
    assert.deepEqual(isolated, [{ l: 1, r: 1, lc: true, rc: true, point: true }]);
});
