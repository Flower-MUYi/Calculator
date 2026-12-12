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
                subs(bindings) {
                    function replace(a) {
                        return Array.isArray(a) ? [a[0],...a.slice(1).map(replace)] : bindings[a] ?? a;
                    }
                    return ce.box(replace(json));
                },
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

test('closed conics use one layer and retain both ordinates and axis contacts', async () => {
    const {plotData} = await route(['Equal',['Add',['Power','x',2],['Power','y',2]],9]);
    assert.equal(plotData.layers.length,1);
    assert.deepEqual(plotData.layers[0].values(0),[3,-3]);
    assert.deepEqual(plotData.layers[0].values(3),[0]);
    assert.equal(plotData.points.length,4);
    const {computeSmartView} = await import('../grapher.js');
    const view = computeSmartView(plotData,330,450);
    assert.equal(view.sx,view.sy);
});

test('partial fractions preserve coefficients for non-monic denominators', async () => {
    const math = await MC;
    const F = math.compileAST(math.integrateRational([1],[-8,0,2]).ast,'x');
    for (const x of [-3,0,1,5]) {
        const derivative=(F(x+1e-5)-F(x-1e-5))/2e-5;
        assert.ok(Math.abs(derivative-1/(2*x*x-8))<1e-8);
    }
});

test('automatic trig substitutions differentiate back to the integrand', async () => {
    for (const sign of [-1,1]) {
        const root=['Sqrt',['Add',9,['Multiply',sign,['Power','x',2]]]];
        for (const integrand of [root, ['Divide',1,root]]) {
            const output=await route(['Integrate',integrand,'x']);
            assert.ok(output.steps.some(s=>s.title.includes('三角代换')));
            const [f,F]=output.plotData.layers;
            for (const x of [-2,0,1.3]) {
                assert.ok(Math.abs((F.fn(x+1e-5)-F.fn(x-1e-5))/2e-5-f.fn(x))<1e-7);
            }
        }
    }
});

test('definite integration does not silently discard a non-real subinterval', async () => {
    const expr=['Sqrt',['Subtract',4,['Power','x',2]]];
    const output=await route(['Integrate',expr,['Limits','x',0,3]]);
    assert.match(output.resultLatex,/无法在此区间/);
});

test('automatic limits use a vanishing bound or the conjugate', async () => {
    const oscillation=['Multiply',['Power','x',2],['Cos',['Divide',1,'x']]];
    const radical=['Divide',['Add',['Sqrt',['Add','x',4]],-2],'x'];
    for (const [expr,method,value] of [[oscillation,'夹逼',0],[radical,'有理化',.25]]) {
        const output=await route(['Limit',['Function',expr,'x'],0]);
        assert.ok(output.steps.some(s=>s.title.includes(method)),output.resultLatex);
        assert.equal(output.plotData.points[0].y,value);
    }
});

test('second substitution returns a primitive in the original variable', async () => {
    const expr=['Divide',1,['Add',1,['Sqrt',['Add',['Multiply',3,'x'],1]]]];
    const output=await route(['Integrate',expr,'x']);
    assert.ok(output.steps.some(s=>s.title.includes('第二类换元')));
    const [f,F]=output.plotData.layers;
    for (const x of [0,1,3]) {
        assert.ok(Math.abs((F.fn(x+1e-5)-F.fn(x-1e-5))/2e-5-f.fn(x))<1e-7);
    }
});

test('structured primitives agree with independent quadrature including across half-angle cuts', async () => {
    const x='x', sq=['Power',x,2];
    const cases=[
        [['Multiply',['Power',x,3],['Power','ExponentialE',['Multiply',2,x]],['Cos',['Multiply',3,x]]],-1,1],
        [['Multiply',['Add',sq,3],['Power','ExponentialE',['Negate',x]],['Sin',['Add',['Multiply',2,x],1]]],-1,2],
        [['Power',['Add',sq,4],-3],-2,3],
        [['Divide',['Add',['Multiply',2,x],5],['Power',['Add',sq,['Multiply',2,x],5],4]],-2,2],
        ...[-1,0,1].map(c=>[['Divide',1,['Add',['Power',x,4],['Multiply',c,sq],1]],-3,2]),
        [['Divide',['Add',['Power',x,5],['Multiply',3,sq],-1],['Sqrt',['Add',sq,['Multiply',2,x],5]]],-1,2],
        [['Divide',['Power',x,4],['Sqrt',['Subtract',16,sq]]],-2,3],
        [['Divide',1,['Add',2,['Cos',x]]],-2*Math.PI,4*Math.PI],
        [['Divide',1,['Add',4,['Multiply',-3,['Sin',['Multiply',2,x]]]]],-4,7]
    ];
    for(const [expr,a,b] of cases) {
        const output=await route(['Integrate',expr,x]);
        const [f,F]=output.plotData.layers;
        assert.ok(F,JSON.stringify(expr));
        const N=4096,h=(b-a)/N;
        let sum=f.fn(a)+f.fn(b);
        for(let i=1;i<N;i++) sum+=(i%2 ? 4 : 2)*f.fn(a+i*h);
        assert.ok(Math.abs(F.fn(b)-F.fn(a)-h*sum/3)<1e-8,JSON.stringify(expr));
    }
});

