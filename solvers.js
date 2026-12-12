import { specialIntegral } from './special.js';
import { structuredPrimitive } from './primitives.js';
// solvers.js —— 现代全功能微积分、代数与微分方程分步推导引擎
import * as MC from './mathcore.js';

/**
 * 求解线性代数方程组 (高斯主元消去法)
 */
export function solveLinearSystem(matrix, vector) {
    if (!matrix || !vector || matrix.length === 0) return null;
    const N = vector.length;
    let m = matrix.map((row, i) => [...row, vector[i]]);

    for (let i = 0; i < N; i++) {
        let maxRow = i;
        for (let k = i + 1; k < N; k++) {
            if (Math.abs(m[k][i]) > Math.abs(m[maxRow][i])) maxRow = k;
        }
        const temp = m[i];
        m[i] = m[maxRow];
        m[maxRow] = temp;

        if (Math.abs(m[i][i]) < 1e-11) return null;

        for (let k = i + 1; k < N; k++) {
            const factor = m[k][i] / m[i][i];
            for (let j = i; j <= N; j++) m[k][j] -= factor * m[i][j];
        }
    }

    const ans = new Array(N).fill(0);
    for (let i = N - 1; i >= 0; i--) {
        let sum = 0;
        for (let j = i + 1; j < N; j++) sum += m[i][j] * ans[j];
        ans[i] = (m[i][N] - sum) / m[i][i];
    }
    return ans.map(val => Math.abs(Math.round(val) - val) < 1e-9 ? Math.round(val) : val);
}

export function gcd(a, b) {
    a = Math.abs(Math.round(a));
    b = Math.abs(Math.round(b));
    while (b) { const t = b; b = a % b; a = t; }
    return a || 1;
}

/**
 * 连分数浮点数转精确有理分式表示
 */
export function toRational(val, tolerance = 1e-6) {
    if (typeof val !== 'number' || isNaN(val) || !isFinite(val)) {
        return { num: 0, den: 1, latex: '0', ast: 0, isInt: true };
    }
    if (Number.isInteger(val) || Math.abs(Math.round(val) - val) < 1e-9) {
        const rounded = Math.round(val);
        return { num: rounded, den: 1, latex: `${rounded}`, ast: rounded, isInt: true };
    }

    let h1 = 1, h2 = 0, k1 = 0, k2 = 1;
    let b = Math.abs(val);
    let iterations = 0;

    do {
        let a = Math.floor(b);
        let aux = h1; h1 = a * h1 + h2; h2 = aux;
        aux = k1; k1 = a * k1 + k2; k2 = aux;
        const diff = b - a;
        if (Math.abs(diff) < 1e-12) break;
        b = 1 / diff;
        iterations++;
    } while (Math.abs(Math.abs(val) - h1 / k1) > tolerance && k1 < 100000 && iterations < 20);

    let num = Math.sign(val) * h1, den = k1;
    const g = gcd(num, den);
    num /= g; den /= g;

    if (den === 1) return { num, den: 1, latex: `${num}`, ast: num, isInt: true };
    const signStr = num < 0 ? '-' : '';
    return {
        num, den,
        latex: `${signStr}\\frac{${Math.abs(num)}}{${den}}`,
        ast: ['Rational', num, den],
        isInt: false
    };
}

/**
 * 清理并美化 LaTeX 符号串
 */
export function cleanMathLatex(latexStr) {
    if (typeof latexStr !== 'string') return String(latexStr || '');
    let str = latexStr;

    // 格式化三角函数高次幂形式 \sin(x)^2 -> \sin^2(x)
    const funcs = 'sin|cos|tan|cot|sec|csc|sinh|cosh|tanh|coth|arcsin|arccos|arctan';
    const wrappedPattern = new RegExp(`\\\\left\\(\\s*\\\\(${funcs})\\s*(\\\\left\\([\\s\\S]*?\\\\right\\)|\\([^()]*\\)|\\{[^{}]*\\})\\s*\\\\right\\)\\s*\\^\\s*(\\{[^{}]+\\}|[0-9a-zA-Z]+)`, 'g');
    str = str.replace(wrappedPattern, (m, fn, arg, exp) => `\\${fn}^${exp.startsWith('{') ? exp : `{${exp}}`}${arg}`);

    const directPattern = new RegExp(`\\\\(${funcs})\\s*(\\\\left\\([\\s\\S]*?\\\\right\\)|\\([^()]*\\)|\\{[^{}]*\\})\\s*\\^\\s*(\\{[^{}]+\\}|[0-9a-zA-Z]+)`, 'g');
    str = str.replace(directPattern, (m, fn, arg, exp) => `\\${fn}^${exp.startsWith('{') ? exp : `{${exp}}`}${arg}`);

    // 清理多余符号和正负号重叠
    str = str.replace(/\+\s*-/g, '- ')
             .replace(/-\s*-/g, '+ ')
             .replace(/\\left\(\s*\\right\)/g, '')
             .replace(/(?<![0-9.])1(?=\\ln)/g, '')
             .replace(/(?<![0-9.])1(?=\\pi)/g, '');

    return tidyLatex(str);
}

/**
 * 统一整理 LaTeX 书写习惯：去掉 x^{1}、1·x、+0，负号提到分式前，规整空白
 */
export function tidyLatex(str) {
    let t = str;
    for (let i = 0; i < 2; i++) {
        t = t
            .replace(/(?<![0-9.\w\\{^_])1\s*(?:\\cdot\s*)?(?=(?:[a-zA-Z]\b|\\(?:sin|cos|tan|cot|sec|csc|ln|log|pi|exp|sqrt|frac|arctan|arcsin|arccos|mathrm)))/g, '')
            .replace(/\\frac\{-([^{}]+)\}\{([^{}]+)\}/g, '-\\frac{$1}{$2}')
            .replace(/\s*\+\s*0(?=\s*(?:$|[+\-=,;)\]}&]|\\(?:quad|qquad|right|end)\b|\\\\))/g, '')
            .replace(/^0\s*\+\s*/, '')
            .replace(/\+\s*-/g, '- ')
            .replace(/-\s*-/g, '+ ')
            .replace(/\(\s*\)/g, '');
    }
    // 上下标一律加花括号：x^2 → x^{2}，a_1 → a_{1}（不处理 \text{...} 内部）
    t = t.split(/(\\text\{[^{}]*\})/).map((seg, i) => i % 2 ? seg : seg
        .replace(/([\^_])(?!\{)(\\[A-Za-z]+|[A-Za-z0-9])/g, '$1{$2}')).join('');
    // \int \left(单项\right) d → \int 单项 \, d（括号内没有顶层加减号时不需要括号）
    t = unwrapIntegralParens(t);
    // 独立的正数不需要括号：\left(2\right)y → 2y（函数调用 f(2) 保持不变）
    t = t.replace(/(?<![A-Za-z}\)])\\left\((\d+(?:\.\d+)?)\\right\)/g, '$1');
    // 无效数值统一显示
    t = t.replace(/\\(?:operatorname|mathrm|text)\{\s*(?:NaN|Nothing|Undefined)\s*\}|\bNaN\b/g, '\\text{无定义}')
         .replace(/\\tilde\{?\\infty\}?|\\operatorname\{ComplexInfinity\}/g, '\\infty');
    return t.replace(/[ \t]{2,}/g, ' ').trim();
}

function unwrapIntegralParens(str) {
    const key = '\\int \\left(';
    let out = '', i = 0;
    while (i < str.length) {
        const at = str.indexOf(key, i);
        if (at < 0) { out += str.slice(i); break; }
        out += str.slice(i, at);
        let j = at + key.length, depth = 1, braces = 0, top = false;
        const start = j;
        while (j < str.length && depth > 0) {
            if (str.startsWith('\\left(', j)) { depth++; j += 6; continue; }
            if (str.startsWith('\\right)', j)) { depth--; if (depth === 0) break; j += 7; continue; }
            const ch = str[j];
            if (ch === '{') braces++; else if (ch === '}') braces--;
            else if ((ch === '+' || ch === '-') && braces === 0 && depth === 1 && j > start) top = true;
            j++;
        }
        const inner = str.slice(start, j);
        const after = str.slice(j + 7);
        if (depth === 0 && !top && /^\s*d/.test(after)) { out += `\\int ${inner} \\,`; i = j + 7; }
        else { out += key; i = at + key.length; }
    }
    return out;
}

/** 结果若含 π、根式、对数、分数等精确形式，附上近似小数，便于对照 */
export function withApprox(latex, value) {
    if (typeof value !== 'number' || !isFinite(value) || /\\approx|\\text|\\infty/.test(latex)) return latex;
    if (Math.abs(value - Math.round(value)) < 1e-9) return latex;
    if (!/\\(?:pi|sqrt|ln|frac)|(?:^|[^a-zA-Z\\])e(?:[^a-zA-Z]|$)/.test(latex)) return latex;
    return `${latex} \\approx ${Number(value.toPrecision(6))}`;
}

/**
 * 标题美化：去掉“步骤 N:”前缀（界面自带编号），并把标题中的 LaTeX 片段用 $...$ 包裹，供页面用 KaTeX 渲染
 */
