/* GAP3D interactive concept demo. All scene geometry and placement inputs are synthetic. */
'use strict';
const GAP3DModel = (function gap3dModel() {
    const ZMIN = -1, ZMAX = 5.4, XMIN = -12, XMAX = 12, YMIN = -9, YMAX = 9, EPS = 1e-8;
    const colors = ['#c94d50', '#338b62', '#397ec5', '#bf8a22'];
    const presets = {
        road: { h: [-.66, .45, 1.85, 3.85], s: [.22, .65, .80, .95] },
        car: { h: [-.62, .12, .78, 1.65], s: [.19, .28, .30, .40] },
        tree: { h: [-.55, 1.03, 2.72, 4.55], s: [.24, .58, .66, .62] },
        deck: { h: [-.63, .30, 3.45, 4.35], s: [.22, .55, .35, .37] },
        building: { h: [-.50, 1.06, 2.90, 4.88], s: [.35, .62, .72, .55] }
    };
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    function ratio(h) {
        let prev = 0;
        return h.map(z => {
            const t = (z - ZMIN) / (ZMAX - ZMIN);
            const r = (t - prev) / (1 - prev);
            prev = t;
            return r;
        });
    }
    Object.values(presets).forEach(p => { p.r = ratio(p.h); });
    function scene(key) {
        const objects = [], boxes = [], locations = [];
        const roads = [{x: 0, y: 0, w: 8.2, d: 18}];
        const box = (x,y,w,d,z0,z1,color) => boxes.push({x,y,w,d,z0,z1,color});
        const object = (x,y,w,d,kind,falloff,weight) => objects.push({x,y,w,d,kind,falloff,weight});
        const loc = (label,x,y) => locations.push({label,x,y});
        function car(x,y,sideways=false) {
            const w = sideways ? 3.7 : 1.9, d = sideways ? 1.9 : 3.7;
            box(x,y,w,d,-.67,.62,'#a8adb0');
            box(x,y,w*.78,d*.64,.62,1.42,'#87949e');
            object(x,y,w,d,'car',.85,5);
        }
        function tree(x,y) {
            box(x,y,.48,.48,-.67,2.75,'#9d978c');
            box(x,y,2.2,2.2,2.15,4.25,'#91a18c');
            box(x,y,1.52,1.52,4.25,4.85,'#9aab94');
            object(x,y,2.25,2.25,'tree',1.05,5);
        }
        function building(x,y,w,d,h) {
            box(x,y,w,d,-.67,h,'#b9bab6');
            object(x,y,w,d,'building',1.0,4.5);
        }
        if (key === 'intersection') {
            roads.push({x:0,y:0,w:24,d:6.5});
            car(-2.0,-5.5); car(2.0,5.7); car(7.5,1.5,true);
            building(-9,-6,4.4,4.8,4.9); building(9,6,4.6,4.7,4.7);
            tree(-7,5.8); tree(8,-6.3);
            loc('Vehicle',-2,-5.5); loc('Open road',0,0); loc('Tree',-7,5.8); loc('Building',-9,-6);
        } else if (key === 'overpass') {
            car(-2.05,-4.4); car(2.05,6.2);
            box(0,1.5,24,3.0,3.45,4.2,'#a0a7ad');
            box(-6.8,1.5,1.2,1.4,-.67,3.45,'#a0a7ad');
            box(6.8,1.5,1.2,1.4,-.67,3.45,'#a0a7ad');
            object(0,1.5,24,3,'deck',.85,6);
            object(-6.8,1.5,1.2,1.4,'building',.45,4);
            object(6.8,1.5,1.2,1.4,'building',.45,4);
            tree(-8,-5.8); tree(8,5.5);
            loc('Under overpass',0,1.5); loc('Vehicle',-2.05,-4.4); loc('Open road',0,-7); loc('Tree',8,5.5); loc('Support column',6.8,1.5);
        } else {
            car(-2.05,-4.4); car(2.05,3.6); car(-2.05,6.4);
            tree(-7,-5.9); tree(-7,1.3); tree(7.8,5.4);
            building(10,-4.2,3.0,5.0,4.8);
            loc('Vehicle',-2.05,-4.4); loc('Open road',0,0); loc('Tree',-7,1.3); loc('Building',10,-4.2);
        }
        return {key, objects, boxes, roads, locations};
    }
    function column(sc,x,y) {
        const base = presets.road, r = base.r.slice(), s = base.s.slice();
        let total = 1;
        for (const o of sc.objects) {
            const dx = Math.max(0,Math.abs(x-o.x)-o.w/2), dy = Math.max(0,Math.abs(y-o.y)-o.d/2);
            const w = o.weight * Math.exp(-.5*(dx*dx+dy*dy)/(o.falloff*o.falloff));
            const p = presets[o.kind]; total += w;
            for(let i=0;i<4;i++){r[i]+=w*p.r[i];s[i]+=w*p.s[i];}
        }
        let remaining = 1, cumulative = 0;
        const heights = r.map(v => {
            const increment = remaining * clamp(v/total, .0001, .9999);
            remaining -= increment; cumulative += increment;
            return ZMIN+(ZMAX-ZMIN)*cumulative;
        });
        return {heights, spreads:s.map(v=>v/total)};
    }
    function occupied(sc,x,y) {
        const ranges = [[ZMIN,-.67]];
        for(const b of sc.boxes) if(Math.abs(x-b.x)<=b.w/2 && Math.abs(y-b.y)<=b.d/2) ranges.push([b.z0,b.z1]);
        ranges.sort((a,b)=>a[0]-b[0]);
        const merged = [];
        for(const r of ranges) {
            if(merged.length && r[0]<=merged[merged.length-1][1]+1e-5) merged[merged.length-1][1]=Math.max(merged[merged.length-1][1],r[1]);
            else merged.push(r.slice());
        }
        return merged;
    }
    function affinities(c,z,normalize) {
        const a=c.heights.map((h,i)=>Math.exp(-.5*((z-h)/c.spreads[i])**2));
        if(!normalize) return a;
        const denom=a.reduce((acc,v)=>acc+v,EPS);
        return a.map(v=>v/denom);
    }
    return {ZMIN,ZMAX,XMIN,XMAX,YMIN,YMAX,colors,clamp,scene,column,occupied,affinities};
})();
(function mountGAP3DExplorer(M, root) {
    if(!root) return;
    const q = s => root.querySelector(s);
    const qa = s => [...root.querySelectorAll(s)];
    root.innerHTML = `
      <div class="gx-top">
        <label class="gx-field">Scene<select id="gx-scene"><option value="street">Urban street</option><option value="intersection">Intersection</option><option value="overpass">Overpass</option></select></label>
        <div class="gx-field"><span>3D view</span><div class="gx-segments" role="group" aria-label="Scene layers"><button data-layer="geometry" type="button">Geometry</button><button data-layer="planes" type="button">Planes</button><button data-layer="both" type="button" aria-pressed="true">Overlay</button></div></div>
        <button id="gx-reset" class="gx-reset" type="button">Reset view</button>
      </div>
      <div class="gx-panels">
        <div class="gx-panel gx-scene-panel">
          <div class="gx-panel-head"><strong>Spatial feature support</strong><span>Drag to rotate</span></div>
          <canvas id="gx-3d" aria-label="Rotatable illustrative 3D scene and adaptive feature planes"></canvas>
          <div class="gx-angle"><label for="gx-angle">View angle</label><input id="gx-angle" type="range" min="-180" max="180" step="1" value="-35"><output id="gx-angle-out">−35°</output></div>
          <div class="gx-plane-legend" aria-label="Toggle displayed planes">${M.colors.map((c,i)=>`<label><input type="checkbox" data-plane="${i}" checked><span style="--plane:${c}"></span>Plane ${i+1}</label>`).join('')}</div>
          <p class="gx-small">Wireframes show the feature anchor heights, not physical surfaces. Overlay uses an X-ray view for clarity.</p>
        </div>
        <div class="gx-panel gx-weight-panel">
          <div class="gx-panel-head"><strong>Vertical splatting</strong><span id="gx-column-label"></span></div>
          <div class="gx-segments gx-weight-switch" role="group" aria-label="Weight type"><button data-weight="normalized" type="button" aria-pressed="true">Normalized weights</button><button data-weight="raw" type="button">Gaussian affinities</button></div>
          <svg id="gx-weights" viewBox="0 0 350 300" role="img" aria-label="Vertical splatting curves for four feature planes"></svg>
          <div class="gx-legend-note"><span class="gx-occupied-key"></span> Occupied height intervals <span class="gx-bin-key">●</span> Target height bins</div>
          <div id="gx-values" class="gx-values"></div>
        </div>
        <div class="gx-panel gx-bev-panel">
          <div class="gx-panel-head"><strong>Select a spatial location</strong><span>Click the map</span></div>
          <label class="gx-field gx-target-field">Example location<select id="gx-location"></select></label>
          <svg id="gx-bev" viewBox="0 0 340 220" role="img" tabindex="0" aria-label="Top-down scene. Click or use arrow keys to move selected location."></svg>
          <p class="gx-small">Choose a point in the horizontal grid. The column, splatting plot and cross-section update together.</p>
        </div>
        <div class="gx-panel gx-section-panel">
          <div class="gx-panel-head"><strong>Vertical cross-section</strong><span id="gx-slice-label"></span></div>
          <svg id="gx-section" viewBox="0 0 580 255" role="img" aria-label="Cross-section of occupied geometry and four feature plane heights"></svg>
          <p class="gx-small">Gray regions denote toy scene geometry. Dashed vertical line marks the selected horizontal column.</p>
        </div>
      </div>
      <p class="gx-disclaimer"><strong>Illustrative concept demo.</strong> Geometry and stick-breaking inputs are procedurally constructed, not outputs of a trained GAP3D model. The bounded sequential placement and normalized Gaussian splatting follow Eqs. (3)–(9) of the paper. This demo does not predict occupancy or report experimental results.</p>
    `;
    const state={scene:'street',layer:'both',normalized:true,angle:-35,visible:[true,true,true,true],x:-2.05,y:-4.4};
    let sc=M.scene(state.scene);
    let meshes=[];
    const {XMIN,XMAX,YMIN,YMAX,ZMIN,ZMAX,colors}=M;
    const r1=v=>(Math.round(v*10)/10).toFixed(1);
    const r2=v=>v.toFixed(2);
    const signed=v=>(v<0?'−':'')+Math.abs(v).toFixed(1);
    const lines=(xs)=>xs.map((p,i)=>`${i?'L':'M'}${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' ');
    const svgText=(x,y,t,extra='')=>`<text x="${x}" y="${y}" ${extra}>${t}</text>`;
    const buildMeshes=()=>{
        meshes=colors.map(()=>[]);
        const nx=24,ny=18;
        const grid=Array.from({length:ny+1},(_,j)=>Array.from({length:nx+1},(_,i)=>{
            const x=XMIN+(XMAX-XMIN)*i/nx,y=YMIN+(YMAX-YMIN)*j/ny;
            return {x,y,h:M.column(sc,x,y).heights};
        }));
        for(let k=0;k<4;k++){
            for(let j=0;j<=ny;j+=2) meshes[k].push(grid[j].map(p=>[p.x,p.y,p.h[k]]));
            for(let i=0;i<=nx;i+=2) meshes[k].push(grid.map(row=>[row[i].x,row[i].y,row[i].h[k]]));
        }
    };
    function populateLocations() {
        q('#gx-location').innerHTML=sc.locations.map((p,i)=>`<option value="${i}">${p.label}</option>`).join('')+'<option value="custom">Custom location</option>';
    }
    function selectLocation(index) {
        const p=sc.locations[index];
        if(p){state.x=p.x;state.y=p.y;q('#gx-location').value=String(index);}
    }
    function setCustom(x,y) {
        state.x=Math.round(M.clamp(x,XMIN,XMAX)*20)/20;
        state.y=Math.round(M.clamp(y,YMIN,YMAX)*20)/20;
        q('#gx-location').value='custom'; renderAll();
    }
    function drawScene(){
        const canvas=q('#gx-3d'), bounds=canvas.getBoundingClientRect();
        if(bounds.width<10||bounds.height<10)return;
        const dpr=Math.min(window.devicePixelRatio||1,2);
        canvas.width=Math.round(bounds.width*dpr);canvas.height=Math.round(bounds.height*dpr);
        const ctx=canvas.getContext('2d');
        if(!ctx)return;
        ctx.setTransform(dpr,0,0,dpr,0,0);
        const W=bounds.width,H=bounds.height;
        const a=state.angle*Math.PI/180, e=34*Math.PI/180;
        const ca=Math.cos(a),sa=Math.sin(a),ce=Math.cos(e),se=Math.sin(e);
        const raw=(x,y,z)=>{
            const v=sa*x+ca*y;
            return [ca*x-sa*y,v*se-z*ce,v*ce+z*se];
        };
        const corners=[];
        for(const x of [XMIN,XMAX])for(const y of [YMIN,YMAX])for(const z of [ZMIN,ZMAX])corners.push(raw(x,y,z));
        const minU=Math.min(...corners.map(p=>p[0])),maxU=Math.max(...corners.map(p=>p[0]));
        const minV=Math.min(...corners.map(p=>p[1])),maxV=Math.max(...corners.map(p=>p[1]));
        const scale=Math.min((W-36)/(maxU-minU),(H-32)/(maxV-minV));
        const project=(x,y,z)=>{const p=raw(x,y,z);return [W/2+(p[0]-(maxU+minU)/2)*scale,H/2+(p[1]-(maxV+minV)/2)*scale,p[2]];};
        function path(points,fill,stroke,width=1,alpha=1,close=false){
            ctx.save();ctx.globalAlpha=alpha;ctx.beginPath();
            points.forEach((p,i)=>{const t=project(...p);if(i)ctx.lineTo(t[0],t[1]);else ctx.moveTo(t[0],t[1]);});
            if(close)ctx.closePath();
            if(fill){ctx.fillStyle=fill;ctx.fill();}
            if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
            ctx.restore();
        }
        const quad=(x,y,w,d,z)=>[[x-w/2,y-d/2,z],[x+w/2,y-d/2,z],[x+w/2,y+d/2,z],[x-w/2,y+d/2,z]];
        ctx.clearRect(0,0,W,H);
        ctx.fillStyle='#fbfcfd';ctx.fillRect(0,0,W,H);
        path(quad(0,0,24,18,ZMIN),'#e8ebee','#a9b4be',.8,1,true);
        const showGeometry=state.layer!=='planes',showPlanes=state.layer!=='geometry';
        if(showGeometry){
            path(quad(0,0,24,18,-.67),'#e2e4e3','#b9c0c5',.65,1,true);
            for(const road of sc.roads) path(quad(road.x,road.y,road.w,road.d,-.655),'#aeb6bd',null,1,1,true);
            for(let y=-8;y<=8;y+=2)path([[0,y,-.645],[0,y+.8,-.645]],null,'#f7f8f9',1.2,.95);
            if(sc.key==='intersection')for(let x=-11;x<=11;x+=2)if(Math.abs(x)>4.1)path([[x,0,-.644],[x+.8,0,-.644]],null,'#f7f8f9',1.2,.95);
            const faces=[];
            const addFace=(verts,fill)=>faces.push({verts,fill,depth:verts.reduce((s,p)=>s+raw(...p)[2],0)/verts.length});
            for(const b of sc.boxes){
                const low=quad(b.x,b.y,b.w,b.d,b.z0),hi=quad(b.x,b.y,b.w,b.d,b.z1);
                addFace(hi,b.color);
                const pairs=[{i:0,j:1,visible:ca<0,shade:'#5d6771'},{i:1,j:2,visible:sa>0,shade:'#818991'},{i:2,j:3,visible:ca>0,shade:'#747e86'},{i:3,j:0,visible:sa<0,shade:'#90979c'}];
                for(const f of pairs)if(f.visible)addFace([low[f.i],low[f.j],hi[f.j],hi[f.i]],f.shade);
            }
            faces.sort((a,b)=>a.depth-b.depth);
            for(const f of faces)path(f.verts,f.fill,'#727e88',.45,state.layer==='both'?.82:1,true);
        }
        if(showPlanes)for(let i=0;i<4;i++)if(state.visible[i])for(const pts of meshes[i])path(pts,null,colors[i],.9,state.layer==='both'?.71:.93);
        const c=M.column(sc,state.x,state.y);
        ctx.setLineDash([4,3]);
        path([[state.x,state.y,ZMIN],[state.x,state.y,ZMAX]],null,'#202c38',1.8,.95);
        ctx.setLineDash([]);
        if(showPlanes)for(let i=0;i<4;i++)if(state.visible[i]){
            const p=project(state.x,state.y,c.heights[i]);
            ctx.beginPath();ctx.arc(p[0],p[1],4.2,0,Math.PI*2);ctx.fillStyle=colors[i];ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=1.2;ctx.stroke();
        }
        const base=project(state.x,state.y,-.64);
        ctx.beginPath();ctx.arc(base[0],base[1],4,0,2*Math.PI);ctx.fillStyle='#263444';ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=1.4;ctx.stroke();
    }
    function drawBEV(){
        const svg=q('#gx-bev'),W=340,H=220,x0=39,y0=10,w=282,h=184;
        const X=x=>x0+(x-XMIN)/(XMAX-XMIN)*w,Y=y=>y0+(YMAX-y)/(YMAX-YMIN)*h;
        const rect=(b,fill,extra='')=>`<rect x="${X(b.x-b.w/2)}" y="${Y(b.y+b.d/2)}" width="${b.w/24*w}" height="${b.d/18*h}" fill="${fill}" ${extra}/>`;
        let out=`<rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#e7eae8" stroke="#a9b4bd" stroke-width=".8"/>`;
        for(const b of sc.roads)out+=rect(b,'#b1bbc3');
        for(const b of sc.boxes)out+=rect(b,b.color,'stroke="#7b8790" stroke-width=".6" fill-opacity=".75"');
        out+=`<line x1="${x0}" x2="${x0+w}" y1="${Y(state.y)}" y2="${Y(state.y)}" stroke="#263444" stroke-dasharray="4 3" opacity=".7"/>
             <circle cx="${X(state.x)}" cy="${Y(state.y)}" r="6.5" fill="#263444" stroke="#fff" stroke-width="2"/>
             <circle cx="${X(state.x)}" cy="${Y(state.y)}" r="1.8" fill="#fff"/>`;
        for(const x of [-12,0,12])out+=svgText(X(x),208,String(x),`text-anchor="middle" class="gx-axis"`);
        for(const y of [-9,0,9])out+=svgText(30,Y(y)+3,String(y),`text-anchor="end" class="gx-axis"`);
        out+=svgText(180,219,'x (m)',`text-anchor="middle" class="gx-axis"`);
        out+=svgText(10,102,'y (m)',`text-anchor="middle" transform="rotate(-90 10 102)" class="gx-axis"`);
        svg.innerHTML=out;
    }
    function drawWeights(){
        const c=M.column(sc,state.x,state.y),svg=q('#gx-weights');
        const x0=46,y0=15,w=280,h=244;
        const Y=z=>y0+(ZMAX-z)/(ZMAX-ZMIN)*h,X=a=>x0+a*w;
        let out=`<rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#fff" stroke="#dce2e8" stroke-width=".8"/>`;
        for(const [lo,hi] of M.occupied(sc,state.x,state.y))out+=`<rect x="${x0}" y="${Y(hi)}" width="${w}" height="${Y(lo)-Y(hi)}" fill="#e2e5e8"/>`;
        for(const z of [-1,0,1,2,3,4,5,5.4]){
            out+=`<path d="M${x0} ${Y(z)}H${x0+w}" stroke="#ced5dc" stroke-width=".65"/>`;
            if(z!==5||ZMAX>5.6)out+=svgText(x0-8,Y(z)+3.5,String(z),`text-anchor="end" class="gx-axis"`);
        }
        for(const v of [0,.25,.5,.75,1]){
            out+=`<path d="M${X(v)} ${y0}V${y0+h}" stroke="#dce1e6" stroke-width=".65"/>`;
            out+=svgText(X(v),y0+h+17,String(v),`text-anchor="middle" class="gx-axis"`);
        }
        const zs=Array.from({length:161},(_,i)=>ZMIN+(ZMAX-ZMIN)*i/160);
        const curves=zs.map(z=>M.affinities(c,z,state.normalized));
        for(let i=0;i<4;i++){
            out+=`<path d="M${x0} ${Y(c.heights[i])}H${x0+w}" fill="none" stroke="${colors[i]}" stroke-dasharray="3 4" stroke-width=".8" opacity=".55"/>`;
            out+=`<path d="${lines(zs.map((z,j)=>[X(curves[j][i]),Y(z)]))}" fill="none" stroke="${colors[i]}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`;
            for(let j=0;j<16;j++){
                const z=ZMIN+(ZMAX-ZMIN)*j/15;
                const v=M.affinities(c,z,state.normalized)[i];
                out+=`<circle cx="${X(v)}" cy="${Y(z)}" r="1.75" fill="${colors[i]}" stroke="#fff" stroke-width=".45"/>`;
            }
        }
        out+=svgText(x0+w/2,294,state.normalized?'Normalized weight':'Gaussian affinity',`text-anchor="middle" class="gx-axis"`);
        out+=svgText(13,y0+h/2,'Height (m)',`text-anchor="middle" transform="rotate(-90 13 ${y0+h/2})" class="gx-axis"`);
        svg.innerHTML=out;
        q('#gx-column-label').textContent=`x ${signed(state.x)}, y ${signed(state.y)} m`;
        q('#gx-values').innerHTML=`<table aria-label="Illustrative plane heights and spreads"><thead><tr><th scope="col">Plane</th><th scope="col">Height (m)</th><th scope="col">Spread (m)</th></tr></thead><tbody>${c.heights.map((h,i)=>`<tr><td><span class="gx-dot" style="--plane:${colors[i]}"></span>${i+1}</td><td>${r2(h)}</td><td>${r2(c.spreads[i])}</td></tr>`).join('')}</tbody></table>`;
    }
    function drawSection(){
        const svg=q('#gx-section'),x0=45,y0=12,w=518,h=202;
        const X=x=>x0+(x-XMIN)/(XMAX-XMIN)*w,Y=z=>y0+(ZMAX-z)/(ZMAX-ZMIN)*h;
        let out=`<rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#fff" stroke="#dce2e8" stroke-width=".8"/>`;
        for(const z of [-1,0,1,2,3,4,5.4]){
            out+=`<path d="M${x0} ${Y(z)}H${x0+w}" stroke="#dce1e6" stroke-width=".7"/>`+svgText(x0-7,Y(z)+3,String(z),`text-anchor="end" class="gx-axis"`);
        }
        out+=`<rect x="${x0}" y="${Y(-.67)}" width="${w}" height="${Y(ZMIN)-Y(-.67)}" fill="#c6cdd2"/>`;
        for(const b of sc.boxes)if(Math.abs(state.y-b.y)<=b.d/2){
            out+=`<rect x="${X(b.x-b.w/2)}" y="${Y(b.z1)}" width="${b.w/24*w}" height="${Y(b.z0)-Y(b.z1)}" fill="#c6cdd2" stroke="#aab4be" stroke-width=".65"/>`;
        }
        const xs=Array.from({length:181},(_,j)=>XMIN+(XMAX-XMIN)*j/180);
        const cols=xs.map(x=>M.column(sc,x,state.y));
        for(let i=0;i<4;i++)out+=`<path d="${lines(xs.map((x,j)=>[X(x),Y(cols[j].heights[i])]))}" stroke="${colors[i]}" fill="none" stroke-width="2" stroke-linejoin="round"/>`;
        out+=`<path d="M${X(state.x)} ${y0}V${y0+h}" stroke="#263444" stroke-dasharray="4 3" stroke-width="1.2"/>`;
        const c=M.column(sc,state.x,state.y);
        for(let i=0;i<4;i++)out+=`<circle cx="${X(state.x)}" cy="${Y(c.heights[i])}" r="3.5" stroke="#fff" stroke-width="1" fill="${colors[i]}"/>`;
        for(const x of [-12,-8,-4,0,4,8,12])out+=svgText(X(x),y0+h+17,String(x),`text-anchor="middle" class="gx-axis"`);
        out+=svgText(x0+w/2,249,'x (m)',`text-anchor="middle" class="gx-axis"`);
        out+=svgText(12,y0+h/2,'Height (m)',`text-anchor="middle" transform="rotate(-90 12 ${y0+h/2})" class="gx-axis"`);
        svg.innerHTML=out;q('#gx-slice-label').textContent=`y = ${signed(state.y)} m`;
    }
    function renderAll(){drawScene();drawBEV();drawWeights();drawSection();}
    function angle(v){state.angle=((Math.round(v)+180)%360+360)%360-180;q('#gx-angle').value=String(state.angle);q('#gx-angle-out').textContent=`${state.angle}°`;drawScene();}
    q('#gx-scene').addEventListener('change',ev=>{state.scene=ev.target.value;sc=M.scene(state.scene);buildMeshes();populateLocations();selectLocation(0);renderAll();});
    q('#gx-location').addEventListener('change',ev=>{if(ev.target.value!=='custom'){selectLocation(Number(ev.target.value));renderAll();}});
    qa('[data-layer]').forEach(b=>b.addEventListener('click',()=>{state.layer=b.dataset.layer;qa('[data-layer]').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));drawScene();}));
    qa('[data-weight]').forEach(b=>b.addEventListener('click',()=>{state.normalized=b.dataset.weight==='normalized';qa('[data-weight]').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));drawWeights();}));
    qa('[data-plane]').forEach(el=>el.addEventListener('change',()=>{state.visible[Number(el.dataset.plane)]=el.checked;drawScene();}));
    q('#gx-angle').addEventListener('input',ev=>angle(Number(ev.target.value)));
    q('#gx-reset').addEventListener('click',()=>{angle(-35);state.layer='both';state.normalized=true;state.visible.fill(true);qa('[data-plane]').forEach(el=>el.checked=true);qa('[data-layer]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.layer==='both')));qa('[data-weight]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.weight==='normalized')));selectLocation(0);renderAll();});
    const map=q('#gx-bev');
    map.addEventListener('click',ev=>{const matrix=map.getScreenCTM();if(!matrix)return;const pt=map.createSVGPoint();pt.x=ev.clientX;pt.y=ev.clientY;const p=pt.matrixTransform(matrix.inverse());if(p.x<39||p.x>321||p.y<10||p.y>194)return;setCustom(XMIN+(p.x-39)/282*24,YMAX-(p.y-10)/184*18);});
    map.addEventListener('keydown',ev=>{const delta={ArrowLeft:[-.5,0],ArrowRight:[.5,0],ArrowUp:[0,.5],ArrowDown:[0,-.5]}[ev.key];if(delta){ev.preventDefault();setCustom(state.x+delta[0],state.y+delta[1]);}});
    const canvas=q('#gx-3d');let drag=null;
    canvas.addEventListener('pointerdown',ev=>{if(ev.button!==0)return;drag={x:ev.clientX,a:state.angle,id:ev.pointerId};canvas.setPointerCapture(ev.pointerId);canvas.classList.add('gx-dragging');});
    canvas.addEventListener('pointermove',ev=>{if(drag&&ev.pointerId===drag.id)angle(drag.a+(ev.clientX-drag.x)*.55);});
    function endDrag(){drag=null;canvas.classList.remove('gx-dragging');}
    canvas.addEventListener('pointerup',endDrag);canvas.addEventListener('pointercancel',endDrag);canvas.addEventListener('lostpointercapture',endDrag);
    buildMeshes();populateLocations();selectLocation(0);renderAll();
    if(typeof ResizeObserver!=='undefined')new ResizeObserver(drawScene).observe(canvas);else window.addEventListener('resize',drawScene);
})(GAP3DModel, document.getElementById('gx-explorer'));