test('rational coefficients survive formatting even above the decimal recognition limit',async()=>{
    const math=await MC;
    assert.equal(math.astToLatex(['Add',['Multiply',['Rational',-15,2048],'x'],1]),'-\\frac{15x}{2048} + 1');
});

test('explicit functions distinguish variables, constants and periodic phases',async()=>{
    const regular=await route(['Equal','y',['Subtract',['Power','x',2],9]]);
    assert.ok(regular.steps.some(s=>s.title.includes('交点')));
    const wave=await route(['Equal','y',['Sin',['Multiply',1200,'x']]]);
    assert.equal(wave.plotData.layers[0].fn.frequencyBound(1),1200);
    assert.ok(wave.steps.some(s=>s.title.includes('最小正周期')));
});

test('linear trigonometric equations give the entire family of solutions', async()=>{
    const phase=['Multiply',200,'x'];
    for (const rhs of [0,['Cos',phase]]) {
        const out=await route(['Equal',['Sin',phase],rhs]);
        assert.ok(out.resultLatex.includes('k\\in\\mathbb Z'));
        assert.equal(out.plotData.layers.length,rhs ? 2 : 1);
    }
});

test('improper integrals require separate endpoint and tail tests',async()=>{
    const x='x', inf='PositiveInfinity', sin=['Sin',x], square=['Power',x,2];
    const definite=(f,l=0,u=inf)=>route(['Integrate',f,['Limits',x,l,u]]);
    for (const [expr,l,u] of [[sin], [['Divide',sin,square]], [['Divide',1,x],-1,1],
        [['Divide',x,['Add',1,square]]], [['Power',['Add',x,-2],-2]], [['Divide',1,['Multiply',x,['Ln',x]]],2]]) {
        assert.match((await definite(expr,l,u)).resultLatex,/发散/);
    }
    const dirichlet=await definite(['Divide',sin,x]);
    assert.equal(dirichlet.resultLatex,'\\frac{\\pi}{2}');
    assert.ok(dirichlet.steps.some(s=>s.title.includes('条件收敛')));
    assert.equal((await definite(['Divide',['Power',sin,2],square])).resultLatex,'\\frac{\\pi}{2}');
    assert.match((await definite(['Divide',['Power',x,3],['Add',['Power','ExponentialE',x],-1]])).resultLatex,/15/);
    assert.match((await definite(['Sin',square])).steps.map(s=>s.title).join(''),/菲涅耳/);
    assert.match((await definite(['Sin',['Power',x,3]])).resultLatex,/尚未确定/);
});

test('special primitives identify normalization and logarithmic singularities',async()=>{
    for (const [expr,name] of [
        [['Power','ExponentialE',['Negate',['Power','x',2]]],'erf'],
        [['Power','ExponentialE',['Power','x',2]],'erfi'],
        [['Divide',['Ln',['Add',1,'x']],'x'],'Li'],
        [['Divide',['Cos','x'],'x'],'Ci'],
        [['Divide',['Power','ExponentialE','x'],'x'],'Ei']
    ]) assert.ok((await route(['Integrate',expr,'x'])).resultLatex.includes(name));
});

test('unit upper bounds survive formula cleanup',async()=>{
    const {tidyLatex}=await solvers;
    assert.equal(tidyLatex('\\int_{0}^{1} f(x)\\,dx'),'\\int_{0}^{1} f(x)\\,dx');
    const out=await route(['Integrate',['Power','x',-0.99],['Limits','x',0,1]]);
    assert.ok(out.steps[0].latex.includes('^{1}'));
});