export function prettifyTitle(title) {
    let t = String(title || '').replace(/^\s*步骤\s*\d+\s*[:：]\s*/, '').replace(/^[⚠️✅❗\s]+/u, '').replace(/[：:。.；;\s]+$/u, '').replace(/\s{2,}/g, ' ');
    if (t.includes('$')) return t;
    return t.replace(/(?:\\[a-zA-Z]+|[A-Za-z0-9]\^\{|[A-Za-z]_\{)[\x20-\x7E]*/g, (m) => {
        const trimmed = m.replace(/\s+$/, '');
        const tail = m.slice(trimmed.length);
        return `$${trimmed}$${tail}`;
    });
}

const KIND_LABELS = { given: '题目', method: '方法', compute: '计算', check: '检验', warn: '注意', conclusion: '结论' };

function inferKind(title, index) {
    if (index === 0) return 'given';
    if (/⚠|警告|未能|发散|不一致|不存在|无法|不支持|失败|无解|不收敛/.test(title)) return 'warn';
    if (/验证|检验|校验|交叉|排除增根/.test(title)) return 'check';
    if (/应用|套用|利用|采用|使用|查基本|查表|令 |选取|换元|分部|洛必达|公式|法则|定理|方法|识别|设定|尝试|化为|转化|改用/.test(title)) return 'method';
    return 'compute';
}

const GENERIC_FINAL = /^(得到.*(解|结果)|最终.*结果|追加任意积分常数.*|得到.*通解|.*的通解|满足初始条件的特解)$/;

/**
 * 统一输出：规整标题与 LaTeX、去掉空步骤与相邻重复步骤、给每步标注类型，
 * 并保证最后一步是与“结果”一致的结论。
 */
export function formatOutput({ resultLatex, steps, plotData, type }) {
    const result = cleanMathLatex(resultLatex || '');
    const norm = (x) => String(x).replace(/\s+/g, '');

    let list = (steps || [])
        .map(st => ({ title: prettifyTitle(st.title || ''), latex: cleanMathLatex(st.latex || ''), kind: st.kind }))
        .filter(st => st.latex || st.title);
    list = list.filter((st, i) => i === 0 || norm(st.latex) !== norm(list[i - 1].latex));
    // 结果恰为“无定义”的中间计算步骤没有信息量（多由数值奇点产生），剔除；首步保留
    list = list.filter((st, i) => i === 0 || !(/=\s*\\text\{无定义\}\s*$/.test(st.latex) || /^\\text\{无定义\}$/.test(st.latex)));

    list.forEach((st, i) => { st.kind = st.kind || inferKind(st.title, i); });

    if (result && list.length) {
        const last = list[list.length - 1];
        const nl = norm(last.latex), nr = norm(result);
        const covered = nl === nr || nl.endsWith('=' + nr) || nl.endsWith('\\approx' + nr) || (nr.length > 14 && nl.includes(nr));
        if (covered && last.kind !== 'warn') {
            last.kind = 'conclusion';
            if (GENERIC_FINAL.test(last.title) || !last.title) last.title = '结论';
        } else if (!covered) {
            list.push({ title: '结论', latex: result, kind: last.kind === 'warn' ? 'warn' : 'conclusion' });
        }
    }
    list.forEach(st => { if (!st.title) st.title = KIND_LABELS[st.kind] || ''; });

    return { resultLatex: result, steps: list, plotData: plotData || null, type: type || null };
}

/**
 * 递归解构 MathJSON AST (兼容对象形式与嵌套 Block/Hold/Function)
 */
export function unwrapAST(node) {
    if (!node) return { expr: 0, inferredVar: null };

    // 处理 CortexJS MathJSON 对象形式 { sym: 'x' } / { fn: [...] } / { num: 1 }
    if (typeof node === 'object' && !Array.isArray(node)) {
        if (node.sym) return { expr: node.sym, inferredVar: typeof node.sym === 'string' ? node.sym : null };
        if (node.num !== undefined) return { expr: node.num, inferredVar: null };
        if (node.fn) return unwrapAST(node.fn);
        if (node.json) return unwrapAST(node.json);
    }

    if (!Array.isArray(node)) return { expr: node, inferredVar: null };

    let curr = node;
    let inferredVar = null;

    if (curr[0] === 'Function') {
        if (typeof curr[2] === 'string') inferredVar = curr[2];
        curr = curr[1];
    }

    while (Array.isArray(curr) && (curr[0] === 'Block' || curr[0] === 'Hold' || curr[0] === 'Sequence')) {
        curr = curr[1];
    }

    if (Array.isArray(curr) && curr[0] === 'Function') {
        if (typeof curr[2] === 'string' && !inferredVar) inferredVar = curr[2];
        curr = curr[1];
        while (Array.isArray(curr) && (curr[0] === 'Block' || curr[0] === 'Hold')) curr = curr[1];
    }

    return { expr: curr, inferredVar };
}

export function isConstant(ast, variable) {
    if (typeof ast === 'number') return true;
    if (typeof ast === 'string') return ast !== variable;
    if (typeof ast === 'object' && !Array.isArray(ast)) {
        if (ast.sym) return ast.sym !== variable;
        if (ast.num !== undefined) return true;
        if (ast.fn) return isConstant(ast.fn, variable);
    }
    if (Array.isArray(ast)) return ast.slice(1).every(arg => isConstant(arg, variable));
    return true;
}

export function getFactorWeight(node) {
    const { expr } = unwrapAST(node);
    if (typeof expr === 'number') return 1;
    if (typeof expr === 'string') return ['Pi', 'ExponentialE', 'e'].includes(expr) ? 1.5 : 2;
    if (Array.isArray(expr)) {
        const op = expr[0];
        if (['Negate', 'Rational'].includes(op)) return 1;
        if (op === 'Power') return (expr[1] === 'ExponentialE' || expr[1] === 'e') ? 4 : 2.5;
        if (op === 'Add' || op === 'Subtract') return 3;
        if (['Sin', 'Cos', 'Tan', 'Cot', 'Sec', 'Csc', 'Arcsin', 'Arccos', 'Arctan', 'Ln', 'Log', 'Exp'].includes(op)) return 4;
    }
    return 3.5;
}

export function makeMultiply(factors, ce) {
    const flatList = [];
    const collect = (item) => {
        const { expr } = unwrapAST(item);
        if (Array.isArray(expr) && expr[0] === 'Multiply') {
            expr.slice(1).forEach(collect);
        } else if (expr !== 1 && expr !== '1') {
            flatList.push(expr);
        }
    };
    Array.isArray(factors) ? factors.forEach(collect) : collect(factors);

    if (flatList.length === 0) return ce.box(1);
    if (flatList.length === 1) return ce.box(flatList[0]);

    // 合并纯数值常数因子
    let numericProduct = 1;
    const nonNumeric = [];
    for (let f of flatList) {
        if (typeof f === 'number') {
            numericProduct *= f;
        } else {
            nonNumeric.push(f);
        }
    }

    if (numericProduct === 0) return ce.box(0);
    const finalFactors = [];
    if (numericProduct !== 1) finalFactors.push(numericProduct);
    finalFactors.push(...nonNumeric);

    if (finalFactors.length === 0) return ce.box(1);
    if (finalFactors.length === 1) return ce.box(finalFactors[0]);

    finalFactors.sort((a, b) => getFactorWeight(a) - getFactorWeight(b));
    return ce.box(['Multiply', ...finalFactors]);
}

export function polyMul(p1, p2) {
    const res = new Array(p1.length + p2.length - 1).fill(0);
    for (let i = 0; i < p1.length; i++) {
        for (let j = 0; j < p2.length; j++) res[i + j] += p1[i] * p2[j];
    }
    return res;
}

export function polyPow(p, exp) {
    let res = [1];
    for (let i = 0; i < exp; i++) res = polyMul(res, p);
    return res;
}

/**
 * 提取定义域约束（分母非零、根号非负、对数真数大于零）
 */
export function extractDomainConstraints(node, variable, ce, constraints = []) {
    const { expr } = unwrapAST(node);
    if (!Array.isArray(expr)) return constraints;

    const [op, ...args] = expr;

    if (op === 'Sqrt') {
        constraints.push({ type: '>=0', desc: "根号下非负", expr: args[0], latex: `${ce.box(args[0]).toLatex()} \\ge 0` });
    } else if (op === 'Power') {
        const [base, exp] = args;
        try {
            const expVal = ce.box(exp).evaluate();
            if (expVal.json && Array.isArray(expVal.json) && expVal.json[0] === 'Rational') {
                const den = expVal.json[2];
                if (den % 2 === 0) {
                    constraints.push({ type: '>=0', desc: "偶次根式非负", expr: base, latex: `${ce.box(base).toLatex()} \\ge 0` });
                }
            }
        } catch (e) { }
    }

    if (op === 'Divide' && args.length === 2) {
        constraints.push({ type: '!=0', desc: "分母非零", expr: args[1], latex: `${ce.box(args[1]).toLatex()} \\ne 0` });
    }

    if (op === 'Ln' || op === 'Log') {
        constraints.push({ type: '>0', desc: "对数真数大于零", expr: args[0], latex: `${ce.box(args[0]).toLatex()} > 0` });
    }

    if (op === 'Tan') {
        constraints.push({ type: 'cos!=0', desc: "正切函数定义域限制", expr: ['Cos', args[0]], latex: `\\cos(${ce.box(args[0]).toLatex()}) \\ne 0` });
    }

    for (let arg of args) extractDomainConstraints(arg, variable, ce, constraints);
    return constraints;
}

export function checkValueDomain(constraints, val, variable, ce) {
    for (let c of constraints) {
        try {
            const v = ce.box(c.expr).subs({ [variable]: val }).evaluate().valueOf();
            if (typeof v !== 'number' || isNaN(v)) return { valid: false, reason: c.desc, latex: c.latex };
            if (c.type === '!=0' && Math.abs(v) < 1e-9) return { valid: false, reason: "分母为 0", latex: c.latex };
            if (c.type === 'cos!=0' && Math.abs(v) < 1e-9) return { valid: false, reason: "正切函数无定义", latex: c.latex };
            if (c.type === '>=0' && v < -1e-9) return { valid: false, reason: "被开方数为负", latex: c.latex };
            if (c.type === '>0' && v <= 1e-9) return { valid: false, reason: "对数真数非正", latex: c.latex };
        } catch (e) {
            return { valid: false, reason: "超出定义域", latex: c.latex };
        }
    }
    return { valid: true };
}

/**
 * 编译高性能快速数学函数 (原生 JS 函数，避免渲染循环中 subs/evaluate 导致卡顿)
 */
// 相位导数给出视口内的角频率上界，复合乘积按和频估计。
// 逐层应用乘积法则与链式法则，分别估计相位的幅度和变化率。
function phaseBounds(node,x) {
    if (node===x) return r=>[r,1];
    if (!Array.isArray(node)) {
        const c=constValue(node);
        return Number.isFinite(c) ? ()=>[Math.abs(c),0] : null;
    }
    const [op,...args]=node;
    const children=args.map(a=>phaseBounds(a,x));
    if (children.some(v=>!v)) return null;
    if (op==='Sin'||op==='Cos') return r=>[1,children[0](r)[1]];
    if (op==='Negate') return children[0];
    if (op==='Add'||op==='Subtract') return r=>children.reduce(([a,b],child)=>{
        const [u,v]=child(r); return [a+u,b+v];
    },[0,0]);
    if (op==='Multiply') return r=>children.reduce(([a,b],child)=>{
        const [u,v]=child(r); return [a*u,a*v+b*u];
    },[1,0]);
    if (op==='Power' && Number.isInteger(args[1]) && args[1]>0) return r=>{
        const [a,d]=children[0](r),n=args[1];
        return [a**n,n*a**(n-1)*d];
    };
    return null;
}

function nestedWave(node,x) {
    const phase=node[1];
    const factors=phase?.[0]==='Multiply'?phase.slice(1):[phase];
    const inner=factors.find(f=>['Sin','Cos'].includes(f?.[0]));
    if (!inner) return null;
    const linear=linearArg(inner[1],x);
    const amplitude=factors.filter(f=>f!==inner).reduce((v,f)=>v*constValue(f),1);
    if (!linear || !amplitude || !Number.isFinite(amplitude)) return null;
    return {amplitude,a:linear.a,b:linear.b+(inner[0]==='Cos'?Math.PI/2:0),cosine:node[0]==='Cos'};
}

function frequencyBound(node, x) {
    if (!Array.isArray(node)) return null;
    const [op,arg,exponent]=node;
    if (['Sin','Cos','Tan','Cot','Sec','Csc'].includes(op)) {
        const p=MC.polyFromAst(arg,x);
        if (p?.length>1) {
            const d=MC.pDeriv(p).map(Math.abs);
            return radius=>MC.pEval(d,radius);
        }
    }
    const children=node.slice(1).map(a=>frequencyBound(a,x)).filter(Boolean);
    if (['Sin','Cos','Tan'].includes(op)) {
        const bounds=phaseBounds(arg,x);
        if (bounds) return r=>Math.max(bounds(r)[1],...children.map(c=>c(r)));
    }
    if (!children.length) return null;
    const factor=op==='Power' && Number.isInteger(exponent) ? Math.max(1,Math.abs(exponent)) : 1;
    return radius=>factor*children.reduce((sum,f)=>sum+f(radius),0);
}

export function buildMathFunction(ast, variable, ce) {
    if (ast === undefined || ast === null) return () => NaN;
    try {
        const fn=MC.compileAST(ast,variable);
        fn.frequencyBound=frequencyBound(ast,variable);
        if (ast?.[0]==='Sin' || ast?.[0]==='Cos') {
            fn.nested=nestedWave(ast,variable);
            const phase=linearArg(ast[1],variable);
            if (phase?.a) fn.wave={...phase,cosine:ast[0]==='Cos'};
            if (ast[1]?.[0]==='Divide' && ast[1][2]===variable && Number.isFinite(ast[1][1]) && ast[1][1]!==0) {
                fn.inverseWave={a:ast[1][1],cosine:ast[0]==='Cos'};
            }
        }
        return fn;
    } catch (e) { /* 含未知算子：回退到 Compute Engine */ }

    function compileNode(node) {
        const { expr } = unwrapAST(node);
        if (typeof expr === 'number') return () => expr;
        if (typeof expr === 'string') {
            if (expr === variable) return (x) => x;
            if (expr === 'Pi') return () => Math.PI;
            if (expr === 'ExponentialE' || expr === 'e') return () => Math.E;
            return () => NaN;
        }
        if (!Array.isArray(expr)) return () => NaN;

        const [op, ...args] = expr;
        const compiledArgs = args.map(compileNode);

        switch (op) {
            case 'Add':
                return (x) => compiledArgs.reduce((acc, fn) => acc + fn(x), 0);
            case 'Subtract':
                return (x) => compiledArgs[0](x) - compiledArgs[1](x);
            case 'Negate':
                return (x) => -compiledArgs[0](x);
            case 'Multiply':
                return (x) => compiledArgs.reduce((acc, fn) => acc * fn(x), 1);
            case 'Divide':
                return (x) => {
                    const den = compiledArgs[1](x);
                    return Math.abs(den) < 1e-12 ? NaN : compiledArgs[0](x) / den;
                };
            case 'Power':
                return (x) => Math.pow(compiledArgs[0](x), compiledArgs[1](x));
            case 'Sqrt':
                return (x) => {
                    const v = compiledArgs[0](x);
                    return v < 0 ? NaN : Math.sqrt(v);
                };
            case 'Sin': return (x) => Math.sin(compiledArgs[0](x));
            case 'Cos': return (x) => Math.cos(compiledArgs[0](x));
            case 'Tan': return (x) => Math.tan(compiledArgs[0](x));
            case 'Cot': return (x) => 1 / Math.tan(compiledArgs[0](x));
            case 'Sec': return (x) => 1 / Math.cos(compiledArgs[0](x));
            case 'Csc': return (x) => 1 / Math.sin(compiledArgs[0](x));
            case 'Arcsin': return (x) => Math.asin(compiledArgs[0](x));
            case 'Arccos': return (x) => Math.acos(compiledArgs[0](x));
            case 'Arctan': return (x) => Math.atan(compiledArgs[0](x));
            case 'Exp': return (x) => Math.exp(compiledArgs[0](x));
            case 'Ln': return (x) => {
                const v = compiledArgs[0](x);
                return v <= 0 ? NaN : Math.log(v);
            };
            case 'Log': return (x) => {
                const v = compiledArgs[0](x);
                return v <= 0 ? NaN : Math.log10(v);
            };
            case 'Abs': return (x) => Math.abs(compiledArgs[0](x));
            default:
                const boxed = ce.box(node);
                return (x) => {
                    try {
                        const val = boxed.subs({ [variable]: x }).evaluate().valueOf();
                        return typeof val === 'number' && !isNaN(val) ? val : NaN;
                    } catch (e) { return NaN; }
                };
        }
    }

    try {
        return compileNode(ast);
    } catch (e) {
        const boxed = ce.box(ast);
        return (x) => {
            try {
                const val = boxed.subs({ [variable]: x }).evaluate().valueOf();
                return typeof val === 'number' && !isNaN(val) ? val : NaN;
            } catch (err) { return NaN; }
        };
    }
}

export function hasTrigFunctions(node, variable) {
    const { expr } = unwrapAST(node);
    if (!Array.isArray(expr)) return false;
    const [op, ...args] = expr;
    if (['Sin', 'Cos', 'Tan', 'Cot', 'Sec', 'Csc'].includes(op) && !isConstant(args[0], variable)) {
        return true;
    }
    return args.some(arg => hasTrigFunctions(arg, variable));
}

export function substituteVariable(node, varName, replacementAst) {
    const { expr } = unwrapAST(node);
    if (expr === varName) return replacementAst;
    if (!Array.isArray(expr)) return expr;

    const [op, ...args] = expr;
    return [op, ...args.map(arg => substituteVariable(arg, varName, replacementAst))];
}

// ==========================================
// 1. 完备符号求导引擎
// ==========================================

export function differentiateNode(node, variable, ce, steps) {
    const { expr: unwrappedNode } = unwrapAST(node);

    if (isConstant(unwrappedNode, variable)) return ce.box(0);
    if (unwrappedNode === variable) return ce.box(1);
    if (!Array.isArray(unwrappedNode)) {
        return ce.box(['Derivative', unwrappedNode, variable]).evaluate();
    }

    const [op, ...args] = unwrappedNode;

    if (op === 'Add') {
        const derivs = args.map(a => differentiateNode(a, variable, ce, steps).json);
        return ce.box(['Add', ...derivs]).simplify();
    }

    if (op === 'Subtract' && args.length === 2) {
        const du = differentiateNode(args[0], variable, ce, steps), dv = differentiateNode(args[1], variable, ce, steps);
        return ce.box(['Subtract', du.json, dv.json]).simplify();
    }

    if (op === 'Negate' && args.length === 1) {
        return ce.box(['Negate', differentiateNode(args[0], variable, ce, steps).json]).simplify();
    }

    if (op === 'Multiply') {
        const constants = args.filter(a => isConstant(a, variable));
        const variables = args.filter(a => !isConstant(a, variable));

        if (constants.length > 0 && variables.length > 0) {
            const cBox = makeMultiply(constants, ce);
            const vBox = variables.length === 1 ? variables[0] : ['Multiply', ...variables];
            const dVar = differentiateNode(vBox, variable, ce, steps);
            return makeMultiply([cBox.json, dVar.json], ce).simplify();
        }

        if (args.length === 2) {
            const [u, v] = args;
            const du = differentiateNode(u, variable, ce, steps), dv = differentiateNode(v, variable, ce, steps);
            return ce.box(['Add', makeMultiply([du.json, v], ce).json, makeMultiply([u, dv.json], ce).json]).simplify();
        }

        const termBoxes = [];
        for (let i = 0; i < args.length; i++) {
            const d_i = differentiateNode(args[i], variable, ce, steps);
            const rest = args.filter((_, idx) => idx !== i);
            termBoxes.push(makeMultiply([d_i.json, ...rest], ce).json);
        }
        return ce.box(['Add', ...termBoxes]).simplify();
    }

    if (op === 'Divide' && args.length === 2) {
        const [u, v] = args;
        if (isConstant(u, variable)) {
            const dv = differentiateNode(v, variable, ce, steps);
            return ce.box(['Divide', makeMultiply([['Negate', u], dv.json], ce).json, ['Power', v, 2]]).simplify();
        }
        if (isConstant(v, variable)) {
            const du = differentiateNode(u, variable, ce, steps);
            return ce.box(['Divide', du.json, v]).simplify();
        }
        const du = differentiateNode(u, variable, ce, steps), dv = differentiateNode(v, variable, ce, steps);
        return ce.box(['Divide', ['Subtract', makeMultiply([du.json, v], ce).json, makeMultiply([u, dv.json], ce).json], ['Power', v, 2]]).simplify();
    }

    if (op === 'Power' && args.length === 2) {
        const [base, exp] = args;
        const baseIsConst = isConstant(base, variable);
        const expIsConst = isConstant(exp, variable);

        if (!baseIsConst && expIsConst) {
            const dBase = differentiateNode(base, variable, ce, steps);
            const newExp = ce.box(['Subtract', exp, 1]).evaluate();
            return makeMultiply([exp, ['Power', base, newExp.json], dBase.json], ce).simplify();
        }

        if (baseIsConst && !expIsConst) {
            const dExp = differentiateNode(exp, variable, ce, steps);
            if (base === 'ExponentialE' || base === 'e') {
                return makeMultiply([node, dExp.json], ce).simplify();
            }
            return makeMultiply([node, ['Ln', base], dExp.json], ce).simplify();
        }

        if (!baseIsConst && !expIsConst) {
            const du = differentiateNode(base, variable, ce, steps);
            const dv = differentiateNode(exp, variable, ce, steps);
            const inner = ['Add', makeMultiply([dv.json, ['Ln', base]], ce).json, ['Divide', makeMultiply([exp, du.json], ce).json, base]];
            return makeMultiply([node, inner], ce).simplify();
        }
    }

    if (op === 'Sqrt' && args.length === 1) {
        const inner = args[0];
        const du = differentiateNode(inner, variable, ce, steps);
        return ce.box(['Divide', du.json, ['Multiply', 2, ['Sqrt', inner]]]).simplify();
    }

    // 补充规则：Square / Root / 任意底对数 / 反双曲 / Sech / Csch / Arccot
    if (op === 'Square' && args.length === 1) {
        return differentiateNode(['Power', args[0], 2], variable, ce, steps);
    }
    if (op === 'Root' && args.length === 2) {
        return differentiateNode(['Power', args[0], ['Divide', 1, args[1]]], variable, ce, steps);
    }
    if (op === 'Log' && args.length === 2) {
        return differentiateNode(['Divide', ['Ln', args[0]], ['Ln', args[1]]], variable, ce, steps);
    }
    if (op === 'Lb' && args.length === 1) {
        return differentiateNode(['Divide', ['Ln', args[0]], ['Ln', 2]], variable, ce, steps);
    }
    const moreRules = {
        'Arsinh': (u, du) => ce.box(['Divide', du.json, ['Sqrt', ['Add', ['Power', u, 2], 1]]]),
        'Arcosh': (u, du) => ce.box(['Divide', du.json, ['Sqrt', ['Subtract', ['Power', u, 2], 1]]]),
        'Artanh': (u, du) => ce.box(['Divide', du.json, ['Subtract', 1, ['Power', u, 2]]]),
        'Arccot': (u, du) => ce.box(['Negate', ['Divide', du.json, ['Add', 1, ['Power', u, 2]]]]),
        'Sech': (u, du) => makeMultiply([['Negate', du.json], ['Sech', u], ['Tanh', u]], ce),
        'Csch': (u, du) => makeMultiply([['Negate', du.json], ['Csch', u], ['Coth', u]], ce),
        'Coth': (u, du) => ce.box(['Negate', ['Divide', du.json, ['Power', ['Sinh', u], 2]]])
    };
    if (moreRules[op] && args.length === 1) {
        const du = differentiateNode(args[0], variable, ce, steps);
        return moreRules[op](args[0], du).simplify();
    }

    const trigRules = {
        'Sin': (u, du) => makeMultiply([du.json, ['Cos', u]], ce),
        'Cos': (u, du) => makeMultiply([['Negate', du.json], ['Sin', u]], ce),
        'Tan': (u, du) => ce.box(['Divide', du.json, ['Power', ['Cos', u], 2]]),
        'Cot': (u, du) => ce.box(['Negate', ['Divide', du.json, ['Power', ['Sin', u], 2]]]),
        'Sec': (u, du) => makeMultiply([du.json, ['Sec', u], ['Tan', u]], ce),
        'Csc': (u, du) => makeMultiply([['Negate', du.json], ['Csc', u], ['Cot', u]], ce),
        'Arcsin': (u, du) => ce.box(['Divide', du.json, ['Sqrt', ['Subtract', 1, ['Power', u, 2]]]]),
        'Arccos': (u, du) => ce.box(['Divide', ['Negate', du.json], ['Sqrt', ['Subtract', 1, ['Power', u, 2]]]]),
        'Arctan': (u, du) => ce.box(['Divide', du.json, ['Add', 1, ['Power', u, 2]]]),
        'Ln': (u, du) => ce.box(['Divide', du.json, u]),
        'Log': (u, du) => ce.box(['Divide', du.json, makeMultiply([u, ['Ln', 10]], ce).json]),
        'Exp': (u, du) => makeMultiply([du.json, ['Exp', u]], ce),
        'Sinh': (u, du) => makeMultiply([du.json, ['Cosh', u]], ce),
        'Cosh': (u, du) => makeMultiply([du.json, ['Sinh', u]], ce),
        'Tanh': (u, du) => ce.box(['Divide', du.json, ['Power', ['Cosh', u], 2]]),
        'Abs': (u, du) => makeMultiply([du.json, ['Divide', u, ['Abs', u]]], ce)
    };

    if (trigRules[op]) {
        const inner = args[0];
        const du = differentiateNode(inner, variable, ce, steps);
        return trigRules[op](inner, du).simplify();
    }

    return ce.box(['Derivative', unwrappedNode, variable]).evaluate();
}

/**
 * 导数求解器导出主入口
 */
/**
 * 按“识别结构 → 写出法则 → 分别求导 → 代入”的顺序讲解一次求导（只展开最外层法则）
 */
function explainDerivative(node, v, ce, steps) {
    const n = unwrapAST(node).expr;
    const tex = (x) => cleanMathLatex(ce.box(x).toLatex());
    const d = (x) => differentiateNode(x, v, ce, null).simplify().json;
    const paren = (x) => { const t = tex(x); return /^[A-Za-z0-9\\]/.test(t) && !/[+\-]/.test(t.replace(/^-/, '')) ? t : `\\left(${t}\\right)`; };
    const W = (x) => { const t = tex(x); const core = t.replace(/\{[^{}]*\}/g, ''); return (t.startsWith('-') || /[+\-]/.test(core)) ? `\\left(${t}\\right)` : t; };
    const Wp = (x) => { const t = tex(x); return /^[A-Za-z0-9.]+$|^\\[a-z]+$/.test(t) ? t : `\\left(${t}\\right)`; };
    if (!Array.isArray(n)) {
        if (n === v) steps.push({ title: '查导数表：$(x)\' = 1$', latex: `\\frac{d}{d${v}}\\left(${v}\\right) = 1`, kind: 'method' });
        return;
    }
    const [op, ...a] = n;

    if (op === 'Add' || op === 'Subtract' || op === 'Negate') {
        const terms = op === 'Negate' ? [a[0]] : a;
        if (terms.length === 1 && op !== 'Negate') return;
        const sepTex = op === 'Subtract' ? ' - ' : ' + ';
        steps.push({
            title: op === 'Negate' ? '负号可提到导数外面：$(-u)\' = -u\'$' : '应用和差法则：逐项求导，$(u \\pm w)\' = u\' \\pm w\'$',
            latex: `\\frac{d}{d${v}}\\left[${tex(n)}\\right] = ${terms.map((t, k) => (k ? sepTex : (op === 'Negate' ? '-' : '')) + `\\left(${tex(t)}\\right)\'`).join('')}`,
            kind: 'method'
        });
        steps.push({ title: '分别求出每一项的导数', latex: terms.map(t => `\\left(${tex(t)}\\right)\' = ${tex(d(t))}`).join(',\\quad ') });
        return;
    }
    if (op === 'Multiply') {
        const consts = a.filter(x => isConstant(x, v)), vars = a.filter(x => !isConstant(x, v));
        if (consts.length && vars.length) {
            const c = consts.length === 1 ? consts[0] : ['Multiply', ...consts], u = vars.length === 1 ? vars[0] : ['Multiply', ...vars];
            steps.push({ title: '应用常数倍法则：常数因子可以提到导数外面，$(cu)\' = c\\,u\'$', latex: `\\frac{d}{d${v}}\\left[${tex(n)}\\right] = ${paren(c)}\\cdot\\frac{d}{d${v}}\\left[${tex(u)}\\right]`, kind: 'method' });
            steps.push({ title: `对 ${tex(u) && '$' + tex(u) + '$'} 求导`, latex: `\\frac{d}{d${v}}\\left[${tex(u)}\\right] = ${tex(d(u))}` });
            return;
        }
        const u = a[0], w = a.length === 2 ? a[1] : ['Multiply', ...a.slice(1)];
        steps.push({ title: '识别为两个函数的乘积 $u\\cdot w$，应用乘积法则：$(uw)\' = u\'w + uw\'$', latex: `u = ${tex(u)},\\quad w = ${tex(w)}`, kind: 'method' });
        const du = d(u), dw = d(w);
        steps.push({ title: '分别求出 $u\'$ 与 $w\'$', latex: `u\' = ${tex(du)},\\quad w\' = ${tex(dw)}` });
        steps.push({ title: '代入乘积法则', latex: `f\'(${v}) = ${W(du)} \\cdot ${W(w)} + ${W(u)} \\cdot ${W(dw)}` });
        return;
    }
    if (op === 'Divide') {
        const [u, w] = a;
        if (isConstant(w, v)) { steps.push({ title: '分母是常数：按常数倍法则处理', latex: `\\frac{d}{d${v}}\\left[${tex(n)}\\right] = \\frac{1}{${tex(w)}}\\cdot\\frac{d}{d${v}}\\left[${tex(u)}\\right]`, kind: 'method' }); return; }
        steps.push({ title: '识别为商 $\\frac{u}{w}$，应用商法则：$\\left(\\frac{u}{w}\\right)\' = \\frac{u\'w - uw\'}{w^2}$', latex: `u = ${tex(u)},\\quad w = ${tex(w)}`, kind: 'method' });
        const du = d(u), dw = d(w);
        steps.push({ title: '分别求出 $u\'$ 与 $w\'$', latex: `u\' = ${tex(du)},\\quad w\' = ${tex(dw)}` });
        steps.push({ title: '代入商法则', latex: `f\'(${v}) = \\frac{${W(du)} \\cdot ${W(w)} - ${W(u)} \\cdot ${W(dw)}}{${Wp(w)}^{2}}` });
        return;
    }
    if (op === 'Power' || op === 'Square' || op === 'Sqrt') {
        const base = op === 'Sqrt' ? a[0] : a[0], ex = op === 'Square' ? 2 : (op === 'Sqrt' ? ['Rational', 1, 2] : a[1]);
        const baseIsVar = unwrapAST(base).expr === v;
        if (isConstant(ex, v)) {
            if (baseIsVar) steps.push({ title: '应用幂函数求导法则：$(x^n)\' = n\\,x^{n-1}$', latex: `\\frac{d}{d${v}}\\left[${tex(n)}\\right] = ${tex(['Multiply', ex, ['Power', v, ['Subtract', ex, 1]]])}`, kind: 'method' });
            else {
                steps.push({ title: '外层是幂函数、内层是函数：应用链式法则，$(u^n)\' = n\\,u^{n-1}\\,u\'$', latex: `u = ${tex(base)},\\quad n = ${tex(ex)}`, kind: 'method' });
                steps.push({ title: '求内层函数的导数', latex: `u\' = ${tex(d(base))}` });
                steps.push({ title: '代入链式法则', latex: `f\'(${v}) = ${W(ex)}${Wp(base)}^{${tex(['Subtract', ex, 1])}} \\cdot ${W(d(base))}` });
            }
            return;
        }
        if (isConstant(base, v)) {
            steps.push({ title: '指数函数求导：$(a^u)\' = a^u\ln a\cdot u\'$', latex: `u = ${tex(ex)},\\quad u\' = ${tex(d(ex))}`, kind: 'method' });
            return;
        }
        steps.push({ title: '底数与指数都含变量：取对数 $f = e^{w\\ln u}$ 后求导', latex: `f = e^{${tex(ex)}\\ln\\left(${tex(base)}\\right)}`, kind: 'method' });
        return;
    }
    if (a.length === 1) {
        const inner = a[0];
        const fname = { Sin: '\\sin', Cos: '\\cos', Tan: '\\tan', Exp: 'e^{x}', Ln: '\\ln', Arctan: '\\arctan', Arcsin: '\\arcsin', Arccos: '\\arccos', Sinh: '\\sinh', Cosh: '\\cosh', Tanh: '\\tanh', Abs: '|x|' }[op];
        if (!fname) return;
        if (unwrapAST(inner).expr === v) {
            steps.push({ title: '查基本导数表', latex: `\\frac{d}{d${v}}\\left[${tex(n)}\\right] = ${tex(d(n))}`, kind: 'method' });
        } else {
            steps.push({ title: '识别为复合函数 $f(u)$，应用链式法则：$[f(u)]\' = f\'(u)\\cdot u\'$', latex: `u = ${tex(inner)}`, kind: 'method' });
            const outerD = differentiateNode([op, 'u'], 'u', ce, null).simplify();
            steps.push({ title: '分别求外层函数对 u 的导数，以及内层函数对 x 的导数', latex: `\\frac{d}{du}f(u) = ${tex(outerD.json)},\\quad u\' = ${tex(d(inner))}` });
            steps.push({ title: '两者相乘，并把 u 换回原来的表达式', latex: `f\'(${v}) = ${tex(substituteVariable(outerD.json, 'u', inner))} \\cdot ${W(d(inner))}` });
        }
        return;
    }
}

export function solveDerivative({ targetExpr, variable, order, conditionExpr, method }, ce) {
    const { expr: cleanExpr, inferredVar } = unwrapAST(targetExpr);
    const varName = variable || inferredVar || 'x';
    const numOrder = typeof order === 'number' ? Math.max(1, Math.min(order, 5)) : 1;
    const steps = [];

    steps.push({ title: '确定求导目标函数', latex: `f(${varName}) = ${cleanMathLatex(ce.box(cleanExpr).toLatex())}` });

    let currentExpr = cleanExpr;
    if (method === 'termwise') {
        const polynomial = MC.polyFromAst(cleanExpr, varName);
        if (polynomial) {
            currentExpr = MC.polyToAst(polynomial, varName);
            steps.push({ title: '先按分配律展开并合并同类项', latex: 'f(' + varName + ')=' + MC.polyLatex(polynomial, varName) });
            steps.push({ title: '利用求导的线性性质逐项应用幂函数法则，常数项导数为零', latex: '(a' + varName + '^n)\' = na' + varName + '^{n-1},\\quad n\\ge 1' });
        }
    }
    for (let k = 1; k <= numOrder; k++) {
        const primeStr = "'".repeat(k);
        if (numOrder > 1) {
            steps.push({ title: k === 1 ? '先求一阶导数' : `在 ${k - 1} 阶导数的基础上再求导，得到 ${k} 阶导数`, latex: `f${primeStr}(${varName}) = \\frac{d}{d${varName}}\\left[${cleanMathLatex(ce.box(currentExpr).toLatex())}\\right]`, kind: 'method' });
        }
        try { explainDerivative(currentExpr, varName, ce, steps); } catch (e) { /* 讲解失败不影响结果 */ }
        const deriv = differentiateNode(currentExpr, varName, ce, null).simplify();
        steps.push({
            title: numOrder === 1 ? '合并同类项并整理，得到导函数' : `整理得 ${k} 阶导数`,
            latex: `f${primeStr}(${varName}) = ${cleanMathLatex(deriv.toLatex())}`
        });
        currentExpr = deriv.json;
    }

    const finalSimplified = ce.box(currentExpr).simplify();
    const condSuffix = conditionExpr ? ` \\quad (${ce.box(unwrapAST(conditionExpr).expr).toLatex()})` : '';

    const fn = buildMathFunction(cleanExpr, varName, ce);
    const dfn = buildMathFunction(finalSimplified.json, varName, ce);

    const plotData = {
        layers: [
            { id: 'f', label: `f(${varName}) = ${cleanMathLatex(ce.box(cleanExpr).toLatex())}`, name: `原函数 f(${varName})`, latex: `f(${varName}) = ${cleanMathLatex(ce.box(cleanExpr).toLatex())}`, color: '#38bdf8', visible: true, fn },
            { id: 'df', label: `f'(${varName}) = ${cleanMathLatex(finalSimplified.toLatex())}`, name: `导函数 f'(${varName})`, latex: `f'(${varName}) = ${cleanMathLatex(finalSimplified.toLatex())}`, color: '#f97316', dash: [5, 4], visible: true, fn: dfn }
        ],
        points: []
    };

    return formatOutput({
        resultLatex: `${cleanMathLatex(finalSimplified.toLatex())}${condSuffix}`,
        steps,
        plotData
    });
}

// ==========================================
// 2. 完备不定积分与定积分引擎
// ==========================================

export function extractFactors(denNode, variable, ce) {
    const rawFactors = [];
    const process = (node) => {
        const { expr } = unwrapAST(node);
        if (Array.isArray(expr)) {
            if (expr[0] === 'Multiply') {
                for (let i = 1; i < expr.length; i++) process(expr[i]);
            } else if (expr[0] === 'Power') {
                const base = expr[1];
                let expVal = 1;
                try { expVal = ce.box(expr[2]).evaluate().valueOf(); } catch (e) { }
                rawFactors.push({ base, exp: typeof expVal === 'number' ? expVal : 1 });
            } else {
                rawFactors.push({ base: expr, exp: 1 });
            }
        } else if (expr === variable || !isConstant(expr, variable)) {
            rawFactors.push({ base: expr, exp: 1 });
        }
    };
    process(denNode);

    const factors = [];
    for (let f of rawFactors) {
        const baseBox = ce.box(f.base);
        const cVal = baseBox.subs({ [variable]: 0 }).evaluate().valueOf();
        const d1 = differentiateNode(f.base, variable, ce, null).simplify();
        const bVal = d1.subs({ [variable]: 0 }).evaluate().valueOf();
        const d2 = differentiateNode(d1.json, variable, ce, null).simplify();
        const aVal = ce.box(['Divide', d2.subs({ [variable]: 0 }).evaluate().json, 2]).evaluate().valueOf();

        const a = typeof aVal === 'number' ? aVal : 0;
        const b = typeof bVal === 'number' ? bVal : 0;
        const c = typeof cVal === 'number' ? cVal : 0;

        if (Math.abs(a) > 1e-9) {
            const delta = b * b - 4 * a * c;
            if (Math.abs(delta) < 1e-7) {
                const r = -b / (2 * a);
                const linearBase = r === 0 ? variable : (r > 0 ? ['Subtract', variable, toRational(r).ast] : ['Add', variable, toRational(-r).ast]);
                factors.push({ base: linearBase, exp: f.exp * 2 });
            } else if (delta > 1e-7) {
                const sqrtDelta = Math.sqrt(delta);
                const r1 = (-b + sqrtDelta) / (2 * a);
                const r2 = (-b - sqrtDelta) / (2 * a);
                const base1 = r1 === 0 ? variable : (r1 > 0 ? ['Subtract', variable, toRational(r1).ast] : ['Add', variable, toRational(-r1).ast]);
                const base2 = r2 === 0 ? variable : (r2 > 0 ? ['Subtract', variable, toRational(r2).ast] : ['Add', variable, toRational(-r2).ast]);
                factors.push({ base: base1, exp: f.exp });
                factors.push({ base: base2, exp: f.exp });
            } else {
                factors.push(f);
            }
        } else {
            factors.push(f);
        }
    }

    return factors;
}

export function formatTermWithCoeff(coeffVal, termLatex, isFirst = false) {
    const frac = toRational(coeffVal);
    if (Math.abs(coeffVal) < 1e-9) return '';

    const isPos = frac.num > 0;
    const sign = isPos ? (isFirst ? '' : '+ ') : '- ';
    const absNum = Math.abs(frac.num);

    let coeffPart = '';
    if (absNum === 1 && frac.den === 1) {
        coeffPart = '';
    } else if (frac.den === 1) {
        coeffPart = `${absNum} `;
    } else {
        coeffPart = `\\frac{${absNum}}{${frac.den}} `;
    }

    return `${sign}${coeffPart}${termLatex}`;
}

export function integratePartialFractions(numNode, denNode, variable, ce, steps) {
    const factors = extractFactors(denNode, variable, ce);
    const factorData = [];
    let totalDegree = 0;

    for (let f of factors) {
        const baseBox = ce.box(f.base);
        const cVal = baseBox.subs({ [variable]: 0 }).evaluate().valueOf();
        const d1 = differentiateNode(f.base, variable, ce, null).simplify();
        const bVal = d1.subs({ [variable]: 0 }).evaluate().valueOf();
        const d2 = differentiateNode(d1.json, variable, ce, null).simplify();
        const aVal = ce.box(['Divide', d2.subs({ [variable]: 0 }).evaluate().json, 2]).evaluate().valueOf();

        const a = typeof aVal === 'number' ? aVal : 0;
        const b = typeof bVal === 'number' ? bVal : 0;
        const c = typeof cVal === 'number' ? cVal : 0;

        const isQuad = Math.abs(a) > 1e-9;
        const polyArr = isQuad ? [c, b, a] : [c, b];
        totalDegree += (isQuad ? 2 : 1) * f.exp;
        factorData.push({ base: f.base, exp: f.exp, a, b, c, isQuad, polyArr });
    }

    if (totalDegree > 0 && totalDegree <= 8) {
        const N = totalDegree;
        const unknowns = [];
        const labels = ['A', 'B', 'D', 'E', 'F', 'G', 'H', 'M', 'N', 'P', 'Q', 'R', 'S', 'T'];
        let varIdx = 0;
        const pfdTermsLaTeX = [];

        for (let fd of factorData) {
            for (let k = 1; k <= fd.exp; k++) {
                const denomAst = k === 1 ? fd.base : ['Power', fd.base, k];
                const denomLatex = ce.box(denomAst).toLatex();
                if (fd.isQuad) {
                    const l1 = labels[varIdx++], l2 = labels[varIdx++];
                    unknowns.push({ label: l1, isQuad: true, type: 'linear', fd, k });
                    unknowns.push({ label: l2, isQuad: true, type: 'const', fd, k });
                    pfdTermsLaTeX.push(`\\frac{${l1}${variable} + ${l2}}{${denomLatex}}`);
                } else {
                    const l = labels[varIdx++];
                    unknowns.push({ label: l, isQuad: false, type: 'const', fd, k });
                    pfdTermsLaTeX.push(`\\frac{${l}}{${denomLatex}}`);
                }
            }
        }

        if (steps) steps.push({
            title: "依据分母因式分解结构，设定部分分式展开式",
            latex: `\\frac{${ce.box(numNode).toLatex()}}{${ce.box(denNode).toLatex()}} = ${pfdTermsLaTeX.join(' + ')}`
        });

        const rhsTermsLatex = [];
        const unknownPolys = [];

        for (let u of unknowns) {
            let remPoly = [1];
            for (let fd of factorData) {
                const curExp = (fd === u.fd) ? (fd.exp - u.k) : fd.exp;
                if (curExp > 0) {
                    remPoly = polyMul(remPoly, polyPow(fd.polyArr, curExp));
                }
            }
            if (u.type === 'linear') {
                unknownPolys.push([0, ...remPoly]);
            } else {
                unknownPolys.push(remPoly);
            }
        }

        let currentUIdx = 0;
        for (let fd of factorData) {
            for (let k = 1; k <= fd.exp; k++) {
                let remFactorsLatex = [];
                for (let otherFd of factorData) {
                    const curExp = (otherFd === fd) ? (otherFd.exp - k) : otherFd.exp;
                    if (curExp > 0) {
                        const bLatex = ce.box(otherFd.base).toLatex();
                        remFactorsLatex.push(curExp === 1 ? `(${bLatex})` : `(${bLatex})^{${curExp}}`);
                    }
                }
                const remStr = remFactorsLatex.join('');
                if (fd.isQuad) {
                    const l1 = unknowns[currentUIdx++].label, l2 = unknowns[currentUIdx++].label;
                    rhsTermsLatex.push(`(${l1}${variable} + ${l2})${remStr}`);
                } else {
                    const l = unknowns[currentUIdx++].label;
                    rhsTermsLatex.push(`${l}${remStr ? `${remStr}` : ''}`);
                }
            }
        }

        if (steps) steps.push({
            title: "去分母建立分子多项式恒等式",
            latex: `${ce.box(numNode).toLatex()} = ${rhsTermsLatex.join(' + ')}`
        });

        const P_poly = new Array(N).fill(0);
        let curDeriv = numNode;
        let fact = 1;
        for (let d = 0; d < N; d++) {
            if (d > 0) {
                curDeriv = differentiateNode(curDeriv, variable, ce, null).json;
                fact *= d;
            }
            const coeff = ce.box(curDeriv).subs({ [variable]: 0 }).evaluate().valueOf();
            P_poly[d] = (typeof coeff === 'number' ? coeff : 0) / fact;
        }

        const M = [];
        const V = [];
        const systemEquationsLaTeX = [];

        for (let d = N - 1; d >= 0; d--) {
            const row = [];
            const eqTerms = [];
            for (let j = 0; j < N; j++) {
                const c = unknownPolys[j][d] || 0;
                row.push(c);
                if (Math.abs(c) > 1e-9) {
                    const fracC = toRational(c);
                    const l = unknowns[j].label;
                    if (fracC.num === 1 && fracC.den === 1) {
                        eqTerms.push(eqTerms.length === 0 ? l : `+ ${l}`);
                    } else if (fracC.num === -1 && fracC.den === 1) {
                        eqTerms.push(`- ${l}`);
                    } else if (c > 0) {
                        eqTerms.push(eqTerms.length === 0 ? `${fracC.latex}${l}` : `+ ${fracC.latex}${l}`);
                    } else {
                        eqTerms.push(`- ${toRational(-c).latex}${l}`);
                    }
                }
            }
            M.push(row);
            const targetVal = P_poly[d] || 0;
            V.push(targetVal);

            const eqLHS = eqTerms.length > 0 ? eqTerms.join(' ') : '0';
            const termName = d === 0 ? '\\text{常数项}:' : (d === 1 ? `${variable} \\text{ 项}:` : `${variable}^${d} \\text{ 项}:`);
            systemEquationsLaTeX.push(`${termName} & ${eqLHS} = ${toRational(targetVal).latex}`);
        }

        if (steps) steps.push({
            title: "展开并对比两端同次幂系数，建立待定系数方程组",
            latex: `\\begin{cases} ${systemEquationsLaTeX.join(' \\\\ ')} \\end{cases}`
        });

        const coeffs = solveLinearSystem(M, V);
        if (!coeffs) return ce.box(['Integrate', ['Divide', numNode, denNode], variable]).evaluate();

        const coeffStrs = unknowns.map((u, idx) => `${u.label} = ${toRational(coeffs[idx]).latex}`);
        if (steps) steps.push({
            title: "求解线性方程组，得出各待定系数值",
            latex: coeffStrs.join(', \\quad ')
        });

        let integralLatexTerms = [], finalAstTerms = [], finalLatexTerms = [];
        let i = 0;

        while (i < N) {
            const u = unknowns[i];
            const denomAst = u.k === 1 ? u.fd.base : ['Power', u.fd.base, u.k];
            const denomLatex = ce.box(denomAst).toLatex();

            if (!u.isQuad) {
                const A = coeffs[i++];
                if (Math.abs(A) < 1e-9) continue;
                const fracA = toRational(A);
                const sign = fracA.num < 0 ? '-' : (integralLatexTerms.length === 0 ? '' : '+');
                const absCoeff = fracA.num === 1 && fracA.den === 1 ? '' : `${toRational(Math.abs(A)).latex} `;
                integralLatexTerms.push(`${sign} ${absCoeff}\\int \\frac{1}{${denomLatex}} \\, d${variable}`);

                const K = A / u.fd.b;
                if (u.k === 1) {
                    finalAstTerms.push(['Multiply', toRational(K).ast, ['Ln', ['Abs', u.fd.base]]]);
                    finalLatexTerms.push(formatTermWithCoeff(K, `\\ln\\left|${ce.box(u.fd.base).toLatex()}\\right|`, finalLatexTerms.length === 0));
                } else {
                    const K2 = A / (u.fd.b * (1 - u.k));
                    const newDenom = u.k - 1 === 1 ? u.fd.base : ['Power', u.fd.base, u.k - 1];
                    finalAstTerms.push(['Multiply', toRational(K2).ast, ['Divide', 1, newDenom]]);
                    finalLatexTerms.push(formatTermWithCoeff(K2, `\\frac{1}{${ce.box(newDenom).toLatex()}}`, finalLatexTerms.length === 0));
                }
            } else {
                const B = coeffs[i], D = coeffs[i + 1];
                i += 2;
                if (Math.abs(B) < 1e-9 && Math.abs(D) < 1e-9) continue;

                let numStr = '';
                if (Math.abs(B) > 1e-9) {
                    const fracB = toRational(B);
                    numStr += fracB.num === 1 && fracB.den === 1 ? `${variable}` : (fracB.num === -1 && fracB.den === 1 ? `-${variable}` : `${fracB.latex}${variable}`);
                }
                if (Math.abs(D) > 1e-9) {
                    numStr += (numStr && D > 0) ? ` + ${toRational(D).latex}` : (numStr && D < 0 ? ` - ${toRational(-D).latex}` : `${toRational(D).latex}`);
                }
                const sign = integralLatexTerms.length === 0 ? '' : '+ ';
                integralLatexTerms.push(`${sign}\\int \\frac{${numStr}}{${denomLatex}} \\, d${variable}`);

                const a = u.fd.a, b = u.fd.b, c = u.fd.c, k = u.k;
                const K1 = B / (2 * a), K2 = D - (B * b) / (2 * a);

                if (Math.abs(K1) > 1e-9) {
                    if (k === 1) {
                        finalAstTerms.push(['Multiply', toRational(K1).ast, ['Ln', u.fd.base]]);
                        finalLatexTerms.push(formatTermWithCoeff(K1, `\\ln(${ce.box(u.fd.base).toLatex()})`, finalLatexTerms.length === 0));
                    } else {
                        const newDenom = k - 1 === 1 ? u.fd.base : ['Power', u.fd.base, k - 1];
                        finalAstTerms.push(['Multiply', toRational(K1 / (1 - k)).ast, ['Divide', 1, newDenom]]);
                        finalLatexTerms.push(formatTermWithCoeff(K1 / (1 - k), `\\frac{1}{${ce.box(newDenom).toLatex()}}`, finalLatexTerms.length === 0));
                    }
                }
                if (Math.abs(K2) > 1e-9) {
                    const p = b / (2 * a), q = Math.sqrt((c / a) - p * p);
                    const xPlusP = p === 0 ? variable : (p > 0 ? `(${variable} + ${toRational(p).latex})` : `(${variable} - ${toRational(-p).latex})`);

                    if (k === 1) {
                        const C_arc = K2 / (a * q);
                        finalAstTerms.push(['Multiply', toRational(C_arc).ast, ['Arctan', ['Divide', ['Add', variable, toRational(p).ast], toRational(q).ast]]]);
                        finalLatexTerms.push(formatTermWithCoeff(C_arc, `\\arctan\\left(\\frac{${xPlusP}}{${toRational(q).latex}}\\right)`, finalLatexTerms.length === 0));
                    } else if (k === 2) {
                        const C1 = K2 / (2 * a * a * q * q), C2 = K2 / (2 * a * a * q * q * q);
                        finalAstTerms.push(['Multiply', toRational(C1).ast, ['Divide', ['Add', variable, toRational(p).ast], u.fd.base]]);
                        finalAstTerms.push(['Multiply', toRational(C2).ast, ['Arctan', ['Divide', ['Add', variable, toRational(p).ast], toRational(q).ast]]]);
                        finalLatexTerms.push(formatTermWithCoeff(C1, `\\frac{${xPlusP}}{${ce.box(u.fd.base).toLatex()}}`, finalLatexTerms.length === 0));
                        finalLatexTerms.push(formatTermWithCoeff(C2, `\\arctan\\left(\\frac{${xPlusP}}{${toRational(q).latex}}\\right)`, finalLatexTerms.length === 0));
                    }
                }
            }
        }

        if (steps) steps.push({
            title: "逐项求积并化简得到关于原变量的原函数",
            latex: cleanMathLatex(`${finalLatexTerms.join(' ').replace(/\+ -/g, '- ')}`)
        });

        return ce.box(['Add', ...finalAstTerms]).simplify();
    }

    return ce.box(['Integrate', ['Divide', numNode, denNode], variable]).evaluate();
}

/**
 * 分部积分法引擎 (Integration by Parts: \int u v' dx = u v - \int u' v dx)
 */
export function integrateByParts(uNode, dvNode, variable, ce, steps) {
    const du = differentiateNode(uNode, variable, ce, null).simplify();
    const v = integrateNode(dvNode, variable, ce, null).simplify();

    if (steps) {
        steps.push({
            title: "应用分部积分公式：\\int u \\, dv = uv - \\int v \\, du",
            latex: `\\text{设 } u = ${ce.box(uNode).toLatex()}, \\quad dv = ${ce.box(dvNode).toLatex()} \\, d${variable} \\implies du = ${cleanMathLatex(du.toLatex())} \\, d${variable}, \\quad v = ${cleanMathLatex(v.toLatex())}`
        });
    }

    const uvTerm = makeMultiply([uNode, v.json], ce).simplify();
    const remIntegrand = makeMultiply([v.json, du.json], ce).simplify();

    if (steps) {
        steps.push({
            title: "代入分部积分公式展开",
            latex: `uv - \\int v \\, du = ${cleanMathLatex(uvTerm.toLatex())} - \\int \\left(${cleanMathLatex(remIntegrand.toLatex())}\\right) d${variable}`
        });
    }

    const intRem = integrateNode(remIntegrand.json, variable, ce, steps);
    if (steps && !isUnevaluatedIntegral(intRem)) {
        steps.push({ title: '算出余下的积分，代回并保留括号前的负号',
            latex: 'I=' + uvTerm.toLatex() + '-\\left(' + intRem.toLatex() + '\\right)' });
    }
    const finalResult = ce.box(['Subtract', uvTerm.json, intRem.json]).simplify();

    return finalResult;
}

/**
 * 三角有理式万能代换 (Weierstrass Substitution: t = tan(x/2))
 */
export function integrateTrigRational(node, variable, ce, steps) {
    const nodeExpr = ce.box(node);

    const tVar = 't';
    let numPolyT = 2;
    let denPolyT = null;

    if (Array.isArray(node) && node[0] === 'Divide') {
        const [, numNode, denNode] = node;
        const denBox = ce.box(denNode);

        const v0 = denBox.subs({ [variable]: 0 }).evaluate().valueOf();
        const vPi = denBox.subs({ [variable]: Math.PI }).evaluate().valueOf();
        const vHalfPi = denBox.subs({ [variable]: Math.PI / 2 }).evaluate().valueOf();

        if (typeof v0 === 'number' && typeof vPi === 'number' && typeof vHalfPi === 'number' && !isNaN(v0) && !isNaN(vPi) && !isNaN(vHalfPi)) {
            const B = (v0 - vPi) / 2;
            const C = (v0 + vPi) / 2;
            const A = vHalfPi - C;

            // 校验：分母必须真的是 A·sin + B·cos + C 的形式，否则不是三角有理式
            const denCheck = MC.compileAST(denNode, variable);
            for (const t of [0.7, 1.9, 3.3, 5.1]) {
                const guess = A * Math.sin(t) + B * Math.cos(t) + C;
                if (!isFinite(denCheck(t)) || Math.abs(denCheck(t) - guess) > 1e-7 * (1 + Math.abs(guess))) return null;
            }

            const a2 = C - B;
            const a1 = 2 * A;
            const a0 = C + B;

            const t2 = ['Power', tVar, 2];
            const terms = [];
            if (Math.abs(a2) > 1e-7) terms.push(a2 === 1 ? t2 : ['Multiply', toRational(a2).ast, t2]);
            if (Math.abs(a1) > 1e-7) terms.push(a1 === 1 ? tVar : ['Multiply', toRational(a1).ast, tVar]);
            if (Math.abs(a0) > 1e-7) terms.push(toRational(a0).ast);

            denPolyT = terms.length === 0 ? 1 : (terms.length === 1 ? terms[0] : ['Add', ...terms]);

            if (numNode !== 1 && numNode !== '1') {
                const numBox = ce.box(numNode);
                const n0 = numBox.subs({ [variable]: 0 }).evaluate().valueOf();
                const nPi = numBox.subs({ [variable]: Math.PI }).evaluate().valueOf();
                const nHalfPi = numBox.subs({ [variable]: Math.PI / 2 }).evaluate().valueOf();
                if (typeof n0 === 'number' && typeof nPi === 'number' && typeof nHalfPi === 'number' && !isNaN(n0) && !isNaN(nPi) && !isNaN(nHalfPi)) {
                    const nB = (n0 - nPi) / 2;
                    const nC = (n0 + nPi) / 2;
                    const nA = nHalfPi - nC;
                    const na2 = 2 * (nC - nB), na1 = 4 * nA, na0 = 2 * (nC + nB);
                    const nTerms = [];
                    if (Math.abs(na2) > 1e-7) nTerms.push(na2 === 1 ? t2 : ['Multiply', toRational(na2).ast, t2]);
                    if (Math.abs(na1) > 1e-7) nTerms.push(na1 === 1 ? tVar : ['Multiply', toRational(na1).ast, tVar]);
                    if (Math.abs(na0) > 1e-7) nTerms.push(toRational(na0).ast);
                    numPolyT = nTerms.length === 0 ? 0 : (nTerms.length === 1 ? nTerms[0] : ['Add', ...nTerms]);
                } else {
                    denPolyT = null;
                }
            }
        }
    }

    if (!denPolyT) {
        return null;
    }

    if (steps) steps.push({
        title: "识别为三角有理式，应用万能代换公式（Weierstrass Substitution）",
        latex: `\\text{令 } t = \\tan\\left(\\frac{${variable}}{2}\\right) \\implies \\sin(${variable}) = \\frac{2t}{1+t^2}, \\quad \\cos(${variable}) = \\frac{1-t^2}{1+t^2}, \\quad d${variable} = \\frac{2}{1+t^2} \\, dt`
    });

    if (steps) steps.push({
        title: "代入并通分整理为关于代换变量 t 的标准有理分式",
        latex: `\\int ${cleanMathLatex(nodeExpr.toLatex())} \\, d${variable} = \\int \\frac{${cleanMathLatex(ce.box(numPolyT).toLatex())}}{${cleanMathLatex(ce.box(denPolyT).toLatex())}} \\, dt`
    });

    const resInT = integratePartialFractions(numPolyT, denPolyT, tVar, ce, steps);
    const backSubAst = substituteVariable(resInT.json, tVar, ['Tan', ['Divide', variable, 2]]);
    const finalResult = ce.box(backSubAst).simplify();

    if (steps) steps.push({
        title: `回代 t = \\tan\\left(\\frac{${variable}}{2}\\right) 得出最终原函数`,
        latex: `${cleanMathLatex(finalResult.toLatex())}`
    });

    return finalResult;
}

// ==========================================
// 2.5 进阶积分策略：线性代换、三角幂/积、指数×三角、u-换元、有理函数
// ==========================================

let _integrationDepth = 0;

export function isUnevaluatedIntegral(boxed) {
    try { return JSON.stringify(boxed.json).includes('"Integrate"'); } catch (e) { return false; }
}

function linearArg(node, variable) {
    const p = MC.polyFromAst(node, variable);
    return p && MC.pDeg(p) === 1 ? { a: p[1], b: p[0] } : null;
}

function constValue(node) {
    try {
        const v = MC.compileAST(node, '__none__')(0);
        return typeof v === 'number' && isFinite(v) ? v : null;
    } catch (e) { return null; }
}

const ELEMENTARY_ANTIDERIVS = {
    Sin: u => ['Negate', ['Cos', u]],
    Cos: u => ['Sin', u],
    Tan: u => ['Negate', ['Ln', ['Abs', ['Cos', u]]]],
    Cot: u => ['Ln', ['Abs', ['Sin', u]]],
    Sec: u => ['Ln', ['Abs', ['Add', ['Sec', u], ['Tan', u]]]],
    Csc: u => ['Negate', ['Ln', ['Abs', ['Add', ['Csc', u], ['Cot', u]]]]],
    Exp: u => ['Exp', u],
    Sinh: u => ['Cosh', u],
    Cosh: u => ['Sinh', u],
    Tanh: u => ['Ln', ['Cosh', u]],
    Ln: u => ['Subtract', ['Multiply', u, ['Ln', u]], u],
    Log: u => ['Divide', ['Subtract', ['Multiply', u, ['Ln', u]], u], ['Ln', 10]],
    Arctan: u => ['Subtract', ['Multiply', u, ['Arctan', u]], ['Multiply', ['Rational', 1, 2], ['Ln', ['Add', 1, ['Power', u, 2]]]]],
    Arcsin: u => ['Add', ['Multiply', u, ['Arcsin', u]], ['Sqrt', ['Subtract', 1, ['Power', u, 2]]]],
    Arccos: u => ['Subtract', ['Multiply', u, ['Arccos', u]], ['Sqrt', ['Subtract', 1, ['Power', u, 2]]]],
    Sqrt: u => ['Multiply', ['Rational', 2, 3], ['Power', u, ['Rational', 3, 2]]]
};
// 当自变量本身就是积分变量时，旧规则已有更详细的步骤，不重复拦截
const LEGACY_HANDLED = new Set(['Sin', 'Cos', 'Tan', 'Cot', 'Exp', 'Ln', 'Arctan']);

/** ∫ kind^n(u) du 的递推公式（kind: Sin | Cos | Tan） */
function trigPowerAst(kind, n, u) {
    if (n === 0) return u;
    if (n === 1) return ELEMENTARY_ANTIDERIVS[kind](u);
    const rec = trigPowerAst(kind, n - 2, u);
    if (kind === 'Sin') {
        return ['Add',
            ['Negate', ['Divide', ['Multiply', ['Power', ['Sin', u], n - 1], ['Cos', u]], n]],
            ['Multiply', ['Rational', n - 1, n], rec]];
    }
    if (kind === 'Cos') {
        return ['Add',
            ['Divide', ['Multiply', ['Power', ['Cos', u], n - 1], ['Sin', u]], n],
            ['Multiply', ['Rational', n - 1, n], rec]];
    }
    return ['Subtract', ['Divide', ['Power', ['Tan', u], n - 1], n - 1], rec];
}

function divideByA(ast, a) {
    return Math.abs(a - 1) < 1e-12 ? ast : ['Divide', ast, MC.numAst(a)];
}

/** 解析三角因子：返回 { kind: 'Sin'|'Cos', power, arg } 或 null */
function parseTrigFactor(node) {
    const n = unwrapAST(node).expr;
    if (!Array.isArray(n)) return null;
    if ((n[0] === 'Sin' || n[0] === 'Cos') && n.length === 2) return { kind: n[0], power: 1, arg: n[1] };
    if (n[0] === 'Square') {
        const inner = unwrapAST(n[1]).expr;
        if (Array.isArray(inner) && (inner[0] === 'Sin' || inner[0] === 'Cos')) return { kind: inner[0], power: 2, arg: inner[1] };
    }
    if (n[0] === 'Power') {
        const inner = unwrapAST(n[1]).expr;
        const e = constValue(n[2]);
        if (Array.isArray(inner) && (inner[0] === 'Sin' || inner[0] === 'Cos') && e !== null && Number.isInteger(e) && e >= 1 && e <= 12) {
            return { kind: inner[0], power: e, arg: inner[1] };
        }
    }
    return null;
}

function tryExpandCE(ast, ce) {
    try {
        const r = ce.box(['Expand', ast]).evaluate();
        return r;
    } catch (e) { return null; }
}

function integrateElementary(node, op, args, variable, ce) {
    const sub = [];
    const nodeLatex = cleanMathLatex(ce.box(node).toLatex());
    const done = (ast, title, latex) => {
        if (title) sub.push({ title, latex: latex || `\\int ${nodeLatex} \\, d${variable} = ${cleanMathLatex(ce.box(ast).toLatex())}` });
        return { ast, sub };
    };

    // --- (a) 基本函数 + 线性内层：∫ f(ax+b) dx = F(ax+b)/a
    if (ELEMENTARY_ANTIDERIVS[op] && args.length === 1) {
        const lin = linearArg(args[0], variable);
        if (lin && !(Math.abs(lin.a - 1) < 1e-12 && Math.abs(lin.b) < 1e-12 && LEGACY_HANDLED.has(op))) {
            const u = MC.polyToAst([lin.b, lin.a], variable);
            const uLatex = cleanMathLatex(ce.box(u).toLatex());
            const G = ELEMENTARY_ANTIDERIVS[op](u);
            return done(divideByA(G, lin.a),
                Math.abs(lin.a - 1) < 1e-12 && Math.abs(lin.b) < 1e-12 ? '查基本积分表' : `线性换元：令 u = ${uLatex}，则 du = ${MC.fmt(lin.a)}\\,d${variable}`);
        }
    }

    if (op === 'Power' && args.length === 2) {
        const baseN = unwrapAST(args[0]).expr;
        const n = constValue(args[1]);

        // (b) 线性底数的幂：(ax+b)^n
        const linBase = linearArg(baseN, variable);
        if (linBase && n !== null && !(Math.abs(linBase.a - 1) < 1e-12 && Math.abs(linBase.b) < 1e-12)) {
            const u = MC.polyToAst([linBase.b, linBase.a], variable);
            const G = Math.abs(n + 1) < 1e-12 ? ['Ln', ['Abs', u]] : ['Divide', ['Power', u, MC.numAst(n + 1)], MC.numAst(n + 1)];
            return done(divideByA(G, linBase.a), `线性换元：令 u = ${cleanMathLatex(ce.box(u).toLatex())}，应用幂函数积分法则`);
        }

        // (c) 指数函数 c^{ax+b}
        const linExp = linearArg(args[1], variable);
        if (linExp && constValue(baseN) !== null && constValue(baseN) > 0 && Math.abs(constValue(baseN) - 1) > 1e-12) {
            const c = constValue(baseN);
            const u = MC.polyToAst([linExp.b, linExp.a], variable);
            const G = Math.abs(c - Math.E) < 1e-12 ? ['Exp', u] : ['Divide', ['Power', baseN, u], ['Ln', baseN]];
            return done(divideByA(G, linExp.a), '指数函数积分：\\int a^u \\, du = \\frac{a^u}{\\ln a}');
        }

        // (d) Sec^2 / Csc^2 / Sin^n / Cos^n / Tan^n （线性内层）
        if (Array.isArray(baseN) && n !== null && Number.isInteger(n) && n >= 2 && n <= 12 && baseN.length === 2) {
            const lin = linearArg(baseN[1], variable);
            if (lin) {
                const u = MC.polyToAst([lin.b, lin.a], variable);
                if (baseN[0] === 'Sec' && n === 2) return done(divideByA(['Tan', u], lin.a), '查基本积分表：\\int \\sec^2 u \\, du = \\tan u');
                if (baseN[0] === 'Csc' && n === 2) return done(divideByA(['Negate', ['Cot', u]], lin.a), '查基本积分表：\\int \\csc^2 u \\, du = -\\cot u');
                if (['Sin', 'Cos', 'Tan'].includes(baseN[0]) && !(baseN[0] !== 'Tan' && n === 2 && Math.abs(lin.a - 1) < 1e-12 && Math.abs(lin.b) < 1e-12)) {
                    const title = baseN[0] === 'Tan'
                        ? `应用递推公式：\\int \\tan^n u \\, du = \\frac{\\tan^{n-1} u}{n-1} - \\int \\tan^{n-2} u \\, du （n = ${n}）`
                        : `应用降幂递推公式：\\int ${baseN[0] === 'Sin' ? '\\sin' : '\\cos'}^n u \\, du = ${baseN[0] === 'Sin' ? '-\\frac{\\sin^{n-1} u \\cos u}{n}' : '\\frac{\\cos^{n-1} u \\sin u}{n}'} + \\frac{n-1}{n}\\int ${baseN[0] === 'Sin' ? '\\sin' : '\\cos'}^{n-2} u \\, du （n = ${n}）`;
                    return done(divideByA(trigPowerAst(baseN[0], n, u), lin.a), title);
                }
            }
        }
    }

    // --- (e) Multiply：三角乘积 / 指数×三角
    if (op === 'Multiply') {
        const factors = args.map(a => unwrapAST(a).expr);

        // 指数 × 三角
        if (factors.length === 2) {
            const asExp = (f) => {
                if (Array.isArray(f) && f[0] === 'Exp') { const l = linearArg(f[1], variable); return l ? { lin: l, arg: f[1] } : null; }
                if (Array.isArray(f) && f[0] === 'Power' && (f[1] === 'ExponentialE' || f[1] === 'e')) { const l = linearArg(f[2], variable); return l ? { lin: l, arg: f[2] } : null; }
                return null;
            };
            for (const [i, j] of [[0, 1], [1, 0]]) {
                const ex = asExp(factors[i]);
                const tr = parseTrigFactor(factors[j]);
                if (ex && tr && tr.power === 1 && Math.abs(ex.lin.a) > 1e-12) {
                    const lin2 = linearArg(tr.arg, variable);
                    if (!lin2) continue;
                    const p = ex.lin.a, r = lin2.a;
                    const E = ['Exp', MC.polyToAst([ex.lin.b, ex.lin.a], variable)];
                    const S = ['Sin', tr.arg], C = ['Cos', tr.arg];
                    const bracket = tr.kind === 'Sin'
                        ? ['Subtract', ['Multiply', MC.numAst(p), S], ['Multiply', MC.numAst(r), C]]
                        : ['Add', ['Multiply', MC.numAst(p), C], ['Multiply', MC.numAst(r), S]];
                    return done(['Divide', ['Multiply', E, bracket], MC.numAst(p * p + r * r)],
                        '指数函数与三角函数乘积：连续两次分部积分后移项（循环积分），得 \\int e^{px}\\sin(rx)\\,dx = \\frac{e^{px}(p\\sin rx - r\\cos rx)}{p^2+r^2}');
                }
            }
        }

        // 三角函数之间的乘积
        const trigs = factors.map(parseTrigFactor);
        if (trigs.length >= 1 && trigs.every(t => t)) {
            const sameArg = trigs.every(t => JSON.stringify(t.arg) === JSON.stringify(trigs[0].arg));
            const lin = sameArg ? linearArg(trigs[0].arg, variable) : null;
            if (sameArg && lin) {
                let m = 0, nn = 0;
                trigs.forEach(t => { if (t.kind === 'Sin') m += t.power; else nn += t.power; });
                const u = trigs[0].arg;
                const mkPoly = (kOdd, other, flip) => {
                    // ∫ sin^m cos^n du，m 为奇数：令 t = cos u；n 为奇数：令 t = sin u
                    const k = (kOdd - 1) / 2;
                    let P = MC.pMul(MC.pPow([1, 0, -1], k), [...new Array(other).fill(0), 1]);
                    const F = MC.polyAntiderivativeAst(P, 't');
                    const back = substituteVariable(F, 't', flip);
                    return back;
                };
                if (m % 2 === 1) {
                    const F = mkPoly(m, nn, ['Cos', u]);
                    return done(divideByA(['Negate', F], lin.a), `\\sin 的次数为奇数：拆出一个 \\sin u\\,du = -d(\\cos u)，令 t = \\cos u，其余 \\sin^2 u = 1 - t^2`);
                }
                if (nn % 2 === 1) {
                    const F = mkPoly(nn, m, ['Sin', u]);
                    return done(divideByA(F, lin.a), `\\cos 的次数为奇数：拆出一个 \\cos u\\,du = d(\\sin u)，令 t = \\sin u，其余 \\cos^2 u = 1 - t^2`);
                }
                // 两者皆为偶数：半角公式降幂后展开
                if (m + nn <= 8) {
                    const u2 = ['Multiply', 2, u];
                    const expr = ['Multiply',
                        ['Power', ['Divide', ['Subtract', 1, ['Cos', u2]], 2], m / 2],
                        ['Power', ['Divide', ['Add', 1, ['Cos', u2]], 2], nn / 2]];
                    const ex = tryExpandCE(expr, ce);
                    if (ex) {
                        const inner = integrateNode(ex.json, variable, ce, null);
                        if (!isUnevaluatedIntegral(inner)) {
                            return done(inner.json, '\\sin、\\cos 均为偶次幂：用半角公式 \\sin^2 u = \\frac{1-\\cos 2u}{2}, \\cos^2 u = \\frac{1+\\cos 2u}{2} 降幂');
                        }
                    }
                }
            }
            // sin·cos / sin·sin / cos·cos 不同角：积化和差
            if (trigs.length === 2 && trigs.every(t => t.power === 1)) {
                const A = trigs[0].arg, B = trigs[1].arg;
                const la = linearArg(A, variable), lb = linearArg(B, variable);
                if (la && lb) {
                    const sum = ['Add', A, B], diff = ['Subtract', A, B];
                    let rewrite, formula;
                    const k0 = trigs[0].kind, k1 = trigs[1].kind;
                    if (k0 === 'Sin' && k1 === 'Cos') { rewrite = ['Add', ['Sin', sum], ['Sin', diff]]; formula = '\\sin A\\cos B = \\frac{\\sin(A+B)+\\sin(A-B)}{2}'; }
                    else if (k0 === 'Cos' && k1 === 'Sin') { rewrite = ['Subtract', ['Sin', sum], ['Sin', diff]]; formula = '\\cos A\\sin B = \\frac{\\sin(A+B)-\\sin(A-B)}{2}'; }
                    else if (k0 === 'Sin') { rewrite = ['Subtract', ['Cos', diff], ['Cos', sum]]; formula = '\\sin A\\sin B = \\frac{\\cos(A-B)-\\cos(A+B)}{2}'; }
                    else { rewrite = ['Add', ['Cos', diff], ['Cos', sum]]; formula = '\\cos A\\cos B = \\frac{\\cos(A-B)+\\cos(A+B)}{2}'; }
                    const half = ['Multiply', ['Rational', 1, 2], rewrite];
                    const inner = integrateNode(half, variable, ce, null);
                    if (!isUnevaluatedIntegral(inner)) return done(inner.json, `积化和差：${formula}`);
                }
            }
        }
    }

    // --- (f) 1/√(二次式)
    if (op === 'Divide' && args.length === 2) {
        const den = unwrapAST(args[1]).expr;
        const k = constValue(args[0]);
        if (k !== null && Array.isArray(den) && den[0] === 'Sqrt') {
            const q = MC.polyFromAst(den[1], variable);
            if (q && MC.pDeg(q) === 2) {
                const [c, b, a] = q;
                const Q = den[1];
                let G;
                if (a > 0) {
                    const sa = Math.sqrt(a);
                    G = ['Multiply', MC.numAst(1 / sa), ['Ln', ['Abs', ['Add',
                        ['Multiply', MC.numAst(2 * sa), ['Sqrt', Q]],
                        ['Add', ['Multiply', MC.numAst(2 * a), variable], MC.numAst(b)]]]]];
                } else if (a < 0) {
                    const sa = Math.sqrt(-a), disc = Math.sqrt(b * b - 4 * a * c);
                    G = ['Multiply', MC.numAst(1 / sa), ['Arcsin', ['Divide', ['Add', ['Multiply', MC.numAst(-2 * a), variable], MC.numAst(-b)], MC.numAst(disc)]]];
                }
                if (G) return done(['Multiply', MC.numAst(k), G], '配方后套用公式：\\int \\frac{dx}{\\sqrt{ax^2+bx+c}}');
            }
        }
    }
    return null;
}

/** 通用 u-换元：枚举被积函数的内层子表达式 g，检验 f(x)/g'(x) 是否只依赖 u */
function integrateBySubstitution(node, variable, ce, bounds) {
    const uName = variable === 'u' ? 'w' : 'u';
    const candidates = new Map();
    const collect = (n0) => {
        const n = unwrapAST(n0).expr;
        if (!Array.isArray(n)) return;
        n.slice(1).forEach(collect);
        if (!isConstant(n, variable)) candidates.set(JSON.stringify(n), n);
    };
    collect(node);
    candidates.delete(JSON.stringify(node));
    const list = [...candidates.values()].sort((p, q) => JSON.stringify(q).length - JSON.stringify(p).length).slice(0, 8);

    const replaceNode = (n0, targetKey, name) => {
        const n = unwrapAST(n0).expr;
        if (Array.isArray(n)) {
            if (JSON.stringify(n) === targetKey) return name;
            return [n[0], ...n.slice(1).map(a => replaceNode(a, targetKey, name))];
        }
        return n;
    };

    for (const g of list) {
        try {
            const key = JSON.stringify(g);
            const nodeU = replaceNode(node, key, uName);
            if (JSON.stringify(nodeU) === JSON.stringify(node)) continue;
            const lin = linearArg(g, variable);
            let integrandU;
            if (lin) {
                // x = (u - b)/a, dx = du/a
                const xOfU = ['Divide', ['Subtract', uName, MC.numAst(lin.b)], MC.numAst(lin.a)];
                const withX = substituteVariable(nodeU, variable, xOfU);
                integrandU = ce.box(['Divide', withX, MC.numAst(lin.a)]).simplify();
            } else {
                const dg = differentiateNode(g, variable, ce, null).simplify();
                if (dg.json === 0) continue;
                integrandU = ce.box(['Divide', nodeU, dg.json]).simplify();
            }
            if (MC.containsSymbol(integrandU.json, variable)) continue;

            const innerSteps = [];
            const inner = integrateNode(integrandU.json, uName, ce, innerSteps);
            if (isUnevaluatedIntegral(inner)) continue;
            const back = ce.box(substituteVariable(inner.json, uName, g));
            const gLatex = cleanMathLatex(ce.box(g).toLatex());
            const derivative = lin ? MC.fmt(lin.a) : differentiateNode(g, variable, ce, null).simplify().toLatex();
            const sub = [
                { title: '观察复合结构，选取内层函数并求微分', kind: 'method',
                    latex: uName + '=' + gLatex + ',\\quad d' + uName + '=\\left(' + derivative + '\\right)\\,d' + variable },
                { title: '将被积式和微分一起替换，消去原变量',
                    latex: 'I=\\int ' + integrandU.toLatex() + '\\,d' + uName },
                ...innerSteps,
                { title: '先取一个原函数，再代回原变量',
                    latex: 'F(' + variable + ')=\\left.' + inner.toLatex() + '\\right|_{' + uName + '=' + gLatex + '}=' + back.toLatex() }
            ];
            if (bounds) {
                const [start, end] = bounds.map(t => ce.box(g).subs({ [variable]: t }).evaluate().toLatex());
                sub.splice(1, 0, {
                    title: '按原上下限的顺序换限，再求原函数',
                    latex: '\\int_{' + start + '}^{' + end + '}' + integrandU.toLatex() + '\\,d' + uName
                });
            }
            return { ast: back.json, sub };
        } catch (e) { /* 尝试下一个候选 */ }
    }
    return null;
}

/** 进阶策略总入口；成功返回 CE 盒装表达式，失败返回 null */
function integrateAdvanced(node, op, args, variable, ce, steps) {
    if (_integrationDepth >= 4) return null;
    _integrationDepth++;
    try {
        // 1) 有理函数（含多项式乘积展开）
        const trivialPower = (op === 'Power' && unwrapAST(args[0]).expr === variable)
            || (op === 'Divide' && args.length === 2 && isConstant(args[0], variable) && unwrapAST(args[1]).expr === variable);
        if (!trivialPower) {
            const R = MC.ratFromAst(node, variable);
            if (R) {
                const red = MC.reduceRat(R);
                if (MC.pDeg(red.d) === 0) {
                    const P = MC.pScale(red.n, 1 / red.d[0]);
                    if (steps) steps.push({ title: '被积函数为多项式：展开后逐项应用幂函数积分法则', latex: `\\int \\left(${MC.polyLatex(P, variable)}\\right) d${variable}` });
                    return ce.box(MC.polyAntiderivativeAst(P, variable));
                }
                const ir = MC.integrateRational(red.n, red.d, variable);
                if (ir) {
                    if (steps) { steps.push({ title: '被积函数为有理函数', latex: `\\int \\frac{${MC.polyLatex(red.n, variable)}}{${MC.polyLatex(red.d, variable)}} \\, d${variable}` }); steps.push(...ir.steps); }
                    return ce.box(ir.ast);
                }
            }
        }
        // 2) 基本公式、三角幂/积、指数×三角
        const el = integrateElementary(node, op, args, variable, ce);
        if (el) { if (steps) steps.push(...el.sub); return ce.box(el.ast); }
        // 3) 通用 u-换元
        const us = integrateBySubstitution(node, variable, ce);
        if (us) { if (steps) steps.push(...us.sub); return ce.box(us.ast); }
        return null;
    } catch (e) {
        return null;
    } finally {
        _integrationDepth--;
    }
}

/**
 * 通用单节点不定积分求解器 (支持多项式、和差、常数倍提取、第一类换元法、分部积分法、部分分式)
 */
export function integrateNode(node, variable, ce, steps) {
    const { expr: unwrappedNode } = unwrapAST(node);
    const nodeExpr = ce.box(unwrappedNode);

    if (isConstant(unwrappedNode, variable)) {
        return makeMultiply([unwrappedNode, variable], ce).simplify();
    }
    if (unwrappedNode === variable) {
        return ce.box(['Multiply', ['Rational', 1, 2], ['Power', variable, 2]]).simplify();
    }
    if (!Array.isArray(unwrappedNode)) {
        return ce.box(['Integrate', unwrappedNode, variable]).evaluate();
    }

    const [op, ...args] = unwrappedNode;

    // 1. 和法则
    if (op === 'Add') {
        if (steps) steps.push({
            title: "应用积分和差法则：逐项分别求积分",
            latex: cleanMathLatex(`\\int \\left(${nodeExpr.toLatex()}\\right) d${variable} = ` +
                args.map(arg => `\\int ${ce.box(unwrapAST(arg).expr).toLatex()} \\, d${variable}`).join(' + '))
        });
        const integratedArgs = args.map(arg => integrateNode(arg, variable, ce, steps));
        return ce.box(['Add', ...integratedArgs.map(i => i.json)]).simplify();
    }

    // 2. 减法则
    if (op === 'Subtract' && args.length === 2) {
        const intU = integrateNode(args[0], variable, ce, steps);
        const intV = integrateNode(args[1], variable, ce, steps);
        return ce.box(['Subtract', intU.json, intV.json]).simplify();
    }

    // 3. 相反数法则
    if (op === 'Negate' && args.length === 1) {
        const intU = integrateNode(args[0], variable, ce, steps);
        return ce.box(['Negate', intU.json]).simplify();
    }

    // 4. 乘积法则与常数提取
    if (op === 'Multiply') {
        const constants = args.filter(a => isConstant(a, variable));
        const variables = args.filter(a => !isConstant(a, variable));

        if (constants.length > 0) {
            const cBox = makeMultiply(constants, ce);
            const vBox = variables.length === 0 ? 1 : (variables.length === 1 ? variables[0] : ['Multiply', ...variables]);
            if (steps) steps.push({
                title: "应用积分常数倍法则：将常数因子提取至积分号外",
                latex: `\\int \\left(${cleanMathLatex(nodeExpr.toLatex())}\\right) d${variable} = ${cleanMathLatex(cBox.toLatex())} \\int \\left(${cleanMathLatex(ce.box(vBox).toLatex())}\\right) d${variable}`
            });
            const intV = integrateNode(vBox, variable, ce, steps);
            return makeMultiply([cBox.json, intV.json], ce).simplify();
        }

        if (args.length === 2) {
            const [u, v] = args;
            const isPoly = (item) => {
                const unw = unwrapAST(item).expr;
                return unw === variable || (Array.isArray(unw) && unw[0] === 'Power' && unw[1] === variable && isConstant(unw[2], variable));
            };
            const isExpOrTrig = (item) => {
                const unw = unwrapAST(item).expr;
                return Array.isArray(unw) && ['Exp', 'Sin', 'Cos'].includes(unw[0]);
            };
            const isLogOrArc = (item) => {
                const unw = unwrapAST(item).expr;
                return Array.isArray(unw) && ['Ln', 'Log', 'Arctan', 'Arcsin'].includes(unw[0]);
            };

            if (isPoly(u) && isExpOrTrig(v)) {
                return integrateByParts(u, v, variable, ce, steps);
            }
            if (isPoly(v) && isExpOrTrig(u)) {
                return integrateByParts(v, u, variable, ce, steps);
            }
            if (isPoly(u) && isLogOrArc(v)) {
                return integrateByParts(v, u, variable, ce, steps);
            }
            if (isPoly(v) && isLogOrArc(u)) {
                return integrateByParts(u, v, variable, ce, steps);
            }
        }
    }

    // 4.5 进阶策略：多项式/有理函数、线性代换、三角幂与积、指数×三角、u-换元
    {
        const adv = integrateAdvanced(unwrappedNode, op, args, variable, ce, steps);
        if (adv) return adv;
    }

    // 5. 对数函数积分 \int \ln(x) dx = x \ln(x) - x
    if (op === 'Ln' && args[0] === variable) {
        if (steps) steps.push({
            title: "对 \\ln(x) 应用分部积分法",
            latex: `\\int \\ln(${variable}) \\, d${variable} = ${variable} \\ln(${variable}) - \\int ${variable} \\cdot \\frac{1}{${variable}} \\, d${variable} = ${variable}\\ln(${variable}) - ${variable}`
        });
        return ce.box(['Subtract', ['Multiply', variable, ['Ln', variable]], variable]);
    }

    // 6. 反正切函数积分 \int \arctan(x) dx
    if (op === 'Arctan' && args[0] === variable) {
        return integrateByParts(unwrappedNode, 1, variable, ce, steps);
    }

    // 7. 三角函数
    if (hasTrigFunctions(unwrappedNode, variable)) {
        if (op === 'Sin' && args[0] === variable) return ce.box(['Negate', ['Cos', variable]]).simplify();
        if (op === 'Cos' && args[0] === variable) return ce.box(['Sin', variable]);
        if (op === 'Tan' && args[0] === variable) {
            if (steps) steps.push({
                title: "改写为商形式应用第一类换元法",
                latex: `\\int \\tan(${variable}) \\, d${variable} = \\int \\frac{\\sin(${variable})}{\\cos(${variable})} \\, d${variable} = -\\ln|\\cos(${variable})|`
            });
            return ce.box(['Negate', ['Ln', ['Abs', ['Cos', variable]]]]).simplify();
        }
        if (op === 'Cot' && args[0] === variable) {
            return ce.box(['Ln', ['Abs', ['Sin', variable]]]).simplify();
        }

        const baseExpr = unwrapAST(args[0]).expr;
        const isExp2 = args[1] === 2 || args[1] === '2' || (typeof args[1] === 'number' && Math.abs(args[1] - 2) < 1e-9);

        if ((op === 'Power' && isExp2) || op === 'Square') {
            const isBaseSin = Array.isArray(baseExpr) && baseExpr[0] === 'Sin' && unwrapAST(baseExpr[1]).expr === variable;
            const isBaseCos = Array.isArray(baseExpr) && baseExpr[0] === 'Cos' && unwrapAST(baseExpr[1]).expr === variable;
            if (isBaseSin) {
                if (steps) steps.push({
                    title: "应用三角二倍角降幂公式: \\sin^2(x) = \\frac{1 - \\cos(2x)}{2}",
                    latex: `\\int \\sin^2(${variable}) \\, d${variable} = \\int \\frac{1 - \\cos(2${variable})}{2} \\, d${variable} = \\frac{${variable}}{2} - \\frac{\\sin(2${variable})}{4}`
                });
                return ce.box(['Subtract', ['Divide', variable, 2], ['Divide', ['Sin', ['Multiply', 2, variable]], 4]]).simplify();
            }
            if (isBaseCos) {
                if (steps) steps.push({
                    title: "应用三角二倍角降幂公式: \\cos^2(x) = \\frac{1 + \\cos(2x)}{2}",
                    latex: `\\int \\cos^2(${variable}) \\, d${variable} = \\int \\frac{1 + \\cos(2${variable})}{2} \\, d${variable} = \\frac{${variable}}{2} + \\frac{\\sin(2${variable})}{4}`
                });
                return ce.box(['Add', ['Divide', variable, 2], ['Divide', ['Sin', ['Multiply', 2, variable]], 4]]).simplify();
            }
        }

        const trigRationalRes = integrateTrigRational(unwrappedNode, variable, ce, steps);
        if (trigRationalRes) return trigRationalRes;
    }

    // 8. 分式与部分分式
    if (op === 'Divide' && args.length === 2) {
        const [u, v] = args;
        if (isConstant(u, variable) && v === variable) {
            const coeff = toRational(ce.box(u).evaluate().valueOf());
            if (steps) steps.push({
                title: "查基本积分表：\\int \\frac{1}{x} \\, dx = \\ln|x|",
                latex: `\\int \\frac{${ce.box(u).toLatex()}}{${variable}} \\, d${variable} = ${coeff.num === 1 && coeff.den === 1 ? '' : `${coeff.latex} `}\\ln|${variable}|`
            });
            return ce.box(['Multiply', coeff.ast, ['Ln', ['Abs', variable]]]);
        }
        return ce.box(['Integrate', unwrappedNode, variable]).evaluate();
    }

    // 9. 幂函数法则 \int x^n dx = \frac{x^{n+1}}{n+1}
    if (op === 'Power' && args[0] === variable && isConstant(args[1], variable)) {
        const n = ce.box(args[1]).evaluate().valueOf();
        if (Math.abs(n - (-1)) < 1e-9) {
            if (steps) steps.push({ title: "查基本积分表", latex: `\\int \\frac{1}{${variable}} \\, d${variable} = \\ln|${variable}|` });
            return ce.box(['Ln', ['Abs', variable]]);
        }
        const fracExp = toRational(n + 1);
        if (steps) steps.push({
            title: "查基本积分表：应用幂函数积分法则 \\int x^n \\, dx = \\frac{x^{n+1}}{n+1}",
            latex: `\\int ${variable}^{${toRational(n).latex}} \\, d${variable} = \\frac{${variable}^{${fracExp.latex}}}{${fracExp.latex}}`
        });
        return ce.box(['Divide', ['Power', variable, fracExp.ast], fracExp.ast]).simplify();
    }

    // 10. 指数函数
    if (op === 'Exp' && args[0] === variable) {
        return ce.box(['Power', 'ExponentialE', variable]);
    }

    return ce.box(['Integrate', unwrappedNode, variable]).evaluate();
}

/**
 * 把边界 AST 转成数值（支持 ±∞、π、e 等）
 */
export function toNumber(ast, ce) {
    try {
        const v = MC.compileAST(ast, '__v')(0);
        if (typeof v === 'number' && !isNaN(v)) return v;
    } catch (e) { }
    try {
        const v = ce.box(ast).evaluate().valueOf();
        if (typeof v === 'number') return v;
    } catch (e) { }
    return NaN;
}

function boundLatex(ast, num, ce) {
    if (num === Infinity) return '\\infty';
    if (num === -Infinity) return '-\\infty';
    return cleanMathLatex(ce.box(ast).toLatex());
}

/** 用中心差分检验 F' ≈ f，返回 { ok, tested } */
export function verifyAntiderivative(f, F) {
    let tested = 0, bad = 0;
    for (const x of [-2.7, -1.9, -1.3, -0.8, -0.35, 0.15, 0.45, 0.85, 1.35, 1.9, 2.6, 3.3, -3.7, 4.2, -5.3, 8.1, -10.6, 17.1, -23.8, 46.9]) {
        const h = 1e-5;
        const d = (F(x + h) - F(x - h)) / (2 * h), e = f(x);
        if (!isFinite(d) || !isFinite(e)) continue;
        tested++;
        if (Math.abs(d - e) > 1e-4 * (1 + Math.abs(e))) bad++;
    }
    return { ok: tested >= 3 && bad === 0, tested, bad };
}

/** 奇点性质：|f| ~ ε^{-α}。α ≥ 1 时发散 */
function estimateSingularity(f, x0) {
    // 仅供选择数值路径，不将两个采样值当作渐近等价的证明。
    const at = e => Math.max(...[f(x0+e),f(x0-e)].filter(Number.isFinite).map(Math.abs));
    const a=at(1e-4), b=at(1e-6);
    return a>0 && b>0 ? Math.log(b/a)/Math.log(100) : NaN;
}

function plotLayersForIntegral(varName, integrandFn, primitiveFn) {
    const layers = [{ id: 'f', label: `被积函数 f(${varName})`, name: '被积函数', latex: `f(${varName})`, color: '#38bdf8', visible: true, fn: integrandFn }];
    if (primitiveFn) layers.push({ id: 'F', label: `原函数 F(${varName})`, name: '原函数 (C=0)', latex: `F(${varName})`, color: '#c084fc', visible: true, fn: primitiveFn });
    return layers;
}

// 第二类换元始终先求原函数并回代，定积分随后仍用原变量的上下限。
function changeVariable(expr, x, method, ce, steps) {
    const show = a => cleanMathLatex(ce.box(a).toLatex());
    const t = x === 't' ? 'u' : 't';
    const reciprocal = expr?.[0] === 'Divide' && expr[1] === 1;
    const base = reciprocal ? expr[2] : expr;
    const radical = base?.[0] === 'Sqrt';
    const p = MC.polyFromAst(radical ? base[1] : base, x);
    if (radical && p?.length===3 && p[0]>0 && p[1]===0 && p[2]===1) {
        const a2 = MC.numAst(p[0]), a = ['Sqrt',a2], A = show(a), B = show(a2);
        const sec = '\\sec '+t, tan = '\\tan '+t;
        steps.push({title:'三角代换，用正切的平方关系化简根式',kind:'method',
            latex:x+'='+A+tan+',\\quad -\\frac{\\pi}{2}<'+t+'<\\frac{\\pi}{2}'});
        steps.push({title:'区间内正割为正，代入根式与微分',
            latex:show(base)+'='+A+sec+',\\quad d'+x+'='+A+'\\sec^2 '+t+'\\,d'+t});
        if (!reciprocal) {
            steps.push({title:'对正割的三次幂分部积分，取正割为第一因子',
                latex:'I='+B+'J,\\quad J=\\int\\sec^3 '+t+'\\,d'+t+'='+sec+tan+'-\\int '+sec+'('+ '\\sec^2 '+t+'-1)\\,d'+t});
            steps.push({title:'两边同时加上原积分，得到降幂关系',latex:'2J='+sec+tan+'+\\int '+sec+'\\,d'+t});
        }
        steps.push({title:'分子分母同乘正割与正切之和，凑出对数的微分',
            latex:'\\int '+sec+'\\,d'+t+'=\\int\\frac{d('+sec+'+'+tan+')}{'+sec+'+'+tan+'}=\\ln('+sec+'+'+tan+')'});
        const sum=['Divide',['Add',base,x],a];
        steps.push({title:'按代换关系回代',latex:sec+'+'+tan+'='+show(sum)});
        const log=['Ln',sum];
        return ce.box(reciprocal ? log : ['Divide',['Add',['Multiply',x,base],['Multiply',a2,log]],2]);
    }
    if (p?.length === 3 && p[0] > 0 && p[1] === 0 &&
        ((radical && p[2] === -1) || (!radical && reciprocal && p[2] === 1))) {
        const a2 = MC.numAst(p[0]), a = ['Sqrt', a2];
        const A = show(a), B = show(a2);
        const angle = [radical ? 'Arcsin' : 'Arctan', ['Divide', x, a]];
        const trig = radical ? '\\sin ' : '\\tan ';
        steps.push({ title: '三角代换，取反函数的主值区间', kind: 'method',
            latex: x+'='+A+trig+t+',\\quad -\\frac{\\pi}{2}<'+t+'<\\frac{\\pi}{2}' });
        steps.push({ title: radical ? '区间内余弦为正，开方时取正号' : '用正切的平方关系消去分母',
            latex: show(base)+'='+ (radical ? A+'\\cos ' : B+'\\sec^2 ')+t+',\\quad d'+x+'='+A+(radical ? '\\cos ' : '\\sec^2 ')+t+'\\,d'+t });
        if (reciprocal) {
            const k = radical ? '' : '\\frac{1}{'+A+'}';
            steps.push({ title: '约去相同因子，积分后回代', latex: 'I='+k+'\\int d'+t+'='+k+t+',\\quad '+t+'='+show(angle) });
            return ce.box(radical ? angle : ['Divide', angle, a]);
        }
        steps.push({ title: '用二倍角公式降幂再积分',
            latex: 'I='+B+'\\int\\cos^2 '+t+'\\,d'+t+'=\\frac{'+B+'}{2}\\int(1+\\cos 2'+t+')\\,d'+t+'=\\frac{'+B+'}{2}('+t+'+\\sin '+t+'\\cos '+t+')' });
        steps.push({ title: '把角度和三角函数换回原变量', latex: t+'='+show(angle)+',\\quad \\sin '+t+'\\cos '+t+'=\\frac{'+x+show(base)+'}{'+B+'}' });
        return ce.box(['Divide', ['Add', ['Multiply', x, base], ['Multiply', a2, angle]], 2]);
    }
    if (method === 'trigSub') return null;
    // 根式为 sqrt(ax+b) 时，把 x 及微分同时改写为 t 的多项式。
    function findRoot(node) {
        if (!Array.isArray(node)) return;
        if (node[0] === 'Sqrt' && MC.polyFromAst(node[1], x)?.length === 2) return node;
        for (const child of node.slice(1)) {
            const root = findRoot(child);
            if (root) return root;
        }
    }
    const root = findRoot(expr);
    if (!root || MC.freeSymbols(expr).has(t) || (method === 'auto' && base === root)) return null;
    const [b,a] = MC.polyFromAst(root[1], x);
    const sub = MC.polyToAst([-b/a, 0, 1/a], t);
    const dx = ['Multiply', MC.numAst(2/a), t];
    function replace(node) {
        if (!Array.isArray(node)) return node === x ? sub : node;
        if (JSON.stringify(node) === JSON.stringify(root)) return t;
        return [node[0], ...node.slice(1).map(replace)];
    }
    const r = MC.ratFromAst(['Multiply', replace(expr), dx], t);
    if (!r) return null;
    const {n,d} = MC.reduceRat(r);
    const ir = d.length === 1 ? { ast: MC.polyAntiderivativeAst(MC.pScale(n,1/d[0]),t), steps: [] } : MC.integrateRational(n,d,t);
    if (!ir) return null;
    steps.push({ title: '第二类换元，取非负的新变量消去根式', kind: 'method',
        latex: t+'='+show(root)+'\\ge0,\\quad '+x+'='+show(sub)+',\\quad d'+x+'='+show(dx)+'\\,d'+t });
    steps.push({ title: '代入并整理成有理函数', latex: 'I=\\int\\left('+show(['Divide',MC.polyToAst(n,t),MC.polyToAst(d,t)])+'\\right)\\,d'+t });
    steps.push(...ir.steps, { title: '逐项积分，再代回根式', latex: 'I='+show(ir.ast)+',\\quad '+t+'='+show(root) });
    return ce.box(ir.ast).subs({[t]:root});
}

function selectedPrimitive(expr, x, method, ce, steps, bounds) {
    _integrationDepth = 0;
    if (method === 'numeric') return null;
    const structured=structuredPrimitive(expr,x,method,ce,steps);
    if (structured) return ce.box(structured);
    if (['reduction','halfAngle','coefficients'].includes(method)) return null;
    if ((!method || method === 'auto') && expr?.[0] === 'Divide') {
        const n = MC.polyFromAst(expr[1],x), d = MC.polyFromAst(expr[2],x);
        const derivative = d && MC.pDeriv(d);
        if (n && d?.length>1 && n.length===derivative.length) {
            const ratio=n.at(-1)/derivative.at(-1);
            if (ratio && n.every((v,i)=>v===ratio*derivative[i])) {
                const u=x==='u'?'t':'u', factor=ratio===1?'':MC.fmt(ratio);
                steps.push({title:'分子与分母的导数成比例，直接凑微分',kind:'method',
                    latex:u+'='+ce.box(expr[2]).toLatex()+',\\quad d'+u+'=('+MC.polyLatex(derivative,x)+')\\,d'+x});
                steps.push({title:'在分母不为零的区间内积分，再回代',latex:'I='+factor+'\\int\\frac{d'+u+'}{'+u+'}='+factor+'\\ln|'+u+'|'});
                return ce.box(['Multiply',MC.numAst(ratio),['Ln',['Abs',expr[2]]]]);
            }
        }
        if (n?.length===1 && d?.length===3 && d[0]>0 && d[1]===0 && d[2]===1) {
            const a=['Sqrt',MC.numAst(d[0])];
            steps.push({title:'直接套用反正切积分公式',kind:'method',latex:'\\int\\frac{d'+x+'}{a^2+'+x+'^2}=\\frac1a\\arctan\\frac{'+x+'}{a}+C,\\quad a='+ce.box(a).toLatex()});
            return ce.box(['Multiply',['Divide',expr[1],a],['Arctan',['Divide',x,a]]]);
        }
    }
    if (method === 'partial') {
        const r = MC.ratFromAst(expr,x);
        const ir = r && MC.integrateRational(r.n,r.d,x);
        if (!ir || !ir.steps.length) return null;
        steps.push(...ir.steps);
        return ce.box(ir.ast);
    }
    if (['inverseSub','trigSub'].includes(method) || ((!method || method === 'auto') && JSON.stringify(expr).includes('"Sqrt"'))) {
        const result = changeVariable(expr,x,method || 'auto',ce,steps);
        if (result || (method && method !== 'auto')) return result;
    }
    if (method === 'substitution') {
        const result = integrateBySubstitution(expr, x, ce, bounds);
        if (!result) return null;
        steps.push(...result.sub);
        return ce.box(result.ast);
    }
    if (method !== 'parts') return integrateNode(expr, x, ce, steps);

    const factors = expr?.[0] === 'Multiply' ? expr.slice(1) : [expr];
    // 对数和反三角函数优先作为 u。否则优先降低多项式次数。
    const priority = factor => {
        if (['Ln', 'Arctan', 'Arcsin', 'Arccos'].includes(factor?.[0])) return 2;
        const p = MC.polyFromAst(factor, x);
        return p && MC.pDeg(p) > 0 ? 1 : 0;
    };
    const index = factors.findIndex(f => priority(f) === 2);
    const uIndex = index >= 0 ? index : factors.findIndex(f => priority(f) === 1);
    if (uIndex < 0) return null;
    const u = factors[uIndex];
    const rest = factors.filter((_, i) => i !== uIndex);
    const dv = rest.length ? makeMultiply(rest, ce).json : 1;
    steps.push({
        title: index >= 0 ? '对数或反三角函数求导后可以化简，把它选作 u' : '把多项式选作 u，每求导一次就降低一次次数',
        latex: '\\int u\\,dv=uv-\\int v\\,du', kind: 'method'
    });
    const result = integrateByParts(u, dv, x, ce, steps);
    return isUnevaluatedIntegral(result) ? null : result;
}

/** 不定积分、定积分与反常积分。 */
export function solveIntegral({ targetExpr, variable, lower, upper, isDefinite, conditionExpr, method }, ce) {
    const { expr: cleanExpr, inferredVar } = unwrapAST(targetExpr);
    const varName = inferredVar || variable || 'x';
    const steps = [];
    const integrandLatex = cleanMathLatex(ce.box(cleanExpr).toLatex());
    const integrandFn = buildMathFunction(cleanExpr, varName, ce);

    function special(interval) {
        const value=specialIntegral(cleanExpr,varName,ce,steps,interval,method);
        if (!value && method!=='special') return null;
        return formatOutput({resultLatex:value || '\\text{未匹配特殊函数公式，请改用自动选择}',steps,
            plotData:{layers:plotLayersForIntegral(varName,integrandFn,null),points:[]}});
    }
    function unavailable() {
        const reason = method === 'coefficients' ? '需要多项式、指数与正弦或余弦的乘积（整数系数、线性相位）' :
            method === 'reduction' ? '需要二次式的倒数幂或多项式除以二次根式' :
            method === 'halfAngle' ? '需要常数加正弦或余弦的倒数，且常数大于振幅' :
            method === 'partial' ? '需要可分解的有理分式' : method === 'parts' ? '未找到能化简余项的分部组合' : '未找到能消去原变量的有效代换';
        steps.push({ title: reason + '，可改用自动选择', latex: integrandLatex, kind: 'warn' });
        return formatOutput({ resultLatex: '\\text{' + reason + '}', steps,
            plotData: { layers: plotLayersForIntegral(varName, integrandFn, null), points: [] } });
    }
    // ---------- 不定积分 ----------
    if (!isDefinite) {
        steps.push({ title: '确定不定积分目标函数', latex: `\\int ${integrandLatex} \\, d${varName}` });
        _integrationDepth = 0;
        const known=special();
        if (known) return known;
        const rawIntegral = selectedPrimitive(cleanExpr, varName, method, ce, steps);
        if (!rawIntegral) return unavailable();

        if (isUnevaluatedIntegral(rawIntegral)) {
            steps.push({ title: '未能找到初等原函数', latex: `\\int ${integrandLatex} \\, d${varName} \\text{ 无法用本引擎的初等方法表示}` });
            return formatOutput({
                resultLatex: `\\int ${integrandLatex} \\, d${varName} \\quad \\text{(未能求得初等原函数)}`,
                steps,
                plotData: { layers: plotLayersForIntegral(varName, integrandFn, null), points: [] }
            });
        }

        const finalF = rawIntegral.simplify();
        const finalLatexClean = cleanMathLatex(finalF.toLatex());
        const condSuffix = conditionExpr ? ` \\quad (${ce.box(unwrapAST(conditionExpr).expr).toLatex()})` : '';
        const primitiveFn = buildMathFunction(finalF.json, varName, ce);

        const check = verifyAntiderivative(integrandFn, primitiveFn);
        steps.push({
            title: '追加任意积分常数 C',
            latex: `\\int ${integrandLatex} \\, d${varName} = ${finalLatexClean} + C${condSuffix}`
        });
        steps.push({
            title: check.ok ? '数值抽查，原函数的差商与被积函数在采样点吻合' : check.bad ? '数值抽查出现偏差，请核对原函数' : '定义域内有效采样点不足，未完成数值抽查',
            latex: check.ok ? `\\frac{F(${varName}+h)-F(${varName}-h)}{2h}\\approx ${integrandLatex},\\quad h=10^{-5},\\quad n=${check.tested}` : `\\text{(在 ${check.tested} 个采样点中有 ${check.bad} 个不吻合)}`
        });

        return formatOutput({
            resultLatex: `${finalLatexClean} + C${condSuffix}`,
            steps,
            plotData: { layers: plotLayersForIntegral(varName, integrandFn, primitiveFn), points: [] }
        });
    }

    // ---------- 定积分 / 反常积分 ----------
    const L = toNumber(lower, ce), U = toNumber(upper, ce);
    const lowTex = boundLatex(lower, L, ce), upTex = boundLatex(upper, U, ce);
    steps.push({
        title: `确定积分区间 $[${lowTex}, ${upTex}]$`,
        latex: `\\int_{${lowTex}}^{${upTex}} ${integrandLatex} \\, d${varName}`
    });
    if (isNaN(L) || isNaN(U)) {
        return formatOutput({ resultLatex: '\\text{积分上下限无法解析为数值}', steps, plotData: { layers: plotLayersForIntegral(varName, integrandFn, null), points: [] } });
    }

    const lo = Math.min(L, U), hi = Math.max(L, U);
    const improperInf = !isFinite(L) || !isFinite(U);

    const known=special({lo,hi,left:L<=U?lower:upper,right:L<=U?upper:lower,reverse:L>U});
    if (known) return known;
    if (improperInf && !MC.ratFromAst(cleanExpr,varName)) {
        steps.push({title:'尚未证明尾部收敛，有限截断值不足以判定反常积分',kind:'warn',latex:integrandLatex});
        return formatOutput({resultLatex:'\\text{敛散性尚未确定}',steps,plotData:{layers:plotLayersForIntegral(varName,integrandFn,null),points:[]}});
    }
    // 奇点扫描
    let singular = [];
    if (isFinite(lo) && isFinite(hi) && hi > lo) {
        const scan = MC.scanRoots(integrandFn, lo, hi, 3000);
        // 数值求积会跳过非有限样本，不能把整段无定义误当作零面积。
        const cuts = [lo,...scan.edges.filter(p=>p>lo && p<hi),hi].sort((a,b)=>a-b);
        for (let i=1;i<cuts.length;i++) {
            const a=cuts[i-1], b=cuts[i];
            if (b>a && [.25,.5,.75].every(t=>!Number.isFinite(integrandFn(a+(b-a)*t)))) {
                steps.push({title:'区间内部连续多次取样均无实数值，停止数值求积',kind:'warn',latex:MC.fmt(a)+'<'+varName+'<'+MC.fmt(b)});
                return formatOutput({resultLatex:'\\text{无法在此区间计算实数积分}',steps,plotData:{layers:plotLayersForIntegral(varName,integrandFn,null),points:[]}});
            }
        }
        singular = scan.poles.filter(p => p >= lo - 1e-9 && p <= hi + 1e-9);
        // 端点本身无定义
        [lo, hi].forEach(e => { if (!isFinite(integrandFn(e)) && !singular.some(p => Math.abs(p - e) < 1e-6)) { const near = Math.abs(integrandFn(e + (e === lo ? 1 : -1) * 1e-7)); if (near > 1e5) singular.push(e); } });
    }
    for (const p of singular) {
        const alpha=estimateSingularity(integrandFn,p);
        steps.push({title:'局部采样只估计增长速度，不能单独证明收敛或发散',kind:'warn',
            latex:varName+'\\to '+MC.fmt(p)+(Number.isFinite(alpha)?',\\quad \\widehat{\\alpha}\\approx '+alpha.toFixed(3):'')});
        if (!Number.isFinite(alpha) || alpha>=.95) {
            return formatOutput({resultLatex:'\\text{奇点附近敛散性尚未确定}',steps,
                plotData:{layers:plotLayersForIntegral(varName,integrandFn,null),points:[]}});
        }
    }
    const improper = improperInf || singular.length > 0;

    // 符号路径
    let finalF = null, primitiveFn = null, symbolicVal = NaN, symbolicLatex = null;
    _integrationDepth = 0;
    const rawIntegral = selectedPrimitive(cleanExpr, varName, method, ce, steps, improper ? null : [lower, upper]);
    if (!rawIntegral && method !== 'numeric') return unavailable();
    if (rawIntegral && !isUnevaluatedIntegral(rawIntegral)) {
        finalF = rawIntegral.simplify();
        primitiveFn = buildMathFunction(finalF.json, varName, ce);
        if (!improper) {
            try {
                const fb = finalF.subs({ [varName]: upper }).evaluate();
                const fa = finalF.subs({ [varName]: lower }).evaluate();
                const dv = ce.box(['Subtract', fb.json, fa.json]).evaluate();
                const v = toNumber(dv.json, ce);
                if (typeof v === 'number' && isFinite(v)) { symbolicVal = v; symbolicLatex = cleanMathLatex(dv.toLatex()); }
            } catch (e) { }
            const substTex = (bound, boundNum) => {
                let t = MC.astToLatex(substituteVariable(finalF.json, varName, '__B__'), { mainVar: '__B__' });
                const b = cleanMathLatex(ce.box(bound).toLatex());
                const bw = (boundNum < 0 || /[+\-]/.test(b.replace(/^-/, '').replace(/\{[^{}]*\}/g, ''))) ? `\\left(${b}\\right)` : b;
                return t.replace(/(\d)__B__/g, '$1 \\cdot __B__').replace(/__B__/g, bw);
            };
            const wrapSum = (t) => (/[+\-]/.test(t.replace(/^-/, '').replace(/\{[^{}]*\}/g, '')) ? `\\left(${t}\\right)` : t);
            steps.push({
                title: '应用牛顿-莱布尼茨公式：$\\int_a^b f(x)\\,dx = F(b) - F(a)$',
                latex: `\\int_{${lowTex}}^{${upTex}} ${integrandLatex} \\, d${varName} = \\left[${cleanMathLatex(finalF.toLatex())}\\right]_{${lowTex}}^{${upTex}}`
            });
            let subLine = null;
            try { subLine = `${wrapSum(substTex(upper, U))} - ${wrapSum(substTex(lower, L))}`; } catch (e) { }
            steps.push({
                title: '代入上限与下限并计算',
                latex: `F(${upTex}) - F(${lowTex})${subLine ? ` = ${subLine}` : ''}${symbolicLatex ? ` = ${symbolicLatex}` : ''}`
            });
        } else {
            const limAt = (x) => {
                if (isFinite(x)) { const v = primitiveFn(x); return isFinite(v) ? v : MC.numericLimit(primitiveFn, x, x === lo ? '+' : '-').value; }
                const r = MC.numericLimit(primitiveFn, x); return r.kind === 'finite' ? r.value : (r.kind === 'inf' ? r.value : NaN);
            };
            const FU = limAt(U), FL = limAt(L);
            steps.push({
                title: '反常积分：化为端点极限 \\lim F(b) - \\lim F(a)',
                latex: `\\left[ F(${varName}) \\right]_{${lowTex}}^{${upTex}} = ${MC.describeNumber(FU).latex} - \\left(${MC.describeNumber(FL).latex}\\right)`
            });
            const v = FU - FL;
            if (isFinite(v)) symbolicVal = v;
        }
    } else {
        steps.push({ title: method === 'numeric' ? '采用双指数求积法，在端点附近加密采样' : '未找到初等原函数，改用双指数求积法', latex: `\\int_{${lowTex}}^{${upTex}} ${integrandLatex} \\, d${varName} \\approx \\text{数值求积}` });
    }

    // 数值积分交叉检验
    const sign = L <= U ? 1 : -1;
    const numericVal = sign * MC.integrateNumeric(integrandFn, lo, hi);
    let finalVal = numericVal, finalLatex, exact = false;

    const agree = isFinite(symbolicVal) && Math.abs(symbolicVal - numericVal) <= 1e-6 * (1 + Math.abs(numericVal));
    if (singular.length && Number.isFinite(numericVal)) {
        finalLatex='\\approx '+Number(numericVal.toPrecision(8))+'\\quad\\text{仅数值估计，收敛性未证明}';
    } else if (method === 'numeric' && Number.isFinite(numericVal)) {
        finalLatex = '\\approx ' + Number(numericVal.toPrecision(12));
        steps.push({ title: '按积分方向汇总加权采样值', latex: 'I ' + finalLatex });
    } else if (agree && !improper && symbolicLatex) {
        finalLatex = symbolicLatex;
        exact = true;
    } else {
        if (isFinite(symbolicVal) && !agree) {
            steps.push({ title: '⚠️ 符号结果与数值积分不一致，以数值积分为准', latex: `\\text{符号值} = ${MC.fmt(symbolicVal)}, \\quad \\text{数值积分} = ${MC.fmt(numericVal)}` });
        }
        const d = MC.describeNumber(finalVal);
        exact = d.exact;
        finalLatex = d.exact ? d.latex : `\\approx ${d.latex}`;
        if (d.exact) steps.push({ title: '数值积分并识别精确值', latex: `\\int_{${lowTex}}^{${upTex}} ${integrandLatex} \\, d${varName} = ${d.latex} \\approx ${MC.fmt(Number(finalVal.toPrecision(10)))}` });
        else steps.push({ title: '数值积分结果', latex: `\\int_{${lowTex}}^{${upTex}} ${integrandLatex} \\, d${varName} \\approx ${MC.fmt(finalVal)}` });
    }
    if (!isFinite(finalVal)) {
        return formatOutput({ resultLatex: '\\text{积分发散或无法数值估计}', steps, plotData: { layers: plotLayersForIntegral(varName, integrandFn, null), points: [] } });
    }

    const finite = isFinite(lo) && isFinite(hi);
    const plotData = {
        layers: plotLayersForIntegral(varName, integrandFn, primitiveFn),
        areas: [{
            layerId: 'f',
            from: finite ? lo : Math.max(lo, -40), to: finite ? hi : Math.min(hi, 40),
            topFn: integrandFn, bottomFn: () => 0, color: 'rgba(56, 189, 248, 0.25)'
        }],
        points: finite ? [
            { layerId: 'f', x: L, y: integrandFn(L), label: `积分下限 a=${MC.fmt(L)}`, name: '积分下限', latex: `a = ${MC.fmt(L)}`, style: 'solid', color: '#38bdf8' },
            { layerId: 'f', x: U, y: integrandFn(U), label: `积分上限 b=${MC.fmt(U)}`, name: '积分上限', latex: `b = ${MC.fmt(U)}`, style: 'solid', color: '#38bdf8' }
        ].filter(p => isFinite(p.y)) : []
    };
    return formatOutput({ resultLatex: method === 'numeric' ? finalLatex : withApprox(finalLatex, finalVal), steps, plotData });
}

// ==========================================
// 3. 极限求解器 (未定式判别、多阶洛必达、±∞、单侧极限、数值外推交叉验证)
// ==========================================

function parseLimitPoint(ast, ce) {
    const num = toNumber(ast, ce);
    if (num === Infinity) return { num, latex: '\\infty', ast: 'PositiveInfinity' };
    if (num === -Infinity) return { num, latex: '-\\infty', ast: ['Negate', 'PositiveInfinity'] };
    return { num, latex: cleanMathLatex(ce.box(ast).toLatex()), ast };
}

/** 判别 f 在点 pt 附近的未定式类型，返回 { name, latex } 或 null */
function classifyIndeterminate(expr, varName, pt) {
    const e = unwrapAST(expr).expr;
    if (!Array.isArray(e)) return null;
    const at = (n) => {
        try {
            const f = MC.compileAST(n, varName);
            const probe = isFinite(pt) ? [pt + 1e-9, pt - 1e-9] : [pt > 0 ? 1e9 : -1e9];
            const vals = probe.map(f).filter(v => !isNaN(v));
            return vals.length ? vals[0] : NaN;
        } catch (err) { return NaN; }
    };
    const isZero = (v) => Math.abs(v) < 1e-6, isInf = (v) => Math.abs(v) > 1e6;
    const [op, a, b] = e;
    if (op === 'Divide') {
        const n = at(a), d = at(b);
        if (isZero(n) && isZero(d)) return { name: '0/0', latex: '\\frac{0}{0}' };
        if (isInf(n) && isInf(d)) return { name: '∞/∞', latex: '\\frac{\\infty}{\\infty}' };
    }
    if (op === 'Multiply' && e.length === 3) {
        const x = at(a), y = at(b);
        if ((isZero(x) && isInf(y)) || (isInf(x) && isZero(y))) return { name: '0·∞', latex: '0 \\cdot \\infty' };
    }
    if ((op === 'Subtract' || op === 'Add') && e.length === 3) {
        const x = at(a), y = at(b);
        if (isInf(x) && isInf(y) && (op === 'Subtract' ? Math.sign(x) === Math.sign(y) : Math.sign(x) !== Math.sign(y))) return { name: '∞-∞', latex: '\\infty - \\infty' };
    }
    if (op === 'Power') {
        const base = at(a), ex = at(b);
        if (Math.abs(base - 1) < 1e-6 && isInf(ex)) return { name: '1^∞', latex: '1^{\\infty}' };
        if (isZero(base) && isZero(ex)) return { name: '0^0', latex: '0^{0}' };
        if (isInf(base) && isZero(ex)) return { name: '∞^0', latex: '\\infty^{0}' };
    }
    return null;
}

// 只在能确认局部解析性的表达式上作逐次求导与有限阶展开。
function quotientLimit(expr, x, point, arrow, method, ce, steps, buildPlot) {
    const show = ast => cleanMathLatex(ce.box(ast).toLatex());
    const at = ast => ce.box(ast).subs({ [x]: point.ast }).evaluate().simplify().json;
    const value = ast => toNumber(ast, ce);
    const limit = '\\lim_{' + arrow + '}';
    const fraction = (a, b) => '\\frac{' + a + '}{' + b + '}';
    const fail = reason => {
        steps.push({ title: reason + '，可改用自动选择', latex: limit + show(expr), kind: 'warn' });
        return formatOutput({ resultLatex: '\\text{' + reason + '}', steps, plotData: buildPlot(null, 'unknown') });
    };
    const finish = (a, b) => {
        const result = ce.box(['Divide', a, b]).evaluate().simplify();
        const number = value(result.json);
        if (!Number.isFinite(number)) return fail('无法确定有限商值');
        steps.push({ title: '分母极限非零，按商的极限法则计算', latex: 'L=' + fraction(show(a), show(b)) + '=' + result.toLatex() });
        return formatOutput({ resultLatex: withApprox(result.toLatex(), number), steps, plotData: buildPlot(number, 'finite') });
    };
    if (expr?.[0] !== 'Divide') return fail('请先把表达式化为商式');
    let [, f, g] = expr;
    steps.push({ title: '分别记下分子与分母', latex: 'f(' + x + ')=' + show(f) + ',\\quad g(' + x + ')=' + show(g) });
    const finite = Number.isFinite(point.num);
    const polynomial = node => MC.polyFromAst(node, x);
    if (!finite) {
        if (method !== 'hopital' || ![Infinity, -Infinity].includes(point.num)) return fail('此方法当前需要有限展开点');
        if (point.num === Infinity && polynomial(g)?.length > 1 && f?.[0] === 'Ln' && f[1] === x) {
            const dg = differentiateNode(g, x, ce, null).simplify().toLatex();
            steps.push({ title: '分子和分母的绝对值都趋于无穷，分母为非常数多项式，其导数最终非零', latex: limit + fraction(show(f), show(g)) });
            steps.push({ title: '应用洛必达法则，化成常数除以绝对值趋于无穷的多项式', latex: 'L=' + limit + fraction('1/' + x, dg) + '=' + limit + fraction('1', x + '(' + dg + ')') + '=0' });
            return formatOutput({ resultLatex: '0', steps, plotData: buildPlot(0, 'finite') });
        }
        if (point.num === Infinity && g?.[0] === 'Power' && g[1] === 'ExponentialE' && g[2] === x && polynomial(f)?.length > 1 && polynomial(f).length <= 9) {
            steps.push({ title: '分子分母绝对值均趋于无穷，指数函数的导数恒正', latex: '(e^{' + x + '})\'=e^{' + x + '}>0' });
            const degree = MC.pDeg(polynomial(f));
            for (let k = 1; k <= degree; k++) {
                f = differentiateNode(f, x, ce, null).simplify().json;
                steps.push({ title: '第 ' + k + ' 次用洛必达法则，分子次数降低一次', latex: 'L=' + limit + fraction(show(f), show(g)) });
            }
            steps.push({ title: '分子已为常数，分母趋于正无穷', latex: 'L=0' });
            return formatOutput({ resultLatex: '0', steps, plotData: buildPlot(0, 'finite') });
        }
        for (let k = 1; k <= 8; k++) {
            const p = polynomial(f), q = polynomial(g);
            if (!p || !q || !MC.pDeg(q)) return fail('无法确认无穷远处的未定式');
            if (MC.pDeg(p) === 0) {
                steps.push({ title: '分子为常数，分母的绝对值趋于无穷', latex: 'L=0' });
                return formatOutput({ resultLatex: '0', steps, plotData: buildPlot(0, 'finite') });
            }
            steps.push({ title: '分子分母都是非常数多项式，绝对值均趋于无穷，分母导数最终非零',
                latex: limit + fraction(show(f), show(g)) + '\\quad (\\infty/\\infty)' });
            f = differentiateNode(f, x, ce, null).simplify().json;
            g = differentiateNode(g, x, ce, null).simplify().json;
            steps.push({ title: '分别求导，第 ' + k + ' 次使用洛必达法则', latex: 'L=' + limit + fraction(show(f), show(g)) });
            if (MC.pDeg(polynomial(g)) === 0 && MC.pDeg(polynomial(f)) === 0) return finish(f, g);
        }
        return fail('八次求导后仍未确定极限');
    }
    const analytic = node => {
        if (typeof node === 'number' || node === x || node === 'Pi' || node === 'ExponentialE') return true;
        if (!Array.isArray(node)) return false;
        const [op, a, b] = node;
        if (!node.slice(1).every(analytic)) return false;
        if (['Add','Subtract','Negate','Multiply','Sin','Cos','Exp','Rational'].includes(op)) return true;
        if (op === 'Power') return (Number.isInteger(b) && b >= 0) || value(at(a)) > 0;
        if (op === 'Ln' || op === 'Sqrt') return value(at(a)) > 0;
        if (op === 'Divide') return Number.isFinite(value(at(b))) && value(at(b)) !== 0;
        if (op === 'Tan') return Math.abs(Math.cos(value(at(a)))) > 1e-12;
        return false;
    };
    if (!analytic(f) || !analytic(g)) return fail('无法确认趋近点附近的可导条件');
    if (at(f) !== 0 || at(g) !== 0) return fail('代入后不是零比零型');
    steps.push({ title: '分子、分母分别代入，确认零比零型', latex: 'f(' + point.latex + ')=0,\\qquad g(' + point.latex + ')=0' });
    const h = point.num === 0 ? x : '\\left(' + x + '-(' + point.latex + ')\\right)';
    if (method === 'cancel') {
        let p = polynomial(f), q = polynomial(g);
        if (!p || !q) return fail('因式约分需要多项式分子与分母');
        let count = 0;
        while (MC.pDeg(p) > 0 && MC.pDeg(q) > 0) {
            const a = MC.pDivMod(p, [-point.num, 1]), b = MC.pDivMod(q, [-point.num, 1]);
            if (a.r.some(Boolean) || b.r.some(Boolean)) break;
            p = a.q; q = b.q; count++;
        }
        if (!count || !MC.pEval(q, point.num)) return fail('约分后未得到可直接代入的商式');
        const factor = h + '^{' + count + '}';
        const P = MC.polyLatex(p, x), Q = MC.polyLatex(q, x);
        steps.push({ title: '由因式定理提取共同的零因子', latex: 'L=' + limit + fraction(factor + '(' + P + ')', factor + '(' + Q + ')') });
        steps.push({ title: '在去心邻域内公因子非零，可以约去', latex: x + '\\ne ' + point.latex + ',\\quad L=' + limit + fraction(P, Q) });
        return finish(MC.numAst(MC.pEval(p, point.num)), MC.numAst(MC.pEval(q, point.num)));
    }

    // 用标准等价式直接处理乘除因子，绝不把和差拆成两个等价量。
    if (method === 'equivalent' && point.num === 0) {
        function standard(node) {
            const [op, arg, exponent] = Array.isArray(node) ? node : [];
            if (op === 'Multiply') {
                const factors = node.slice(1).map(standard);
                return factors.every(Boolean) ? ['Multiply', ...factors] : null;
            }
            if (op === 'Power' && Number.isInteger(exponent) && exponent > 0) {
                const base = standard(arg);
                return base && ['Power', base, exponent];
            }
            if ((op === 'Sin' || op === 'Tan') && at(arg) === 0) return arg;
            if (op === 'Ln' && at(arg) === 1) return ce.box(['Subtract', arg, 1]).simplify().json;
            if (op === 'Add' && node.length === 3) {
                const other = node.slice(1).find(n => Array.isArray(n));
                if (node.includes(-1) && other?.[0] === 'Power' && other[1] === 'ExponentialE' && at(other[2]) === 0) return other[2];
                if (node.includes(1) && other?.[0] === 'Negate' && other[1]?.[0] === 'Cos' && at(other[1][1]) === 0) {
                    return ['Divide', ['Power', other[1][1], 2], 2];
                }
            }
            return polynomial(node) ? node : null;
        }
        const a = standard(f), b = standard(g);
        const p = a && polynomial(a), q = b && polynomial(b);
        if (p && q) {
            const order = q.findIndex(c => c !== 0);
            const first = p.findIndex(c => c !== 0);
            if (order > 0 && first >= order) {
                steps.push({ title: '使用标准等价无穷小，只替换乘除因子或整体，不拆开有抵消的差式',
                    latex: show(f) + '\\sim ' + show(a) + ',\\qquad ' + show(g) + '\\sim ' + show(b), kind: 'method' });
                steps.push({ title: '在去心邻域内同除以分母的最低次幂，然后代入',
                    latex: 'L=' + limit + fraction(show(a), show(b)) + '=' + limit + fraction(MC.polyLatex(p.slice(order), x), MC.polyLatex(q.slice(order), x)) });
                return finish(MC.numAst(p[order] ?? 0), MC.numAst(q[order]));
            }
        }
    }
    const derive = node => differentiateNode(node, x, ce, null).simplify().json;
    // 分子和分母同时展开到分母首个非零项。低阶差发生抵消时必须继续求导。
    let df = f, dg = g, factorial = 1;
    const evaluations = [];
    for (let k = 1; k <= 6; k++) {
        df = derive(df); dg = derive(dg);
        factorial *= k;
        const a = at(df), b = at(dg);
        if (![a, b].every(n => Number.isFinite(value(n)))) return fail('无法求出该阶导数在趋近点的值');
        const values = 'f^{(' + k + ')}(' + point.latex + ')=' + show(a) + ',\\quad g^{(' + k + ')}(' + point.latex + ')=' + show(b);
        evaluations.push(values);
        if (method === 'hopital') {
            steps.push({ title: '第 ' + k + ' 次分别求导，检查导数之商', latex: limit + fraction(show(df), show(dg)) + ',\\qquad ' + values });
        }
        if (b === 0 && a === 0) continue;
        if (b === 0) return fail('分母消失阶数更高，需进一步分析左右极限');
        if (value(b) === 0) return fail('无法确认分母的首项系数非零');
        if (method === 'hopital') {
            steps.push({ title: '分母的首个非零阶导数在该点附近保持同号，逐阶回推可知各阶分母导数在去心邻域非零，故可逐次使用洛必达法则',
                latex: 'L=' + limit + fraction(show(df), show(dg)) });
            return finish(a, b);
        }
        const power = k === 1 ? h : h + '^{' + k + '}';
        const term = coefficient => show(ce.box(['Multiply', ['Divide', coefficient, factorial], ['Power', point.num === 0 ? x : ['Subtract', x, point.ast], k]]).simplify().json);
        if (method === 'equivalent') {
            if (a === 0) return fail('分子是更高阶无穷小，请用泰勒展开比较阶数');
            steps.push({ title: '求出两者的首个非零阶导数，确定各自的等价主项', latex: evaluations.join('\\quad ') });
            steps.push({ title: '对分子、分母整体作等价替换，保留加减抵消后的首项',
                latex: show(f) + '\\sim ' + term(a) + ',\\qquad ' + show(g) + '\\sim ' + term(b) });
            steps.push({ title: '等价因子的比值趋于一，约去共同的无穷小因子', latex: 'L=' + limit + fraction(term(a), term(b)) });
        } else {
            steps.push({ title: '在趋近点逐阶求导，展开到分母首个非零项', latex: '\\begin{aligned}' + evaluations.join('\\\\') + '\\end{aligned}' });
            const remainder = 'o(' + power + ')';
            steps.push({ title: '用带佩亚诺余项的泰勒公式，保留到第 ' + k + ' 阶',
                latex: '\\begin{aligned}f(' + x + ')&=' + term(a) + '+' + remainder + '\\\\g(' + x + ')&=' + term(b) + '+' + remainder + '\\end{aligned}' });
            steps.push({ title: '分子分母同除以对应的幂，余项变为趋于零的量',
                latex: 'L=' + limit + fraction(fraction(show(a), factorial) + '+o(1)', fraction(show(b), factorial) + '+o(1)') });
        }
        return finish(a, b);
    }
    return fail('六阶以内未找到分母的非零主项');
}

// 只在能够证明上界趋零或共轭因子非零时使用解析变形。
function elementaryLimit(expr, x, pt, arrow, method, ce, steps, buildPlot) {
    const tex = a => cleanMathLatex(ce.box(a).toLatex());
    const lim = '\\lim_{'+arrow+'}';
    const finite = Number.isFinite(pt.num);
    const finish = ast => {
        const result = ce.box(ast).evaluate().simplify();
        const v = toNumber(result.json,ce);
        if (!Number.isFinite(v)) return null;
        steps.push({ title: '得到极限', latex: 'L='+result.toLatex() });
        return formatOutput({resultLatex:withApprox(result.toLatex(),v),steps,plotData:buildPlot(v,'finite')});
    };
    if (method !== 'rationalize') {
        let bounded = false;
        function envelope(a) {
            if (['Sin','Cos'].includes(a?.[0]) && MC.ratFromAst(a[1],x)) {
                bounded = true;
                return 1;
            }
            if (a?.[0] === 'Multiply') return ['Multiply',...a.slice(1).map(envelope)];
            if (a?.[0] === 'Divide') return ['Divide',envelope(a[1]),a[2]];
            if (a?.[0] === 'Negate') return ['Negate',envelope(a[1])];
            return a;
        }
        const bound = envelope(expr);
        const r = bounded && MC.ratFromAst(bound,x);
        if (r && MC.pDeg(r.d) >= 0) {
            const {n,d} = MC.reduceRat(r);
            if (finite ? MC.pEval(n,pt.num) === 0 && MC.pEval(d,pt.num) !== 0 : MC.pDeg(n) < MC.pDeg(d)) {
                const upper = '\\left|'+tex(['Divide',MC.polyToAst(n,x),MC.polyToAst(d,x)])+'\\right|';
                steps.push({title:'正弦和余弦有界，对原式整体取绝对值',kind:'method',
                    latex:'0\\le\\left|'+tex(expr)+'\\right|\\le '+upper});
                steps.push({title:finite?'上界约简后代入得零，由夹逼定理得证':'上界分子的次数低于分母，由夹逼定理得证',latex:lim+upper+'=0'});
                return finish(0);
            }
        }
    }
    if (method === 'squeeze') return null;
    const quotient = expr?.[0] === 'Divide';
    for (const index of quotient ? [1,2] : [0]) {
        const diff = index ? expr[index] : expr;
        if (diff?.[0] !== 'Add' || diff.length !== 3) continue;
        const root = diff.slice(1).find(a=>a?.[0] === 'Sqrt');
        if (!root) continue;
        const other = diff[1] === root ? diff[2] : diff[1];
        const b = ce.box(['Negate',other]).simplify().json;
        const conj = ['Add',root,b];
        const square = a => a?.[0] === 'Sqrt' ? a[1] : ['Power',a,2];
        const delta = ['Subtract',root[1],square(b)];
        const p = MC.polyFromAst(delta,x);
        if (!p) continue;
        const identity = {title:'有理化，用共轭式把根式之差化为平方差',kind:'method',
            latex:'('+tex(diff)+')('+tex(conj)+')='+MC.polyLatex(p,x)};
        if (!quotient && pt.num === Infinity && b === x && p.length <= 2) {
            const scaled = '1+\\frac{'+MC.polyLatex(p,x)+'}{'+x+'^2}';
            steps.push(identity,{title:'趋于正无穷时自变量为正，分子分母同除以自变量',
                latex:'L='+lim+'\\frac{'+MC.polyLatex(p,x)+'}{'+tex(conj)+'}='+lim+'\\frac{('+MC.polyLatex(p,x)+')/'+x+'}{\\sqrt{'+scaled+'}+1}'});
            return finish(MC.numAst((p[1]||0)/2));
        }
        if (!finite || !quotient || MC.pEval(p,pt.num)!==0) continue;
        const q = MC.polyFromAst(expr[3-index],x);
        const at = a=>ce.box(a).subs({[x]:pt.ast}).evaluate().simplify().json;
        if (!q || MC.pDeg(q)<1 || MC.pEval(q,pt.num)!==0 || !(toNumber(at(root),ce)>0) ||
            !(toNumber(at(b),ce)>0) || MC.pDeg(p)<1) continue;
        const {n,d} = MC.reduceRat(index===1 ? {n:p,d:q} : {n:q,d:p});
        if (!MC.pEval(d,pt.num)) continue;
        const N=MC.polyToAst(n,x), D=MC.polyToAst(d,x);
        const reduced = index===1 ? ['Divide',N,['Multiply',D,conj]] : ['Divide',['Multiply',N,conj],D];
        steps.push(identity,{title:'共轭因子在附近非零，同乘后约去公因子',latex:'L='+lim+tex(reduced)},
            {title:'约分后的分母极限非零，直接代入',latex:'L='+tex(at(reduced))});
        return finish(at(reduced));
    }
    return null;
}

export function solveLimit({ targetExpr, variable, targetValue, conditionExpr, direction, method }, ce) {
    const { expr: cleanExpr, inferredVar } = unwrapAST(targetExpr);
    const varName = inferredVar || variable || 'x';
    const steps = [];
    const side = direction === '+' || direction === '-' ? direction : 'both';
    const pt = parseLimitPoint(targetValue === undefined || targetValue === null ? 0 : targetValue, ce);
    const exprLatex = cleanMathLatex(ce.box(cleanExpr).toLatex());
    const arrow = `${varName} \\to ${pt.latex}${side === '+' ? '^{+}' : side === '-' ? '^{-}' : ''}`;
    const fn = buildMathFunction(cleanExpr, varName, ce);

    steps.push({ title: '确定目标极限表达式及趋近点', latex: `\\lim_{${arrow}} \\left(${exprLatex}\\right)` });

    const buildPlot = (value, kind) => {
        const layers = [{ id: 'f', label: `f(${varName})`, name: `函数 f(${varName})`, latex: `f(${varName})`, color: '#38bdf8', visible: true, fn }];
        const points = [];
        if (kind === 'finite' && typeof value === 'number') {
            if (isFinite(pt.num)) {
                points.push({ x: pt.num, y: value, layerId: 'f', label: `极限值 L = ${MC.fmt(value)}`, name: '极限值', latex: `L = ${MC.fmt(value)}`, style: 'hollow', color: '#ef4444' });
            } else {
                layers.push({ id: 'asym', label: `水平渐近线 y = ${MC.fmt(value)}`, name: '水平渐近线', latex: `y = ${MC.fmt(value)}`, color: '#f87171', hline: value, guide: true, visible: true, fn: () => NaN });
            }
        } else if (kind === 'inf' && isFinite(pt.num)) {
            layers.push({ id: 'vasym', label: `竖直渐近线 ${varName} = ${MC.fmt(pt.num)}`, name: '竖直渐近线', latex: `${varName} = ${MC.fmt(pt.num)}`, color: '#f87171', vline: pt.num, guide: true, visible: true, fn: () => NaN });
        }
        return { layers, points };
    };

    if (['hopital', 'taylor', 'equivalent', 'cancel'].includes(method)) {
        return quotientLimit(cleanExpr, varName, pt, arrow, method, ce, steps, buildPlot);
    }

    const elementary = () => elementaryLimit(cleanExpr,varName,pt,arrow,method,ce,[...steps],buildPlot);
    if (method === 'squeeze' || method === 'rationalize') {
        const reason = method === 'squeeze' ? '未找到趋于零的振荡上界' : '未找到可约分的共轭根式';
        return elementary() || formatOutput({ resultLatex: '\\text{'+reason+'}', steps, plotData: buildPlot(null,'unknown') });
    }

    // 1) 直接代入（连续点）
    if (isFinite(pt.num) && side === 'both') {
        try {
            const direct = ce.box(cleanExpr).subs({ [varName]: pt.ast }).evaluate();
            const dv = direct.valueOf();
            const fnv = fn(pt.num);
            if (typeof dv === 'number' && isFinite(dv) && isFinite(fnv) && Math.abs(dv - fnv) < 1e-6 * (1 + Math.abs(fnv))) {
                steps.push({ title: '函数在该点连续，直接代入求值', latex: `\\lim_{${arrow}} \\left(${exprLatex}\\right) = ${cleanMathLatex(direct.toLatex())}` });
                return formatOutput({ resultLatex: withApprox(cleanMathLatex(direct.toLatex()), dv), steps, plotData: buildPlot(dv, 'finite') });
            }
        } catch (e) { /* 继续 */ }
    }

    const simple = elementary();
    if (simple) return simple;
    // 2) 未定式判别与洛必达
    const form = classifyIndeterminate(cleanExpr, varName, pt.num);
    if (cleanExpr?.[0] === 'Divide') {
        const numerator = cleanExpr[1];
        const cancellation = numerator?.[0] === 'Add' && numerator.length > 3;
        const strategies = cancellation ? ['cancel','taylor','hopital'] : ['cancel','equivalent','hopital','taylor'];
        for (const strategy of strategies) try {
            const proof = quotientLimit(cleanExpr, varName, pt, arrow, strategy, ce, [...steps], buildPlot);
            if (!proof.resultLatex.includes('\\text{')) return proof;
        } catch { /* 未能验证解析条件，继续使用原有数值路径 */ }
    }
    if (form) {
        steps.push({ title: `邻近取样提示可能是 ${form.name} 型未定式`, latex: `\\lim_{${arrow}} \\left(${exprLatex}\\right) \\;\\to\\; ${form.latex}` });
    }

    if (form && form.name === '0·∞' && Array.isArray(cleanExpr) && cleanExpr[0] === 'Multiply' && cleanExpr.length === 3) {
        steps.push({ title: '化乘积为商：f·g = f / (1/g)，转化为 0/0 或 ∞/∞ 型', latex: `f \\cdot g = \\frac{f}{1/g}` });
    } else if (form && ['1^∞', '0^0', '∞^0'].includes(form.name)) {
        steps.push({ title: '取对数化为乘积型：f^g = e^{g\\ln f}', latex: `\\lim f^{g} = \\exp\\left(\\lim g \\ln f\\right)` });
    }

    // 3) 数值外推（对原式）作为判定依据
    const nl = MC.numericLimit(fn, pt.num, side);

    const sideNote = side === '+' ? '（右极限）' : side === '-' ? '（左极限）' : '';
    if (nl.kind === 'finite') {
        const v = nl.value;
        const latex = '\\approx ' + MC.fmt(v);
        const titleNote = '由原式数值外推估计极限';
        if (nl.left && nl.right && side === 'both') {
            steps.push({ kind: 'check', title: '左右两侧的数值估计在计算精度内一致', latex: `\\lim_{${varName}\\to ${pt.latex}^-} = ${MC.describeNumber(nl.left.value).latex}, \\quad \\lim_{${varName}\\to ${pt.latex}^+} = ${MC.describeNumber(nl.right.value).latex}` });
        }
        steps.push({ title: `${titleNote}${sideNote}`, latex: `\\lim_{${arrow}} \\left(${exprLatex}\\right) ${latex}` });
        return formatOutput({ resultLatex: latex, steps, plotData: buildPlot(v, 'finite') });
    }
    if (nl.kind === 'inf') {
        const tex = nl.value > 0 ? '+\\infty' : '-\\infty';
        steps.push({ title: `函数值无限增大，极限为无穷${sideNote}`, latex: `\\lim_{${arrow}} \\left(${exprLatex}\\right) = ${tex}` });
        return formatOutput({ resultLatex: tex, steps, plotData: buildPlot(nl.value, 'inf') });
    }
    // dne
    if (nl.left && nl.right) {
        const d = (r) => (r.kind === 'finite' ? MC.describeNumber(r.value).latex : (r.kind === 'inf' ? (r.value > 0 ? '+\\infty' : '-\\infty') : '\\text{不存在}'));
        steps.push({ title: '左、右极限不相等，极限不存在', latex: `\\lim_{${varName}\\to ${pt.latex}^-} = ${d(nl.left)}, \\quad \\lim_{${varName}\\to ${pt.latex}^+} = ${d(nl.right)}` });
    } else {
        steps.push({ title: '函数值在趋近过程中不收敛（振荡或无界且无确定符号）', latex: `\\lim_{${arrow}} \\left(${exprLatex}\\right) \\text{ 不存在}` });
    }
    return formatOutput({ resultLatex: '\\text{极限不存在}', steps, plotData: buildPlot(NaN, 'dne') });
}

// ==========================================
// 4. 方程求解器：多项式/有理方程（精确因式分解、重根、复根、增根检验）+ 超越方程（数值扫描）
// ==========================================

const hasFn = (ast, names) => { const s = JSON.stringify(ast); return names.some(n => s.includes(`"${n}"`)); };

function rootLatex(r) {
    const d = MC.describeNumber(r);
    return d.exact ? d.latex : MC.fmt(r);
}

export function solveEquation({ lhs, rhs, variable, conditionExpr, method }, ce) {
    const { expr: cL } = unwrapAST(lhs);
    const { expr: cR } = unwrapAST(rhs);
    const steps = [];
    const eqLatex = `${cleanMathLatex(ce.box(cL).toLatex())} = ${cleanMathLatex(ce.box(cR).toLatex())}`;
    steps.push({ title: '确定待求解方程', latex: eqLatex });

    const fL = buildMathFunction(cL, variable, ce);
    const fR = buildMathFunction(cR, variable, ce);
    const Lr = MC.ratFromAst(cL, variable), Rr = MC.ratFromAst(cR, variable);

    let valid = [], discarded = [], complex = [], special = null, mode = 'numeric', quadExact = null, scanNote = null;

    const trigEqual = ['Sin','Cos'].includes(cL?.[0]) && ['Sin','Cos'].includes(cR?.[0]) &&
        cL[0]!==cR[0] && JSON.stringify(cL[1])===JSON.stringify(cR[1]) && linearArg(cL[1],variable);
    let periodicSolution;
    const wave=cR===0 ? fL.wave : cL===0 ? fR.wave : null;
    const nested=fL.nested;
    if (nested && fR.nested && cL[0]!==cR[0] && JSON.stringify(cL[1])===JSON.stringify(cR[1]) && !conditionExpr) {
        const u=ce.box(cL[1]).toLatex();
        const A=MC.fmt(nested.amplitude);
        steps.push({title:'作差并用辅助角公式，先解外层相位',
            latex:'\\sin\\left('+u+'-\\pi/4\\right)=0,\\quad '+u+'=\\pi/4+k\\pi'});
        steps.push({title:'内层余弦改写为移相正弦，利用值域限制整数',
            latex:'r_k=\\frac{\\pi/4+k\\pi}{'+A+'},\\quad |r_k|\\le1,\\quad k\\in\\mathbb Z'});
        const inner=(cL[1][0]==='Multiply'?cL[1].slice(1):[cL[1]]).find(v=>['Sin','Cos'].includes(v?.[0]));
        const b=linearArg(inner[1],variable).b;
        const shift=(b?'-('+MC.fmt(b)+')':'')+(inner[0]==='Cos'?'-\\pi/2':'');
        steps.push({title:'合并反正弦的两支，保留全部周期',latex:'\\sin v=r_k\\iff v=n\\pi+(-1)^n\\arcsin r_k'});
        periodicSolution=variable+'=\\frac{n\\pi+(-1)^n\\arcsin r_k'+shift+'}{'+MC.fmt(nested.a)+'},\\quad n,k\\in\\mathbb Z,\\ |r_k|\\le1';
    } else if (wave && !conditionExpr) {
        const phase=ce.box((cR===0?cL:cR)[1]).toLatex();
        const rhs=(wave.cosine?'\\frac{\\pi}{2}+':'')+'k\\pi';
        steps.push({title:'利用三角函数的全部零点列出相位条件',latex:phase+'='+rhs+',\\quad k\\in\\mathbb Z'});
        const shift=wave.b ? '-('+MC.fmt(wave.b)+')' : '';
        periodicSolution=variable+'=\\frac{'+rhs+shift+'}{'+MC.fmt(wave.a)+'},\\quad k\\in\\mathbb Z';
    } else if (trigEqual && !conditionExpr) {
        const u=ce.box(cL[1]).toLatex();
        steps.push({title:'作差并用辅助角公式，保留整个周期的解',
            latex:'\\sqrt{2}\\sin\\left('+u+'-\\frac{\\pi}{4}\\right)=0'});
        steps.push({title:'正弦为零时，相位是圆周率的整数倍',
            latex:u+'=\\frac{\\pi}{4}+k\\pi,\\quad k\\in\\mathbb Z'});
        const shift=trigEqual.b ? '-('+MC.fmt(trigEqual.b)+')' : '';
        periodicSolution=variable+'=\\frac{\\pi/4+k\\pi'+shift+'}{'+MC.fmt(trigEqual.a)+'},\\quad k\\in\\mathbb Z';
    } else if (Lr && Rr) {
        mode = 'poly';
        const numer = MC.pSub(MC.pMul(Lr.n, Rr.d), MC.pMul(Rr.n, Lr.d));
        const denom = MC.pMul(Lr.d, Rr.d);
        const hasDen = MC.pDeg(denom) >= 1;
        if (hasDen) {
            const dr = MC.polyRoots(denom).roots.filter(r => r.im === 0);
            steps.push({
                title: '提取分式方程定义域限制（分母非零）',
                latex: `\\text{限制条件: } ${dr.length ? dr.map(r => `${variable} \\ne ${rootLatex(r.re)}`).join(', \\quad ') : '\\text{分母恒不为零}'}`
            });
        }
        if (MC.pDeg(numer) < 0) special = 'identity';
        else if (MC.pDeg(numer) === 0) special = 'none';
        else {
            const deg = MC.pDeg(numer);
            steps.push({
                title: hasDen ? '去分母，转化为整式方程' : '移项并整理为一般形式 F(x) = 0',
                latex: `${MC.polyLatex(numer, variable)} = 0`
            });
            const isInt = (t) => Math.abs(t - Math.round(t)) < 1e-9;
            const par = (t) => (t < 0 ? `(${MC.fmt(t)})` : MC.fmt(t));
            const evalPolyTex = (p, r) => p.map((c, k) => ({ c, k })).filter(t => Math.abs(t.c) > 1e-12).reverse().map((t, n) => {
                const a2 = Math.abs(t.c);
                const body = t.k === 0 ? MC.fmt(a2) : `${Math.abs(a2 - 1) < 1e-12 ? '' : MC.fmt(a2) + ' \\cdot '}${par(r)}${t.k > 1 ? `^{${t.k}}` : ''}`;
                return n === 0 ? (t.c < 0 ? '-' : '') + body : (t.c < 0 ? ' - ' : ' + ') + body;
            }).join('');
            const linFactor = (r) => (Math.abs(r) < 1e-12 ? variable : `${variable} ${r < 0 ? '+' : '-'} ${MC.fmt(Math.abs(r))}`);

            // 高次方程：先试有理根并降次
            let cur = numer, used = 0;
            while (MC.pDeg(cur) >= 3 && used < 4) {
                const cand = MC.polyRoots(cur).roots.find(r => r.exact && r.im === 0);
                if (!cand) break;
                const r = cand.re;
                const q = MC.pDivMod(cur, [-r, 1]).q;
                if (Math.abs(r) < 1e-12) {
                    steps.push({ title: `常数项为 0，可以提取公因式 $${variable}$`, latex: `${MC.polyLatex(cur, variable)} = ${variable}\\left(${MC.polyLatex(q, variable)}\\right)` });
                } else {
                    steps.push({
                        title: used === 0 ? '试根：有理根的分子是常数项的因数、分母是首项系数的因数，逐个代入试探' : '对降次后的多项式继续试根',
                        latex: `P(${MC.fmt(r)}) = ${evalPolyTex(cur, r)} = ${MC.fmt(MC.pEval(cur, r))}`
                    });
                    steps.push({
                        title: `因为 $P(${MC.fmt(r)}) = 0$，所以 $(${linFactor(r)})$ 是因式，用综合除法降次`,
                        latex: `${MC.polyLatex(cur, variable)} = \\left(${linFactor(r)}\\right)\\left(${MC.polyLatex(q, variable)}\\right)`
                    });
                }
                cur = q; used++;
            }

            const pr = MC.polyRoots(numer);
            const fac = MC.factorReal(numer);
            const rationalAll = pr.roots.every(r => r.im === 0 && r.exact);

            // 二次式：能因式分解就分解，否则用判别式与求根公式
            const completeSquare = deg === 2 && method === 'square';
            const useFactors = deg === 2 && rationalAll && !completeSquare && method !== 'formula';
            if (completeSquare) {
                const [c, b, a] = cur;
                const shift = b / (2 * a);
                const right = shift * shift - c / a;
                const left = '\\left(' + MC.polyLatex([shift, 1], variable) + '\\right)';
                steps.push({ title: '两边同除以二次项系数，将常数移到右边', latex: MC.polyLatex([0, b / a, 1], variable) + '=' + MC.fmt(-c / a) });
                steps.push({ title: '两边加上一次项系数一半的平方，配成完全平方', latex: left + '^2=' + MC.fmt(right) });
                steps.push(right < 0 ? { title: '平方在实数域内非负，因此没有实根', latex: left + '^2 \\ge 0' }
                    : { title: '开平方并移项', latex: variable + '=' + MC.fmt(-shift) + '\\pm\\sqrt{' + MC.fmt(right) + '}' });
            } else if (MC.pDeg(cur) === 2 && !useFactors) {
                const [c, b, a] = cur;
                const delta = b * b - 4 * a * c;
                steps.push({
                    title: '计算判别式 $\\Delta = b^2 - 4ac$',
                    latex: `\\Delta = ${par(b)}^{2} - 4 \\cdot ${par(a)} \\cdot ${par(c)} = ${MC.fmt(delta)}`
                });
                if (delta > 1e-9) {
                    steps.push({
                        title: '$\\Delta > 0$，有两个不相等的实根，代入求根公式 $x = \\frac{-b \\pm \\sqrt{\\Delta}}{2a}$',
                        latex: `${variable} = \\frac{-${par(b)} \\pm \\sqrt{${MC.fmt(delta)}}}{2 \\cdot ${par(a)}}`
                    });
                    const sq = Math.sqrt(delta);
                    if (isInt(sq)) {
                        const x1 = (-b + sq) / (2 * a), x2 = (-b - sq) / (2 * a);
                        steps.push({
                            title: '分别取 “+” 和 “−” 号，算出两个根',
                            latex: `${variable}_{1} = \\frac{${MC.fmt(-b)} + ${MC.fmt(sq)}}{${MC.fmt(2 * a)}} = ${rootLatex(x1)}, \\quad ${variable}_{2} = \\frac{${MC.fmt(-b)} - ${MC.fmt(sq)}}{${MC.fmt(2 * a)}} = ${rootLatex(x2)}`
                        });
                    }
                } else if (Math.abs(delta) <= 1e-9) {
                    steps.push({ title: '$\\Delta = 0$，有两个相等的实根 $x = -\\frac{b}{2a}$', latex: `${variable} = -\\frac{${par(b)}}{2 \\cdot ${par(a)}} = ${rootLatex(-b / (2 * a))}` });
                } else {
                    steps.push({ title: '$\\Delta < 0$，没有实根（有一对共轭复根）', latex: `${variable} = \\frac{-${par(b)} \\pm \\sqrt{${MC.fmt(delta)}}}{2 \\cdot ${par(a)}}` });
                }
                if (deg === 2 && delta > 1e-9 && isInt(a) && isInt(b) && isInt(delta) && !isInt(Math.sqrt(delta))) {
                    let k = 1, m2 = Math.round(delta);
                    for (let f = 2; f * f <= m2; f++) while (m2 % (f * f) === 0) { m2 /= f * f; k *= f; }
                    let p = -b, q2 = k, d = 2 * a;
                    const g = MC.gcdInt(MC.gcdInt(p, q2), d);
                    p /= g; q2 /= g; d /= g;
                    if (d < 0) { d = -d; p = -p; }
                    const rad = `${q2 === 1 ? '' : q2}\\sqrt{${m2}}`;
                    const numTex = p === 0 ? `\\pm ${rad}` : `${p} \\pm ${rad}`;
                    quadExact = `${variable} = ${d === 1 ? numTex : `\\frac{${numTex}}{${d}}`}`;
                    steps.push({ title: '化简根式', latex: quadExact });
                }
            }
            // 完全分解 → 乘积为零
            if (deg >= 3 || useFactors) {
                steps.push({ title: deg >= 3 ? '把多项式完全分解（实数域）' : '因式分解', latex: `${MC.factorLatex(fac, variable)} = 0` });
                const eqs = [...fac.linear.map(f => `${linFactor(f.r)} = 0`), ...fac.quad.map(f => `${MC.polyLatex([f.q, f.p, 1], variable)} = 0 \\;(\\text{无实根})`)];
                steps.push({ title: '乘积等于 0，则至少有一个因式等于 0', latex: eqs.join(' \\;\\text{或}\\; ') });
            }
            pr.roots.forEach(r => {
                if (r.im === 0) {
                    const bad = hasDen && Math.abs(MC.pEval(denom, r.re)) < 1e-8 * (1 + Math.abs(r.re) ** MC.pDeg(denom));
                    (bad ? discarded : valid).push(bad ? { val: r.re, reason: '分母为 0' } : { val: r.re, mult: r.mult });
                } else if (r.im > 0) complex.push(r);
            });
            const repeated = valid.filter(v => v.mult > 1);
            if (repeated.length) {
                steps.push({ title: '存在重根', latex: repeated.map(v => `${variable} = ${rootLatex(v.val)} \\;(\\text{${v.mult} 重})`).join(', \\quad ') });
            }
        }
    } else {
        const F = (x) => fL(x) - fR(x);
        let scan = MC.scanRoots(F, -10, 10, 8000);
        let range = '[-10, 10]';
        if (scan.roots.length === 0) { scan = MC.scanRoots(F, -100, 100, 20000); range = '[-100, 100]'; }
        valid = scan.roots.map(r => ({ val: r, mult: 1 }));
        const periodic = hasFn(cL, ['Sin', 'Cos', 'Tan', 'Cot', 'Sec', 'Csc']) || hasFn(cR, ['Sin', 'Cos', 'Tan', 'Cot', 'Sec', 'Csc']);
        scanNote = range;
        steps.push({
            title: '方程含超越函数或根式，无法化为多项式，改用符号分析 + 数值扫描（符号变化检测 + 二分法）',
            latex: `F(${variable}) = ${cleanMathLatex(ce.box(['Subtract', cL, cR]).toLatex())} = 0, \\quad ${variable} \\in ${range}`
        });
        if (periodic) steps.push({ title: '含三角函数，数值搜索只覆盖所示区间，可能遗漏实根', latex: `\\text{仅列出搜索到的根}` });
    }

    // 组装结果：实根按从小到大排列
    valid.sort((p, q) => p.val - q.val);
    let resultLatex;
    const showRoots = valid.slice(0, 12);
    if (periodicSolution) resultLatex=periodicSolution;
    else if (special === 'identity') resultLatex = `\\text{恒成立（定义域内任意 } ${variable}\\text{）}`;
    else if (special === 'none') resultLatex = '\\text{无解}';
    else if (valid.length === 0) {
        resultLatex = mode === 'poly' ? '\\text{无实数解}' : `\\text{在 ${scanNote} 内未找到实根}`;
        if (complex.length) resultLatex += `;\\; \\text{复数根: } ${complex.map(c => `${variable} = ${MC.fmt(c.re)} \\pm ${MC.fmt(c.im)}i`).join(', ')}`;
    } else if (quadExact && valid.length === 2 && valid.every(v => v.mult === 1)) {
        resultLatex = `${quadExact} \\approx ${valid.map(v => MC.fmt(v.val)).join(',\\; ')}`;
    } else {
        resultLatex = showRoots.map((v, i) => `${variable}${showRoots.length === 1 ? '' : `_{${i + 1}}`} = ${rootLatex(v.val)}`).join(', \\quad ')
            + (valid.length > 12 ? ', \\ldots' : '');
    }
    if (discarded.length) {
        steps.push({
            title: '代入原方程检验，排除增根',
            latex: `\\text{检验结果: } ${discarded.map(d => `${variable} = ${rootLatex(d.val)} \\; (\\text{${d.reason}，舍去})`).join(', \\quad ')}`
        });
    }
    if (complex.length && valid.length) {
        steps.push({ title: '另有共轭复数根（实数范围内不计）', latex: complex.map(c => `${variable} = ${MC.fmt(c.re)} \\pm ${MC.fmt(c.im)}i`).join(', \\quad ') });
    }
    steps.push({ title: '得到方程的解', latex: resultLatex });

    // 一边是常数时画移项后的零点，只有两边都随自变量变化时才比较两条曲线。
    const compare = MC.containsSymbol(cL,variable) && MC.containsSymbol(cR,variable);
    const plotExpr = compare ? cL : ['Subtract',cL,cR];
    const plotFn = compare || cR===0 ? fL : buildMathFunction(plotExpr,variable,ce);
    const rootPoints = valid.map(v => ({
        layerId: 'lhs', x: v.val, y: compare ? fL(v.val) : 0,
        label: `实根 (${rootLatex(v.val)})`, name: '方程实根', latex: `\\left(${rootLatex(v.val)}, ${rootLatex(compare ? fL(v.val) : 0)}\\right)`, style: 'solid', color: '#22c55e'
    }));
    const discardedPoints = discarded.map(d => ({
        layerId: 'lhs', x: d.val, y: 0, label: `增根 (${rootLatex(d.val)}): ${d.reason}`, name: '舍去增根',
        latex: `${variable} = ${rootLatex(d.val)}`, note: d.reason, style: 'hollow', color: '#ef4444'
    }));
    const plotData = {
        layers: [
            { id: 'lhs', label: 'LHS', name: '函数', latex: `y=${cleanMathLatex(ce.box(plotExpr).toLatex())}`, color: '#38bdf8', visible: true, fn: plotFn },
            { id: 'rhs', label: 'RHS', name: '比较函数', latex: `y=${cleanMathLatex(ce.box(cR).toLatex())}`, color: '#f43f5e', dash: [4, 4], visible: true, fn: fR }
        ].filter(layer => layer.id !== 'rhs' || compare),
        points: [...rootPoints.filter(p => isFinite(p.y)), ...discardedPoints]
    };
    return formatOutput({ resultLatex, steps, plotData });
}

// ==========================================
// 4.1 不等式：符号区间法
// ==========================================

const REL_MAP = { Less: '<', LessEqual: '<=', Greater: '>', GreaterEqual: '>=' };
const REL_TEX = { '<': '<', '<=': '\\le', '>': '>', '>=': '\\ge' };

export function solveInequality({ lhs, rhs, rel }, ce) {
    const relation = REL_MAP[rel] || rel;
    const { expr: cL } = unwrapAST(lhs);
    const { expr: cR } = unwrapAST(rhs);
    const free = [...new Set([...MC.freeSymbols(cL), ...MC.freeSymbols(cR)])];
    const v = free.includes('x') ? 'x' : (free[0] || 'x');
    const steps = [];
    steps.push({ title: '确定待求解不等式', latex: `${cleanMathLatex(ce.box(cL).toLatex())} ${REL_TEX[relation]} ${cleanMathLatex(ce.box(cR).toLatex())}` });

    const fL = buildMathFunction(cL, v, ce), fR = buildMathFunction(cR, v, ce);
    const F = (x) => fL(x) - fR(x);
    const Lr = MC.ratFromAst(cL, v), Rr = MC.ratFromAst(cR, v);
    let roots = [], poles = [], edges = [], window = null;

    steps.push({ title: '移项，使一侧为 0，记 F(x) = 左 − 右', latex: `F(${v}) = ${cleanMathLatex(ce.box(['Subtract', cL, cR]).toLatex())} ${REL_TEX[relation]} 0` });

    if (Lr && Rr) {
        const numer = MC.pSub(MC.pMul(Lr.n, Rr.d), MC.pMul(Rr.n, Lr.d));
        const denom = MC.pMul(Lr.d, Rr.d);
        if (MC.pDeg(numer) >= 1) roots = MC.polyRoots(numer).roots.filter(r => r.im === 0).map(r => r.re);
        if (MC.pDeg(denom) >= 1) poles = MC.polyRoots(denom).roots.filter(r => r.im === 0).map(r => r.re);
            roots = roots.filter(r => !poles.some(p => Math.abs(p - r) < 1e-9));
        steps.push({
            title: '求临界点：F 的零点（分子）与不可取点（分母为 0）',
            latex: `\\text{零点: } ${roots.length ? roots.map(r => `${v} = ${rootLatex(r)}`).join(', ') : '\\text{无}'}; \\quad \\text{分母为 0: } ${poles.length ? poles.map(r => `${v} = ${rootLatex(r)}`).join(', ') : '\\text{无}'}`
        });
    } else {
        const sc = MC.scanRoots(F, -10, 10, 8000);
        roots = sc.roots; poles = sc.poles; edges = sc.edges; window = { lo: -10, hi: 10 };
        steps.push({
            title: '含超越函数/根式：数值扫描临界点（区间 [-10, 10]）',
            latex: `\\text{零点: } ${roots.slice(0, 8).map(r => rootLatex(r)).join(', ') || '\\text{无}'}`
        });
    }

    const segs = MC.solveSignIntervals(F, relation, roots, poles, edges, window);
    // 符号表
    const crit = [...roots, ...poles, ...edges].sort((a, b) => a - b).filter((x, i, a) => i === 0 || Math.abs(x - a[i - 1]) > 1e-7);
    const bnds = window ? [window.lo, ...crit.filter(x => x > window.lo && x < window.hi), window.hi] : [-Infinity, ...crit, Infinity];
    const rows = [];
    for (let i = 0; i < bnds.length - 1; i++) {
        const l = bnds[i], r = bnds[i + 1];
        const s = l === -Infinity ? (r === Infinity ? 0 : r - 1 - Math.abs(r)) : (r === Infinity ? l + 1 + Math.abs(l) : (l + r) / 2);
        const val = F(s);
        rows.push(`(${l === -Infinity ? '-\\infty' : rootLatex(l)}, ${r === Infinity ? '+\\infty' : rootLatex(r)}) & ${isFinite(val) ? (val > 0 ? 'F > 0' : val < 0 ? 'F < 0' : 'F = 0') : '\\text{无定义}'}`);
    }
    steps.push({ title: '在每个区间取试探点判断 F 的符号', latex: `\\begin{aligned} ${rows.join(' \\\\ ')} \\end{aligned}` });

    const setLatex = MC.intervalsLatex(segs);
    const resultLatex = `${v} \\in ${setLatex}${window ? ' \\quad (\\text{在 } [-10,10] \\text{ 内})' : ''}`;
    steps.push({ title: '取满足不等式的区间并合并', latex: resultLatex });

    const FIN = (x) => { const y = F(x); return isFinite(y) ? y : NaN; };
    const plotData = {
        layers: [
            { id: 'F', label: 'F(x)', name: 'F(x) = 左 − 右', latex: `F(${v}) = ${cleanMathLatex(ce.box(['Subtract', cL, cR]).toLatex())}`, color: '#38bdf8', visible: true, fn: FIN },
            { id: 'zero', label: 'y = 0', name: '零线', latex: 'y = 0', color: '#94a3b8', dash: [3, 5], visible: true, guide: true, fn: () => 0 },
            ...poles.slice(0, 4).map((p, k) => ({ id: `pole${k}`, label: `x = ${rootLatex(p)}`, name: '不可取点', latex: `${v} = ${rootLatex(p)}`, color: '#f87171', vline: p, guide: true, visible: true, fn: () => NaN }))
        ],
        areas: segs.filter(s => !s.point).map(s => ({
            layerId: 'F', from: Math.max(s.l, -60), to: Math.min(s.r, 60), topFn: (x) => Math.max(-30, Math.min(30, F(x) || 0)), bottomFn: () => 0, color: 'rgba(34,197,94,0.22)'
        })),
        points: [
            ...roots.map(r => ({ layerId: 'F', x: r, y: 0, label: `零点 ${rootLatex(r)}`, name: '零点', latex: `${v} = ${rootLatex(r)}`, style: relation.includes('=') ? 'solid' : 'hollow', color: '#22c55e' })),
            ...poles.map(r => ({ layerId: 'F', x: r, y: 0, label: `不可取点 ${rootLatex(r)}`, name: '不可取点', latex: `${v} = ${rootLatex(r)}`, style: 'hollow', color: '#ef4444' }))
        ]
    };
    return formatOutput({ resultLatex, steps, plotData });
}

// ==========================================
// 4.2 方程组（线性：高斯-若尔当；非线性：多起点牛顿法）
// ==========================================

function implicitBranches(F) {
    const samples = [-3, -1.3, 0.7, 2.2, 4.1];
    let linearOnly = true;
    for (const x of samples) {
        const f0 = F(x, 0), f1 = F(x, 1), fm = F(x, -1), f2 = F(x, 2), f3 = F(x, 3);
        if (![f0, f1, fm, f2, f3].every(isFinite)) return null;
        const c0 = f0, c2 = (f1 + fm) / 2 - f0, c1 = (f1 - fm) / 2;
        if (Math.abs(f2 - (c0 + 2 * c1 + 4 * c2)) > 1e-6 * (1 + Math.abs(f2))) return null;
        if (Math.abs(f3 - (c0 + 3 * c1 + 9 * c2)) > 1e-6 * (1 + Math.abs(f3))) return null;
        if (Math.abs(c2) > 1e-9) linearOnly = false;
    }
    const coef = (x) => { const f0 = F(x, 0), f1 = F(x, 1), fm = F(x, -1); return [f0, (f1 - fm) / 2, (f1 + fm) / 2 - f0]; };
    const sol = (x, sgn) => {
        const [c0, c1, c2] = coef(x);
        if (Math.abs(c2) < 1e-12) return Math.abs(c1) < 1e-12 ? NaN : -c0 / c1;
        const d = c1 * c1 - 4 * c2 * c0;
        return d < 0 ? NaN : (-c1 + sgn * Math.sqrt(d)) / (2 * c2);
    };
    return linearOnly ? [(x) => sol(x, 1)] : [(x) => sol(x, 1), (x) => sol(x, -1)];
}

function newtonSystem(Fs, n) {
    const found = [];
    const grid = n === 1 ? [-5, -2, 0, 2, 5] : n === 2 ? [-6, -3, -1, 0, 1, 3, 6] : [-3, 0, 3];
    const starts = [[]];
    for (let i = 0; i < n; i++) { const next = []; starts.forEach(s => grid.forEach(g => next.push([...s, g + 0.137 * (i + 1)]))); starts.splice(0, starts.length, ...next); }
    for (const s0 of starts) {
        let x = s0.slice();
        let ok = false;
        for (let it = 0; it < 60; it++) {
            const fx = Fs.map(f => f(...x));
            if (fx.some(v => !isFinite(v))) break;
            if (Math.max(...fx.map(Math.abs)) < 1e-11) { ok = true; break; }
            const J = Fs.map(f => x.map((_, j) => { const h = 1e-6 * (1 + Math.abs(x[j])); const xp = x.slice(); xp[j] += h; return (f(...xp) - f(...x)) / h; }));
            const d = MC.solveLinearSystem(J, fx.map(v => -v));
            if (!d) break;
            x = x.map((v, i) => v + d[i]);
            if (x.some(v => Math.abs(v) > 1e6)) break;
        }
        if (ok && !found.some(f => f.every((v, i) => Math.abs(v - x[i]) < 1e-6))) found.push(x.map(v => (Math.abs(v) < 1e-12 ? 0 : v)));
    }
    return found;
}

export function solveEquationSystem({ equations }, ce) {
    const eqs = equations.map(e => ({ l: unwrapAST(e[1]).expr, r: unwrapAST(e[2]).expr }));
    const diffs = eqs.map(e => ['Subtract', e.l, e.r]);
    const varSet = new Set();
    diffs.forEach(d => MC.freeSymbols(d, varSet));
    const vars = [...varSet].sort((a, b) => (a === 'x' ? -1 : b === 'x' ? 1 : a.localeCompare(b)));
    const steps = [];
    steps.push({
        title: '确定方程组',
        latex: `\\begin{cases} ${eqs.map(e => `${cleanMathLatex(ce.box(e.l).toLatex())} = ${cleanMathLatex(ce.box(e.r).toLatex())}`).join(' \\\\ ')} \\end{cases}`
    });
    if (vars.length === 0) return formatOutput({ resultLatex: '\\text{方程组中没有未知数}', steps, plotData: null });

    const forms = diffs.map(d => MC.linearForm(d, vars));
    let solutionPoints = [], resultLatex;

    if (forms.every(f => f)) {
        const aug = forms.map(f => [...vars.map(v => f.coef[v] || 0), -f.c]);
        const mat = `\\left[\\begin{array}{${'c'.repeat(vars.length)}|c} ${aug.map(r => r.map(MC.fmt).join(' & ')).join(' \\\\ ')} \\end{array}\\right]`;
        steps.push({ title: `整理为线性方程组，写出增广矩阵（未知数顺序 ${vars.join(', ')}）`, latex: mat });
        const gj = MC.gaussJordan(aug, vars.length);
        steps.push({
            title: '高斯-若尔当消元，化为行最简形',
            latex: `\\left[\\begin{array}{${'c'.repeat(vars.length)}|c} ${gj.rref.map(r => r.map(MC.fmt).join(' & ')).join(' \\\\ ')} \\end{array}\\right]`
        });
        if (gj.type === 'unique') {
            resultLatex = vars.map((v, i) => `${v} = ${rootLatex(gj.solution[i])}`).join(', \\quad ');
            solutionPoints = [gj.solution];
        } else if (gj.type === 'none') {
            resultLatex = '\\text{方程组无解（方程之间矛盾）}';
        } else {
            const free = vars.filter((_, i) => !gj.pivots.includes(i));
            const lines = gj.pivots.map((pc, row) => {
                const terms = free.map(fv => { const c = -gj.rref[row][vars.indexOf(fv)]; return Math.abs(c) < 1e-10 ? '' : `${c > 0 ? '+' : '-'} ${Math.abs(c) === 1 ? '' : MC.fmt(Math.abs(c))}${fv}`; }).join(' ');
                return `${vars[pc]} = ${MC.fmt(gj.rref[row][vars.length])} ${terms}`;
            });
            resultLatex = `\\text{无穷多解: } ${lines.join(', \\; ')}, \\; ${free.join(', ')} \\in \\mathbb{R}`;
        }
    } else {
        if (vars.length !== eqs.length || vars.length > 3) {
            return formatOutput({ resultLatex: '\\text{非线性方程组仅支持方程数与未知数个数相同（至多 3 个）}', steps, plotData: null });
        }
        const Fs = diffs.map(d => MC.compileAST(d, vars));
        steps.push({ title: '含非线性项：采用多起点牛顿法（数值雅可比矩阵）搜索实数解', latex: `\\mathbf{x}_{k+1} = \\mathbf{x}_k - J^{-1}(\\mathbf{x}_k)\\,\\mathbf{F}(\\mathbf{x}_k)` });
        solutionPoints = newtonSystem(Fs, vars.length);
        resultLatex = solutionPoints.length
            ? solutionPoints.map((s, k) => `\\left(${s.map(rootLatex).join(', ')}\\right)${solutionPoints.length > 1 ? `_{${k + 1}}` : ''}`).join(', \\; ')
            : '\\text{未找到实数解}';
        if (solutionPoints.length) resultLatex = `(${vars.join(', ')}) = ` + resultLatex;
    }
    steps.push({ title: '得到方程组的解', latex: resultLatex });

    let plotData = null;
    if (vars.length === 2) {
        const colors = ['#38bdf8', '#f97316', '#a855f7', '#22c55e'];
        const layers = [];
        diffs.forEach((d, i) => {
            try {
                const F2 = MC.compileAST(d, vars);
                const br = implicitBranches(F2);
                if (br) br.forEach((f, k) => layers.push({ id: `eq${i}_${k}`, label: `方程 ${i + 1}`, name: `方程 ${i + 1}`, latex: `${cleanMathLatex(ce.box(eqs[i].l).toLatex())} = ${cleanMathLatex(ce.box(eqs[i].r).toLatex())}`, color: colors[i % 4], visible: true, fn: f }));
            } catch (e) { }
        });
        plotData = {
            layers,
            points: solutionPoints.map(s => ({ x: s[0], y: s[1], label: `解 (${rootLatex(s[0])}, ${rootLatex(s[1])})`, name: '方程组的解', latex: `\\left(${rootLatex(s[0])}, ${rootLatex(s[1])}\\right)`, style: 'solid', color: '#22c55e' }))
        };
    }
    return formatOutput({ resultLatex, steps, plotData });
}

// ==========================================
// 4.3 隐函数曲线 F(x, y) = 0（含二次曲线识别）
// ==========================================

export function solveImplicitCurve({ lhs, rhs, vars }, ce) {
    const { expr: cL } = unwrapAST(lhs), { expr: cR } = unwrapAST(rhs);
    const [vx, vy] = vars;
    const steps = [];
    const eqTex = `${cleanMathLatex(ce.box(cL).toLatex())} = ${cleanMathLatex(ce.box(cR).toLatex())}`;
    steps.push({ title: `识别为含两个变量 ${vx}, ${vy} 的二元方程（平面曲线）`, latex: eqTex });
    const F2 = MC.compileAST(['Subtract', cL, cR], [vx, vy]);

    // 二次曲线拟合：A x² + B xy + C y² + D x + E y + F0
    const basis = (x, y) => [x * x, x * y, y * y, x, y, 1];
    const pts = [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0], [0, -1]];
    const co = MC.solveLinearSystem(pts.map(p => basis(...p)), pts.map(p => F2(...p)));
    let isConic = false;
    if (co) {
        isConic = [[2, 1], [-2, 3], [1.5, -2.5], [3, 2], [-1.7, 0.6]].every(p => {
            const approx = basis(...p).reduce((s, b, i) => s + b * co[i], 0);
            return Math.abs(approx - F2(...p)) < 1e-7 * (1 + Math.abs(approx));
        });
    }
    let resultLatex = eqTex;
    if (isConic) {
        const [A, B, C, D, E, G] = co;
        const disc = B * B - 4 * A * C;
        steps.push({ title: '按 $Ax^2 + Bxy + Cy^2 + Dx + Ey + F = 0$ 确定系数', latex: `A=${MC.fmt(A)},\\; B=${MC.fmt(B)},\\; C=${MC.fmt(C)},\\; D=${MC.fmt(D)},\\; E=${MC.fmt(E)},\\; F=${MC.fmt(G)}` });
        let kind = disc < -1e-9 ? '椭圆（或圆、点、空集）' : (Math.abs(disc) <= 1e-9 ? '抛物线（或退化为直线）' : '双曲线（或一对相交直线）');
        steps.push({ title: `由判别式判断曲线类型为${kind}`, latex: `B^2 - 4AC = ${MC.fmt(disc)}` });
        if (Math.abs(B) < 1e-9 && Math.abs(A - C) < 1e-9 && Math.abs(A) > 1e-9) {
            const cx = -D / (2 * A), cy = -E / (2 * A), r2 = cx * cx + cy * cy - G / A;
            if (r2 > 1e-9) {
                steps.push({ title: '配方得圆的标准方程', latex: `(${vx} ${cx >= 0 ? '-' : '+'} ${MC.fmt(Math.abs(cx))})^2 + (${vy} ${cy >= 0 ? '-' : '+'} ${MC.fmt(Math.abs(cy))})^2 = ${MC.fmt(r2)}` });
                resultLatex = `\\text{圆: 圆心 } (${MC.fmt(cx)}, ${MC.fmt(cy)}),\\; \\text{半径 } ${MC.recognize(Math.sqrt(r2))?.latex || MC.fmt(Math.sqrt(r2))}`;
            }
        }
        // 配方得到 x=cx+h cos θ, y=cy+m h cos θ+k sin θ。共享同一闭合路径和图例。
        if (disc < -1e-9) {
            const cx = (2*C*D-B*E)/disc, cy = (2*A*E-B*D)/disc;
            const k2 = -F2(cx,cy)/C;
            const name = Math.abs(B)<1e-9 && Math.abs(A-C)<1e-9 ? '圆' : '椭圆';
            const points = [], layers = [];
            function mark(x,y,label) {
                const old = points.find(p=>Math.hypot(p.x-x,p.y-y)<1e-9);
                if (old) { old.name = '原点'; return; }
                points.push({x,y,layerId:'conic',name:label,label,latex:'\\left('+rootLatex(x)+','+rootLatex(y)+'\\right)',color:'#22c55e'});
            }
            if (k2>0) {
                const k = Math.sqrt(k2), h = 2*Math.abs(C)*k/Math.sqrt(-disc), m = -B/(2*C);
                const values = x => {
                    const dx = x-cx, offset = 1-(dx/h)**2;
                    if (offset < -1e-12) return [];
                    const y = cy+m*dx, dy = k*Math.sqrt(Math.max(0,offset));
                    return dy > 1e-9 ? [y+dy,y-dy] : [y || 0];
                };
                layers.push({id:'conic',name,label:name,latex:eqTex,visible:true,color:'#38bdf8',
                    ellipse:{cx,cy,h,k,m},values,fn:x=>values(x)[0]??NaN});
                values(0).forEach(y=>mark(0,y,'Y轴交点'));
                const det = D*D-4*A*G;
                if (det>=0) for (const sign of [-1,1]) mark((-D+sign*Math.sqrt(det))/(2*A),0,'X轴交点');
                steps.push({title:'配方确定中心，沿整条闭合曲线绘图',latex:'O=('+MC.fmt(cx)+','+MC.fmt(cy)+')'});
                if (points.length) steps.push({title:'分别令横坐标或纵坐标为零，求与坐标轴的交点',latex:points.map(p=>p.latex).join(',\\quad ')});
            } else {
                if (k2===0) mark(cx,cy,'退化点');
                resultLatex = k2===0 ? points[0].latex : '\\varnothing';
                steps.push({title:'配方后判断实点是否存在',latex:resultLatex});
            }
            return formatOutput({resultLatex,steps,plotData:{layers,points}});
        }
    }
    const br = implicitBranches(F2);
    steps.push({ title: br ? `关于 ${vy} 解出显函数分支并绘图` : '该曲线无法按 y = f(x) 分支绘制', latex: br ? `${vy} = f_{\\pm}(${vx})` : '\\text{(仅给出方程)}' });
    const layers = (br || []).map((f, i) => ({ id: `b${i}`, label: `分支 ${i + 1}`, name: `分支 ${i + 1}`, latex: `${vy} = f_{${i + 1}}(${vx})`, color: i ? '#f97316' : '#38bdf8', visible: true, fn: f }));
    return formatOutput({ resultLatex, steps, plotData: { layers, points: [] } });
}

// ==========================================
// 5. 显函数定义与几何特征分析器 (y = f(x))
// ==========================================

export function solveFunctionDeclaration({ name, expr, conditionExpr }, ce) {
    const { expr: cleanExpr } = unwrapAST(expr);
    const free = [...MC.freeSymbols(cleanExpr)];
    const v = free.includes('x') ? 'x' : (free[0] || 'x');
    const fn = buildMathFunction(cleanExpr, v, ce);
    const exprBox = ce.box(cleanExpr);
    const exprLatex = cleanMathLatex(exprBox.toLatex());
    const steps = [];
    const points = [];

    steps.push({ title: '识别为显函数表达式', latex: `y = f(${v}) = ${exprLatex}` });

    if (!free.length && Number.isFinite(fn(0))) {
        const y = fn(0);
        steps.push({title:y===0?'图像与横轴重合，纵轴交点是原点':'水平直线不与横轴相交，令横坐标为零得到纵轴交点',latex:'(0,'+exprLatex+')'});
        return formatOutput({resultLatex:'y='+exprLatex,steps,plotData:{
            layers:[{id:'f',name:'常函数',latex:'y='+exprLatex,fn}],
            points:[{layerId:'f',x:0,y,name:'Y轴交点',latex:'(0,'+exprLatex+')'}]
        }});
    }
    if (fn.inverseWave) {
        const {a,cosine}=fn.inverseWave;
        steps.push({title:'分母不能为零，原点附近振荡越来越密',latex:v+'\\ne0,\\quad -1\\le f('+v+')\\le 1'});
        steps.push({title:'令相位取遍三角函数的零点，解出所有横轴交点',
            latex:v+'=\\frac{'+MC.fmt(a)+'}{'+(cosine?'(k+\\tfrac12)':'k')+'\\pi},\\quad k\\in\\mathbb Z'+(cosine?'':',\\ k\\ne0')});
        return formatOutput({resultLatex:'y='+exprLatex,steps,plotData:{points:[],layers:[
            {id:'f',name:'振荡函数',latex:'y='+exprLatex,fn,color:'#38bdf8',visible:true}
        ]}});
    }
    // 线性相位的正弦和余弦直接列通解，避免把有限窗口的根当成全部解。
    const phase=['Sin','Cos'].includes(cleanExpr?.[0]) ? linearArg(cleanExpr[1],v) : null;
    if (phase && Number.isFinite(phase.a) && phase.a!==0) {
        const sin=cleanExpr[0]==='Sin';
        const u=ce.box(cleanExpr[1]).toLatex();
        const period=ce.box(['Divide',['Multiply',2,'Pi'],MC.numAst(Math.abs(phase.a))]).toLatex();
        steps.push({title:'由相位变化一个整周求最小正周期',latex:'T='+period+',\\quad -1\\le f('+v+')\\le1'});
        steps.push({title:'令函数值为零，列出所有横轴交点的横坐标',
            latex:u+'='+(sin?'':'\\frac{\\pi}{2}+')+'k\\pi,\\quad k\\in\\mathbb Z'});
        steps.push({title:'代入零求纵轴交点',latex:'(0,'+rootLatex(fn(0))+')'});
        steps.push({title:'由相位确定极大值与极小值的位置',
            latex:u+'='+(sin?'\\frac{\\pi}{2}+':'')+'k\\pi,\\quad f('+v+')=(-1)^k,\\quad k\\in\\mathbb Z'});
        return formatOutput({resultLatex:'y='+exprLatex,steps,plotData:{points:[],layers:[
            {id:'f',name:'周期函数',latex:'y='+exprLatex,fn,color:'#38bdf8',visible:true}
        ]}});
    }
    // 定义域
    // 在原点附近选取有代表性的窗口，避免高频函数的取样与周期同步。
    const frequency=fn.frequencyBound?.(1) || 0;
    const extent=frequency>12 ? Math.min(10,20*Math.PI/frequency) : 10;
    const scan = MC.scanRoots(fn,-extent,extent,6001);
    if (extent<10) steps.push({title:'零点与驻点只列出局部窗口内的部分数值解',latex:'|'+v+'|\\le '+MC.fmt(extent)});
    if (scan.poles.length || scan.edges.length) {
        steps.push({
            title: '定义域分析：存在间断点或定义域边界',
            latex: `${scan.poles.length ? `\\text{竖直渐近线: } ${scan.poles.map(p => `${v} = ${rootLatex(p)}`).join(', ')}` : ''}${scan.poles.length && scan.edges.length ? ';\\; ' : ''}${scan.edges.length ? `\\text{定义域边界: } ${scan.edges.map(p => `${v} = ${rootLatex(p)}`).join(', ')}` : ''}`
        });
    }

    const y0 = fn(0);
    if (isFinite(y0)) {
        points.push({ layerId: 'f', x: 0, y: y0, label: `Y轴截距 (0, ${rootLatex(y0)})`, name: 'Y轴截距', latex: `\\left(0, ${rootLatex(y0)}\\right)`, style: 'solid', color: '#38bdf8' });
        steps.push({ title: '计算 Y 轴截距', latex: `${v} = 0 \\implies y = ${rootLatex(y0)}` });
    }
    if (scan.roots.length) {
        scan.roots.slice(0, 8).filter(r=>r!==0 || y0!==0).forEach(r => points.push({ layerId: 'f', x: r, y: 0, label: `零点 (${rootLatex(r)}, 0)`, name: 'X轴交点', latex: `\\left(${rootLatex(r)}, 0\\right)`, style: 'solid', color: '#22c55e' }));
        steps.push({ title: '求与 X 轴的交点（f = 0）', latex: scan.roots.slice(0, 8).map(r => `${v} = ${rootLatex(r)}`).join(', \\quad ') });
    }

    let df = null;
    try { df = differentiateNode(cleanExpr, v, ce, null).simplify(); } catch (e) { }
    if (df) {
        steps.push({ title: '求导获取函数变化趋势与驻点条件', latex: `f'(${v}) = ${cleanMathLatex(df.toLatex())}` });
        const dfn = buildMathFunction(df.json, v, ce);
        const crit = MC.scanRoots(dfn,-extent,extent,6001).roots;
        const lines = [];
        crit.slice(0, 8).forEach(r => {
            const ry = fn(r);
            if (!isFinite(ry)) return;
            const h = Math.min(1e-3,extent/1000);
            const left = dfn(r - h), right = dfn(r + h);
            const kind = left > 0 && right < 0 ? '极大值' : (left < 0 && right > 0 ? '极小值' : '驻点（非极值）');
            if (!points.some(p=>Math.abs(p.x-r)<1e-8 && Math.abs(p.y-ry)<1e-8))
                points.push({ layerId: 'f', x: r, y: ry, label: `${kind} (${rootLatex(r)}, ${rootLatex(ry)})`, name: kind, latex: `\\left(${rootLatex(r)}, ${rootLatex(ry)}\\right)`, style: 'solid', color: kind === '极大值' ? '#ef4444' : (kind === '极小值' ? '#eab308' : '#94a3b8') });
            lines.push(`${v} = ${rootLatex(r)}: \\; ${kind}\\; f = ${rootLatex(ry)}`);
        });
        if (lines.length) steps.push({ title: '令 f\'(x) = 0 求驻点，并由导数符号变化判断极值', latex: lines.join(', \\quad ') });
    }

    // 水平渐近线
    const pInf = frequency ? {} : MC.numericLimit(fn, Infinity), nInf = frequency ? {} : MC.numericLimit(fn, -Infinity);
    const asym = [];
    if (pInf.kind === 'finite') asym.push(`y = ${rootLatex(pInf.value)} \\; (${v}\\to+\\infty)`);
    if (nInf.kind === 'finite') asym.push(`y = ${rootLatex(nInf.value)} \\; (${v}\\to-\\infty)`);
    if (asym.length) steps.push({ title: '考察无穷远处行为，得水平渐近线', latex: asym.join(', \\quad ') });

    const guideLayers = [
        ...scan.poles.slice(0, 4).map((p, k) => ({ id: `va${k}`, label: `x = ${rootLatex(p)}`, name: '竖直渐近线', latex: `${v} = ${rootLatex(p)}`, color: '#f87171', vline: p, guide: true, visible: true, fn: () => NaN })),
        ...(pInf.kind === 'finite' ? [{ id: 'ha1', label: 'y', name: '水平渐近线', latex: `y = ${rootLatex(pInf.value)}`, color: '#fbbf24', hline: pInf.value, guide: true, visible: true, fn: () => NaN }] : []),
        ...(nInf.kind === 'finite' && !(pInf.kind === 'finite' && Math.abs(pInf.value - nInf.value) < 1e-6) ? [{ id: 'ha2', label: 'y', name: '水平渐近线', latex: `y = ${rootLatex(nInf.value)}`, color: '#fbbf24', hline: nInf.value, guide: true, visible: true, fn: () => NaN }] : [])
    ];
    const plotData = {
        layers: [{ id: 'f', label: `f(${v}) = ${exprLatex}`, name: `函数 f(${v})`, latex: `f(${v}) = ${exprLatex}`, color: '#38bdf8', visible: true, fn }, ...guideLayers],
        points: points.filter(p => isFinite(p.y))
    };
    return formatOutput({ resultLatex: `y = ${exprLatex}`, steps, plotData });
}

// ==========================================
// 6. 常微分方程：一阶线性 / 可分离变量 / 二阶常系数线性 / 数值积分曲线
// ==========================================

function odeIsDep(a, dep) {
    const u = unwrapAST(a).expr;
    return u === dep || (Array.isArray(u) && u.length === 2 && u[0] === dep) || (Array.isArray(u) && u[0] === 'Apply' && u[1] === dep);
}

function odeNorm(node, dep) {
    const n = unwrapAST(node).expr;
    if (typeof n === 'string') return n === dep ? 'Y' : n;
    if (!Array.isArray(n)) return n;
    const [op, ...args] = n;
    if (op === 'Prime' && odeIsDep(args[0], dep)) { const k = typeof args[1] === 'number' ? args[1] : 1; return k === 1 ? 'Yp' : (k === 2 ? 'Ypp' : 'Y3'); }
    if ((op === 'Derivative' || op === 'D') && odeIsDep(args[0], dep)) { const k = typeof args[2] === 'number' ? args[2] : (op === 'Derivative' && typeof args[1] === 'number' ? args[1] : 1); return k === 1 ? 'Yp' : (k === 2 ? 'Ypp' : 'Y3'); }
    if (op === 'Divide' && args[0] === 'dy' && args[1] === 'dx') return 'Yp';
    if (odeIsDep(n, dep)) return 'Y';
    return [op, ...args.map(a => odeNorm(a, dep))];
}

function odeFindDep(node) {
    const n = unwrapAST(node).expr;
    if (!Array.isArray(n)) return null;
    if (['Prime', 'Derivative', 'D'].includes(n[0])) { const a = unwrapAST(n[1]).expr; if (typeof a === 'string') return a; if (Array.isArray(a) && typeof a[0] === 'string') return a[0]; }
    for (const c of n.slice(1)) { const r = odeFindDep(c); if (r) return r; }
    return null;
}

function parseInitialConditions(cond, dep) {
    const out = [];
    const walk = (c) => {
        const n = unwrapAST(c).expr;
        if (!Array.isArray(n)) return;
        if (n[0] === 'Equal') {
            const l = unwrapAST(n[1]).expr;
            if (Array.isArray(l) && (l[0] === dep || l[0] === 'Apply') && !['Prime'].includes(l[0])) {
                const x0 = constValue(l[l.length - 1]), y0 = constValue(n[2]);
                if (x0 !== null && y0 !== null) out.push({ x0, y0, order: 0 });
            } else if (Array.isArray(l) && l[0] === 'Prime') {
                const inner = l[1], x0 = Array.isArray(inner) ? constValue(inner[inner.length - 1]) : null, y0 = constValue(n[2]);
                if (x0 !== null && y0 !== null) out.push({ x0, y0, order: 1 });
            }
        } else n.slice(1).forEach(walk);
    };
    if (cond) walk(cond);
    return out;
}

function makeODECurve(G, x0, y0, lim = 30, h = 0.01) {
    const n = Math.round(lim / h);
    const run = (dir) => {
        const arr = new Array(n + 1); arr[0] = y0;
        let y = y0, dead = false;
        for (let i = 1; i <= n; i++) {
            if (dead) { arr[i] = NaN; continue; }
            const x = x0 + dir * (i - 1) * h, s = dir * h;
            const k1 = G(x, y), k2 = G(x + s / 2, y + s * k1 / 2), k3 = G(x + s / 2, y + s * k2 / 2), k4 = G(x + s, y + s * k3);
            y = y + s * (k1 + 2 * k2 + 2 * k3 + k4) / 6;
            if (!isFinite(y) || Math.abs(y) > 1e6) { dead = true; arr[i] = NaN; } else arr[i] = y;
        }
        return arr;
    };
    const fw = run(1), bw = run(-1);
    return (x) => {
        const t = (x - x0) / h, arr = t >= 0 ? fw : bw, a = Math.abs(t);
        if (a > n) return NaN;
        const i = Math.floor(a), f = a - i;
        const y1 = arr[i], y2 = arr[Math.min(i + 1, n)];
        return y1 + f * (y2 - y1);
    };
}

function makeODE2Curve(G2, x0, y0, v0, lim = 30, h = 0.01) {
    const n = Math.round(lim / h);
    const run = (dir) => {
        const arr = new Array(n + 1); arr[0] = y0;
        let y = y0, v = v0, dead = false;
        for (let i = 1; i <= n; i++) {
            if (dead) { arr[i] = NaN; continue; }
            const x = x0 + dir * (i - 1) * h, s = dir * h;
            const f = (xx, yy, vv) => [vv, G2(xx, yy, vv)];
            const a = f(x, y, v), b = f(x + s / 2, y + s * a[0] / 2, v + s * a[1] / 2), c = f(x + s / 2, y + s * b[0] / 2, v + s * b[1] / 2), d = f(x + s, y + s * c[0], v + s * c[1]);
            y += s * (a[0] + 2 * b[0] + 2 * c[0] + d[0]) / 6; v += s * (a[1] + 2 * b[1] + 2 * c[1] + d[1]) / 6;
            if (!isFinite(y) || Math.abs(y) > 1e6) { dead = true; arr[i] = NaN; } else arr[i] = y;
        }
        return arr;
    };
    const fw = run(1), bw = run(-1);
    return (x) => { const t = (x - x0) / h, arr = t >= 0 ? fw : bw, a = Math.abs(t); if (a > n) return NaN; const i = Math.floor(a), f = a - i; return arr[i] + f * (arr[Math.min(i + 1, n)] - arr[i]); };
}

export function solveODE({ lhs, rhs, conditionExpr }, ce) {
    const dep = odeFindDep(['L', lhs, rhs]) || 'y';
    const whole = JSON.stringify([lhs, rhs]);
    const ind = (!whole.includes('"x"') && whole.includes('"t"')) ? 't' : 'x';
    const steps = [];
    const F = ['Subtract', odeNorm(lhs, dep), odeNorm(rhs, dep)];
    const eqTex = `${cleanMathLatex(ce.box(lhs).toLatex())} = ${cleanMathLatex(ce.box(rhs).toLatex())}`;
    steps.push({ title: '确定待求解常微分方程', latex: eqTex });
    const has = (ast, s) => MC.containsSymbol(ast, s);
    const part = (sym) => differentiateNode(F, sym, ce, null).simplify();
    const sub0 = (ast, names) => names.reduce((a, n) => substituteVariable(a, n, 0), ast);
    const ics = parseInitialConditions(conditionExpr, dep);

    // ===== 二阶 =====
    if (has(F, 'Ypp')) {
        const a2 = part('Ypp'), a1 = part('Yp'), a0 = part('Y');
        const v2 = constValue(a2.json), v1 = constValue(a1.json), v0 = constValue(a0.json);
        const rest = ce.box(sub0(F, ['Ypp', 'Yp', 'Y'])).simplify();
        steps.push({ title: '识别为二阶线性常微分方程', latex: `${cleanMathLatex(a2.toLatex())}\\,y'' + \\left(${cleanMathLatex(a1.toLatex())}\\right)y' + \\left(${cleanMathLatex(a0.toLatex())}\\right)y = ${cleanMathLatex(ce.box(['Negate', rest.json]).simplify().toLatex())}` });
        const restC = constValue(rest.json);
        if (v2 && v1 !== null && v0 !== null && (restC !== null)) {
            const charPoly = [v0, v1, v2];
            steps.push({ title: '常系数线性方程：写出特征方程 $a r^2 + b r + c = 0$', latex: `${MC.polyLatex(charPoly, 'r')} = 0` });
            const rr = MC.polyRoots(charPoly).roots;
            let homog, desc;
            if (rr.length === 1) {
                const r = rr[0].re;
                homog = ['Multiply', ['Exp', ['Multiply', MC.numAst(r), ind]], ['Add', 'C1', ['Multiply', 'C2', ind]]];
                desc = `\\text{重根 } r = ${MC.fmt(r)} \\Rightarrow y_h = (C_1 + C_2 ${ind}) e^{${MC.fmt(r)}${ind}}`;
            } else if (rr[0].im === 0) {
                homog = ['Add', ['Multiply', 'C1', ['Exp', ['Multiply', MC.numAst(rr[0].re), ind]]], ['Multiply', 'C2', ['Exp', ['Multiply', MC.numAst(rr[1].re), ind]]]];
                desc = `r_1 = ${MC.fmt(rr[0].re)},\\; r_2 = ${MC.fmt(rr[1].re)} \\Rightarrow y_h = C_1 e^{${MC.fmt(rr[0].re)}${ind}} + C_2 e^{${MC.fmt(rr[1].re)}${ind}}`;
            } else {
                const al = rr[0].re, be = Math.abs(rr[0].im);
                const trig = ['Add', ['Multiply', 'C1', ['Cos', ['Multiply', MC.numAst(be), ind]]], ['Multiply', 'C2', ['Sin', ['Multiply', MC.numAst(be), ind]]]];
                homog = Math.abs(al) < 1e-12 ? trig : ['Multiply', ['Exp', ['Multiply', MC.numAst(al), ind]], trig];
                desc = `r = ${MC.fmt(al)} \\pm ${MC.fmt(be)}i \\Rightarrow y_h = e^{${MC.fmt(al)}${ind}}(C_1\\cos ${MC.fmt(be)}${ind} + C_2 \\sin ${MC.fmt(be)}${ind})`;
            }
            steps.push({ title: '按特征根类型写出齐次通解', latex: desc });
            let gen = homog;
            if (Math.abs(restC) > 1e-12) {
                if (Math.abs(v0) < 1e-12) return formatOutput({ resultLatex: '\\text{常数项与 } y \\text{ 系数同时为零的情形暂不支持}', steps, plotData: null });
                const yp = -restC / v0;
                steps.push({ title: '右端为常数，取常数特解', latex: `y_p = ${MC.fmt(yp)}` });
                gen = ['Add', homog, MC.numAst(yp)];
            }
            const genBox = ce.box(gen);
            const gl = cleanMathLatex(genBox.toLatex());
            steps.push({ title: '二阶线性常微分方程的通解', latex: `y(${ind}) = ${gl}` });
            let gfn = null;
            try { gfn = MC.compileAST(gen, [ind, 'C1', 'C2']); } catch (e) { }
            const combos = [[1, 0], [0, 1], [1, 1]];
            const layers = gfn ? combos.map(([c1, c2], i) => ({ id: `c${i}`, label: `C1=${c1}, C2=${c2}`, name: '积分曲线', latex: `y \\; [C_1=${c1},\\, C_2=${c2}]`, color: ['#38bdf8', '#f97316', '#a855f7'][i], dash: i ? [4, 4] : undefined, visible: true, fn: (x) => gfn(x, c1, c2) })) : [];
            return formatOutput({ resultLatex: `y = ${gl}`, steps, plotData: { layers, points: [] } });
        }
        // 变系数/非常数右端：数值积分
        steps.push({ title: '系数或右端非常数：无法符号求解，改用四阶龙格-库塔数值积分', latex: `y'' = f(${ind}, y, y')` });
        const Fn = MC.compileAST(F, [ind, 'Y', 'Yp', 'Ypp']);
        const G2 = (x, y, v) => { const f0 = Fn(x, y, v, 0), f1 = Fn(x, y, v, 1); return -f0 / (f1 - f0); };
        const ini = [[1, 0], [0, 1], [1, 1]];
        const layers = ini.map(([y0, d0], i) => ({ id: `n${i}`, label: `y(0)=${y0}, y'(0)=${d0}`, name: '数值解', latex: `y(0)=${y0},\\, y'(0)=${d0}`, color: ['#38bdf8', '#f97316', '#a855f7'][i], visible: true, fn: makeODE2Curve(G2, 0, y0, d0) }));
        return formatOutput({ resultLatex: '\\text{二阶方程：给出数值积分曲线}', steps, plotData: { layers, points: [] } });
    }

    // ===== 一阶 =====
    if (!has(F, 'Yp')) {
        return formatOutput({ resultLatex: '\\text{未识别出导数项，无法作为微分方程求解}', steps, plotData: null });
    }
    const a = part('Yp');
    if (has(a.json, 'Yp')) return formatOutput({ resultLatex: '\\text{y\' 以非线性形式出现，暂不支持}', steps, plotData: null });
    const b = part('Y');
    const linear = !has(a.json, 'Y') && !has(b.json, 'Y') && !has(b.json, 'Yp');

    if (linear) {
        const c = ce.box(sub0(F, ['Yp', 'Y'])).simplify();
        const tidy = (boxed) => {
            try {
                const R = MC.ratFromAst(boxed.json, ind);
                if (!R) return boxed;
                const red = MC.reduceRat(R);
                const nAst = MC.polyToAst(red.n, ind), dAst = MC.polyToAst(red.d, ind);
                return ce.box(MC.pDeg(red.d) === 0 ? MC.polyToAst(MC.pScale(red.n, 1 / red.d[0]), ind) : ['Divide', nAst, dAst]).simplify();
            } catch (e) { return boxed; }
        };
        const P = tidy(ce.box(['Divide', b.json, a.json]).simplify());
        const Q = tidy(ce.box(['Negate', ['Divide', c.json, a.json]]).simplify());
        steps.push({ title: "整理为一阶线性微分方程的标准形式 $y' + P(x)\\,y = Q(x)$", latex: cleanMathLatex(ce.box(['Equal', ['Add', ['Prime', 'y'], ['Multiply', P.json, 'y']], Q.json]).toLatex()) + `, \\quad P(${ind}) = ${cleanMathLatex(P.toLatex())},\\; Q(${ind}) = ${cleanMathLatex(Q.toLatex())}` });
        const intP = integrateNode(P.json, ind, ce, null).simplify();
        const expP = ce.box(['Exp', intP.json]).simplify();
        const mu = cleanMathLatex(expP.toLatex());
        const muY = /[+\-]/.test(mu.replace(/^-/, '').replace(/\{[^{}]*\}/g, '')) ? `\\left(${mu}\\right)` : mu;
        steps.push({
            title: '求积分因子 $\\mu(x) = e^{\\int P(x)\\,dx}$',
            latex: `\\int P(${ind})\\,d${ind} = ${cleanMathLatex(intP.toLatex())}, \\quad \\mu(${ind}) = ${mu}`,
            kind: 'method'
        });
        const integrand = ce.box(['Multiply', Q.json, expP.json]).simplify();
        const integrandTex = cleanMathLatex(integrand.toLatex());
        steps.push({ title: "方程两边同乘 $\\mu(x)$，左边恰好是 $(\\mu y)'$", latex: `\\left(${muY}\\,y\\right)' = ${integrandTex}` });
        steps.push({ title: `两边对 ${ind} 积分`, latex: `${muY}\\,y = \\int ${integrandTex} \\, d${ind}` });
        _integrationDepth = 0;
        const intQ = integrateNode(integrand.json, ind, ce, steps).simplify();
        if (isUnevaluatedIntegral(intQ)) {
            steps.push({ title: '右边的积分没有初等表达式，通解保留积分形式', latex: `${muY}\\,y = \\int ${integrandTex} \\, d${ind} + C` });
        } else {
            steps.push({ title: '右边加上积分常数 C', latex: `${muY}\\,y = ${cleanMathLatex(intQ.toLatex())} + C` });
        }
        const expNeg = ce.box(['Exp', ['Negate', intP.json]]).simplify();
        const gen = ce.box(['Multiply', expNeg.json, ['Add', intQ.json, 'C']]).simplify();
        const gl = cleanMathLatex(gen.toLatex());
        steps.push({ title: '两边同除以 $\\mu(x)$，解出 y，得通解', latex: `y(${ind}) = ${gl}` });

        let gfn = null;
        try { gfn = MC.compileAST(gen.json, [ind, 'C']); } catch (e) { }
        let resultLatex = `y = ${gl}`;
        const Cvals = [0, 1, -1];
        let specific = null;
        const icY = ics.find(i => i.order === 0);
        if (gfn && icY) {
            const f0 = gfn(icY.x0, 0), f1 = gfn(icY.x0, 1);
            if (isFinite(f0) && isFinite(f1) && Math.abs(f1 - f0) > 1e-12) {
                const Cv = (icY.y0 - f0) / (f1 - f0);
                const spec = ce.box(substituteVariable(gen.json, 'C', MC.numAst(Cv))).simplify();
                steps.push({ title: `代入初始条件 y(${MC.fmt(icY.x0)}) = ${MC.fmt(icY.y0)}，确定常数 C`, latex: `C = ${MC.fmt(Cv)}` });
                resultLatex = `y = ${cleanMathLatex(spec.toLatex())}`;
                steps.push({ title: '满足初始条件的特解', latex: resultLatex });
                specific = Cv;
            }
        }
        const list = specific !== null ? [specific, specific + 1, specific - 1] : Cvals;
        const layers = gfn ? list.map((Cv, i) => ({
            id: `c${i}`, label: `C = ${MC.fmt(Cv)}`, name: i === 0 && specific !== null ? '特解' : '积分曲线', latex: `y(${ind}) \\; [C=${MC.fmt(Cv)}]`,
            color: ['#38bdf8', '#a855f7', '#f97316'][i], dash: i ? [4, 4] : undefined, visible: true, fn: (x) => gfn(x, Cv)
        })) : [];
        return formatOutput({ resultLatex, steps, plotData: { layers, points: [] } });
    }

    // ----- 非线性：尝试可分离变量 -----
    const r = ce.box(sub0(F, ['Yp'])).simplify();
    const G = ce.box(['Negate', ['Divide', r.json, a.json]]).simplify();
    steps.push({ title: "解出 y'，写成 y' = G(x, y)", latex: `y' = ${cleanMathLatex(G.toLatex())}` });

    const Gfn = (() => { try { return MC.compileAST(G.json, [ind, 'Y']); } catch (e) { return null; } })();
    const numericLayers = () => Gfn ? [[0, 0], [0, 1], [0, -1], [0, 2]].map(([x0, y0], i) => ({ id: `n${i}`, label: `y(${x0})=${y0}`, name: '积分曲线', latex: `y(${x0})=${y0}`, color: ['#38bdf8', '#f97316', '#a855f7', '#22c55e'][i], visible: true, fn: makeODECurve(Gfn, x0, y0) })) : [];

    // 数值判定可分离性：G(a,b)·G(c,d) = G(a,d)·G(c,b)，再用代入法构造 h(x)、k(y)
    let separable = false, Hx = null, Ky = null;
    if (Gfn) {
        const pairs = [[1, 1], [2, 1], [1, 2], [0.5, 1.5], [1.5, 0.5], [3, 2]];
        const base = pairs.find(([x0, y0]) => { const g = Gfn(x0, y0); return isFinite(g) && Math.abs(g) > 1e-9; });
        if (base) {
            const [x0, y0] = base;
            const g0 = Gfn(x0, y0);
            const probes = [[0.7, 1.3, 2.1, 0.6], [1.9, 2.4, 0.8, 1.7], [-0.6, 0.9, 1.4, 2.2], [2.5, 1.1, 0.4, 1.6]];
            separable = probes.every(([p, q, r2, t]) => {
                const l = Gfn(p, q) * Gfn(r2, t), rr = Gfn(p, t) * Gfn(r2, q);
                return !isFinite(l) || !isFinite(rr) || Math.abs(l - rr) <= 1e-7 * (1 + Math.abs(l));
            });
            if (separable) {
                Hx = ce.box(substituteVariable(G.json, 'Y', MC.numAst(y0))).simplify();
                Ky = ce.box(['Divide', substituteVariable(G.json, ind, MC.numAst(x0)), MC.numAst(g0)]).simplify();
            }
        }
    }
    if (separable) {
        steps.push({ title: '识别为可分离变量方程：分离变量 dy / k(y) = h(x) dx', latex: `\\frac{dy}{${cleanMathLatex(Ky.toLatex())}} = ${cleanMathLatex(Hx.toLatex())}\\, d${ind}` });
        _integrationDepth = 0;
        const lhsInt = integrateNode(['Divide', 1, Ky.json], 'Y', ce, null).simplify();
        const rhsInt = integrateNode(Hx.json, ind, ce, null).simplify();
        if (!isUnevaluatedIntegral(lhsInt) && !isUnevaluatedIntegral(rhsInt)) {
            steps.push({ title: '两边积分', latex: `${cleanMathLatex(lhsInt.toLatex()).replace(/\bY\b/g, 'y')} = ${cleanMathLatex(rhsInt.toLatex())} + C` });
            // 显式解：k(y) = c·y^n
            let explicit = null;
            const Rk = MC.ratFromAst(Ky.json, 'Y');
            const mono = (p) => p.filter(v => Math.abs(v) > 1e-12).length === 1;
            if (Rk && mono(Rk.n) && mono(Rk.d)) {
                const iN = Rk.n.findIndex(v => Math.abs(v) > 1e-12), iD = Rk.d.findIndex(v => Math.abs(v) > 1e-12);
                const cc = Rk.n[iN] / Rk.d[iD], nn = iN - iD;
                if (nn === 1) explicit = ce.box(['Multiply', 'C', ['Exp', ['Multiply', MC.numAst(cc), rhsInt.json]]]).simplify();
                else if (nn === 0) explicit = ce.box(['Add', ['Multiply', MC.numAst(cc), rhsInt.json], 'C']).simplify();
                else explicit = ce.box(['Power', ['Multiply', MC.numAst((1 - nn) * cc), ['Add', rhsInt.json, 'C']], MC.numAst(1 / (1 - nn))]).simplify();
            }
            if (explicit) {
                const el = cleanMathLatex(explicit.toLatex());
                steps.push({ title: '解出 y（C 为任意常数，已吸收常数因子）', latex: `y = ${el}` });
                let gfn = null; try { gfn = MC.compileAST(explicit.json, [ind, 'C']); } catch (e) { }
                const layers = gfn ? [0.5, 1, -1].map((Cv, i) => ({ id: `c${i}`, label: `C=${Cv}`, name: '积分曲线', latex: `C=${Cv}`, color: ['#38bdf8', '#a855f7', '#f97316'][i], dash: i ? [4, 4] : undefined, visible: true, fn: (x) => gfn(x, Cv) })) : numericLayers();
                return formatOutput({ resultLatex: `y = ${el}`, steps, plotData: { layers, points: [] } });
            }
            const implicit = `${cleanMathLatex(lhsInt.toLatex()).replace(/\bY\b/g, 'y')} = ${cleanMathLatex(rhsInt.toLatex())} + C`;
            steps.push({ title: '得到隐式通解；右侧附数值积分曲线供参考', latex: implicit });
            return formatOutput({ resultLatex: implicit, steps, plotData: { layers: numericLayers(), points: [] } });
        }
    }
    steps.push({ title: '无法分离变量或积分无初等表达，改用四阶龙格-库塔数值积分', latex: `y' = ${cleanMathLatex(G.toLatex())}` });
    return formatOutput({ resultLatex: '\\text{给出数值积分曲线（无符号通解）}', steps, plotData: { layers: numericLayers(), points: [] } });
}
export const solveFirstOrderODE = solveODE;

// ==========================================
// 6.5 求和 / 求积
// ==========================================

export function solveSeries({ kind, body, variable, lower, upper, method }, ce) {
    const { expr: cleanBody } = unwrapAST(body);
    const v = variable || 'n';
    const L = toNumber(lower, ce), U = toNumber(upper, ce);
    const steps = [];
    const sym = kind === 'Product' ? '\\prod' : '\\sum';
    const bodyLatex = cleanMathLatex(ce.box(cleanBody).toLatex());
    const lowTex = boundLatex(lower, L, ce), upTex = boundLatex(upper, U, ce);
    steps.push({ title: kind === 'Product' ? '确定连乘式' : '确定求和式', latex: `${sym}_{${v}=${lowTex}}^{${upTex}} ${bodyLatex}` });
    let term;
    try { term = MC.compileAST(cleanBody, v); } catch (e) { term = (n) => { try { return ce.box(cleanBody).subs({ [v]: n }).evaluate().valueOf(); } catch (er) { return NaN; } }; }
    const isProd = kind === 'Product';

    if (isFinite(L) && isFinite(U)) {
        if (!Number.isSafeInteger(L) || !Number.isSafeInteger(U)) {
            return formatOutput({ resultLatex: '\\text{求和与连乘的上下限需要安全范围内的整数}', steps, plotData: null });
        }
        const n = Math.max(0, U - L + 1);
        if (n === 0) {
            steps.push({ title: '下限大于上限，按空和或空积的约定计算', latex: isProd ? '\\prod_{\\varnothing}=1' : '\\sum_{\\varnothing}=0' });
            return formatOutput({ resultLatex: isProd ? '1' : '0', steps, plotData: null });
        }
        if (!isProd && method === 'pair' && MC.polyFromAst(cleanBody, v)?.length === 2) {
            const first = ce.box(cleanBody).subs({ [v]: L }).evaluate().json;
            const last = ce.box(cleanBody).subs({ [v]: U }).evaluate().json;
            const sum = ce.box(['Add', first, last]).evaluate();
            const count = ce.box(['Add', ['Subtract', U, L], 1]).evaluate();
            const result = ce.box(['Divide', ['Multiply', count.json, sum.json], 2]).evaluate().toLatex();
            steps.push({ title: '通项是一次式，数列为等差数列，先确定项数', latex: 'N=' + U + '-(' + L + ')+1=' + count.toLatex() });
            steps.push({ title: '将同一数列倒序再写一遍，每列的和都等于首项加末项',
                latex: 'a_{' + L + '+k}+a_{' + U + '-k}=(' + ce.box(first).toLatex() + ')+(' + ce.box(last).toLatex() + ')=' + sum.toLatex() });
            steps.push({ title: '两行合计是原和的两倍，最后除以二', latex: '2S=' + count.toLatex() + '\\cdot(' + sum.toLatex() + '),\\qquad S=' + result });
            return formatOutput({ resultLatex: result, steps, plotData: null });
        }
        if (n > 2e6) return formatOutput({ resultLatex: '\\text{项数过多}', steps, plotData: null });
        const first = [], op = isProd ? ' \\cdot ' : ' + ';
        for (let i = 0; i < Math.min(3, n); i++) first.push(`\\left(${MC.describeNumber(term(L + i)).latex}\\right)`);
        steps.push({ title: `共 ${n} 项，展开前几项`, latex: `${first.join(op)}${n > 3 ? `${op}\\cdots${op}\\left(${MC.describeNumber(term(U)).latex}\\right)` : ''}` });
        let acc = isProd ? 1 : 0;
        let correction = 0;
        for (let i = 0; i < n; i++) {
            const value = term(L + i);
            if (!Number.isFinite(value)) return formatOutput({ resultLatex: '\\text{无法求值的项}\\quad ' + v + '=' + (L + i), steps, plotData: null });
            if (isProd) acc *= value;
            else {
                const next = acc + value;
                correction += Math.abs(acc) >= Math.abs(value) ? (acc - next) + value : (value - next) + acc;
                acc = next;
            }
        }
        acc += correction;
        if (!Number.isFinite(acc)) return formatOutput({ resultLatex: '\\text{超出数值计算范围}', steps, plotData: null });
        let latex;
        try {
            const exact = ce.box([kind, cleanBody, ['Tuple', v, L, U]]).evaluate();
            const ev = exact.valueOf();
            latex = (typeof ev === 'number' && isFinite(ev) && Math.abs(ev - acc) < 1e-6 * (1 + Math.abs(acc))) ? cleanMathLatex(exact.toLatex()) : null;
        } catch (e) { latex = null; }
        if (!latex) { const d = MC.describeNumber(acc); latex = d.exact ? d.latex : `\\approx ${d.latex}`; }
        steps.push({ title: '逐项累加（乘）得到结果', latex: `${sym}_{${v}=${lowTex}}^{${upTex}} ${bodyLatex} = ${latex}` });
        return formatOutput({ resultLatex: withApprox(latex, acc), steps, plotData: null });
    }

    if (isProd || U !== Infinity || !isFinite(L)) return formatOutput({ resultLatex: '\\text{仅支持有限连乘与 } n \\to +\\infty \\text{ 的无穷级数}', steps, plotData: null });
    if (!Number.isSafeInteger(L) || !Number.isSafeInteger(L + 16000)) {
        return formatOutput({ resultLatex: '\\text{请使用安全范围内的整数下限}', steps, plotData: null });
    }
    const rational = MC.ratFromAst(cleanBody, v);
    if (rational && rational.n.some(c => c !== 0) && MC.pDeg(rational.d) - MC.pDeg(rational.n) <= 1 &&
        !MC.polyRoots(rational.d).roots.some(r => r.im === 0 && r.re >= L && Number.isInteger(r.re))) {
        steps.push({ title: '比较分子分母的最高次数，通项最终同号，衰减不快于调和级数', latex: '\\deg Q-\\deg P=' + (MC.pDeg(rational.d) - MC.pDeg(rational.n)) + '\\le 1' });
        return formatOutput({ resultLatex: '\\text{级数发散}', steps, plotData: null });
    }
    const N = 4000;
    const sums = [];
    let partial = 0;
    for (let i = 1; i <= 4 * N; i++) {
        partial += term(L + i - 1);
        if (!Number.isFinite(partial)) return formatOutput({ resultLatex: '\\text{部分和无定义或超出数值范围}', steps, plotData: null });
        if (i === N || i === 2 * N || i === 4 * N) sums.push(partial);
    }
    const [s1, s2, s3] = sums;
    const d1 = s2 - s1, d2 = s3 - s2;
    const samples = sums.map((value, i) => 'S_{' + N * 2 ** i + '}=' + MC.fmt(value)).join(',\\quad ');
    steps.push({ title: '比较不同截断位置的部分和', latex: samples });
    if (Math.abs(term(L + 4 * N)) > 1e-3 || Math.abs(d2) > Math.max(1e-6, Math.abs(d1) * .95)) {
        return formatOutput({ resultLatex: '\\text{部分和尚未稳定，无法判定收敛性}', steps, plotData: null });
    }
    let limit = s3;
    const ratio = d1 / d2;
    if (isFinite(ratio) && ratio > 1.5 && ratio < 1e4) limit = s3 + d2 / (ratio - 1);
    const exactBasel = L === 1 && rational && rational.n.length === 1 && rational.d.length === 3 &&
        rational.d[0] === 0 && rational.d[1] === 0 && rational.n[0] === rational.d[2];
    const latex = exactBasel ? '\\frac{\\pi^2}{6}' : '\\approx ' + MC.fmt(limit);
    steps.push({ title: exactBasel ? '应用巴塞尔级数求和公式' : '依据部分和估算，数值趋势不能证明收敛', latex: 'S' + (exactBasel ? '=' : '') + latex });
    return formatOutput({ resultLatex: exactBasel ? withApprox(latex, limit) : latex, steps, plotData: null });
}

// ==========================================
// 7. 通用代数化简与求值器
// ==========================================

export function solveGeneralAlgebra({ targetExpr, conditionExpr, method }, ce) {
    const { expr: cleanExpr } = unwrapAST(targetExpr);
    const free = [...MC.freeSymbols(cleanExpr)];
    const v = free.includes('x') ? 'x' : (free[0] || 'x');
    const expr = ce.box(cleanExpr);
    const fn = buildMathFunction(cleanExpr, v, ce);
    const steps = [];

    let polynomialResult;
    let evalResult = expr, simpResult = expr;
    try { simpResult = expr.simplify(); } catch (e) { }
    try { evalResult = expr.evaluate(); } catch (e) { evalResult = simpResult; }

    steps.push({ title: '确定待化简/求值的表达式', latex: cleanMathLatex(expr.toLatex()) });

    if (free.length <= 1) {
        const R = MC.ratFromAst(cleanExpr, v);
        if (R) {
            const red = MC.reduceRat(R);
            if (MC.pDeg(red.d) === 0 && MC.pDeg(red.n) >= 2) {
                const P = MC.pScale(red.n, 1 / red.d[0]);
                if (method !== 'factor') steps.push({ title: '展开为多项式标准形式', latex: MC.polyLatex(P, v) });
                if (method === 'expand') polynomialResult = MC.polyLatex(P, v);
                const fac = MC.factorReal(P);
                if (method !== 'expand') steps.push({ title: '在实数域内因式分解', latex: MC.factorLatex(fac, v) });
                if (method === 'factor') polynomialResult = MC.factorLatex(fac, v);
                const rr = MC.polyRoots(P).roots.filter(r => r.im === 0);
                if (rr.length) steps.push({ title: `令其为 0 的实根`, latex: rr.map(r => `${v} = ${rootLatex(r.re)}`).join(', \\quad ') });
            } else if (MC.pDeg(red.d) >= 1) {
                steps.push({ title: '约去分子分母的公因式', latex: `\\frac{${MC.polyLatex(red.n, v)}}{${MC.polyLatex(red.d, v)}}` });
            }
        }
    }
    if (simpResult.toLatex() !== expr.toLatex()) steps.push({ title: '化简表达式', latex: cleanMathLatex(simpResult.toLatex()) });

    if (free.length === 0) {
        try {
            const val = MC.compileAST(cleanExpr, '__none__')(0);
            if (typeof val === 'number' && isFinite(val)) steps.push({ title: '十进制近似值', latex: `\\approx ${MC.fmt(Number(val.toPrecision(12)))}` });
        } catch (e) { }
    }
    let resTex = cleanMathLatex(evalResult.toLatex());
    if (free.length === 0) { try { resTex = withApprox(resTex, MC.compileAST(cleanExpr, '__none__')(0)); } catch (e) { } }
    if (polynomialResult) resTex = polynomialResult;
    steps.push({ title: '最终计算结果', latex: resTex });
    return formatOutput({
        resultLatex: resTex,
        steps,
        plotData: free.length === 1 ? { layers: [{ id: 'f', label: `f(${v})`, name: `f(${v})`, latex: `f(${v}) = ${cleanMathLatex(expr.toLatex())}`, color: '#38bdf8', visible: true, fn }], points: [] } : { layers: [], points: [] }
    });
}

// ==========================================
// 8. 矩阵运算：加减、数乘、乘法、幂、转置、逆、行列式、迹、秩，以及特征值/特征向量总览
// ==========================================

export function containsMatrix(node) {
    const n = MC.unwrap(node);
    if (!Array.isArray(n)) return false;
    if (n[0] === 'Matrix') return true;
    return n.slice(1).some(containsMatrix);
}

function parseMatrixNode(node, symbolic = false) {
    const n = MC.unwrap(node);
    const body = MC.unwrap(n[1]);
    if (!Array.isArray(body) || body[0] !== 'List') throw new Error('无法识别矩阵结构');
    const data = body.slice(1).map(r => {
        const row = MC.unwrap(r);
        if (!Array.isArray(row) || row[0] !== 'List') throw new Error('无法识别矩阵的行');
        return row.slice(1).map(e => {
            let v;
            const cell = MC.unwrap(e);
            const head = Array.isArray(cell) ? cell[0] : cell;
            if (cell == null || ['Nothing', 'Placeholder'].includes(head)) return 0;
            if (symbolic) return cell;
            try { v = MC.compileAST(cell, '__n')(0); } catch (err) { v = NaN; }
            if (typeof v !== 'number' || !isFinite(v)) throw new Error('矩阵元素需为具体数值（暂不支持含字母的符号矩阵）');
            return v;
        });
    });
    const cols = data.reduce((max, row) => Math.max(max, row.length), 0);
    if (!cols) throw new Error('无法识别矩阵尺寸');
    // MathLive 可能省略一行末尾的空单元格。
    for (const row of data) while (row.length < cols) row.push(0);
    const delim = typeof n[2] === 'string' ? n[2] : n[2]?.str ?? '';
    return { data, det: delim.includes('|') };
}

function matExprLatex(node) {
    const n = MC.unwrap(node);
    if (typeof n === 'number') return MC.fmt(n);
    if (typeof n === 'string') return n === 'Pi' ? '\\pi' : n;
    if (!Array.isArray(n)) return '';
    const [op, ...a] = n;
    const L = a.map(matExprLatex);
    switch (op) {
        case 'Matrix': { const m = parseMatrixNode(n); return m.det ? MC.matLatex(m.data, 'vmatrix') : MC.matLatex(m.data); }
        case 'Add': return L.join(' + ');
        case 'Subtract': return `${L[0]} - ${L[1]}`;
        case 'Negate': return `-${L[0]}`;
        case 'Multiply': return L.join(' \\, ');
        case 'Divide': return `\\frac{${L[0]}}{${L[1]}}`;
        case 'Power': return `{${L[0]}}^{${L[1]}}`;
        case 'Transpose': return `{${L[0]}}^{\\mathsf{T}}`;
        case 'Inverse': return `{${L[0]}}^{-1}`;
        case 'Determinant': return `\\det ${L[0]}`;
        case 'Trace': return `\\operatorname{tr} ${L[0]}`;
        case 'Rank': return `\\operatorname{rank} ${L[0]}`;
        default: return L.join(' ');
    }
}

function detSteps(A, steps, label = 'A') {
    const n = A.length;
    const d = MC.matDet(A);
    const V = (M) => MC.matLatex(M, 'vmatrix');
    const p = (v) => (v < 0 ? `(${MC.fmt(v)})` : MC.fmt(v));
    if (n === 1) {
        steps.push({ title: '一阶矩阵的行列式就是它的唯一元素', latex: `\\det ${label} = ${MC.fmt(A[0][0])}` });
    } else if (n === 2) {
        const [[a, b], [c, e]] = A;
        steps.push({ title: '二阶行列式：主对角线乘积减去副对角线乘积', latex: `${V(A)} = ${p(a)}\\cdot${p(e)} - ${p(b)}\\cdot${p(c)} = ${MC.fmt(d.det)}` });
    } else if (n === 3) {
        const minor = (j) => A.slice(1).map(r => r.filter((_, k) => k !== j));
        const terms = A[0].map((v, j) => `${j % 2 ? '-' : '+'} ${p(v)}${V(minor(j))}`).join(' ').replace(/^\+ /, '');
        steps.push({ title: '三阶行列式：按第一行展开（代数余子式）', latex: `\\det ${label} = ${terms}` });
        const vals = A[0].map((v, j) => `${j % 2 ? '-' : '+'} ${p(v)}\\cdot${p(MC.matDet(minor(j)).det)}`).join(' ').replace(/^\+ /, '');
        steps.push({ title: '分别计算各个二阶余子式', latex: `\\det ${label} = ${vals} = ${MC.fmt(d.det)}` });
    } else {
        steps.push({ title: '阶数较高：用高斯消元化为上三角矩阵，行列式等于对角线乘积（每换一次行变号）', latex: `${MC.matLatex(d.U)}, \\quad \\text{换行 } ${d.swaps} \\text{ 次}` });
        steps.push({ title: '对角线元素相乘', latex: `\\det ${label} = ${(d.swaps % 2 ? '(-1)^{' + d.swaps + '}\\cdot ' : '')}${d.U.map((r, i) => p(r[i])).join('\\cdot')} = ${MC.fmt(d.det)}` });
    }
    return d.det;
}

function invSteps(A, steps) {
    const n = A.length;
    if (n !== A[0].length) throw new Error('只有方阵才有逆矩阵');
    const det = MC.matDet(A).det;
    steps.push({ title: '先计算行列式，判断矩阵是否可逆', latex: `\\det A = ${MC.fmt(det)}` });
    if (Math.abs(det) < 1e-10) {
        const err = new Error('singular'); err.singular = true; throw err;
    }
    const inv = MC.matInverse(A);
    if (n === 2) {
        const [[a, b], [c, d]] = A;
        steps.push({ title: '二阶矩阵求逆公式：A^{-1} = \\frac{1}{ad-bc}\\begin{pmatrix} d & -b \\\\ -c & a \\end{pmatrix}'.replace(/^(.*?：)(.*)$/, '$1$$$2$$'), latex: `A^{-1} = \\frac{1}{${MC.fmt(det)}}${MC.matLatex([[d, -b], [-c, a]])} = ${MC.matLatex(inv)}` });
    } else {
        steps.push({ title: '写出增广矩阵 [A | I]，通过初等行变换化为 [I | A^{-1}]', latex: `${MC.augLatex(A, MC.matIdentity(n))} \\;\\longrightarrow\\; ${MC.augLatex(MC.matIdentity(n), inv)}` });
    }
    return inv;
}

function evalMatrix(node, steps) {
    const n = MC.unwrap(node);
    const M = (v) => MC.matLatex(v);
    const same = (A, B) => A.length === B.length && A[0].length === B[0].length;
    const dim = (A) => `${A.length}×${A[0].length}`;
    const isM = (x) => x.k === 'm';

    if (typeof n === 'number') return { k: 's', v: n };
    if (typeof n === 'string') {
        if (n === 'Pi') return { k: 's', v: Math.PI };
        if (n === 'ExponentialE') return { k: 's', v: Math.E };
        if (n === 'T') return { k: 't' };
        throw new Error(`矩阵表达式中含有未知符号 ${n}`);
    }
    if (!Array.isArray(n)) throw new Error('无法识别的表达式');
    const [op, ...a] = n;

    if (op === 'Matrix') {
        const m = parseMatrixNode(n);
        if (m.det) {
            if (m.data.length !== m.data[0].length) throw new Error('只有方阵才有行列式');
            return { k: 's', v: detSteps(m.data, steps) };
        }
        return { k: 'm', v: m.data };
    }
    const E = a.map(x => (op === 'Power' && a.indexOf(x) === 1) ? x : x);

    if (op === 'Add' || op === 'Subtract') {
        let acc = evalMatrix(a[0], steps);
        for (let i = 1; i < a.length; i++) {
            const nx = evalMatrix(a[i], steps);
            const s = op === 'Subtract' ? -1 : 1;
            if (isM(acc) !== isM(nx)) throw new Error('矩阵不能与数直接相加减');
            if (isM(acc)) {
                if (!same(acc.v, nx.v)) throw new Error(`矩阵形状不同（${dim(acc.v)} 与 ${dim(nx.v)}），无法相加减`);
                const res = MC.matAdd(acc.v, nx.v, s);
                steps.push({ title: `矩阵${s > 0 ? '加' : '减'}法：对应位置的元素逐个${s > 0 ? '相加' : '相减'}`, latex: `${M(acc.v)} ${s > 0 ? '+' : '-'} ${M(nx.v)} = ${M(res)}` });
                acc = { k: 'm', v: res };
            } else acc = { k: 's', v: acc.v + s * nx.v };
        }
        return acc;
    }
    if (op === 'Negate') {
        const x = evalMatrix(a[0], steps);
        return isM(x) ? { k: 'm', v: MC.matScale(x.v, -1) } : { k: 's', v: -x.v };
    }
    if (op === 'Multiply') {
        let acc = evalMatrix(a[0], steps);
        for (let i = 1; i < a.length; i++) {
            const nx = evalMatrix(a[i], steps);
            if (!isM(acc) && !isM(nx)) acc = { k: 's', v: acc.v * nx.v };
            else if (!isM(acc) || !isM(nx)) {
                const k = isM(acc) ? nx.v : acc.v, A = isM(acc) ? acc.v : nx.v;
                const res = MC.matScale(A, k);
                steps.push({ title: `数乘：用 ${MC.fmt(k)} 乘以矩阵的每一个元素`, latex: `${MC.fmt(k)}${M(A)} = ${M(res)}` });
                acc = { k: 'm', v: res };
            } else {
                if (acc.v[0].length !== nx.v.length) throw new Error(`第一个矩阵的列数（${acc.v[0].length}）必须等于第二个矩阵的行数（${nx.v.length}），${dim(acc.v)} 与 ${dim(nx.v)} 不能相乘`);
                const res = MC.matMul(acc.v, nx.v);
                steps.push({ title: `左矩阵的列数等于右矩阵的行数，结果尺寸为 ${dim(res)}`, latex: 'c_{ij}=\\sum_k a_{ik}b_{kj}' });
                res.forEach((row, i) => {
                    steps.push({ title: `用左矩阵第 ${i + 1} 行依次乘右矩阵的各列`,
                        latex: '\\begin{aligned}' + row.map((_, j) =>
                            MC.matEntryDetail(acc.v, nx.v, i, j).replace(' = ', ' &= ')
                        ).join('\\\\') + '\\end{aligned}' });
                });
                steps.push({ title: '按行排列所得元素，写出乘积矩阵', latex: `${M(acc.v)}${M(nx.v)} = ${M(res)}` });
                acc = { k: 'm', v: res };
            }
        }
        return acc;
    }
    if (op === 'Divide') {
        const x = evalMatrix(a[0], steps), y = evalMatrix(a[1], steps);
        if (isM(y)) throw new Error('不能用矩阵作除数，请改用逆矩阵');
        if (isM(x)) { const res = MC.matScale(x.v, 1 / y.v); steps.push({ title: `每个元素除以 ${MC.fmt(y.v)}`, latex: `\\frac{1}{${MC.fmt(y.v)}}${M(x.v)} = ${M(res)}` }); return { k: 'm', v: res }; }
        return { k: 's', v: x.v / y.v };
    }
    if (op === 'Transpose' || op === 'Inverse' || op === 'Power') {
        const base = evalMatrix(a[0], steps);
        let kind = op, ex = null;
        if (op === 'Power') {
            const e = MC.unwrap(a[1]);
            if (e === 'T' || e === 'Transpose') kind = 'Transpose';
            else { try { ex = MC.compileAST(e, '__n')(0); } catch (err) { ex = NaN; } if (!Number.isInteger(ex)) throw new Error('矩阵的幂只支持整数指数'); }
        }
        if (!isM(base)) return op === 'Power' ? { k: 's', v: Math.pow(base.v, ex) } : base;
        if (kind === 'Transpose') {
            const res = MC.matT(base.v);
            steps.push({ title: '转置：行变列、列变行', latex: `${M(base.v)}^{\\mathsf{T}} = ${M(res)}` });
            return { k: 'm', v: res };
        }
        if (kind === 'Inverse' || ex < 0) {
            let inv = invSteps(base.v, steps);
            if (kind === 'Inverse' || ex === -1) return { k: 'm', v: inv };
            ex = -ex; base.v = inv;
        }
        if (ex !== null) {
            if (base.v.length !== base.v[0].length) throw new Error('只有方阵才能求幂');
            let res = MC.matIdentity(base.v.length);
            const chain = [];
            for (let i = 0; i < ex; i++) { res = MC.matMul(res, base.v); chain.push(res); }
            steps.push({ title: ex === 0 ? '任何可逆方阵的 0 次幂等于单位矩阵' : `连乘 ${ex} 次（逐次相乘）`, latex: `${M(base.v)}^{${ex}} = ${M(res)}` });
            return { k: 'm', v: res };
        }
    }
    if (op === 'Determinant' || op === 'Trace' || op === 'Rank') {
        const x = evalMatrix(a[0], steps);
        if (!isM(x)) throw new Error('该运算的对象必须是矩阵');
        if (op === 'Rank') {
            const r = MC.matRank(x.v);
            steps.push({ title: '用初等行变换化为阶梯形，非零行的个数就是秩', latex: `\\operatorname{rank} = ${r}` });
            return { k: 's', v: r };
        }
        if (x.v.length !== x.v[0].length) throw new Error('只有方阵才有' + (op === 'Trace' ? '迹' : '行列式'));
        if (op === 'Trace') {
            const t = MC.matTrace(x.v);
            steps.push({ title: '迹：主对角线元素之和', latex: `\\operatorname{tr} = ${x.v.map((r, i) => MC.fmt(r[i])).join(' + ')} = ${MC.fmt(t)}` });
            return { k: 's', v: t };
        }
        return { k: 's', v: detSteps(x.v, steps) };
    }
    throw new Error(`矩阵表达式中暂不支持运算 ${op}`);
}

/** 单个矩阵的性质总览：形状、行列式、秩、迹、逆、特征值与特征向量 */
function matrixOverview(A, steps) {
    const [r, c] = MC.matShape(A);
    const rows = [];
    steps.push({ title: `这是一个 ${r}×${c} 矩阵${r === c ? '（方阵）' : ''}`, latex: `A = ${MC.matLatex(A)}` });
    const rank = MC.matRank(A);
    steps.push({ title: '用初等行变换化为阶梯形，非零行的个数就是秩', latex: `\\operatorname{rank} A = ${rank}` });
    rows.push(`\\operatorname{rank} A &= ${rank}`);
    rows.push(`A^{\\mathsf{T}} &= ${MC.matLatex(MC.matT(A))}`);
    if (r === c) {
        const det = detSteps(A, steps);
        rows.unshift(`\\det A &= ${MC.fmt(det)}`);
        const tr = MC.matTrace(A);
        steps.push({ title: '迹：主对角线元素之和', latex: `\\operatorname{tr} A = ${A.map((row, i) => MC.fmt(row[i])).join(' + ')} = ${MC.fmt(tr)}` });
        rows.splice(1, 0, `\\operatorname{tr} A &= ${MC.fmt(tr)}`);
        if (Math.abs(det) > 1e-10) {
            const inv = invSteps(A, steps);
            rows.push(`A^{-1} &= ${MC.matLatex(inv)}`);
        } else {
            steps.push({ title: '行列式为 0，矩阵不可逆（奇异矩阵）', latex: `\\det A = 0 \\implies A^{-1} \\text{ 不存在}` });
            rows.push('A^{-1} &\\text{ 不存在（奇异矩阵）}');
        }
        if (r <= 4) {
            const cp = MC.matCharPoly(A);
            steps.push({ title: '特征多项式 $\\det(\\lambda I - A)$', latex: `\\det(\\lambda I - A) = ${MC.polyLatex(cp, '\\lambda')}` });
            const roots = MC.polyRoots(cp).roots;
            const real = roots.filter(x => x.im === 0), cplx = roots.filter(x => x.im > 0);
            const lam = (v) => { const d = MC.describeNumber(v); return d.exact ? d.latex : MC.fmt(v); };
            const eigTxt = [
                ...real.flatMap(x => Array(x.mult).fill(`${lam(x.re)}`)),
                ...cplx.flatMap(x => Array(x.mult).fill(`${MC.fmt(x.re)} \\pm ${MC.fmt(x.im)}i`))
            ].join(',\\; ');
            steps.push({ title: '解特征方程，得特征值', latex: `\\lambda = ${eigTxt}` });
            rows.push(`\\lambda &= ${eigTxt}`);
            const vecs = [];
            real.forEach(x => {
                const shifted = A.map((row, i) => row.map((v, j) => v - (i === j ? x.re : 0)));
                const basis = MC.matNullspace(shifted);
                basis.forEach(v => vecs.push(`\\lambda = ${lam(x.re)}:\\; ${MC.matLatex(v.map(t => [t]))}`));
            });
            if (vecs.length) {
                steps.push({ title: '对每个特征值解 $(A-\\lambda I)v=0$，得特征向量（取一个基础解系）', latex: vecs.join(',\\quad ') });
                rows.push(`v &: ${vecs.join(',\\; ')}`);
            }
        }
    }
    return `\\begin{aligned} ${rows.join(' \\\\[8pt] ')} \\end{aligned}`;
}

function solveSymbolicMatrix(expr, ce) {
    const steps = [];
    const simplify = ast => ce.box(ast).simplify().json;
    const latex = ast => ce.box(ast).toLatex();
    const display = value => Array.isArray(value?.[0])
        ? '\\begin{pmatrix}' + value.map(row => row.map(latex).join('&')).join('\\\\') + '\\end{pmatrix}'
        : latex(value);
    const isMatrix = value => Array.isArray(value?.[0]);
    const det = A => {
        if (!isMatrix(A) || A.length !== A[0].length) throw new Error('只有方阵才有行列式');
        if (A.length > 6) throw new Error('含参数的行列式支持至六阶');
        if (A.length === 1) return A[0][0];
        return ['Add', ...A[0].map((v, j) => ['Multiply', (-1) ** j, v,
            det(A.slice(1).map(row => row.filter((_, k) => k !== j)))])];
    };
    const findDet = A => {
        const expansion = det(A);
        const result = simplify(expansion);
        steps.push({ title: '按第一行代数余子式展开，再合并同类项', latex: latex(expansion) + '=' + latex(result) });
        return result;
    };
    function evaluate(node) {
        const ast = MC.unwrap(node);
        if (!Array.isArray(ast)) return ast;
        const [op, ...args] = ast;
        if (op === 'Matrix') {
            const { data, det: determinant } = parseMatrixNode(ast, true);
            return determinant ? findDet(data) : data;
        }
        if (!containsMatrix(ast)) return ast;
        const values = args.map(evaluate);
        const [A, B] = values;
        if (op === 'Determinant' || (op === 'Abs' && isMatrix(A))) return findDet(A);
        if (op === 'Transpose' || (op === 'Power' && B === 'T')) return MC.matT(A);
        if (op === 'Trace' && isMatrix(A) && A.length === A[0].length) {
            return simplify(['Add', ...A.map((row, i) => row[i])]);
        }
        if (op === 'Negate' && isMatrix(A)) return A.map(row => row.map(v => simplify(['Negate', v])));
        if (['Add', 'Subtract', 'Multiply', 'Divide'].includes(op)) {
            return values.reduce((left, right) => {
                const lm = isMatrix(left), rm = isMatrix(right);
                if (!lm && !rm) return simplify([op, left, right]);
                if (op === 'Multiply' && lm && rm) {
                    if (left[0].length !== right.length) throw new Error('左矩阵列数须等于右矩阵行数');
                    const expressions = left.map(row => MC.matT(right).map(col =>
                        ['Add', ...row.map((v, k) => ['Multiply', v, col[k]])]));
                    const result = expressions.map(row => row.map(simplify));
                    steps.push({ title: '左矩阵各行与右矩阵各列对应相乘再求和', latex: display(expressions) + '=' + display(result) });
                    return result;
                }
                if ((op === 'Multiply' && lm !== rm) || (op === 'Divide' && lm && !rm)) {
                    const matrix = lm ? left : right;
                    const scalar = lm ? right : left;
                    return matrix.map(row => row.map(v => simplify([op, v, scalar])));
                }
                if ((op === 'Add' || op === 'Subtract') && lm && rm &&
                    left.length === right.length && left[0].length === right[0].length) {
                    return left.map((row, i) => row.map((v, j) => simplify([op, v, right[i][j]])));
                }
                throw new Error('矩阵尺寸或运算类型不匹配');
            });
        }
        throw new Error('暂不支持该含参数矩阵运算');
    }
    const top = MC.unwrap(expr);
    if (top[0] !== 'Equal') {
        return formatOutput({ resultLatex: display(evaluate(top)), steps, plotData: null });
    }
    const lhs = evaluate(top[1]), rhs = evaluate(top[2]);
    let equations;
    if (isMatrix(lhs) || isMatrix(rhs)) {
        if (!isMatrix(lhs) || !isMatrix(rhs) || lhs.length !== rhs.length || lhs[0].length !== rhs[0].length) {
            throw new Error('矩阵等式两边的尺寸必须相同');
        }
        equations = lhs.flatMap((row, i) => row.map((v, j) => simplify(['Subtract', v, rhs[i][j]])));
        steps.push({ title: '对应位置的元素分别相等', latex: equations.map(e => latex(e) + '=0').join(',\\quad ') });
    } else equations = [simplify(['Subtract', lhs, rhs])];
    const remaining = equations.filter(e => e !== 0);
    if (!remaining.length) return formatOutput({ resultLatex: '\\text{等式恒成立}', steps, plotData: null });
    if (remaining.some(e => typeof e === 'number')) {
        return formatOutput({ resultLatex: '\\text{无解}', steps, plotData: null });
    }
    const variables = new Set(remaining.flatMap(e => [...MC.freeSymbols(e)]));
    const output = remaining.length === 1 && variables.size === 1
        ? solveEquation({ lhs: remaining[0], rhs: 0, variable: [...variables][0] }, ce)
        : solveEquationSystem({ equations: remaining.map(e => ['Equal', e, 0]) }, ce);
    return { ...output, steps: [...steps, ...output.steps] };
}

export function solveMatrix({ expr, method }, ce) {
    const steps = [];
    try {
        const top = MC.unwrap(expr);
        if (top[0] === 'Equal') return solveSymbolicMatrix(expr, ce);
        try {
            steps.push({ title: '确定矩阵表达式', latex: matExprLatex(expr) });
        } catch {
            return solveSymbolicMatrix(expr, ce);
        }
        if (method === 'rowInverse' && top[1]?.[0] === 'Matrix') {
            const A = parseMatrixNode(top[1]).data;
            const n = A.length;
            if (A[0].length !== n) throw new Error('只有方阵才有逆矩阵');
            const identity = MC.matIdentity(n);
            const augmented = A.map((row, i) => [...row, ...identity[i]]);
            steps.push({ title: '在原矩阵右侧拼接单位矩阵', latex: MC.augLatex(A, identity) });
            const reduced = MC.gaussJordan(augmented, n, (rows, pivot, best, col) => {
                const swap = best === pivot ? '' : '交换第 ' + (pivot + 1) + '、' + (best + 1) + ' 行，';
                steps.push({ title: swap + '将第 ' + (col + 1) + ' 列主元化为 1，再消去该列其他元素',
                    latex: MC.augLatex(rows.map(row => row.slice(0, n)), rows.map(row => row.slice(n))) });
            });
            if (reduced.rank < n) return formatOutput({ resultLatex: '\\text{矩阵不可逆}', steps, plotData: null });
            const inverse = reduced.rref.map(row => row.slice(n));
            steps.push({ title: '将原矩阵与所得逆矩阵相乘，验证结果', latex: 'AA^{-1}=' + MC.matLatex(MC.matMul(A, inverse)), kind: 'check' });
            return formatOutput({ resultLatex: MC.matLatex(inverse), steps, plotData: null });
        }
        if (method === 'eliminate') {
            const node = top[0] === 'Determinant' ? top[1] : top;
            const A = parseMatrixNode(node).data;
            if (A.length !== A[0].length) throw new Error('只有方阵才有行列式');
            const { U, det, swaps } = MC.matDet(A);
            steps.push({ title: '选取主元，逐列消去主元下方元素，共交换 ' + swaps + ' 次行', latex: MC.matLatex(U) });
            steps.push({ title: '每次交换行改变一次符号，主元为零且无法换行时行列式为零', latex: '\\det A=(-1)^{' + swaps + '}\\cdot ' + U.map((row, i) => '(' + MC.fmt(row[i]) + ')').join('\\cdot ') + '=' + MC.fmt(det) });
            return formatOutput({ resultLatex: MC.fmt(det), steps, plotData: null });
        }
        // 单个矩阵 → 性质总览
        if (Array.isArray(top) && top[0] === 'Matrix' && !parseMatrixNode(top).det) {
            const A = parseMatrixNode(top).data;
            steps.length = 0;
            const result = matrixOverview(A, steps);
            return formatOutput({ resultLatex: result, steps, plotData: null });
        }
        let out;
        try {
            out = evalMatrix(expr, steps);
        } catch (err) {
            if (!err.message.includes('未知符号') && !err.message.includes('运算 Abs')) throw err;
            return solveSymbolicMatrix(expr, ce);
        }
        let resultLatex;
        if (out.k === 'm') resultLatex = MC.matLatex(out.v);
        else { const d = MC.describeNumber(out.v); resultLatex = withApprox(d.exact ? d.latex : `\\approx ${d.latex}`, out.v); }
        return formatOutput({ resultLatex, steps, plotData: null });
    } catch (err) {
        if (err.singular) {
            steps.push({ title: '行列式为 0，矩阵不可逆（奇异矩阵）', latex: '\\det A = 0 \\implies A^{-1} \\text{ 不存在}' });
            return formatOutput({ resultLatex: '\\text{矩阵不可逆（奇异矩阵）}', steps, plotData: null });
        }
        steps.push({ title: '无法完成矩阵运算', latex: `\\text{${String(err.message).replace(/[\\{}_^#%&$~]/g, ' ')}}` });
        return formatOutput({ resultLatex: `\\text{${String(err.message).replace(/[\\{}_^#%&$~]/g, ' ')}}`, steps, plotData: null });
    }
}
