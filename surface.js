// 正交投影。采样只在函数变化时执行，交互时只更新观察角度。
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const colors = [[87,49,202], [82,67,239], [60,97,252], [32,157,252], [54,212,232], [98,239,211]];
function tint(height, shade) {
    const p = clamp(height, 0, 1) * (colors.length - 1);
    const i = Math.min(Math.floor(p), colors.length - 2);
    return 'rgb(' + colors[i].map((v, c) => Math.round((v + (colors[i+1][c]-v)*(p-i))*shade)).join(',') + ')';
}
const distance = ([a,b]) => Math.hypot(a.x-b.x,a.y-b.y);
const N = 72;

export class SurfacePlot {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.grid = true;
        this.play = document.getElementById('rotate3');
        this.play.onclick = () => this.spin(!this.playing);
        document.getElementById('zoomIn3').onclick = () => this.zoom(1.18);
        document.getElementById('zoomOut3').onclick = () => this.zoom(1/1.18);
        document.getElementById('reset3').onclick = () => this.reset();
        new ResizeObserver(() => this.update()).observe(canvas);
        const pointers = new Map();
        canvas.onpointerdown = e => {
            if (e.button !== 0) return;
            canvas.setPointerCapture(e.pointerId);
            pointers.set(e.pointerId, e);
            this.spin(false);
            canvas.classList.add('grabbing');
        };
        canvas.onpointermove = e => {
            if (!pointers.has(e.pointerId)) return;
            const last = pointers.get(e.pointerId);
            const before = pointers.size===2 && distance([...pointers.values()]);
            pointers.set(e.pointerId,e);
            if (before) this.zoom(distance([...pointers.values()])/before);
            if (pointers.size===1) {
                this.angle += (e.clientX-last.clientX)*.009;
                this.tilt = clamp(this.tilt+(e.clientY-last.clientY)*.006,.08,1.48);
                this.update();
            }
        };
        canvas.onlostpointercapture = e => {
            pointers.delete(e.pointerId);
            if (!pointers.size) canvas.classList.remove('grabbing');
        };
        canvas.addEventListener('wheel', e => {
            if (e.ctrlKey || e.metaKey) return;
            e.preventDefault();
            this.zoom(Math.exp(-clamp(e.deltaY,-120,120)*.0016));
        }, { passive:false });
        canvas.onkeydown = e => {
            if (e.key==='Home') this.reset();
            else if (['+','='].includes(e.key)) this.zoom(1.18);
            else if (e.key==='-') this.zoom(1/1.18);
            else if (e.key==='ArrowLeft') this.angle-=.1;
            else if (e.key==='ArrowRight') this.angle+=.1;
            else if (e.key==='ArrowDown') this.tilt=clamp(this.tilt+.09,.08,1.48);
            else if (e.key==='ArrowUp') this.tilt=clamp(this.tilt-.09,.08,1.48);
            else return;
            e.preventDefault();
            this.update();
        };
    }

    zoom(factor) {
        this.scale = clamp(this.scale*factor,.5,4);
        this.update();
    }
    spin(play) {
        this.playing=play;
        this.play.setAttribute('aria-pressed',play);
        this.play.title = play ? '停止旋转' : '自动旋转';
        this.play.setAttribute('aria-label',this.play.title);
        this.lastTime=performance.now();
        this.update();
    }
    reset() {
        this.angle=.62;
        this.tilt=.51;
        this.scale=1;
        this.spin(false);
    }
    setData(fn) {
        if (this.fn===fn) return;
        this.fn=fn;
        this.reset();
        this.mesh=[];
        this.vertices=[];
        if (!fn) return;
        const data = [], radius = Math.PI;
        for (let i=0;i<=N;i++) {
            const x=radius*(2*i/N-1);
            for (let j=0;j<=N;j++) {
                const y=radius*(2*j/N-1);
                data.push({x,y,z:fn(x,y)});
            }
        }
        const levels=data.map(p=>p.z).filter(Number.isFinite).sort((a,b)=>a-b);
        if (!levels.length) return;
        // 把小比例的孤立极值留在视口外，避免单个发散点压扁整张曲面。
        this.min=levels[Math.floor(levels.length*.01)];
        this.max=levels[Math.floor(levels.length*.99)];
        const span=this.max-this.min || 1;
        this.mid=this.max/2+this.min/2;
        this.zScale=3.25/span;
        if (!Number.isFinite(span) || !Number.isFinite(this.zScale)) return;
        for (let i=0;i<N;i++) for (let j=0;j<N;j++) {
            const k=i*(N+1)+j;
            const corners=[data[k],data[k+N+1],data[k+N+2],data[k+1]];
            if (corners.some(p=>!Number.isFinite(p.z) || Math.abs(p.z-this.mid)>span*.84)) continue;
            const [a,b,c,d]=corners;
            if (Math.max(...corners.map(p=>p.z))-Math.min(...corners.map(p=>p.z))>span*.35) continue;
            const z=a.z/4+b.z/4+c.z/4+d.z/4;
            const slope=((b.z-a.z)*.35+(d.z-a.z)*.65)/span*N;
            this.mesh.push({corners,fill:tint((z-this.mid)/span+.5,clamp(1+slope*.045,.68,1.08))});
        }
        this.vertices=data;
    }
    update() {
        if (this.pending) return;
        this.pending=requestAnimationFrame(t=>{
            this.pending=0;
            if (!this.fn || !this.canvas.clientWidth) return;
            if (this.playing) {
                this.angle+=Math.min(60,t-this.lastTime)*.00028;
                this.lastTime=t;
                this.update();
            }
            this.draw();
        });
    }
    draw() {
        const {canvas,ctx}=this, w=canvas.clientWidth,h=canvas.clientHeight;
        const dpr=Math.min(2.5,Math.max(1.5,devicePixelRatio));
        if (canvas.width!==Math.round(w*dpr) || canvas.height!==Math.round(h*dpr)) {
            canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
        }
        ctx.setTransform(dpr,0,0,dpr,0,0);
        ctx.clearRect(0,0,w,h);
        const dark=document.documentElement.dataset.theme==='dark';
        const ink=dark?'#d0d8f6':'#61708c';
        if (!this.mesh.length) {
            ctx.fillStyle=ink;ctx.textAlign='center';ctx.font='14px sans-serif';
            ctx.fillText('当前范围内没有可绘制的曲面',w/2,h/2);
            return;
        }
        const ca=Math.cos(this.angle),sa=Math.sin(this.angle),ct=Math.cos(this.tilt),st=Math.sin(this.tilt);
        const unit=Math.min(w/10.6,Math.max(h-(w<390?86:78),h*.6)/8.6)*this.scale;
        const ox=w/2,oy=h*.47;
        const point=(x,y,z)=>[ox+(x*ca-y*sa)*unit,oy+((x*sa+y*ca)*st-z*ct)*unit];
        const line=(a,b)=>{ ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); };
        const floor=-2.05;
        ctx.lineWidth=.85;
        if (this.grid) {
            ctx.strokeStyle=dark?'rgba(165,190,235,.17)':'rgba(130,150,197,.27)';
            for (let i=-4;i<=4;i+=.5) {
                line(point(-4,i,floor),point(4,i,floor));
                line(point(i,-4,floor),point(i,4,floor));
            }
        }
        ctx.save();
        ctx.translate(ox,oy-floor*ct*unit);
        ctx.scale(unit,unit*st);
        const shadow=ctx.createRadialGradient(0,0,0,0,0,4.4);
        shadow.addColorStop(0,'rgba(79,76,215,.24)');shadow.addColorStop(1,'rgba(79,76,215,0)');
        ctx.fillStyle=shadow;ctx.fillRect(-4.4,-4.4,8.8,8.8);
        ctx.restore();
        ctx.fillStyle=ink;
        ctx.textBaseline='middle';ctx.textAlign='center';
        ctx.strokeStyle=dark?'#8595b9':'#94a4c0';
        ctx.lineWidth=1.1;
        const axis=(a,b,name)=>{
            line(a,b);
            const theta=Math.atan2(b[1]-a[1],b[0]-a[0]);
            const dx=Math.cos(theta),dy=Math.sin(theta);
            ctx.beginPath();
            ctx.moveTo(...b);
            ctx.lineTo(b[0]-7*dx+3*dy,b[1]-7*dy-3*dx);
            ctx.lineTo(b[0]-7*dx-3*dy,b[1]-7*dy+3*dx);
            ctx.fill();
            ctx.font='italic 600 16px Georgia, serif';
            ctx.fillText(name,b[0]+dx*11,b[1]+dy*11);
        };
        axis(point(-4,0,floor),point(4.85,0,floor),'x');
        axis(point(0,-4,floor),point(0,4.85,floor),'y');
        const top = Math.min(4.2,Math.max(3.35,(oy-62)/(unit*ct)));
        axis(point(0,0,floor),point(0,0,top),'z');
        ctx.font='11px system-ui';
        for (const k of [-3,-2,-1,1,2,3]) {
            for (const [x,y] of [[k,0],[0,k]]) {
                const [a,b]=point(x,y,floor);
                ctx.fillText(k,a,b+11);
            }
        }
        const stride=Math.pow(10,Math.floor(Math.log10((this.max-this.min)||1)));
        for (let i=-4;i<=4;i++) {
            const z=(Math.round(this.mid/stride)+i)*stride;
            const height=(z-this.mid)*this.zScale;
            if (height<floor || height>2.95) continue;
            const [a,b]=point(0,0,height);
            line([a-3,b],[a+3,b]);ctx.fillText(Number(z.toPrecision(4)),a-13,b);
        }
        for (const p of this.vertices) {
            p.depth=p.x*sa+p.y*ca;
            p.px=ox+(p.x*ca-p.y*sa)*unit;
            p.py=oy+(p.depth*st-(p.z-this.mid)*this.zScale*ct)*unit;
        }
        // 矩形网格在平行投影下按水平深度从远到近绘制。
        this.mesh.sort((a,b)=>a.corners[0].depth-b.corners[0].depth);
        ctx.lineJoin='round';
        const wire=dark?'rgba(222,248,255,.36)':'rgba(246,253,255,.45)';
        for (const {corners:[a,b,c,d],fill} of this.mesh) {
            ctx.fillStyle=ctx.strokeStyle=fill;
            ctx.lineWidth=1.1;
            ctx.beginPath();ctx.moveTo(a.px,a.py);ctx.lineTo(b.px,b.py);ctx.lineTo(c.px,c.py);ctx.lineTo(d.px,d.py);ctx.closePath();
            ctx.fill();ctx.stroke();
            if (this.grid) {ctx.strokeStyle=wire;ctx.lineWidth=.48;ctx.stroke();}
        }
    }
}
