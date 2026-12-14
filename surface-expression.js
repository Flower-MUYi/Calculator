import { astToLatex, compileAST, freeSymbols } from './mathcore.js';

// 保持入口狭窄，不把方程组、带参方程或绑定变量的算子当作显式曲面。
const unary = new Set([
    'Negate', 'Square', 'Sqrt', 'Abs', 'Exp', 'Ln', 'Lb', 'Sign', 'Floor', 'Ceil', 'Round',
    'Sin', 'Cos', 'Tan', 'Cot', 'Sec', 'Csc', 'Arcsin', 'Arccos', 'Arctan',
    'Sinh', 'Cosh', 'Tanh', 'Arsinh', 'Arcosh', 'Artanh'
]);
const binary = new Set(['Subtract', 'Divide', 'Power', 'Root', 'Rational', 'Mod', 'Arctan2']);

function supported(node) {
    if (!Array.isArray(node)) {
        return Number.isFinite(node) || ['x', 'y', 'Pi', 'ExponentialE', 'e', 'Half'].includes(node);
    }
    const [op, ...args] = node;
    const valid = unary.has(op) ? args.length === 1
        : binary.has(op) ? args.length === 2
        : op === 'Log' ? args.length === 1 || args.length === 2
        : ['Multiply', 'Add', 'Min', 'Max'].includes(op) && args.length >= 2;
    return valid && args.every(supported);
}

function replaceZero(node, name) {
    if (!Array.isArray(node)) return node === name ? 0 : node;
    return [node[0], ...node.slice(1).map(arg => replaceZero(arg, name))];
}

export function parseSurface(ast, ce) {
    if (!Array.isArray(ast) || ast.length !== 3 || ast[0] !== 'Equal' || ast[1] !== 'z') return null;
    const rhs = ast[2];
    if (!supported(rhs)) return null;
    const vars = freeSymbols(rhs);
    if (vars.size !== 2 || !vars.has('x') || !vars.has('y')) return null;

    let evaluate, formula;
    try {
        evaluate = compileAST(rhs, ['x', 'y']);
        formula = ce?.box(rhs).toLatex() ?? astToLatex(rhs);
    } catch {
        return null;
    }
    const fn = (x, y) => {
        const z = evaluate(x, y);
        return Number.isFinite(z) ? z : NaN;
    };
    const latex = 'z=' + formula;
    const steps = [{ title: '以二元函数的值作为曲面高度', latex: 'z=f(x,y)=' + formula }];

    // 采样只能证实截面非空。化简后仍须保留原定义域，例如 x/y 在 x=0 时不能取 y=0。
    for (const axis of ['x', 'y']) {
        const isX = axis === 'x';
        const section = t => isX ? fn(0, t) : fn(t, 0);
        if (![0, 1, -1, 0.5, -0.5, 2, -2, 4, -4].some(t => Number.isFinite(section(t)))) continue;
        const expr = replaceZero(rhs, axis);
        let value;
        try {
            const boxed = ce?.box(expr);
            value = (boxed?.simplify?.() ?? boxed)?.toLatex() ?? astToLatex(expr);
        } catch {
            // 截面无法化简时仍可呈现原曲面。
            continue;
        }
        const point = isX ? '(0,y)' : '(x,0)';
        steps.push({
            title: '在原定义域内求曲面与 ' + (isX ? 'yz' : 'xz') + ' 平面的交线',
            latex: axis + '=0,\\quad z=f' + point + '=' + value +
                (Number.isFinite(fn(0, 0)) ? '' : ',\\quad ' + point + '\\in D_f')
        });
    }
    if (steps.length === 1) {
        steps.push({
            title: '只绘制原函数有实数值的点',
            latex: 'S=\\{(x,y,f(x,y))\\mid (x,y)\\in\\operatorname{dom} f\\}'
        });
    }
    return { fn, latex, steps };
}
