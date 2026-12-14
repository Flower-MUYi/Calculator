// grapher.js —— 交互式 2D Canvas 函数图像引擎
// 特性：双层网格 + 箭头坐标轴、带描边的刻度、智能取景（x/y 独立缩放）、曲线入场动画、
//       渐近线 / 区域填充 / 特征点标注、触控与键盘操作、ResizeObserver 自适应

function escapeHtml(str) {
    if (!str && str !== 0) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

export function parseMathString(str) {
    if (!str && str !== 0) return { name: '', latex: '' };
    str = String(str).trim();

    // 匹配中文/分类名称前缀，例如：驻点 (1/2, 0), Y轴截距 (0, 1), 积分下限 a=1, 特解 (C = 0)
    const match = str.match(/^([\u4e00-\u9fa5A-Za-z0-9_]+轴?[\u4e00-\u9fa5\w\s]*?)\s*[:：]?\s*([\(（\[].*|L\s*=.*|a\s*=.*|b\s*=.*|f\(.*|F\(.*|y\(.*|C\s*=.*)$/);
    if (match) {
        let name = match[1].trim();
        let latex = match[2].trim();
        let note = '';
        const noteMatch = latex.match(/^(.*?)\s*[:：]\s*([\u4e00-\u9fa5\w\s]+)$/);
        if (noteMatch) {
            latex = noteMatch[1].trim();
            note = noteMatch[2].trim();
        }
        return { name, latex, note };
    }
    return { name: '', latex: str };
}

export function renderMath(latex, options = {}) {
    if (!latex && latex !== 0) return '';
    const formula = String(latex).trim();
    if (!formula) return '';

    if (typeof window !== 'undefined' && window.katex && typeof window.katex.renderToString === 'function') {
        try {
            return window.katex.renderToString(formula, { displayMode: options.displayMode || false, throwOnError: false, strict: false });
        } catch (e) {
            console.warn('KaTeX render warning:', e);
        }
    }

    // KaTeX 暂未加载：动态拉取，完成后广播事件
    if (typeof document !== 'undefined' && !window.__katexLoading && !window.katex) {
        window.__katexLoading = true;
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css';
        document.head.appendChild(link);
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js';
        script.onload = () => window.dispatchEvent(new CustomEvent('katex-loaded'));
        document.head.appendChild(script);
    }
    return `<span class="raw-math">${escapeHtml(formula)}</span>`;
}

// ==========================================
// 纯函数：刻度、数字格式、取景（可单独测试）
// ==========================================

/** 1、2、5 × 10^k 的“好看”刻度间距 */
export function niceStep(raw) {
    if (!(raw > 0) || !isFinite(raw)) return 1;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const r = raw / mag;
    return (r > 5 ? 10 : r > 2 ? 5 : r > 1 ? 2 : 1) * mag;
}

/** 刻度数字：按步长决定小数位，负号用真正的减号 */
export function formatTick(v, step) {
    if (Math.abs(v) < step * 1e-6) return '0';
    const abs = Math.abs(v);
    let s;
    if (abs >= 1e6 || abs < 1e-4) s = abs.toExponential(1).replace('e+', '×10^').replace('e-', '×10^-').replace('.0', '');
    else {
        const dec = Math.min(8, Math.max(0, -Math.floor(Math.log10(step) + 1e-9)));
        s = abs.toFixed(dec);
        if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
    }
    return (v < 0 ? '\u2212' : '') + s;
}

export function formatCoord(v) {
    if (!isFinite(v)) return '—';
    const s = Math.abs(v)<1e-12 ? '0' : Number(v.toFixed(Math.abs(v)<.1 ? 7 : 4)).toString();
    return s.startsWith('-') ? '\u2212' + s.slice(1) : s;
}

function quantile(sorted, q) {
    if (!sorted.length) return 0;
    const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/**
 * 智能取景：根据图层、特征点、积分区间决定可视范围，x/y 允许不同缩放；
 * 比例接近 1:1 时强制 1:1（让圆看起来是圆）。
 */
export function computeSmartView(plotData, width, height) {
    const layers = (plotData.layers || []).filter(l => l.visible !== false);
    // 高频曲线初始展示约十个周期，避免打开时挤成一片。
    const rate=Math.max(0,...layers.map(l=>l.fn?.frequencyBound?.(1) || 0));
    if (rate>12 && !plotData.areas?.length && (!plotData.points?.length || layers.some(l=>l.id==="lhs" || l.id==="f"))) {
        let span=20*Math.PI/rate;
        // 对二次相位等变频函数，按局部角频率逐步扩大视窗。
        for(let i=0;i<10 && span<6;i++) {
            const local=Math.max(...layers.map(l=>l.fn?.frequencyBound?.(span/2)||0));
            if (span*local>=10*Math.PI) break;
            span*=1.6;
        }
        const values=layers.flatMap(l=>Array.from({length:397},(_,i)=>evaluate(l.fn,span*(i/396-.5)))).filter(Number.isFinite);
        values.sort((a,b)=>a-b);
        const lo=values[Math.floor(.03*values.length)], hi=values[Math.floor(.97*values.length)];
        if (hi>lo && Number.isFinite(rate)) return {cx:0,cy:(hi+lo)/2,sx:width/span,sy:height*.68/(hi-lo)};
    }
    if (layers.length === 1 && layers[0].ellipse) {
        const {cx,cy,h,k,m} = layers[0].ellipse;
        const scale = .39*Math.min(width/h,height/Math.hypot(k,m*h));
        return {cx,cy,sx:scale,sy:scale};
    }
    const fnLayers = layers.filter(l => typeof l.fn === 'function' && l.vline === undefined);
    const points = (plotData.points || []).filter(p => isFinite(p.x) && isFinite(p.y));
    const areas = plotData.areas || [];
    const safe = (f, x) => { try { const v = f(x); return typeof v === 'number' && isFinite(v) && Math.abs(v) < 1e9 ? v : NaN; } catch (e) { return NaN; } };

    if (!fnLayers.length && !points.length && !areas.length) return null;

    // —— x 范围 ——
    const anchors = [];
    areas.forEach(a => { if (isFinite(a.from)) anchors.push(a.from); if (isFinite(a.to)) anchors.push(a.to); });
    points.forEach(p => anchors.push(p.x));
    layers.forEach(l => { if (isFinite(l.vline)) anchors.push(l.vline); });

    let x0, x1;
    if (anchors.length) {
        x0 = Math.min(...anchors); x1 = Math.max(...anchors);
        const pad = Math.max((x1 - x0) * 0.35, 2.5);
        x0 -= pad; x1 += pad;
    } else {
        // 找出函数有定义的区域（例如圆的上下半支只在 |x| ≤ r 内有定义）
        let dMin = Infinity, dMax = -Infinity;
        for (let x = -30; x <= 30; x += 0.1) {
            if (fnLayers.some(l => isFinite(safe(l.fn, x)))) { dMin = Math.min(dMin, x); dMax = Math.max(dMax, x); }
        }
        if (isFinite(dMin) && dMax - dMin < 40) {
            const pad = Math.max((dMax - dMin) * 0.25, 1.2);
            x0 = dMin - pad; x1 = dMax + pad;
        } else { x0 = -8; x1 = 8; }
    }
    if (x1 - x0 < 6) { const c = (x0 + x1) / 2; x0 = c - 3; x1 = c + 3; }
    if (x1 - x0 > 200) { const c = (x0 + x1) / 2; x0 = c - 100; x1 = c + 100; }

    // —— y 范围 ——
    // 有 ≥2 个不同高度的特征点（极值、截距…）时以它们为准，曲线尾部自然出框；
    // 否则取曲线 3%~97% 分位数，避免渐近线把画面撑爆
    const pys = points.map(p => p.y);
    const pSpan = pys.length ? Math.max(...pys) - Math.min(...pys) : 0;
    const yWindow = (a, b) => {
        let lo, hi;
        if (pSpan > 1e-6) {
            lo = Math.min(...pys) - 0.6 * pSpan; hi = Math.max(...pys) + 0.6 * pSpan;
        } else {
            const ys = [];
            fnLayers.forEach(l => {
                for (let i = 0; i <= 260; i++) { const y = safe(l.fn, a + (b - a) * i / 260); if (!isNaN(y)) ys.push(y); }
            });
            pys.forEach(y => ys.push(y));
            if (ys.length < 2) return [-5, 5];
            ys.sort((p, q) => p - q);
            lo = quantile(ys, 0.03); hi = quantile(ys, 0.97);
            pys.forEach(y => { lo = Math.min(lo, y); hi = Math.max(hi, y); });
        }
        const span = hi - lo;
        if (lo > 0 && lo < span * 0.6) lo = 0;
        if (hi < 0 && -hi < span * 0.6) hi = 0;
        let sp = hi - lo;
        if (!(sp > 1e-9)) { lo -= 1; hi += 1; sp = hi - lo; }
        lo -= sp * 0.18; hi += sp * 0.18;
        if (hi - lo < 2) { const c = (lo + hi) / 2; lo = c - 1; hi = c + 1; }
        return [lo, hi];
    };

    let [y0, y1] = yWindow(x0, x1);
    let sx = width / (x1 - x0), sy = height / (y1 - y0);
    // 增长过快（如 e^x）：收窄 x 范围，直到纵横比不再失衡
    for (let it = 0; it < 8 && !anchors.length && sy / sx < 0.2 && (x1 - x0) > 6; it++) {
        const c = (x0 + x1) / 2, half = (x1 - x0) / 2 * 0.78;
        x0 = c - half; x1 = c + half;
        [y0, y1] = yWindow(x0, x1);
        sx = width / (x1 - x0); sy = height / (y1 - y0);
    }
    // 方程交点附近优先显示两条曲线的相对位置，避免宽屏把根挤在一起。
    if (layers.some(l => l.id === 'lhs') && points.length >= 2 && pSpan < 1e-6) {
        const center = (x0 + x1) / 2;
        const radius = Math.max(1, (x1 - x0) * .32);
        const [low, high] = yWindow(center - radius, center + radius);
        y0 = low;
        y1 = high;
        sy = height / (high - low);
    }
    const ratio = sy / sx;
    if (ratio > 40) sx = sy / 40; else if (ratio < 1 / 40) sy = sx / 40;
    else if (ratio > 0.4 && ratio < 5) { sx = sy = Math.min(sx, sy); }

    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, sx, sy };
}

// ==========================================
// 样式（只注入一次）
// ==========================================

const STYLE_ID = 'grapher-style';
const CSS = `
.gr-wrap {
    --gr-bg: #fafbff; --gr-fg: #303953; --gr-soft: #5b6681; --gr-accent: #4f5dfa;
    --gr-edge: #dfe4f1; --gr-surface: #fff; --gr-hover: #eef0ff;
    --gr-shadow: 0 4px 14px rgb(38 52 112 / .08), 0 1px 3px rgb(38 52 112 / .04);
    position: relative; isolation: isolate; width: 100%; height: 100%; overflow: hidden;
    background: var(--gr-bg); color: var(--gr-fg); user-select: none; -webkit-user-select: none;
    font-family: var(--sans, "Noto Sans SC", system-ui, sans-serif);
    container-type: inline-size;
}
.gr-wrap[data-theme="dark"] {
    --gr-bg: #11182a; --gr-fg: #e6ebff; --gr-soft: #b2bcd6; --gr-accent: #9daaff;
    --gr-edge: #353f5b; --gr-surface: #202942; --gr-hover: #2d3759;
    --gr-shadow: 0 4px 14px rgb(2 8 22 / .22);
}
.gr-canvas { display: block; width: 100%; height: 100%; cursor: grab; outline: none; touch-action: none; }
.gr-canvas.is-grabbing { cursor: grabbing; }
.gr-canvas.is-pointer { cursor: pointer; }
.gr-canvas.is-cross { cursor: crosshair; }
.gr-canvas:focus-visible { box-shadow: inset 0 0 0 2px var(--gr-accent); }
.gr-legend {
    position: absolute; top: 14px; left: 14px; right: 14px; display: flex; flex-wrap: wrap;
    gap: 6px; align-items: flex-start; max-height: 26%; z-index: 10;
    overflow: auto; pointer-events: none; scrollbar-width: thin; overscroll-behavior: contain;
}
.gr-chip, .gr-tools, .gr-tip, .gr-readout {
    background: var(--gr-surface); border: 1px solid var(--gr-edge); box-shadow: var(--gr-shadow);
}
.gr-chip {
    pointer-events: auto; display: inline-flex; align-items: center; gap: 8px; min-height: 34px;
    max-width: 100%; padding: 5px 11px; border-radius: 10px; font: inherit; font-size: 13px;
    color: var(--gr-fg); cursor: pointer; box-shadow: none; line-height: 1.35;
}
.gr-chip:hover { border-color: var(--gr-accent); }
.gr-chip:focus-visible, .gr-btn:focus-visible { outline: 2px solid var(--gr-accent); outline-offset: -2px; }
.gr-chip[aria-pressed="false"] { opacity: .6; }
.gr-chip[aria-pressed="false"] .gr-chip-text { text-decoration: line-through; }
.gr-chip svg { flex: none; }
.gr-chip-name { font-size: 12px; color: var(--gr-soft); flex: none; }
.gr-chip-text { display: inline-flex; align-items: center; gap: 7px; min-width: 0; overflow-x: auto; scrollbar-width: thin; }
.gr-chip .katex { font-size: 1.12em; color: var(--gr-fg); }
.gr-tools {
    position: absolute; bottom: 16px; left: 50%; transform: translateX(-50%);
    display: flex; padding: 2px; border-radius: 12px; z-index: 12;
}
.gr-btn {
    width: 40px; height: 40px; display: grid; place-items: center; padding: 0;
    color: var(--gr-fg); background: transparent; border: none; border-radius: 9px;
    cursor: pointer; touch-action: manipulation;
}
.gr-btn svg { width: 18px; height: 18px; }
.gr-btn:nth-child(3) { margin-left: 7px; position: relative; }
.gr-btn:nth-child(3)::before {
    content: ''; position: absolute; width: 1px; height: 18px; top: calc(50% - 9px); left: -4px;
    background: var(--gr-edge);
}
.gr-btn:hover, .gr-btn:active { background: var(--gr-hover); color: var(--gr-accent); }
.gr-readout {
    position: absolute; left: 14px; bottom: 22px; z-index: 10; padding: 6px 10px;
    font: 12px/1.5 ui-monospace, Menlo, Consolas, monospace; color: var(--gr-soft); border-radius: 9px;
    opacity: 0; pointer-events: none; font-variant-numeric: tabular-nums; white-space: nowrap;
}
.gr-readout.on { opacity: 1; }
.gr-readout b { color: var(--gr-fg); font-weight: 500; }
.gr-empty { position: absolute; inset: 0; display: grid; place-items: center; text-align: center; padding: 24px; color: var(--gr-soft); font-size: 14px; line-height: 1.7; pointer-events: none; }
.gr-empty[hidden] { display: none; }
.gr-tip {
    position: absolute; display: none; pointer-events: none; z-index: 30; padding: 11px 13px;
    max-width: min(300px, 100% - 20px); max-height: calc(100% - 20px); overflow: hidden;
    color: var(--gr-fg); font-size: 12px; line-height: 1.5; border-radius: 12px;
}
.gr-tip-head { display: flex; align-items: center; gap: 7px; margin-bottom: 3px; font-weight: 600; font-size: 13px; }
.gr-dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.gr-tip-math { padding: 3px 0; font-size: 13px; }
.gr-tip-note { overflow-wrap: anywhere; font-size: 12px; color: var(--gr-soft); }
.gr-tip-xy { display: flex; gap: 14px; margin-top: 5px; font: 12px ui-monospace, Menlo, Consolas, monospace; color: var(--gr-soft); }
.gr-tip-xy b { color: var(--gr-fg); font-weight: 500; }
.gr-tip-item + .gr-tip-item { margin-top: 7px; padding-top: 7px; border-top: 1px solid var(--gr-edge); }
@container (max-width: 590px) { .gr-readout { bottom: 74px; } }
@container (max-width: 460px) {
    .gr-legend { top: 10px; left: 10px; right: 10px; }
    .gr-chip { padding: 4px 8px; font-size: 12px; }
}
@media (pointer: coarse), (max-width: 560px) { .gr-btn { width: 44px; height: 44px; } }
@media (prefers-reduced-motion: no-preference) {
    .gr-btn, .gr-chip { transition: color .15s, opacity .15s, border-color .15s, background .15s; }
    .gr-readout { transition: opacity .12s; }
}
`;

const PALETTE = ['#38bdf8', '#f97316', '#c084fc', '#a855f7', '#22c55e', '#f43f5e'];
const ICONS = {
    plus: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M8 3v10M3 8h10"/></svg>',
    minus: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 8h10"/></svg>',
    fit: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6V3.5H5M11 3.5h2.5V6M13.5 10v2.5H11M5 12.5H2.5V10"/><circle cx="8" cy="8" r="1.6"/></svg>',
    home: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 8 8 3l5.5 5M4 7v6h8V7"/></svg>'
};

// 统一映射求解器的颜色，保留自定义曲线颜色和数学对象之间的对应关系。
const GRAPH_THEME = {
    light: {
        bg: '#fafbff', label: '#ffffff', text: '#29324c', tick: '#5c6985',
        minor: '#edf0f8', major: '#dce2ef', axis: '#838faa', probe: '#6873ce',
        colors: {
            '#38bdf8': '#4f5dfa', '#f97316': '#dc6615', '#c084fc': '#018b99',
            '#a855f7': '#9246ca', '#22c55e': '#008c79', '#facc15': '#e07812',
            '#ef4444': '#e04657', '#f87171': '#dc5364', '#f43f5e': '#d5436a',
            '#eab308': '#bd7511', '#fbbf24': '#b66e1b', '#94a3b8': '#616e8c'
        }
    },
    dark: {
        bg: '#11182a', label: '#202942', text: '#e6ebff', tick: '#acbad7',
        minor: '#1a2339', major: '#26324c', axis: '#7786a9', probe: '#bac3ff',
        colors: {
            '#38bdf8': '#8898ff', '#f97316': '#ff995e', '#c084fc': '#4cd7e2',
            '#a855f7': '#cb95ff', '#22c55e': '#35dab5', '#facc15': '#ffbd56',
            '#ef4444': '#ff8391', '#f87171': '#fa8695', '#f43f5e': '#ff719e',
            '#eab308': '#ffc85e', '#fbbf24': '#ffd47e', '#94a3b8': '#b2bcd6'
        }
    }
};

function swatch(color, dash) {
    const d = dash && dash.length ? ` stroke-dasharray="${dash.map(v => Math.max(1.5, v * 0.6)).join(' ')}"` : '';
    return `<svg width="22" height="10" viewBox="0 0 22 10" aria-hidden="true"><path d="M1 5h20" stroke="${color}" stroke-width="2.4" stroke-linecap="round"${d}/></svg>`;
}

function withAlpha(color, a) {
    if (!color) return `rgba(76,194,255,${a})`;
    if (color.startsWith('#') && (color.length === 7)) {
        const r = parseInt(color.slice(1, 3), 16), g = parseInt(color.slice(3, 5), 16), b = parseInt(color.slice(5, 7), 16);
        return `rgba(${r},${g},${b},${a})`;
    }
    const m = color.match(/rgba?\(([^)]+)\)/);
    if (m) { const p = m[1].split(',').map(s => s.trim()); return `rgba(${p[0]},${p[1]},${p[2]},${a})`; }
    return color;
}

const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

function evaluate(fn, x) {
    try {
        const y = fn(x);
        return Number.isFinite(y) ? y : NaN;
    } catch (e) { return NaN; }
}

/** Follow the curve in screen space, splitting suspicious spans rather than
 * connecting across a jump or rejecting a steep but straight segment. */
function sampleCurvePath(width, step, sample, quick) {
    const path = new Path2D();
    const minWidth = Math.min(step/16,quick ? 0.125 : 0.04);
    const tolerance = quick ? 1.25 : 0.55;
    let penX = NaN;

    const draw = (x, y, nextX, nextY) => {
        if (penX !== x) path.moveTo(x, y);
        path.lineTo(nextX, nextY);
        penX = nextX;
    };
    const trace = (x, y, nextX, nextY) => {
        const midX = (x + nextX) / 2;
        const midY = sample(midX);
        const finite = Number.isFinite(y) && Number.isFinite(midY) && Number.isFinite(nextY);
        // 对称的端点和中点可能恰好同时落在零点，再用非等分位置排除混叠。
        const linear = finite && Math.abs(midY - (y + nextY) / 2) <= tolerance;
        const check = .381966;
        if (linear && (nextX-x<.25 || Math.abs(sample(x+check*(nextX-x))-(y+check*(nextY-y)))<=tolerance)) {
            draw(x, y, nextX, nextY);
        } else if (nextX - x > minWidth && (Number.isFinite(y) || Number.isFinite(midY) || Number.isFinite(nextY))) {
            trace(x, y, midX, midY);
            trace(midX, midY, nextX, nextY);
        } else {
            penX = NaN;
        }
    };

    let x = 0, y = sample(0);
    for (let nextX = Math.min(step, width); x < width; nextX = Math.min(nextX + step, width)) {
        const nextY = sample(nextX);
        trace(x, y, nextX, nextY);
        x = nextX;
        y = nextY;
    }
    return path;
}

// ==========================================
// 主类
// ==========================================

const TOUCH_TAP_SLOP = 8;
const TOUCH_POINT_RADIUS = 22;

export class InteractiveGrapher {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        if (!this.container) throw new Error(`Container #${containerId} not found`);

        this.view = { cx: 0, cy: 0, sx: 40, sy: 40 };
        this.plotData = { layers: [], points: [], areas: [] };
        this.hoveredPoint = null;
        this.hoveredCurve = null;
        this.detectedIntersections = [];
        this.isDragging = false;
        this.pointers = new Map();
        this.pinch = null;
        this.touchTap = null;
        this.selectedTouchPoints = null;
        this.lastPointerType = null;
        this.renderPending = false;
        this.reveal = null;
        this.viewAnim = null;
        this.width = 0; this.height = 0; this.dpr = 1;
        this.reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

        this.injectStyle();
        this.initDOM();
        this.setTheme(document.documentElement.dataset.theme);
        this.initEvents();

        this.resize();
        if (typeof ResizeObserver === 'function') {
            this.ro = new ResizeObserver(() => this.resize());
            this.ro.observe(this.wrap);
        } else {
            window.addEventListener('resize', () => this.resize());
        }
        window.addEventListener('katex-loaded', () => {
            this.updateLegend();
            if (this.selectedTouchPoints) this.showPointTip(this.selectedTouchPoints);
            this.requestRender();
        });
    }

    // ---------- DOM ----------
    injectStyle() {
        if (document.getElementById(STYLE_ID)) return;
        const st = document.createElement('style');
        st.id = STYLE_ID;
        st.textContent = CSS;
        document.head.appendChild(st);
    }

    initDOM() {
        this.container.innerHTML = `
            <div class="gr-wrap graph-wrapper">
                <canvas id="graph-canvas" class="gr-canvas" tabindex="0" role="img" aria-label="函数图像，可拖动平移，滚轮缩放，轻触特征点查看详情；方向键平移，加减号缩放，0 键复位"></canvas>
                <div id="graph-legend" class="gr-legend"></div>
                <div class="gr-empty" id="graph-empty">输入含变量的函数或方程即可绘图</div>
                <div class="gr-readout" id="graph-readout"></div>
                <div class="gr-tools" role="toolbar" aria-label="图像控制">
                    <button class="gr-btn" id="btn-zoom-in" type="button" title="放大" aria-label="放大">${ICONS.plus}</button>
                    <button class="gr-btn" id="btn-zoom-out" type="button" title="缩小" aria-label="缩小">${ICONS.minus}</button>
                    <button class="gr-btn" id="btn-autofit" type="button" title="适应图像" aria-label="适应图像">${ICONS.fit}</button>
                    <button class="gr-btn" id="btn-reset" type="button" title="回到原点（1:1）" aria-label="回到原点">${ICONS.home}</button>
                </div>
                <div id="graph-tooltip" class="gr-tip" role="tooltip"></div>
            </div>`;
        const q = (s) => this.container.querySelector(s);
        this.wrap = q('.gr-wrap');
        this.canvas = q('#graph-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.legendContainer = q('#graph-legend');
        this.tools = q('.gr-tools');
        this.tooltip = q('#graph-tooltip');
        this.readout = q('#graph-readout');
        this.emptyEl = q('#graph-empty');
        const cs = getComputedStyle(this.container);
        this.fontFamily = (cs.getPropertyValue('--sans') || '').trim() || '"Hanken Grotesk", "Noto Sans SC", system-ui, sans-serif';
    }

    get ink() { return GRAPH_THEME[this.theme] || GRAPH_THEME.light; }

    tint(color) { return this.ink.colors[color] || color || this.ink.colors[PALETTE[0]]; }

    setTheme(theme) {
        this.theme = theme === 'dark' ? 'dark' : 'light';
        this.wrap.dataset.theme = this.theme;
        this.updateLegend();
        if (this.selectedTouchPoints) this.showPointTip(this.selectedTouchPoints);
        this.requestRender();
    }

    // ---------- 坐标 ----------
    s2x(sx) { return this.view.cx + (sx - this.width / 2) / this.view.sx; }
    s2y(sy) { return this.view.cy - (sy - this.height / 2) / this.view.sy; }
    x2s(mx) { return this.width / 2 + (mx - this.view.cx) * this.view.sx; }
    y2s(my) { return this.height / 2 - (my - this.view.cy) * this.view.sy; }
    // 兼容旧名称
    screenToMathX(v) { return this.s2x(v); }
    screenToMathY(v) { return this.s2y(v); }
    mathToScreenX(v) { return this.x2s(v); }
    mathToScreenY(v) { return this.y2s(v); }

    // ---------- 渲染调度 ----------
    requestRender() {
        if (this.renderPending) return;
        this.renderPending = true;
        requestAnimationFrame((now) => {
            this.renderPending = false;
            if (this.viewAnim) {
                const a = this.viewAnim;
                const t = Math.max(0, Math.min(1, (now - a.t0) / a.dur)), e = easeOutCubic(t);
                if (t >= 1) {
                    Object.assign(this.view, a.to);
                    this.viewAnim = null;
                    this.refreshIntersections();
                } else {
                    for (const k of ['cx', 'cy']) this.view[k] = a.from[k] + (a.to[k] - a.from[k]) * e;
                    for (const k of ['sx', 'sy']) this.view[k] = Math.exp(Math.log(a.from[k]) + (Math.log(a.to[k]) - Math.log(a.from[k])) * e);
                }
            }
            if (this.reveal && now - this.reveal.t0 >= this.reveal.dur) this.reveal = null;
            this.render(now);
            if (this.viewAnim || this.reveal) this.requestRender();
        });
    }

    startLoop() { this.requestRender(); }

    animateTo(target, dur = 420) {
        if (!target) return;
        if (this.reduceMotion || !this.width || dur <= 0) {
            this.cancelAnim();
            Object.assign(this.view, target);
            this.refreshIntersections();
            this.requestRender();
            return;
        }
        this.viewAnim = { t0: performance.now(), dur, from: { ...this.view }, to: { ...target } };
        this.startLoop();
    }

    cancelAnim() { this.viewAnim = null; }

    // ---------- 事件 ----------
    initEvents() {
        const c = this.canvas;

        c.addEventListener('pointerdown', (e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            try { c.setPointerCapture(e.pointerId); } catch (err) { }
            const touch = e.pointerType === 'touch';
            this.lastPointerType = e.pointerType;
            this.touchTap = touch && this.pointers.size === 0
                ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
            this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            this.cancelAnim();
            if (!this.touchTap || !this.selectedTouchPoints) {
                if (touch || this.selectedTouchPoints) this.setTouchPointTip(null);
                else this.tooltip.style.display = 'none';
            }
            if (this.pointers.size === 1) {
                this.isDragging = true;
                this.dragStart = { x: e.clientX, y: e.clientY };
                this.viewStart = { cx: this.view.cx, cy: this.view.cy };
                c.classList.add('is-grabbing');
            } else if (this.pointers.size === 2) {
                const [a, b] = [...this.pointers.values()];
                this.pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, sx: this.view.sx, sy: this.view.sy };
            }
        });

        c.addEventListener('pointermove', (e) => {
            if (!this.pointers.has(e.pointerId)) {
                if (e.pointerType === 'mouse') this.handleHover(e);
                return;
            }
            this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (this.touchTap?.id === e.pointerId) {
                if (Math.hypot(e.clientX - this.touchTap.x, e.clientY - this.touchTap.y) <= TOUCH_TAP_SLOP) return;
                this.touchTap = null;
                if (this.selectedTouchPoints) this.setTouchPointTip(null);
            }
            if (this.pointers.size >= 2 && this.pinch) {
                const [a, b] = [...this.pointers.values()];
                const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
                const rect = c.getBoundingClientRect();
                const mx = (a.x + b.x) / 2 - rect.left, my = (a.y + b.y) / 2 - rect.top;
                this.setZoomAt(mx, my, this.pinch.sx * dist / this.pinch.dist, this.pinch.sy * dist / this.pinch.dist);
            } else if (this.isDragging) {
                const dx = e.clientX - this.dragStart.x, dy = e.clientY - this.dragStart.y;
                this.view.cx = this.viewStart.cx - dx / this.view.sx;
                this.view.cy = this.viewStart.cy + dy / this.view.sy;
                this.requestRender();
            }
        });

        const end = (e) => {
            if (!this.pointers.has(e.pointerId)) return;
            const tap = this.touchTap;
            this.touchTap = null;
            this.pointers.delete(e.pointerId);
            if (this.pointers.size < 2) this.pinch = null;
            if (this.pointers.size === 0) {
                this.isDragging = false;
                c.classList.remove('is-grabbing');
                if (tap) {
                    if (e.type === 'pointerup' && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) <= TOUCH_TAP_SLOP) {
                        this.setTouchPointTip(this.findTouchPoints(e));
                    } else if (e.type === 'pointerup') {
                        this.setTouchPointTip(null);
                    }
                }
                this.requestRender();
                this.refreshIntersections();
            } else if (this.pointers.size === 1) {
                const [p] = [...this.pointers.values()];
                this.dragStart = { x: p.x, y: p.y };
                this.viewStart = { cx: this.view.cx, cy: this.view.cy };
            }
        };
        c.addEventListener('pointerup', end);
        c.addEventListener('pointercancel', end);
        c.addEventListener('lostpointercapture', end);
        c.addEventListener('pointerleave', (e) => {
            // Touch pointers can leave immediately after pointerup.
            if (e.pointerType === 'touch' || this.isDragging || this.selectedTouchPoints) return;
            this.hoveredPoint = null; this.hoveredCurve = null;
            this.tooltip.style.display = 'none';
            this.readout.classList.remove('on');
            this.requestRender();
        });

        c.addEventListener('wheel', (e) => {
            e.preventDefault();
            this.cancelAnim();
            const rect = c.getBoundingClientRect();
            const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.height : 1);
            const f = Math.exp(-delta * (e.ctrlKey ? 0.012 : 0.0016));
            this.wheelActive = true;
            this.setZoomAt(e.clientX - rect.left, e.clientY - rect.top, this.view.sx * f, this.view.sy * f);
            this.handleHover(e);
        }, { passive: false });

        c.addEventListener('dblclick', () => {
            if (this.lastPointerType !== 'touch') this.autoFit();
        });

        c.addEventListener('keydown', (e) => {
            const pan = 60;
            const map = {
                ArrowLeft: () => { this.view.cx -= pan / this.view.sx; },
                ArrowRight: () => { this.view.cx += pan / this.view.sx; },
                ArrowUp: () => { this.view.cy += pan / this.view.sy; },
                ArrowDown: () => { this.view.cy -= pan / this.view.sy; },
                '+': () => this.zoom(1.25), '=': () => this.zoom(1.25), '-': () => this.zoom(0.8), '_': () => this.zoom(0.8),
                '0': () => this.resetView()
            };
            if (Object.hasOwn(map, e.key)) {
                e.preventDefault();
                const isPan = e.key.startsWith('Arrow');
                if (isPan) this.cancelAnim();
                map[e.key]();
                if (isPan) this.refreshIntersections();
                this.requestRender();
            }
        });

        const q = (s) => this.container.querySelector(s);
        q('#btn-zoom-in').onclick = () => this.zoom(1.3);
        q('#btn-zoom-out').onclick = () => this.zoom(1 / 1.3);
        q('#btn-reset').onclick = () => this.resetView();
        q('#btn-autofit').onclick = () => this.autoFit();
    }

    /** 平移 / 缩放结束后，按新的可视范围重新检测交点 */
    refreshIntersections() {
        clearTimeout(this._ixTimer);
        this._ixTimer = setTimeout(() => {
            this.wheelActive = false;
            this.detectIntersections();
            this.requestRender();
        }, 160);
    }

    clampScale(v) { return Math.min(Math.max(v, 0.2), 2e5); }

    setZoomAt(px, py, nsx, nsy) {
        const mx = this.s2x(px), my = this.s2y(py);
        this.view.sx = this.clampScale(nsx);
        this.view.sy = this.clampScale(nsy);
        this.view.cx = mx - (px - this.width / 2) / this.view.sx;
        this.view.cy = my + (py - this.height / 2) / this.view.sy;
        this.requestRender();
        this.refreshIntersections();
    }

    zoom(factor) {
        const target = this.viewAnim?.zoom ? this.viewAnim.to : this.view;
        const to = { cx: target.cx, cy: target.cy, sx: this.clampScale(target.sx * factor), sy: this.clampScale(target.sy * factor) };
        this.animateTo(to, 220);
        if (this.viewAnim) this.viewAnim.zoom = true;
    }

    resetView() { this.animateTo({ cx: 0, cy: 0, sx: 40, sy: 40 }, 380); }

    /** 适应当前图像（智能取景） */
    autoFit(animate = true) {
        // 图例与悬浮工具栏之间是可用视口，给两边的特征点预留空间。
        const top = this.legendContainer ? this.legendContainer.offsetHeight + 10 : 0;
        const bottom = this.tools ? this.tools.offsetHeight + 16 : 0;
        const target = computeSmartView(this.plotData, this.width || 600, Math.max(1, (this.height || 400) - top - bottom));
        if (!target) { this.resetView(); return; }
        target.cy += (top - bottom) / (2 * target.sy);
        if (animate) this.animateTo(target);
        else {
            this.cancelAnim();
            Object.assign(this.view, target);
            this.requestRender();
        }
    }

    resize() {
        const rect = this.canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const first = !this.width;
        const dpr = Math.min(window.devicePixelRatio || 1, 3);
        if (rect.width === this.width && rect.height === this.height && dpr === this.dpr) return;
        this.dpr = dpr;
        this.width = rect.width;
        this.height = rect.height;
        this.canvas.width = Math.round(this.width * this.dpr);
        this.canvas.height = Math.round(this.height * this.dpr);
        if (first && this.pendingFit) { this.pendingFit = false; this.autoFit(false); this.detectIntersections(); }
        else if (!first) this.refreshIntersections();
        this.requestRender();
    }

    // ---------- 数据 ----------
    getVisiblePoints() {
        const stat = (this.plotData.points || []).filter(p => this.isLayerVisible(p.layerId));
        return [...stat, ...(this.detectedIntersections || []), ...(this.axisPoints || [])];
    }

    isLayerVisible(layerId) {
        if (!layerId) return true;
        const layer = (this.plotData.layers || []).find(l => l.id === layerId);
        return layer ? layer.visible !== false : true;
    }

    setData(plotData) {
        this.cancelAnim();
        this.reveal = null;
        const data = plotData || { layers: [], points: [], areas: [] };
        data.layers = (data.layers || []).map((l, i) => ({ ...l, color: l.color || PALETTE[i % PALETTE.length] }));
        this.plotData = data;
        this.probeX = NaN;
        this.touchTap = null;
        this.selectedTouchPoints = null;
        this.hoveredPoint = null; this.hoveredCurve = null;
        this.tooltip.style.display = 'none';
        this.updateLegend();
        this.emptyEl.hidden = data.layers.length > 0 || (data.points || []).length > 0;

        if (this.width) this.autoFit(false); else this.pendingFit = true;
        this.detectIntersections();

        if (!this.reduceMotion && data.layers.length) {
            this.reveal = { t0: performance.now(), dur: 650 };
            this.startLoop();
        } else this.requestRender();
    }

    updateLegend() {
        this.legendContainer.innerHTML = '';
        (this.plotData.layers || []).forEach((layer) => {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'gr-chip graph-legend-item';
            chip.setAttribute('aria-pressed', layer.visible !== false ? 'true' : 'false');

            const parsed = layer.latex ? { name: layer.name, latex: layer.latex } : parseMathString(layer.label);
            let body = '';
            if (parsed.name) body += `<span class="gr-chip-name">${escapeHtml(parsed.name)}</span>`;
            if (parsed.latex) body += `<span class="graph-legend-formula">${renderMath(parsed.latex)}</span>`;
            else if (!parsed.name) body = escapeHtml(layer.label || '');
            chip.innerHTML = `${swatch(this.tint(layer.color), layer.dash)}<span class="gr-chip-text">${body}</span>`;

            chip.addEventListener('click', () => {
                layer.visible = layer.visible === false;
                chip.setAttribute('aria-pressed', layer.visible !== false ? 'true' : 'false');
                if (this.selectedTouchPoints) this.setTouchPointTip(null);
                this.detectIntersections();
                this.requestRender();
            });
            this.legendContainer.appendChild(chip);
        });
    }

    // 按水平像素建立索引，避免数千个零点逐个与整张点表比较。
    pointExists(x,y) {
        const key=Math.floor(x*this.view.sx);
        const eps=Math.min(1e-7,.01/this.view.sx);
        for (let i=key-1;i<=key+1;i++) {
            if (this.pointBins.get(i)?.some(p=>Math.abs(p.x-x)<eps && Math.abs(p.y-y)<1e-7)) return true;
        }
        if (!this.pointBins.has(key)) this.pointBins.set(key,[]);
        this.pointBins.get(key).push({x,y});
        return false;
    }

    addAxisPoint(x,y,name) {
        if (this.pointExists(x,y)) return;
        this.axisPoints.push({x,y,name,label:name,latex:'\\left('+formatCoord(x)+','+formatCoord(y)+'\\right)',style:'solid',color:'#22c55e'});
    }

    detectIntersections() {
        this.detectedIntersections = [];
        const layers = (this.plotData.layers || []).filter(l => l.visible !== false && typeof l.fn === 'function' && l.vline === undefined && !l.guide);
        this.axisPoints = [];
        if (!layers.length || !this.width) return;
        this.pointBins=new Map();
        for (const p of this.getVisiblePoints()) this.pointExists(p.x,p.y);
        const axis = {fn:()=>0, name:'X轴'};
        for (const layer of layers) {
            if (layer.ellipse) continue; // 已解析求出两个坐标轴的全部交点
            const y = evaluate(layer.fn,0);
            if (Number.isFinite(y)) this.addAxisPoint(0,y,'Y轴交点');
        }
        layers.push(axis);

        const xMin = this.s2x(0), xMax = this.s2x(this.width);
        const radius=Math.max(Math.abs(xMin),Math.abs(xMax));
        const rate=Math.max(0,...layers.map(l=>l.fn.frequencyBound?.(radius)||0));
        // 频率可知时每个周期至少 16 个样本，另设总量上限以保证拖动响应。
        const n=Math.min(49151,Math.ceil(Math.max(1024,this.width*3,rate*(xMax-xMin)*8/Math.PI))+1);
        const step = (xMax - xMin) / n;
        if (!(step > 0) || !Number.isFinite(step)) return;
        const sampleX = Array.from({ length: n + 1 }, (_, k) => xMin + k * step);
        const samples = layers.map(l => sampleX.map(x => evaluate(l.fn, x)));

        for (let i = 0; i < layers.length; i++) {
            for (let j = i + 1; j < layers.length; j++) {
                if (layers[i].ellipse || layers[j].ellipse) continue;
                const f1 = layers[i].fn, f2 = layers[j].fn;
                // 先求外层零点，再分别反解内层正弦的两支，相切时合并。
                const n1=f1.nested,n2=f2.nested;
                const samePhase=n1 && n2 && n1.a===n2.a && n1.b===n2.b && n1.amplitude===n2.amplitude && n1.cosine!==n2.cosine;
                if ((layers[j]===axis && n1) || samePhase) {
                    const {a,b,amplitude,cosine}=f1.nested;
                    const left=a*xMin+b,right=a*xMax+b,tau=2*Math.PI;
                    const low=Math.min(left,right),high=Math.max(left,right);
                    const limit=Math.floor(Math.abs(amplitude)/Math.PI)+1;
                    if (limit*(1+(high-low)/tau)<12000 && Math.abs(low)<1e14 && Math.abs(high)<1e14) {
                        for(let k=-limit;k<=limit;k++) {
                            const target=(k+(samePhase ? .25 : cosine ? .5 : 0))*Math.PI/amplitude;
                            if (Math.abs(target)>1+1e-14) continue;
                            const u=Math.asin(Math.max(-1,Math.min(1,target)));
                            for(const phase of [u,Math.PI-u]) {
                                const first=Math.ceil((low-phase)/tau-1e-12);
                                const last=Math.floor((high-phase)/tau+1e-12);
                                for(let j=first;j<=last;j++) {
                                    const x=(phase+j*tau-b)/a;
                                    const y=evaluate(f1,x);
                                    if (!(Math.abs(y-evaluate(f2,x))<1e-7)) continue;
                                    if (!samePhase) this.addAxisPoint(x,0,'X轴交点');
                                    else if (!this.pointExists(x,y)) this.detectedIntersections.push({
                                        x,y,name:'曲线交点',label:'曲线交点',type:'intersection',style:'solid',color:'#facc15',
                                        latex:'\\left('+formatCoord(x)+','+formatCoord(y)+'\\right)'
                                    });
                                }
                            }
                        }
                        continue;
                    }
                }
                if (layers[j]===axis && f1.inverseWave) {
                    // x=0 附近有无限多个零点，只枚举屏幕还能分辨的部分。
                    const {a,cosine}=f1.inverseWave;
                    const max=Math.min(6000,Math.ceil(Math.sqrt(4*Math.abs(a)*this.view.sx/Math.PI)));
                    for (let k=-max;k<=max;k++) {
                        const root=a/((k+(cosine ? .5 : 0))*Math.PI);
                        if (root>=xMin && root<=xMax) this.addAxisPoint(root,0,'X轴交点');
                    }
                    continue;
                }
                // 对单一线性相位直接枚举零点，避免网格恰好与周期同步。
                if (layers[j]===axis && f1.wave) {
                    const {a,b,cosine}=f1.wave;
                    const offset=b-(cosine ? Math.PI/2 : 0);
                    const start=(a*xMin+offset)/Math.PI,end=(a*xMax+offset)/Math.PI;
                    const first=Math.ceil(Math.min(start,end)-1e-10),last=Math.floor(Math.max(start,end)+1e-10);
                    if (Number.isSafeInteger(first) && Number.isSafeInteger(last)) {
                        const stride=Math.max(1,Math.ceil((last-first+1)/12000));
                        for (let k=first;k<=last;k+=stride) {
                            const root=(k*Math.PI-offset)/a;
                            if (Math.abs(evaluate(f1,root))<1e-7) this.addAxisPoint(root,0,'X轴交点');
                        }
                        continue;
                    }
                }
                for (const k of [0,n]) {
                    const y=samples[i][k];
                    if (layers[j]===axis && Math.abs(y)<1e-11 && Math.abs(samples[i][k? n-1:1])>1e-6) this.addAxisPoint(sampleX[k],0,'X轴交点');
                }
                let prevDiff = samples[i][0] - samples[j][0];
                for (let k = 1; k <= n; k++) {
                    const diff = samples[i][k] - samples[j][k], leftDiff = prevDiff;
                    prevDiff = diff;
                    if (!Number.isFinite(leftDiff) || !Number.isFinite(diff) || (leftDiff === 0 && diff === 0)) continue;
                    let l = sampleX[k - 1], r = sampleX[k];
                    if (leftDiff !== 0 && diff !== 0 && (leftDiff < 0) === (diff < 0)) {
                        // 相切时差值不变号，在局部极小值附近缩小搜索区间。
                        const prev = samples[i][k-2]-samples[j][k-2];
                        if (prev*leftDiff<=0 || !(Math.abs(prev)>Math.abs(leftDiff) && Math.abs(diff)>=Math.abs(leftDiff))) continue;
                        l = sampleX[k-2];
                        const distance = x=>Math.abs(evaluate(f1,x)-evaluate(f2,x));
                        for (let t=0;t<52;t++) {
                            const a=l+(r-l)/3, b=r-(r-l)/3;
                            if (distance(a)<distance(b)) r=b; else l=a;
                        }
                        l = r = (l+r)/2;
                        if (!(distance(l)<Math.min(1e-10,Math.abs(leftDiff)*1e-5))) continue;
                    } else if (leftDiff === 0) r = l;
                    else if (diff === 0) l = r;
                    for (let t = 0; t < 48 && l < r; t++) {
                        const mid = l + (r - l) / 2;
                        const md = evaluate(f1, mid) - evaluate(f2, mid);
                        if (!Number.isFinite(md)) { l = r = NaN; break; }
                        if (md === 0) { l = r = mid; break; }
                        if ((md < 0) === (leftDiff < 0)) l = mid; else r = mid;
                    }
                    if (!Number.isFinite(l)) continue;
                    const rx = l + (r - l) / 2, ry = evaluate(f1, rx), otherY = evaluate(f2, rx);
                    // A sign change alone can be a discontinuity, not an intersection.
                    if (!Number.isFinite(ry) || !Number.isFinite(otherY) || Math.abs(ry) >= 1e6 || Math.abs(ry - otherY) > 1e-8*(1+Math.abs(ry))) continue;
                    // 跳变的左右极限不会随二分区间一起趋零。
                    const residual=Math.abs(ry-otherY);
                    if (residual>0 && residual>.001*Math.max(Math.abs(leftDiff),Math.abs(diff))) continue;
                    if (layers[j] === axis) {
                        this.addAxisPoint(rx,0,'X轴交点');
                        continue;
                    }
                    if (this.pointExists(rx,ry)) continue;
                    const n1 = layers[i].name || layers[i].label, n2 = layers[j].name || layers[j].label;
                    this.detectedIntersections.push({
                        x: rx, y: ry, label: `交点 (${n1} ∩ ${n2})`, name: '曲线交点',
                        latex: `\\left(${formatCoord(rx)}, ${formatCoord(ry)}\\right)`, note: `${n1} ∩ ${n2}`,
                        type: 'intersection', style: 'solid', color: '#facc15'
                    });
                }
            }
        }
    }

    // ---------- 悬停与提示 ----------
    placeTip(px, py) {
        const tw = this.tooltip.offsetWidth || 180, th = this.tooltip.offsetHeight || 60;
        let left = px + 16, top = py - th / 2;
        if (left + tw > this.width - 10) left = px - tw - 16;
        left = Math.max(10, left);
        top = Math.min(Math.max(10, top), this.height - th - 10);
        this.tooltip.style.left = `${left}px`;
        this.tooltip.style.top = `${top}px`;
    }

    showPointTip(points) {
        const p0 = points[0];
        const items = points.map(p => {
            const parsed = p.latex ? { name: p.name, latex: p.latex, note: p.note } : parseMathString(p.label);
            const note = p.note || parsed.note;
            return `<div class="gr-tip-item">
                <div class="gr-tip-head"><span class="gr-dot" style="background:${this.tint(p.color)}"></span>${escapeHtml(parsed.name || p.name || '特征点')}</div>
                ${parsed.latex ? `<div class="gr-tip-math">${renderMath(parsed.latex)}</div>` : ''}
                ${note ? `<div class="gr-tip-note">${escapeHtml(note)}</div>` : ''}</div>`;
        }).join('');
        this.tooltip.innerHTML = `${items}<div class="gr-tip-xy"><span>x <b>${formatCoord(p0.x)}</b></span><span>y <b>${formatCoord(p0.y)}</b></span></div>`;
        this.tooltip.style.display = 'block';
        this.placeTip(this.x2s(p0.x), this.y2s(p0.y));
    }

    findTouchPoints(e) {
        const rect = this.canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
        if (sx < 0 || sx > this.width || sy < 0 || sy > this.height) return null;
        const candidates = this.getVisiblePoints().map(point => ({
            point, x: this.x2s(point.x), y: this.y2s(point.y)
        })).filter(p => p.x >= 0 && p.x <= this.width && p.y >= 0 && p.y <= this.height);
        let nearest = null, distance = TOUCH_POINT_RADIUS;
        for (const p of candidates) {
            const d = Math.hypot(p.x - sx, p.y - sy);
            if (d <= distance && (!nearest || d < distance)) {
                nearest = p;
                distance = d;
            }
        }
        if (!nearest) return null;
        // A key point and an intersection can occupy the same marker.
        const coincident = candidates.filter(p => p !== nearest && Math.hypot(p.x - nearest.x, p.y - nearest.y) <= 1);
        return [nearest.point, ...coincident.map(p => p.point)];
    }

    setTouchPointTip(points) {
        this.selectedTouchPoints = points;
        this.hoveredPoint = null; this.hoveredCurve = null;
        this.canvas.classList.remove('is-pointer', 'is-cross');
        this.readout.classList.remove('on');
        if (points) this.showPointTip(points);
        else this.tooltip.style.display = 'none';
    }

    handleHover(e) {
        if (this.isDragging) return;
        this.selectedTouchPoints = null;
        const rect = this.canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
        const cls = this.canvas.classList;

        this.readout.innerHTML = `x <b>${formatCoord(this.s2x(sx))}</b>　y <b>${formatCoord(this.s2y(sy))}</b>`;
        this.readout.classList.add('on');

        // 1) 吸附特征点
        const near = this.getVisiblePoints().filter(p => Math.hypot(this.x2s(p.x) - sx, this.y2s(p.y) - sy) <= 10);
        if (near.length) {
            this.hoveredPoint = near; this.hoveredCurve = null;
            cls.add('is-pointer'); cls.remove('is-cross');
            this.showPointTip(near);
            this.requestRender();
            return;
        }

        // 2) 吸附曲线
        const mx = this.s2x(sx);
        let best = null, bestD = 11;
        for (const layer of (this.plotData.layers || [])) {
            if (layer.visible === false || typeof layer.fn !== 'function' || layer.vline !== undefined || layer.guide) continue;
            for (const y of layer.values?.(mx) ?? [evaluate(layer.fn,mx)]) {
                const d = Math.abs(this.y2s(y) - sy);
                if (d < bestD) { bestD = d; best = { layer, x: mx, y }; }
            }
        }
        if (best) {
            this.hoveredPoint = null; this.hoveredCurve = best;
            cls.add('is-cross'); cls.remove('is-pointer');
            const layer = best.layer;
            const parsed = layer.latex ? { name: layer.name, latex: layer.latex } : parseMathString(layer.label);
            this.tooltip.innerHTML = `
                <div class="gr-tip-head"><span class="gr-dot" style="background:${this.tint(layer.color)}"></span>${escapeHtml(parsed.name || '函数曲线')}</div>
                <div class="gr-tip-math">${parsed.latex ? renderMath(parsed.latex) : escapeHtml(layer.label || '')}</div>
                <div class="gr-tip-xy"><span>x <b>${formatCoord(best.x)}</b></span><span>y <b>${formatCoord(best.y)}</b></span></div>`;
            this.tooltip.style.display = 'block';
            this.placeTip(sx, this.y2s(best.y));
        } else {
            this.hoveredPoint = null; this.hoveredCurve = null;
            cls.remove('is-pointer', 'is-cross');
            this.tooltip.style.display = 'none';
        }
        this.requestRender();
    }

    // ---------- 绘制 ----------
    render(now) {
        const ctx = this.ctx;
        if (!this.width) return;
        if (this.selectedTouchPoints) {
            const point = this.selectedTouchPoints[0];
            const px = this.x2s(point.x), py = this.y2s(point.y);
            if (px < 0 || px > this.width || py < 0 || py > this.height) this.setTouchPointTip(null);
            else this.placeTip(px, py);
        }
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        ctx.clearRect(0, 0, this.width, this.height);

        let t = 1;
        if (this.reveal) t = easeOutCubic(Math.max(0, Math.min(1, ((now ?? performance.now()) - this.reveal.t0) / this.reveal.dur)));

        this.drawGrid();
        this.drawAreas(t);
        this.drawGuides();
        this.drawLayers(t);
        this.drawProbe();
        this.drawPoints(t);
        this.drawPointLabels(t);
    }

    drawProbe() {
        if (!Number.isFinite(this.probeX)) return;
        const x = this.x2s(this.probeX);
        if (x < 0 || x > this.width) return;
        const ctx = this.ctx;
        ctx.save();
        ctx.strokeStyle = this.ink.probe;
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, this.height);
        ctx.stroke();
        ctx.setLineDash([]);
        for (const layer of this.plotData.layers) {
            if (layer.visible === false || typeof layer.fn !== 'function') continue;
            for (const value of layer.values?.(this.probeX) ?? [evaluate(layer.fn,this.probeX)]) {
                const y = this.y2s(value);
                if (!Number.isFinite(y) || y < 0 || y > this.height) continue;
                ctx.fillStyle = this.tint(layer.color);
                ctx.lineWidth = 2;
                ctx.strokeStyle = this.ink.bg;
                ctx.beginPath();
                ctx.arc(x, y, 5, 0, 2 * Math.PI);
                ctx.fill();
                ctx.stroke();
            }
        }
        ctx.restore();
    }

    overlayRects() {
        const rects = [];
        const bounds = this.canvas.getBoundingClientRect();
        const overlays = [...(this.legendContainer?.children || []), this.tools];
        if (this.readout?.classList.contains('on')) overlays.push(this.readout);
        for (const overlay of overlays) {
            if (!overlay) continue;
            const rect = overlay.getBoundingClientRect();
            rects.push({x:rect.left-bounds.left-4,y:rect.top-bounds.top-4,w:rect.width+8,h:rect.height+8});
        }
        return rects;
    }

    halo(text, x, y) {
        const ctx = this.ctx;
        const w = ctx.measureText(text).width, h = 15;
        const left = x - (ctx.textAlign === 'right' ? w : ctx.textAlign === 'center' ? w/2 : 0);
        const top = y - (ctx.textBaseline === 'bottom' ? h : ctx.textBaseline === 'middle' ? h/2 : 0);
        if (this.labelRects.some(r => left < r.x + r.w && left + w > r.x && top < r.y + r.h && top + h > r.y)) return;
        ctx.lineJoin = 'round';
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = this.ink.bg;
        ctx.strokeText(text, x, y);
        ctx.fillText(text, x, y);
        this.labelRects.push({x:left-2, y:top-2, w:w+4, h:h+4});
    }

    drawGrid() {
        const ctx = this.ctx, W = this.width, H = this.height;
        const xMin = this.s2x(0), xMax = this.s2x(W), yMin = this.s2y(H), yMax = this.s2y(0);
        const stepX = niceStep(70 / this.view.sx), stepY = niceStep(56 / this.view.sy);

        const lines = (minor) => {
            ctx.beginPath();
            const sxs = minor ? stepX / 5 : stepX, sys = minor ? stepY / 5 : stepY;
            if (minor && (sxs * this.view.sx < 11 || sys * this.view.sy < 11)) return false;
            for (let x = Math.floor(xMin / sxs) * sxs; x <= xMax; x += sxs) {
                if (minor && Math.abs(x / stepX - Math.round(x / stepX)) < 1e-6) continue;
                const px = Math.round(this.x2s(x)) + 0.5; ctx.moveTo(px, 0); ctx.lineTo(px, H);
            }
            for (let y = Math.floor(yMin / sys) * sys; y <= yMax; y += sys) {
                if (minor && Math.abs(y / stepY - Math.round(y / stepY)) < 1e-6) continue;
                const py = Math.round(this.y2s(y)) + 0.5; ctx.moveTo(0, py); ctx.lineTo(W, py);
            }
            return true;
        };
        ctx.lineWidth = 1;
        ctx.strokeStyle = this.ink.minor;
        if (!this.hideGrid && lines(true)) ctx.stroke();
        ctx.strokeStyle = this.ink.major;
        if (!this.hideGrid) { lines(false); ctx.stroke(); }

        // 坐标轴
        const ox = this.x2s(0), oy = this.y2s(0);
        this.labelRects = this.overlayRects();
        const axisTop = this.labelRects.reduce((top, r) =>
            r.y < H / 3 && r.x < ox + 19 && r.x + r.w > ox + 9 ? Math.max(top, r.y + r.h + 3) : top, 8);
        const axisColor = this.ink.axis;
        ctx.strokeStyle = axisColor; ctx.fillStyle = axisColor; ctx.lineWidth = 1.2;
        const xAxisVisible = oy >= 0 && oy <= H, yAxisVisible = ox >= 0 && ox <= W;
        ctx.beginPath();
        if (xAxisVisible) { ctx.moveTo(0, oy); ctx.lineTo(W - 2, oy); }
        if (yAxisVisible) { ctx.moveTo(ox, H); ctx.lineTo(ox, 2); }
        ctx.stroke();
        const arrow = (x, y, dx, dy) => {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x - dx * 9 - dy * 4, y - dy * 9 + dx * 4);
            ctx.lineTo(x - dx * 9 + dy * 4, y - dy * 9 - dx * 4);
            ctx.closePath(); ctx.fill();
        };
        if (xAxisVisible) arrow(W - 1, oy, 1, 0);
        if (yAxisVisible) arrow(ox, 1, 0, -1);

        // 刻度与数字
        ctx.font = `500 12px ${this.fontFamily}`;
        ctx.fillStyle = this.ink.tick;
        ctx.strokeStyle = this.ink.axis;
        ctx.lineWidth = 1;
        const labelY = xAxisVisible ? Math.min(oy + 7, H - 16) : (oy < 0 ? 7 : H - 16);
        const above = xAxisVisible && oy + 7 > H - 16;
        ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        const tickPath = new Path2D();
        for (let x = Math.floor(xMin / stepX) * stepX; x <= xMax; x += stepX) {
            const px = this.x2s(x);
            if (px < 14 || px > W - 14) continue;
            if (Math.abs(x) < stepX * 1e-6) continue;
            if (xAxisVisible) { tickPath.moveTo(Math.round(px) + 0.5, oy - 3); tickPath.lineTo(Math.round(px) + 0.5, oy + 3); }
            this.halo(formatTick(x, stepX), px, above ? oy - 20 : labelY);
        }
        ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
        const labelX = yAxisVisible ? Math.max(ox - 8, 34) : (ox < 0 ? 34 : W - 8);
        const leftSide = !(yAxisVisible && ox - 8 < 34);
        for (let y = Math.floor(yMin / stepY) * stepY; y <= yMax; y += stepY) {
            const py = this.y2s(y);
            if (py < 12 || py > H - 12) continue;
            if (Math.abs(y) < stepY * 1e-6) continue;
            if (yAxisVisible) { tickPath.moveTo(ox - 3, Math.round(py) + 0.5); tickPath.lineTo(ox + 3, Math.round(py) + 0.5); }
            if (!leftSide) ctx.textAlign = 'left';
            this.halo(formatTick(y, stepY), leftSide ? labelX : ox + 8, py);
        }
        ctx.strokeStyle = this.ink.axis;
        ctx.lineWidth = 1;
        ctx.stroke(tickPath);

        // 原点 0 与轴名
        if (xAxisVisible && yAxisVisible) {
            ctx.textAlign = 'right'; ctx.textBaseline = 'top';
            this.halo('0', ox - 7, oy + 6);
        }
        ctx.font = `italic 500 16px Georgia, serif`;
        ctx.fillStyle = this.ink.text;
        if (xAxisVisible) { ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; this.halo('x', W - 14, oy - 8); }
        if (yAxisVisible) { ctx.textAlign = 'left'; ctx.textBaseline = 'top'; this.halo('y', ox + 9, axisTop); }
    }

    drawAreas(t) {
        const areas = this.plotData.areas;
        if (!areas || !areas.length) return;
        const ctx = this.ctx;

        areas.forEach(area => {
            if (area.layerId && !this.isLayerVisible(area.layerId)) return;
            const fromX = Math.max(area.from, this.s2x(0)), toX = Math.min(area.to, this.s2x(this.width));
            if (!(fromX < toX)) return;
            const n = this.isDragging ? 40 : 160, dx = (toX - fromX) / n;
            const top = (x) => { try { const v = area.topFn(x); return isFinite(v) ? v : 0; } catch (e) { return 0; } };
            const bot = (x) => { try { const v = area.bottomFn ? area.bottomFn(x) : 0; return isFinite(v) ? v : 0; } catch (e) { return 0; } };

            ctx.save();
            ctx.globalAlpha = t;
            const layer = this.plotData.layers.find(l => l.id === area.layerId);
            const base = layer ? this.tint(layer.color) : area.color || this.tint();
            const m = base.match(/rgba?\(([^)]+)\)/);
            const alpha = m && m[1].split(',')[3] ? parseFloat(m[1].split(',')[3]) : 0.25;
            const grad = ctx.createLinearGradient(0, 0, 0, this.height);
            grad.addColorStop(0, withAlpha(base, Math.min(0.5, alpha * 1.5)));
            grad.addColorStop(1, withAlpha(base, alpha * 0.55));
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(this.x2s(fromX), this.y2s(bot(fromX)));
            for (let i = 0; i <= n; i++) { const x = fromX + dx * i; ctx.lineTo(this.x2s(x), this.y2s(top(x))); }
            for (let i = n; i >= 0; i--) { const x = fromX + dx * i; ctx.lineTo(this.x2s(x), this.y2s(bot(x))); }
            ctx.closePath();
            ctx.fill();

            // 积分区间边界：虚线
            ctx.setLineDash([3, 4]);
            ctx.strokeStyle = withAlpha(base, 0.55);
            ctx.lineWidth = 1;
            ctx.beginPath();
            [area.from, area.to].forEach(bx => {
                if (!isFinite(bx) || Math.abs(bx) > 1e4) return;
                const px = Math.round(this.x2s(bx)) + 0.5;
                if (px < 0 || px > this.width) return;
                ctx.moveTo(px, this.y2s(bot(bx))); ctx.lineTo(px, this.y2s(top(bx)));
            });
            ctx.stroke();
            ctx.restore();
        });
    }

    /** 渐近线与参考线（layer.vline = x 值 / layer.hline = y 值） */
    drawGuides() {
        const ctx = this.ctx;
        (this.plotData.layers || []).forEach(layer => {
            if (layer.visible === false) return;
            const hasV = isFinite(layer.vline), hasH = isFinite(layer.hline);
            if (!hasV && !hasH) return;
            ctx.save();
            ctx.setLineDash(layer.dash || [7, 6]);
            ctx.strokeStyle = withAlpha(this.tint(layer.color), 0.75);
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            if (hasV) { const px = Math.round(this.x2s(layer.vline)) + 0.5; ctx.moveTo(px, 0); ctx.lineTo(px, this.height); }
            if (hasH) { const py = Math.round(this.y2s(layer.hline)) + 0.5; ctx.moveTo(0, py); ctx.lineTo(this.width, py); }
            ctx.stroke();
            ctx.restore();
        });
    }

    drawLayers(t) {
        const layers = this.plotData.layers;
        if (!layers || !layers.length) return;
        const ctx = this.ctx;
        const quick = this.isDragging || !!this.viewAnim || !!this.pinch || this.wheelActive;
        const pixelStep = quick ? 4 : 1.25;
        const { cx, cy, sx, sy } = this.view;
        const viewport = [this.width, this.height, cx, cy, sx, sy, pixelStep].join(':');
        if (viewport !== this.pathsViewport) {
            this.pathsViewport = viewport;
            this.layerPaths = new WeakMap();
        }

        ctx.save();
        if (t < 1) { ctx.beginPath(); ctx.rect(0, 0, this.width * t, this.height); ctx.clip(); }
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';

        layers.forEach(layer => {
            if (layer.visible === false || typeof layer.fn !== 'function' || layer.vline !== undefined) return;
            const fn = layer.fn;
            if (fn.wave && 2*Math.PI*sx/Math.abs(fn.wave.a)<2 && ctx.fillRect) {
                // 一个周期已小于两个像素，显示真实振幅范围，避免画出伪低频曲线。
                ctx.fillStyle=withAlpha(this.tint(layer.color),.28);
                ctx.fillRect(0,this.y2s(1),this.width,2*sy);
                return;
            }
            if (fn.inverseWave && ctx.fillRect) {
                const half=Math.sqrt(Math.abs(fn.inverseWave.a)*sx*.25/Math.PI);
                ctx.fillStyle=withAlpha(this.tint(layer.color),.28);
                ctx.fillRect(this.x2s(0)-half,this.y2s(1),2*half,2*sy);
            }
            let cached = this.layerPaths.get(layer);
            if (cached?.fn !== fn) {
                const sample = (screenX) => {
                    const x=this.s2x(screenX);
                    if (fn.inverseWave && Math.PI*x*x*sx<Math.abs(fn.inverseWave.a)*.25) return NaN;
                    const screenY = this.y2s(evaluate(fn,x));
                    return Math.abs(screenY) <= 1e5 ? screenY : NaN;
                };
                if (layer.ellipse) {
                    const {cx,cy,h,k,m} = layer.ellipse;
                    const circle = new Path2D(), path = new Path2D();
                    circle.arc(0,0,1,0,2*Math.PI);
                    circle.closePath();
                    path.addPath(circle,new DOMMatrix([sx*h,-sy*m*h,0,-sy*k,this.x2s(cx),this.y2s(cy)]));
                    cached = {fn,path};
                } else {
                    const radius=Math.max(Math.abs(this.s2x(0)),Math.abs(this.s2x(this.width)));
                    const rate=fn.frequencyBound?.(radius)||0;
                    const period=2*Math.PI*sx/rate;
                    const step=Math.max(this.width/(quick?7000:24000),Math.min(fn.inverseWave ? .2 : pixelStep,period/(quick?8:16)));
                    cached={fn,path:sampleCurvePath(this.width,step,sample,quick),period};
                }
                this.layerPaths.set(layer, cached);
            }
            const path = cached.path;
            const focused = this.hoveredCurve && this.hoveredCurve.layer === layer;
            const width = Math.min(layer.lineWidth || 2.4,Math.max(.8,(cached.period??Infinity)/7)) + (focused ? 0.8 : 0);
            ctx.setLineDash(layer.dash || []);
            if (!quick && !layer.guide && !(cached.period<16)) {          // 柔和的外发光
                ctx.strokeStyle = withAlpha(this.tint(layer.color), focused ? 0.16 : 0.07);
                ctx.lineWidth = width + 4;
                ctx.stroke(path);
            }
            ctx.strokeStyle = this.tint(layer.color);
            ctx.lineWidth = width;
            ctx.stroke(path);
        });
        ctx.setLineDash([]);
        ctx.restore();
    }

    // 保留完整命中表。密集区只隐藏重叠圆点，放大后自动恢复。
    markerPoints() {
        const points=this.getVisiblePoints();
        if (points.length<12) return points;
        const occupied=new Set();
        const dense=points.filter(p=>p.name==='X轴交点' && Math.abs(this.x2s(p.x)-this.width/2)<this.width/2).length>this.width/7;
        return points.filter(p=>{
            const x=this.x2s(p.x),y=this.y2s(p.y);
            if (x<0 || x>this.width || y<0 || y>this.height) return false;
            if (dense && p.name==='X轴交点' && !p.layerId && Math.abs(p.x)>1e-12) return false;
            const key=Math.floor(x/16)+','+Math.floor(y/16);
            if (occupied.has(key)) return false;
            occupied.add(key);
            return true;
        });
    }

    drawPoints(t) {
        const ctx = this.ctx;
        const pts = this.markerPoints();
        ctx.save();
        ctx.globalAlpha = Math.min(1, t * 1.4);
        pts.forEach(p => {
            const sx = this.x2s(p.x), sy = this.y2s(p.y);
            if (sx < -20 || sx > this.width + 20 || sy < -20 || sy > this.height + 20) return;
            const highlighted = this.selectedTouchPoints || this.hoveredPoint;
            const hovered = highlighted?.some(h => Math.hypot(h.x - p.x, h.y - p.y) < 1e-5);
            const r = hovered ? 6 : 4.8;
            const color = this.tint(p.color);

            ctx.fillStyle = withAlpha(color, hovered ? 0.24 : 0.11);
            ctx.beginPath(); ctx.arc(sx, sy, r + (hovered ? 6 : 4.5), 0, Math.PI * 2); ctx.fill();

            ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2);
            if (p.style === 'hollow') {
                ctx.fillStyle = this.ink.bg; ctx.fill();
                ctx.strokeStyle = color; ctx.lineWidth = 2.4; ctx.stroke();
            } else {
                ctx.fillStyle = color; ctx.fill();
                ctx.strokeStyle = this.ink.bg; ctx.lineWidth = 2; ctx.stroke();
            }
        });

        if (this.hoveredCurve && !this.hoveredPoint) {
            const hc = this.hoveredCurve, sx = this.x2s(hc.x), sy = this.y2s(hc.y);
            ctx.fillStyle = withAlpha(this.tint(hc.layer.color), 0.18);
            ctx.beginPath(); ctx.arc(sx, sy, 10, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
            ctx.fillStyle = this.tint(hc.layer.color); ctx.fill();
            ctx.strokeStyle = this.ink.bg; ctx.lineWidth = 1.8; ctx.stroke();
        }
        ctx.restore();
    }

    /** 在特征点旁标注坐标；自动避让，点太多时不标注 */
    drawPointLabels(t) {
        if (t < 1 || this.isDragging || this.viewAnim) return;
        const pts = this.markerPoints();
        const shown = pts.map(p => ({ p, sx: this.x2s(p.x), sy: this.y2s(p.y) }))
            .filter(o => o.sx > 8 && o.sx < this.width - 8 && o.sy > 8 && o.sy < this.height - 8);
        if (!shown.length) return;

        const ctx = this.ctx;
        ctx.font = `500 11px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
        ctx.textBaseline = 'middle';
        const taken = this.labelRects.slice();
        for (const { sx, sy } of shown) taken.push({ x:sx - 8, y:sy - 8, w:16, h:16 });
        const marked = [];
        const labelLimit=shown.length>12 ? Math.max(2,Math.floor(this.width/135)) : 9;
        if (shown.length>12) {
            // 让密集点的坐标标注分布在整个视窗，而非只集中在左端。
            const ordered=shown.slice().sort((a,b)=>a.sx-b.sx);
            const chosen=Array.from({length:labelLimit},(_,i)=>ordered[Math.floor((i+.5)*ordered.length/labelLimit)]);
            shown.splice(0,shown.length,...chosen);
        }
        shown.forEach(({ p, sx, sy }) => {
            if (marked.length >= labelLimit || marked.some(q=>Math.hypot(q.sx-sx,q.sy-sy)<2)) return;
            marked.push({sx,sy});
            const text = `(${formatCoord(p.x)}, ${formatCoord(p.y)})`;
            const w = ctx.measureText(text).width + 14, h = 22;
            const [near, far] = sx < this.width / 2 - 5 ? [-w-10, 10] : [10, -w-10];
            const [first, second] = sy <= this.height / 2 ? [-29, 8] : [8, -29];
            const tries = [[near, first], [near, second], [far, first], [far, second], [-w/2, -35], [-w/2, 13]];
            for (const [dx, dy] of tries) {
                const rect = { x: sx + dx, y: sy + dy, w, h };
                if (rect.x < 4 || rect.x + w > this.width - 4 || rect.y < 4 || rect.y + h > this.height - 4) continue;
                if (taken.some(r => rect.x < r.x + r.w && rect.x + rect.w > r.x && rect.y < r.y + r.h && rect.y + rect.h > r.y)) continue;
                taken.push(rect);
                ctx.fillStyle = withAlpha(this.ink.label, 0.96);
                ctx.beginPath();
                if (ctx.roundRect) ctx.roundRect(rect.x, rect.y, w, h, 5); else ctx.rect(rect.x, rect.y, w, h);
                ctx.fill();
                ctx.strokeStyle = withAlpha(this.tint(p.color), 0.32);
                ctx.lineWidth = 1; ctx.stroke();
                ctx.fillStyle = this.ink.text; ctx.textAlign = 'left';
                ctx.fillText(text, rect.x + 7, rect.y + h / 2 + 0.5);
                break;
            }
        });
    }
}
