// 在数值求积之前处理有解析判据的积分。返回 null 表示交回通用求解器。
import * as M from './mathcore.js';

const expArg = f => f?.[0]==='Exp' ? f[1] : f?.[0]==='Power' && f[1]==='ExponentialE' ? f[2] : null;
function power(f,x) {
    if (f===x) return 1;
    if (f?.[0]==='Sqrt' && f[1]===x) return .5;
    if (f?.[0]==='Divide' && f[1]===1) return -power(f[2],x);
    if (f?.[0]==='Power' && f[1]===x) {
        try { return M.compileAST(f[2],'_')(0); } catch {}
    }
    return NaN;
}

export function specialIntegral(f,x,ce,steps,interval,method) {
    const definite=!!interval;
    const {lo,hi,left,right,reverse}=interval||{};
    const inf=definite && (!Number.isFinite(lo)||!Number.isFinite(hi));
    const auto=!method || method==='auto' || method==='special';
    const step=(title,latex)=>steps.push({title,latex,kind:'method'});
    const fmt=M.fmt, poly=a=>M.polyFromAst(a,x);
    const result=value=>reverse ? '-\\left('+value+'\\right)' : value;
    const diverge=()=> '\\text{反常积分发散}';
    const op=f?.[0], arg=f?.[1], den=f?.[2];
    const exp=expArg(f);
    const trig=['Sin','Cos'].includes(op);
    const q=trig ? poly(arg) : exp!=null ? poly(exp) : null;
    if (definite && lo<hi) {
        const p=power(f,x);
        if (Number.isFinite(p) && lo>=0 && ((lo===0 && p<0) || inf)) {
            if (lo===0) step('在零端比较幂指数，收敛要求指数大于负一','p='+fmt(p)+',\\quad \\int_0^1 t^p\\,dt<\\infty\\iff p>-1');
            if (inf) step('无穷端则要求指数小于负一','p='+fmt(p)+',\\quad \\int_1^\\infty t^p\\,dt<\\infty\\iff p<-1');
            if ((lo===0 && p<=-1) || (inf && p>=-1)) return diverge();
            step('满足收敛条件，取原函数在反常端的极限','F(t)=\\frac{t^{p+1}}{p+1},\\quad F('+(inf?'\\infty':'0')+')=0');
            const value=ce.box(['Divide',['Power',inf?left:right,M.numAst(p+1)],M.numAst(inf?-p-1:p+1)]).evaluate();
            return result(value.toLatex());
        }
        if (inf && trig && q?.length===2) {
            step('截断后原函数持续振荡，无穷端不存在极限',
                'F(T)='+ (op==='Sin'?'-\\cos':'\\sin')+'('+M.polyLatex(q,'T')+')/('+fmt(q[1])+')');
            return diverge();
        }
        const rat=M.ratFromAst(f,x);
        if (rat && M.pDeg(rat.d)>0 && M.pDeg(rat.n)>=0) {
            const {n,d}=M.reduceRat(rat);
            const pole=M.polyRoots(d).roots.find(z=>z.im===0 && z.re>=lo && z.re<=hi);
            if (pole) {
                step('约分后仍存在实极点，必须分别检查单侧积分，不能用两侧抵消',
                    'a\\approx '+fmt(pole.re)+',\\quad |f('+x+')|\\sim\\frac{K}{|'+x+'-a|^{m}},\\quad K>0,\\ m\\ge1');
                return diverge();
            }
            if (inf) {
                const k=M.pDeg(n)-M.pDeg(d);
                step('比较分子分母最高次项，无穷端最终同号',
                    '|f('+x+')|\\sim '+fmt(Math.abs(n.at(-1)/d.at(-1)))+'|'+x+'|^{'+k+'}');
                if (k>=-1) return diverge();
                step('与可积幂函数等价，无穷端绝对收敛',fmt(k)+'<-1');
            }
        }
    }
    if (!auto && !inf) return null;
    const display=a=>a==='PositiveInfinity'?'\\infty':a==='NegativeInfinity'?'-\\infty':ce.box(a).toLatex();
    const finish=F=>{
        step('先取一个原函数，按链式法则回代','F('+x+')='+F(x));
        if (!definite) return F(x)+'+C';
        step('用原变量的上下限作差','I=F('+display(right)+')-F('+display(left)+')');
        if (F(display(right))==='0') return result('-'+F(display(left)));
        if (F(display(left))==='0') return result(F(display(right)));
        return result('\\left('+F(display(right))+'\\right)-\\left('+F(display(left))+'\\right)');
    };
    if (lo===0 && hi===1 && op==='Ln' && arg===x) {
        step('把零端改成右极限，先分部积分','\\int_\\varepsilon^1\\ln t\\,dt=[t\\ln t-t]_\\varepsilon^1');
        step('令端点趋于零，乘积中的线性因子比对数衰减得更快',
            '\\lim_{\\varepsilon\\downarrow0}\\varepsilon\\ln\\varepsilon=\\lim_{u\\to\\infty}-\\ln(u)/u=0');
        return result('-1');
    }
    if (op==='Divide' && arg===1 && den?.[0]==='Sqrt' && definite) {
        const p=poly(den[1]);
        if (p?.length===3 && p[0]>0 && p[1]===0 && p[2]===-1) {
            const a=Math.sqrt(p[0]);
            if (lo>=-a && hi<=a && (lo===-a || hi===a)) {
                step('根式在端点只有平方根型奇性，由幂函数比较可知收敛',
                    'a='+display(['Sqrt',M.numAst(p[0])])+',\\quad a^2-t^2=(a-|t|)(a+|t|)');
                step('在开区间用正弦代换，再取单侧极限',
                    't=a\\sin u,\\quad \\frac{dt}{\\sqrt{a^2-t^2}}=du,\\quad -\\pi/2<u<\\pi/2');
                if (lo===-a && hi===a) return result('\\pi');
                if (lo===0 || hi===0) return result('\\pi/2');
                const angle=z=>['Arcsin',['Divide',z,['Sqrt',M.numAst(p[0])]]];
                return result(display(['Subtract',angle(right),angle(left)]));
            }
        }
    }
    if (hi===Infinity && lo>1 && op==='Divide' && arg===1 && den?.[0]==='Multiply' && den.length===3 && den.includes(x)) {
        const log=den.slice(1).find(v=>v!==x);
        const base=log?.[0]==='Power'?log[1]:log;
        const p=base===log ? 1 : log[2];
        if (base?.[0]==='Ln' && base[1]===x && Number.isFinite(p)) {
            step('对数换元，把临界型积分化成幂函数尾积分',
                't=\\ln '+x+',\\quad dt=d'+x+'/'+x+',\\quad I=\\int_{\\ln('+display(left)+')}^\\infty t^{-'+fmt(p)+'}\\,dt');
            step('幂函数尾积分仅在指数小于负一时收敛','p='+fmt(p)+',\\qquad \\int_1^\\infty t^{-p}\\,dt<\\infty\\iff p>1');
            if (p<=1) return diverge();
            return result(display(['Divide',1,['Multiply',M.numAst(p-1),['Power',['Ln',left],M.numAst(p-1)]]]));
        }
    }
    if (lo===0 && hi===Infinity) {
        if (op==='Divide' && den?.[0]==='Add' && den.length===3 && den.includes(-1) && den.some(v=>expArg(v)===x)) {
            const p=arg===1?0:power(arg,x);
            if (Number.isFinite(p)) {
                step('零端用指数函数的一阶展开，无穷端有指数衰减',
                    'e^t-1\\sim t\\quad(t\\to0^+),\\qquad f(t)\\sim t^{'+fmt(p-1)+'}\\quad(t\\to0^+)');
                if (p<=0) return diverge();
                step('各项非负，由单调收敛定理逐项积分',
                    '\\frac1{e^t-1}=\\sum_{n=1}^\\infty e^{-nt},\\quad I=\\sum_{n=1}^\\infty\\int_0^\\infty t^{'+fmt(p)+'}e^{-nt}\\,dt');
                step('令新变量为原变量的 n 倍，识别伽马函数与黎曼 ζ 函数',
                    'u=nt,\\quad I=\\Gamma('+fmt(p+1)+')\\sum_{n=1}^\\infty n^{-'+fmt(p+1)+'}');
                if (p===1 || p===3) {
                    step('代入偶数处的标准值和伽马函数递推式','\\zeta(2)=\\pi^2/6,\\quad\\zeta(4)=\\pi^4/90,\\quad\\Gamma(n+1)=n!');
                    return result(p===1?'\\pi^2/6':'\\pi^4/15');
                }
                return result('\\Gamma('+fmt(p+1)+')\\zeta('+fmt(p+1)+')');
            }
        }
        if (op==='Divide' && den?.[0]==='Add' && den.length===3 && den.includes(1)) {
            const n=power(den.slice(1).find(v=>v!==1),x);
            const p=arg===1?0:power(arg,x);
            if (n>0 && Number.isFinite(p)) {
                step('分别比较零端和无穷端的幂次，两端都收敛才可换元',
                    'f(t)\\sim t^{'+fmt(p)+'}\\ (t\\to0^+),\\quad f(t)\\sim t^{'+fmt(p-n)+'}\\ (t\\to\\infty)');
                if (p<=-1 || p-n>=-1) return diverge();
                const s=fmt((p+1)/n);
                step('令分母中的幂为新变量，识别欧拉贝塔积分',
                    'u='+x+'^{'+fmt(n)+'},\\quad s='+s+'\\in(0,1),\\quad I=\\frac{1}{'+fmt(n)+'}\\int_0^\\infty\\frac{u^{s-1}}{1+u}\\,du');
                step('应用贝塔函数与伽马函数的关系及反射公式',
                    'B(s,1-s)=\\Gamma(s)\\Gamma(1-s)=\\frac{\\pi}{\\sin(\\pi s)}');
                return result('\\frac{\\pi}{'+fmt(n)+(s==='\\frac{1}{2}'?'':'\\sin('+s+'\\pi)')+'}');
            }
        }
        if (op==='Multiply' && f.length===3) {
            const wave=f.slice(1).find(v=>['Sin','Cos'].includes(v?.[0]));
            const e=f.slice(1).find(v=>expArg(v)!=null);
            const P=wave && poly(wave[1]), E=e && poly(expArg(e));
            if (P?.length===2 && E?.length===2 && !P[0] && !E[0] && E[1]<0) {
                const a=-E[1],b=P[1];
                step('振荡因子的绝对值不超过一，由指数衰减保证绝对收敛',
                    'a='+fmt(a)+',\\quad b='+fmt(b)+',\\quad |f(t)|\\le e^{-at}');
                step('分别记余弦与正弦积分，分部积分后无穷端边界项消失',
                    'J=\\int_0^\\infty e^{-at}\\cos(bt)\\,dt,\\quad K=\\int_0^\\infty e^{-at}\\sin(bt)\\,dt');
                step('联立解出所需积分','aJ=1-bK,\\quad aK=bJ,\\quad (J,K)=\\frac{(a,b)}{a^2+b^2}');
                return result(display(M.numAst((wave[0]==='Sin'?b:a)/(a*a+b*b))));
            }
        }
        if (op==='Divide' && power(den,x)===2) {
            const square=arg?.[0]==='Power' && arg[2]===2;
            const wave=square?arg[1]:arg;
            const p=wave?.[0]==='Sin' && poly(wave[1]);
            if (p?.length===2 && !p[0]) {
                const a=p[1];
                if (!square) {
                    step('零端与一次倒数等价，单侧积分发散','f(t)\\sim '+fmt(a)+'/t\\quad(t\\to0^+)');
                    return diverge();
                }
                step('零端可连续补值，尾部由平方倒数控制，绝对收敛','a='+fmt(a)+',\\quad f(0^+)=a^2,\\quad 0\\le f(t)\\le1/t^2');
                step('在有限区间分部积分，再取两端极限，边界项均为零',
                    'I=\\left[-\\frac{\\sin^2(at)}t\\right]_0^\\infty+a\\int_0^\\infty\\frac{\\sin(2at)}t\\,dt');
                step('应用狄利克雷积分','I=|a|\\pi/2');
                return result(display(['Multiply',M.numAst(Math.abs(a)/2),'Pi']));
            }
        }
    }
    if (exp!=null && q?.length===3 && q[2]!==0) {
        const [c,b,a]=q, shift=b/(2*a), offset=c-b*b/(4*a);
        const scale=display(['Sqrt',M.numAst(Math.abs(a))]);
        const name=a<0?'erf':'erfi';
        const factor=(offset?'e^{'+fmt(offset)+'}':'')+'\\frac{\\sqrt{\\pi}}{2'+(scale==='1'?'':'\\cdot '+scale)+'}';
        const u=z=>(scale==='1'?'':scale)+'\\left('+z+(shift?(shift<0?' - ':' + ')+fmt(Math.abs(shift)):'')+'\\right)';
        step('配方后平移并缩放，使指数中的二次项系数为正一或负一',
            'u='+u(x)+',\\quad '+display(exp)+'='+(a<0?'-':'')+'u^2'+(offset?(offset<0?' - ':' + ')+fmt(Math.abs(offset)):''));
        if (inf && a>0) {
            step('被积函数在无穷端趋向正无穷，最终大于一','e^{'+display(exp)+'}\\to+\\infty');
            return diverge();
        }
        step('按误差函数的积分定义识别标准形式',
            '\\operatorname{'+name+'}(u)=\\frac{2}{\\sqrt\\pi}\\int_0^u e^{'+(a<0?'-':'')+'t^2}\\,dt');
        if (inf) {
            step('高斯尾部可用衰减指数控制，两端分别绝对收敛',
                '|t|\\ge1\\Rightarrow e^{-t^2}\\le e^{-|t|},\\quad \\operatorname{erf}(\\pm\\infty)=\\pm1');
            if (lo===-Infinity && hi===Infinity) return result((offset?'e^{'+fmt(offset)+'}':'')+display(['Sqrt',['Divide','Pi',M.numAst(-a)]]));
            if (!shift && (lo===0 || hi===0)) return result(factor);
        }
        return finish(z=>z==='0' && !shift?'0':z==='\\infty'?factor:z==='-\\infty'?'-'+factor:factor+'\\operatorname{'+name+'}('+u(z)+')');
    }
    if (trig && q?.length===3 && q[0]===0 && q[1]===0) {
        const a=Math.abs(q[2]), name=op==='Sin'?'\\operatorname{S}':'\\operatorname{C}';
        const sign=op==='Sin' && q[2]<0?'-':'';
        const scale='\\sqrt{\\frac{'+fmt(2*a)+'}{\\pi}}';
        step('按菲涅耳积分的标准归一化换元','u='+scale+x+',\\quad '+fmt(a)+x+'^2=\\frac{\\pi}{2}u^2');
        step('用菲涅耳积分表示变换后的原函数',name+'(u)=\\int_0^u '+(op==='Sin'?'\\sin':'\\cos')+'(\\pi t^2/2)\\,dt');
        if (inf) step('令相位为新变量，尾部按狄利克雷判别法条件收敛，再用菲涅耳积分的标准极限',
            'v=t^2,\\quad dt=\\frac{dv}{2\\sqrt v},\\qquad '+name+'(\\pm\\infty)=\\pm\\tfrac12');
        const k='\\sqrt{\\frac{\\pi}{'+fmt(2*a)+'}}';
        if (inf && (lo===0 || hi===0 || lo===-Infinity && hi===Infinity)) return result(sign+(lo===0||hi===0?'\\frac12':'')+k);
        return finish(z=>z==='0'?'0':z.includes('\\infty')?sign+k+'('+ (z.startsWith('-')?'-':'')+'1/2)':sign+k+name+'\\left('+scale+'('+z+')\\right)');
    }

    if (op==='Divide' && den===x) {
        const e=expArg(arg);
        const kind=e!=null?'Ei':({Sin:'Si',Cos:'Ci'})[arg?.[0]];
        const p=kind && poly(e??arg[1]);
        if (p?.length===2 && p[0]===0) {
            const a=p[1];
            if (kind!=='Si' && definite && lo<=0 && hi>=0) {
                step('分子在零点趋于一，单侧积分对数发散','f('+x+')\\sim 1/'+x);
                return diverge();
            }
            if (a!==1) step('用分子的相位换元，微分除以自变量的形式保持不变',
                'u='+fmt(a)+x+',\\quad \\frac{d'+x+'}{'+x+'}=\\frac{du}{u}');
            if (kind==='Si') step('零点为可去间断，按正弦积分定义取原函数',
                '\\operatorname{Si}(u)=\\int_0^u\\frac{\\sin t}{t}\\,dt,\\quad \\lim_{t\\to0}\\frac{\\sin t}{t}=1');
            else step('在不穿过零点的区间上使用特殊函数的导数',
                kind==='Ei'?'\\operatorname{Ei}^\\prime(u)=e^u/u':'\\frac{d}{du}\\operatorname{Ci}(|u|)=\\cos(u)/u');
            if (inf && kind==='Ei') {
                if (hi*a===Infinity || lo*a===Infinity) {
                    step('指数增长快于一次幂，尾部最终同号且绝对值无界','e^u/u\\to+\\infty');
                    return diverge();
                }
                step('负无穷端指数衰减，绝对收敛','\\operatorname{Ei}(-\\infty)=0');
            } else if (inf) {
                step('三角函数的原函数有界，倒数单调趋零，按狄利克雷判别法收敛',
                    '\\left|\\int_1^T '+(kind==='Si'?'\\sin':'\\cos')+' t\\,dt\\right|\\le 2');
                step('取绝对值后，每个半周期的积分下界构成调和级数，故仅条件收敛',
                    '\\int_{k\\pi}^{(k+1)\\pi}\\frac{|'+(kind==='Si'?'\\sin':'\\cos')+' t|}{t}\\,dt\\ge\\frac{2}{(k+1)\\pi},\\quad k\\ge1');
                if (kind==='Si') {
                    step('引用狄利克雷积分标准值，并用正弦积分的奇性处理负端','\\operatorname{Si}(\\pm\\infty)=\\pm\\pi/2');
                    if (lo===0 || hi===0 || lo===-Infinity && hi===Infinity) return result((a<0?'-':'')+(lo===0||hi===0?'\\frac{\\pi}{2}':'\\pi'));
                } else step('余弦积分在无穷端趋于零','\\operatorname{Ci}(+\\infty)=0');
            }
            return finish(z=>{
                if (z.includes('\\infty')) return kind==='Si'?(z.startsWith('-')===(a>0)?'-':'')+'\\pi/2':'0';
                if (z==='0') return '0';
                const value=a===1?z:fmt(a)+(z===x?z:'('+z+')');
                return '\\operatorname{'+kind+'}\\left('+(kind==='Ci'?'|'+value+'|':value)+'\\right)';
            });
        }
        if (arg?.[0]==='Ln' && !inf) {
            const l=poly(arg[1]);
            if (l?.length===2 && l[0]===1 && (!definite || Math.min(1+l[1]*lo,1+l[1]*hi)>=0)) {
                step('按二重对数函数的实积分定义识别，零点处连续补值',
                    '\\operatorname{Li}_2(z)=-\\int_0^z\\frac{\\ln(1-t)}{t}\\,dt,\\quad z\\le1');
                step('令对数内的一次式等于一减新变量','t='+fmt(-l[1])+x+',\\quad dt/t=d'+x+'/'+x);
                if (definite && Math.min(1+l[1]*lo,1+l[1]*hi)===0)
                    step('端点的对数奇性可积','\\int_0^1|\\ln t|\\,dt=1');
                if (definite && lo===0 && hi===1 && Math.abs(l[1])===1) {
                    step('代入二重对数的标准值','\\operatorname{Li}_2(1)=\\pi^2/6,\\quad\\operatorname{Li}_2(-1)=-\\pi^2/12');
                    return result(l[1]===1?'\\pi^2/12':'-\\pi^2/6');
                }
                return finish(z=>'-\\operatorname{Li}_2('+(l[1]===-1?'':fmt(-l[1]))+'('+z+'))');
            }
        }
    }
    // 广义伽马积分 x^p exp(-a x^m)
    const factors=op==='Multiply'?f.slice(1):[f];
    const exponential=factors.find(g=>expArg(g)!=null);
    if (exponential && factors.length<=2 && (!definite || lo>=0)) {
        const p=factors.length===1?0:power(factors.find(g=>g!==exponential),x);
        const r=poly(expArg(exponential));
        if (r?.length>1 && r.slice(0,-1).every(v=>v===0) && Number.isFinite(p)) {
            const m=r.length-1,a=-r[m],s=(p+1)/m;
            if (lo===0 && p<=-1) {
                step('零端指数因子趋于一，幂函数不可积','f('+x+')\\sim '+x+'^{'+fmt(p)+'},\\quad '+fmt(p)+'\\le-1');
                return diverge();
            }
            if (inf && a<0) {
                step('无穷端指数增长超过任意幂次','f('+x+')\\to+\\infty');
                return diverge();
            }
            if (a<=0 || s<=0 || (!inf && method!=='special' && Number.isInteger(p) && (m===1 || Number.isInteger(s)))) return null;
            step('把指数中的幂整体换元，合并幂次',
                't='+fmt(a)+x+'^{'+m+'},\\quad s=\\frac{'+fmt(p)+'+1}{'+m+'}='+fmt(s));
            const divisor=a===1 ? String(m) : m+'\\cdot('+fmt(a)+')^{'+fmt(s)+'}';
            step('识别下不完全伽马函数，在正半轴上取原函数',
                'I=\\frac{1}{'+divisor+'}\\int t^{s-1}e^{-t}\\,dt,\\quad\\gamma(s,z)=\\int_0^z t^{s-1}e^{-t}\\,dt');
            if (inf) {
                step('零端幂指数大于负一，无穷端由衰减指数控制，绝对收敛',
                    's>0,\\quad t^{s-1}e^{-t}=o(e^{-t/2}),\\quad\\gamma(s,\\infty)=\\Gamma(s)');
                if (lo===0) {
                    if (Number.isInteger(s) && s<=15 && Number.isSafeInteger(m*a**s)) {
                        step('用伽马函数递推化为阶乘','\\Gamma('+s+')='+ (s-1)+'!');
                        return result(display(['Divide',Array.from({length:s-1},(_,i)=>i+1).reduce((v,w)=>v*w,1),m*a**s]));
                    }
                    return result('\\frac{\\Gamma('+fmt(s)+')}{'+divisor+'}');
                }
            }
            return finish(z=>'\\frac{\\gamma('+fmt(s)+','+fmt(a)+'('+z+')^{'+m+'})}{'+divisor+'}');
        }
    }
    return null;
}
