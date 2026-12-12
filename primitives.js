// 保留根式和重因式的结构，避免先展开再数值求根。
import * as M from './mathcore.js';

const add = (...args) => ['Add', ...args];
const mul = (...args) => ['Multiply', ...args];
const div = (a,b) => ['Divide',a,b];
const sub = (a,b) => ['Subtract',a,b];
const pow = (a,k) => ['Power',a,k];
const sqrt = a => ['Sqrt',a];
const atan = a => ['Arctan',a];
const num = M.numAst;

// 只处理有理数系数。不要把 π、e 或含可去奇点的商先转换为浮点多项式。
function polynomial(a,x) {
    if (typeof a === 'string' && a !== x && a !== 'Half') return null;
    if (Array.isArray(a)) {
        if (!['Power','Square','Negate','Add','Subtract','Multiply','Rational','Divide'].includes(a[0])) return null;
        if (a[0]==='Power' && (!Number.isInteger(a[2]) || a[2]<0)) return null;
        if (a.slice(1).some(b=>!polynomial(b,x))) return null;
    }
    const r=M.ratFromAst(a,x);
    return r && r.d.length===1 && r.d[0]!==0 ? M.pScale(r.n,1/r.d[0]) : null;
}

export function structuredPrimitive(expr,x,method,ce,steps) {
    const tex = a=>ce.box(a).toLatex();
    const step = (title,latex,kind='compute')=>steps.push({title,latex,kind});
    const auto = !method || method==='auto';
    const quotient = expr?.[0]==='Divide';
    const top = quotient ? expr[1] : 1;
    const bottom = quotient ? expr[2] : expr;
    const exponent = bottom?.[0]==='Power' ? bottom[2]*(quotient ? 1 : -1) : 0;
    const t = x==='t' ? 'v' : 't';

    // 将指数和三角函数保留在同一组基底里，按次数从高到低解二元线性方程。
    if ((auto || method==='coefficients') && expr?.[0]==='Multiply') {
        const factors=expr.slice(1);
        const exponential=factors.find(f=>f?.[0]==='Exp' || (f?.[0]==='Power' && f[1]==='ExponentialE'));
        const trig=factors.find(f=>['Sin','Cos'].includes(f?.[0]));
        if (exponential && trig) {
            const arg=exponential.at(-1), angle=trig[1];
            const e=polynomial(arg,x), w=polynomial(angle,x);
            const rest=factors.filter(f=>f!==exponential && f!==trig);
            const p=rest.length ? polynomial(mul(...rest),x) : [1];
            if (p && p.length<=9 && e?.length===2 && w?.length===2 &&
                [e[1],w[1],...p].every(Number.isSafeInteger)) {
                const a=e[1], b=w[1], D=a*a+b*b, cosine=trig[0]==='Cos';
                const P=[],Q=[],rows=[];
                // 第 k 项的分母是上一项分母乘 D，整数溢出前回退至通用积分器。
                let den=1, u=0, v=0;
                for(let k=p.length-1;k>=0;k--) {
                    const r=(cosine?p[k]*den:0)-(k+1)*u;
                    const s=(cosine?0:p[k]*den)-(k+1)*v;
                    if (![r,s,a*r,b*s,b*r,a*s,den*D].every(Number.isSafeInteger)) return null;
                    u=a*r-b*s; v=b*r+a*s; den*=D;
                    if (![u,v].every(Number.isSafeInteger)) return null;
                    const ratio=n=>{const g=M.gcdInt(n,den);return ['Rational',n/g,den/g];};
                    const term=n=>k ? mul(ratio(n),pow(x,k)) : ratio(n);
                    if (u) P.push(term(u));
                    if (v) Q.push(term(v));
                    rows.push('k='+k+':\\quad (p_{'+k+'},q_{'+k+'})=('+tex(ratio(u))+','+tex(ratio(v))+')');
                }
                const sum=terms=>terms.length ? add(...terms) : 0;
                step('指数与三角函数求导后仍为同类项，设两个待定多项式',
                    'F='+tex(exponential)+'\\left(P\\cos('+tex(angle)+')+Q\\sin('+tex(angle)+')\\right)','method');
                step('求导后分别比较余弦项和正弦项的系数',
                    'a='+a+',\\ b='+b+',\\quad\\begin{cases}P\'+aP+bQ='+(cosine?M.polyLatex(p,x):'0')+'\\\\Q\'+aQ-bP='+(cosine?'0':M.polyLatex(p,x))+'\\end{cases}');
                const n=p.length-1;
                step('从最高次向下比较系数，超出次数的系数取零',
                    'p_{'+(n+1)+'}=q_{'+(n+1)+'}=0,\\qquad a^2+b^2='+D+'\\ne0');
                step('每次先扣除上一阶的求导项，再解同一个二元方程组',
                    '\\begin{pmatrix}a&b\\\\-b&a\\end{pmatrix}\\binom{p_k}{q_k}=\\binom{['+x+'^k](P\'+aP+bQ)}{['+x+'^k](Q\'+aQ-bP)}-(k+1)\\binom{p_{k+1}}{q_{k+1}}');
                step('依次得到各阶系数，代回原设', '\\begin{aligned}'+rows.join('\\\\')+'\\end{aligned}');
                return mul(exponential,add(mul(sum(P),['Cos',angle]),mul(sum(Q),['Sin',angle])));
            }
        }
    }

    if ((auto || method==='reduction' || method==='partial') && Number.isInteger(exponent) && exponent>=2 && exponent<=12) {
        const Q=bottom[1], p=polynomial(Q,x), n=polynomial(top,x);
        if (p?.length===3 && p[2]===1 && n && n.length<=2) {
            const h=p[1]/2, c=p[0]-h*h;
            if (c<=0) return null;
            const u=add(x,num(h)), C=num(c), a=num((n[1]||0)/2), b=num(n[0]-(n[1]||0)*h);
            if (a===0) {
                step('保留分母的重因式，配方后建立递推积分',
                    'Q='+tex(Q)+(h?'=('+tex(u)+')^2+'+tex(C):'')+',\\quad J_k=\\int\\frac{d'+x+'}{Q^k},\\quad I='+(b===1?'':tex(b))+'J_{'+exponent+'}','method');
            } else {
                step('配方，把分子拆成分母内层的导数与常数两项',
                'Q='+tex(Q)+'=('+tex(u)+')^2+'+tex(C)+',\\quad '+tex(top)+'='+tex(a)+"Q' + "+tex(b),'method');
                step('导数项直接换元，剩余部分记作递推积分',
                'J_k=\\int\\frac{d'+x+'}{Q^k},\\quad I=\\frac{'+tex(a)+'}{(1-'+exponent+')Q^{'+(exponent-1)+'}}+('+tex(b)+')J_{'+exponent+'}');
            }
            const direct=div(a,mul(1-exponent,pow(Q,exponent-1)));
            if (b===0) return direct;
            step('对下式求导，用配方关系消去分子中的平方项',
                '\\frac{d}{d'+x+'}\\frac{'+tex(u)+'}{Q^{k-1}}=\\frac{2(k-1)('+tex(C)+')}{Q^k}-\\frac{2k-3}{Q^{k-1}}');
            step('移项后逐次降低分母次数',
                'J_k=\\frac{1}{2(k-1)('+tex(C)+')}\\left(\\frac{'+tex(u)+'}{Q^{k-1}}+(2k-3)J_{k-1}\\right),\\quad k\\ge2');
            let J=div(atan(div(u,sqrt(C))),sqrt(C));
            step('从反正切积分开始，向上递推', 'J_1='+tex(J));
            for (let k=2;k<=exponent;k++) {
                J=div(add(div(u,pow(Q,k-1)),mul(2*k-3,J)),mul(2*(k-1),C));
                step('代入第 '+k+' 阶的系数','J_{'+k+'}=\\frac{1}{'+tex(mul(2*(k-1),C))+'}\\left(\\frac{'+tex(u)+'}{Q^{'+(k-1)+'}}+'+(k===2?'':2*k-3)+'J_{'+(k-1)+'}\\right)');
            }
            return add(direct,mul(b,J));
        }
    }
    if (!quotient) return null;

    // x^4 + c x² + 1 由两个正定二次式相乘得到。
    if ((auto || method==='partial') && top===1) {
        const p=polynomial(bottom,x);
        if (p?.length===5 && p[4]===1 && !p[3] && !p[1] && p[0]===1 && Math.abs(p[2])<2) {
            const s=sqrt(num(2-p[2])), r=sqrt(num(2+p[2]));
            const Q=sign=>add(pow(x,2),mul(sign,s,x),1);
            step('补成平方差，在实数域内分解四次式',
                's='+tex(s)+',\\quad r='+tex(r)+',\\quad Q_{\\pm}='+x+'^2\\pm s'+x+'+1','method');
            step('利用偶对称性，两个分子只相差一次项的符号',
                tex(bottom)+'=('+x+'^2+1)^2-s^2'+x+'^2=Q_+Q_-');
            step('通分比较常数项与二次项，得到对称分解',
                '\\frac{1}{Q_+Q_-}=\\frac{1+'+x+'/s}{2Q_+}+\\frac{1-'+x+'/s}{2Q_-}');
            step('各取出一项对数导数，余项配方',
                '\\frac{1\\pm '+x+'/s}{2Q_{\\pm}}=\\pm\\frac{Q_{\\pm}^\\prime}{4sQ_{\\pm}}+\\frac{1}{4Q_{\\pm}},\\quad 4Q_{\\pm}=(2'+x+'\\pm s)^2+r^2');
            step('两个二次式恒正，分别套用反正切公式',
                '\\int\\frac{d'+x+'}{4Q_{\\pm}}=\\frac{1}{2r}\\arctan\\frac{2'+x+'\\pm s}{r}');
            return add(div(['Ln',div(Q(1),Q(-1))],mul(4,s)),
                div(add(atan(div(add(mul(2,x),s),r)),atan(div(sub(mul(2,x),s),r))),mul(2,r)));
        }
    }

    // 正分母的半角积分。用有界角度修正替代跨越 π 时跳变的反正切主值。
    if ((auto || method==='halfAngle') && top===1 && bottom?.[0]==='Add' && bottom.length===3) {
        const a=bottom.slice(1).find(Number.isSafeInteger);
        const term=bottom.slice(1).find(Array.isArray);
        const factors=term?.[0]==='Multiply'?term.slice(1):term?.[0]==='Negate'?[-1,term[1]]:[term];
        const trig=factors.find(f=>['Cos','Sin'].includes(f?.[0]));
        const b=factors.length===1?1:factors.find(Number.isSafeInteger);
        const p=trig && polynomial(trig[1],x);
        if (p?.length===2 && b && a>Math.abs(b) && factors.length<=2) {
            const D=sqrt(a*a-b*b), u=trig[1], m=num(p[1]);
            const sin=trig[0]==='Sin'?mul(-1,['Cos',u]):['Sin',u];
            const shift=trig[0]==='Sin'?'-\\frac{\\pi}{2}':'';
            step('把相位统一成余弦，分母恒正',
                'u='+tex(u)+shift+',\\quad du=('+tex(m)+')d'+x+',\\quad a='+a+',\\ b='+b+',\\ D=\\sqrt{a^2-b^2}','method');
            step('先在主区间内令正切半角为新变量',
                '-\\pi<u<\\pi,\\quad '+t+'=\\tan\\frac u2,\\quad \\cos u=\\frac{1-'+t+'^2}{1+'+t+'^2},\\quad du=\\frac{2d'+t+'}{1+'+t+'^2}');
            step('配成反正切积分',
                'J=\\int\\frac{du}{a+b\\cos u}=\\int\\frac{2d'+t+'}{a+b+(a-b)'+t+'^2}=\\frac2D\\arctan\\frac{D'+t+'}{a+b}');
            step('用正切差角公式改写，避免反正切主值跨周期跳变',
                '\\tan\\left(\\frac u2-\\arctan\\frac{D'+t+'}{a+b}\\right)=\\frac{b\\sin u}{a+D+b\\cos u}');
            step('差角在零点取零，右边分母恒正，连续延拓后把相位常数并入积分常数',
                'J=\\frac{1}{D}\\left(u-2\\arctan\\frac{b\\sin u}{a+D+b\\cos u}\\right),\\quad I=\\frac{J}{'+tex(m)+'}');
            // 相位中额外的常数并入积分常数。
            return div(sub(u,mul(2,atan(div(mul(b,sin),add(bottom,D))))),mul(m,D));
        }
    }

    // I_n = ∫ x^n / sqrt(A x² + B x + C) dx。
    if ((auto || method==='reduction') && bottom?.[0]==='Sqrt') {
        const p=polynomial(bottom[1],x), n=polynomial(top,x);
        if (p?.length!==3 || !n || n.length>13 || n.length<2) return null;
        const [c,b,a]=p, delta=b*b-4*a*c;
        if (delta===0 || (a<0 && delta<0)) return null;
        const R=bottom, linear=add(mul(num(2*a),x),num(b));
        const I=[a>0 ? div(['Ln',['Abs',add(linear,mul(2,sqrt(num(a)),R))]],sqrt(num(a)))
            : div(['Arcsin',div(mul(-1,linear),sqrt(num(delta)))],sqrt(num(-a)))];
        step('在根号内为正的各个区间上，按分子次数拆分',
            'R='+tex(R)+',\\quad I_k=\\int\\frac{'+x+'^k}{R}\\,d'+x,'method');
        step('写出二次式系数，再对幂与根式的乘积求导',
            'R^2=A'+x+'^2+B'+x+'+C,\\quad (A,B,C)=('+[a,b,c].map(v=>tex(num(v))).join(',')+')');
        step('用乘积法则整理同次幂，零次项系数为零时省略对应项',
            '('+x+'^{k-1}R)\'=\\frac{kA'+x+'^k+(k-\\frac12)B'+x+'^{k-1}+(k-1)C'+x+'^{k-2}}{R}');
        step('从配方后的基本积分出发逐次升阶', 'I_0='+tex(I[0]));
        for (let k=1;k<n.length;k++) {
            const d=num((k-.5)*b), e=num((k-1)*c);
            I[k]=ce.box(div(sub(sub(mul(pow(x,k-1),R),mul(d,I[k-1])),mul(e,I[k-2]??0)),num(k*a))).simplify().json;
            step('积分并移项，求第 '+k+' 阶积分',
                (k*a===1?'':k*a===-1?'-':tex(num(k*a)))+'I_{'+k+'}='+ (k===1?'':x+'^{'+(k-1)+'}')+'R'
                +(d===0?'':'-('+tex(d)+')I_{'+(k-1)+'}')+(e===0?'':'-('+tex(e)+')I_{'+(k-2)+'}'));
        }
        return add(...n.map((v,k)=>mul(num(v),I[k])).filter(term=>term[1]!==0));
    }
    return null;
}
