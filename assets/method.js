// Illustrative example for one (u, v) column, using allocation ratios from Eq. (3) as inputs to Eqs. (4) and (7)–(9).
(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const ratio = get('plane-ratio'), level = get('voxel-level');
  const stick = get('stick-figure'), splat = get('splat-figure');
  const terms = document.querySelectorAll('.plane-weight');
  const color = ['#12977c', '#3274df', '#eca027', '#df5062'];
  const ink = ['#08725c', '#1d5dc2', '#a25c00', '#bd3149'];
  const sigma = [0.117, 0.141, 0.128, 0.128];
  const y = height => 209 - 168 * height;
  const fmt = v => v.toFixed(2);
  const displayHeight = v => v.toFixed(3).replace(/0$/, '');
  const node = (parent, tag, attrs, content) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, val] of Object.entries(attrs)) el.setAttribute(key, val);
    if (content !== undefined) el.textContent = content;
    parent.appendChild(el);
    return el;
  };
  const label = (g, x, y, text, anchor='start', fill='#4d6176', weight=400) =>
    node(g, 'text', {x, y, 'text-anchor':anchor, fill, 'font-weight':weight}, text);
  const rect = (g,x,y,width,height,fill,rx=0,opacity=1) =>
    node(g, 'rect', {x,y,width,height,fill,rx,opacity});
  const line = (g,x1,y1,x2,y2,stroke='#dae3eb',width=1,dash='none') =>
    node(g, 'line', {x1,y1,x2,y2,stroke,'stroke-width':width,'stroke-dasharray':dash});
  const dot = (g,cx,cy,r,fill) =>
    node(g,'circle',{cx,cy,r,fill,stroke:'#fff','stroke-width':1.6});
  function axis(g, end) {
    for (const t of [0,0.25,0.5,0.75,1]) {
      line(g, 40, y(t), end, y(t), t%1 ? '#e5ebf1' : '#cdd9e3');
      if (t%0.5 === 0) label(g, 31, y(t)+5, t.toFixed(1), 'end');
    }
  }
  function breakStick(ratios) {
    // Eq. (4): the remaining fraction is the product of all preceding (1 − r).
    let remaining = 1, height = 0;
    return ratios.map(r => {
      const increment = r * remaining;
      remaining *= 1 - r;
      height += increment;
      return height;
    });
  }
  function drawPlacement(heights) {
    const g = document.createDocumentFragment();
    label(g, 4, 17, 'Normalized heights', 'start', '#20374b', 550);
    rect(g, 329, 4, 14, 14, '#e0e7ef', 2);
    label(g, 351, 17, 'Remaining range');
    axis(g,492);
    for (let i=0; i<4; ++i) {
      const x = 78 + 111*i;
      const cut = y(heights[i]);
      rect(g,x-17,y(1),34,cut-y(1),'#e0e7ef',2);
      for (let j=0; j<=i; ++j) {
        const base = y(j ? heights[j-1] : 0);
        rect(g,x-17,y(heights[j]),34,base-y(heights[j]),color[j],0,i===j?1:0.33);
        if(j<i) line(g,x-17,y(heights[j]),x+17,y(heights[j]),'#fff',1.4);
      }
      if (i<3) line(g,x+(i===1 ? 75 : 66),cut,x+94,cut,color[i],1.3,'3 3');
      line(g,x-18,cut,x+18,cut,ink[i],1.6);
      dot(g,x,cut,5.2,ink[i]);
      label(g,x+24,cut+5,i===1 ? displayHeight(heights[i]) : fmt(heights[i]),'start',ink[i],600);
      label(g,x,235,'Plane '+(i+1),'middle','#34475a',500);
    }
    stick.replaceChildren(g);
    stick.setAttribute('aria-label','The four normalized anchor heights are '+heights.map(displayHeight).join(', ')+'. Each cut leaves a smaller interval above it.');
  }
  const affinity = (z,h,s) => Math.exp(-0.5 * ((z-h)/s)**2);
  // Round only the labels. Distribute whole percentage points by largest remainder.
  function percentages(weights) {
    const exact = weights.map(w=>w*100);
    const shown = exact.map(Math.floor);
    const missing = 100 - shown.reduce((sum,w)=>sum+w,0);
    const order = [0,1,2,3].sort((i,j)=>(exact[j]-shown[j])-(exact[i]-shown[i]));
    for(let k=0; k<missing; ++k) shown[order[k]]++;
    return shown;
  }
  function drawSplatting(heights,z) {
    const g = document.createDocumentFragment();
    const values = heights.map((h,i)=>affinity(z,h,sigma[i]));
    const weights = weightsAt(heights,z);
    const pct = percentages(weights);
    terms.forEach((term,i) => { term.textContent = fmt(pct[i]/100); });
    label(g,4,17,'Gaussian affinity','start','#20374b',550);
    label(g,280,17,'Plane weights','start','#20374b',550);
    axis(g,232);
    const x = a => 40 + 192*a;
    for (const t of [0,.5,1]) {
      line(g,x(t),y(0),x(t),y(1),'#e5ebf1');
      label(g,x(t),235,t.toFixed(1),'middle');
    }
    heights.forEach((h,i)=>{
      let path = '';
      for (let k=0; k<=160; ++k) {
        const a = affinity(k/160,h,sigma[i]);
        path += (k?'L':'M')+fmt(x(a))+' '+fmt(y(k/160));
      }
      node(g,'path',{d:path+' L40 41 L40 209Z',fill:color[i],'fill-opacity':0.115});
      node(g,'path',{d:path,fill:'none',stroke:color[i],'stroke-width':2.5});
      const row = 62 + (3-i)*42;
      label(g,280,row+5,'Plane '+(i+1),'start',ink[i],550);
      rect(g,348,row-6,99,12,'#edf1f5',2);
      rect(g,348,row-6,99*weights[i],12,color[i],2);
      label(g,497,row+5,pct[i]+'%','end','#273c51',550);
    });
    line(g,40,y(z),239,y(z),'#25374a',1.65,'5 3');
    label(g,245,y(z)+5,'z','start','#25374a',600).setAttribute('font-style','italic');
    label(g,253,y(z)+9,'d','start','#25374a',550).setAttribute('font-size','11');
    values.forEach((a,i)=>dot(g,x(a),y(z),4.8,color[i]));
    splat.replaceChildren(g);
    splat.setAttribute('aria-label','At height '+fmt(z)+', weights for planes 1 through 4 are '+pct.map(n=>n+'%').join(', ')+'.');
  }
  // The architecture is a schematic of the same example as the equations.
  // The front-edge column at (0.3, 0) uses exactly the four displayed ratios.
  const palette = color.map(hex => [1,3,5].map(k => parseInt(hex.slice(k,k+2),16)));
  const rgb = (values, light=1, white=0) => 'rgb('+values.map(x => Math.round(
    Math.min(255,x*light*(1-white)+255*white))).join(',')+')';
  function canvas(id) {
    const element=get(id);
    const ctx=element.getContext('2d');
    ctx.setTransform(3,0,0,3,0,0);
    ctx.clearRect(0,0,element.width/3,140);
    ctx.lineJoin='round';
    return ctx;
  }
  function trace(ctx,points,fill,stroke,width=0.6) {
    ctx.beginPath();
    points.forEach(([x,y],i) => i===0 ? ctx.moveTo(x,y) : ctx.lineTo(x,y));
    if (fill) { ctx.closePath(); ctx.fillStyle=fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle=stroke; ctx.lineWidth=width; ctx.stroke(); }
  }
  function sampleCell(u,v,r) {
    // Smoothly interpolate example allocation ratios, then apply the same
    // stick-breaking rule everywhere. Only the selected neighborhood varies.
    const peak=(x,y,s,t)=>Math.exp(-0.5*(((u-x)/s)**2+((v-y)/t)**2));
    const chosen=peak(.3,0,.13,.38);
    const a=peak(.79,.34,.115,.5)+.78*peak(.2,.92,.15,.31);
    const b=.5+.5*Math.cos(10*u+4*v);
    const local=[.09+.06*a+.042*b,.115+.214*a+.047*b,.18+.31*a+.07*b,.21+.37*a+.09*b];
    return breakStick([.2,r,.4,.5].map((q,i) => local[i]+chosen*(q-local[i])));
  }
  function drawSurfaces(r,heights) {
    const ctx=canvas('plane-figure');
    const project=(u,v,h)=>[5+183*u+47*v,126-105*h+16*(u-.5)-20*v];
    const nx=60, ny=20;
    const grid=Array.from({length:ny+1},(_,j)=>Array.from({length:nx+1},(_,i)=>
      sampleCell(i/nx,j/ny,r)));
    // Fine tessellation keeps the silhouette smooth. A coarser grid shows
    // the horizontal correspondence of the four height fields.
    for (let k=0; k<4; ++k) {
      const plane=grid.map((row,j)=>row.map((cell,i)=>project(i/nx,j/ny,cell[k])));
      const hue=palette[k];
      for(let j=ny-1;j>=0;--j) {
        for(let i=0;i<nx;++i){
          const a=plane[j][i], b=plane[j][i+1], c=plane[j+1][i+1], d=plane[j+1][i];
          const slope=(b[1]-a[1])/(b[0]-a[0]);
          const bright=.51+.28*Math.tanh(slope*.95)+.16*j/ny;
          const paint=rgb(hue,.84+.16*bright,.13+.30*bright);
          trace(ctx,[a,b,c,d],paint,paint,.53);
        }
        if(j%2===0)trace(ctx,plane[j],null,rgb(hue,.72),j===0?1.1:.46);
        for(let i=0;i<=nx;i+=3) {
          trace(ctx,[plane[j][i],plane[j+1][i]],null,rgb(hue,.72),i===0||i===nx?.92:.47);
        }
      }
      trace(ctx,plane[ny],null,rgb(hue,.85),.65);
    }
    const pins=heights.map(h=>project(.3,0,h));
    trace(ctx,pins,null,'#ffffff',3.6);
    trace(ctx,pins,null,'#223a53',1.45);
    pins.forEach(([x,y],i)=>{
      ctx.beginPath();ctx.arc(x,y,3.45,0,2*Math.PI);
      ctx.fillStyle=ink[i]; ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=1.45;ctx.stroke();
    });
    ctx.canvas.setAttribute('aria-label','Four illustrative adaptive planes. The highlighted column intersects them at '+heights.map(displayHeight).join(', ')+'.');
  }
  function weightsAt(heights,z) {
    const values=heights.map((h,i)=>affinity(z,h,sigma[i]));
    const total=values.reduce((s,a)=>s+a,1e-8);
    return values.map(a=>a/total);
  }
  function drawVolume(r,levelIndex) {
    const ctx=canvas('voxel-figure');
    const p=(x,y,z)=>[7+10*x+5.75*y,117+1.7*x-3.2*y-5.6*z];
    const paint=(x,y,z,light)=>{
      const weights=weightsAt(sampleCell(x,y,r),z/15);
      const tone=[0,1,2].map(c=>weights.reduce((s,w,i)=>s+w*palette[i][c],0));
      return rgb(tone,light,.11);
    };
    for (let k=0;k<16;++k) {
      for (let x=0;x<10;++x) {
        trace(ctx,[p(x,0,k),p(x+1,0,k),p(x+1,0,k+1),p(x,0,k+1)],
          paint(x/10,0,k,1),'#ffffffd2',.46);
      }
      for (let y=0;y<6;++y) {
        trace(ctx,[p(10,y,k),p(10,y+1,k),p(10,y+1,k+1),p(10,y,k+1)],
          paint(1,y/6,k,.7),'#ffffffbb',.4);
      }
    }
    for (let x=0;x<10;++x) for(let y=0;y<6;++y) {
      trace(ctx,[p(x,y,16),p(x+1,y,16),p(x+1,y+1,16),p(x,y+1,16)],
        paint(x/10,y/6,15,1.2),'#ffffffd9',.53);
    }
    const k=levelIndex;
    trace(ctx,[p(3,0,k),p(4,0,k),p(4,0,k+1),p(3,0,k+1),p(3,0,k)],null,'#213748',2);
  }

  function drawAffinity(heights, index) {
    const ctx=canvas('affinity-figure');
    const yAt=z=>130-120*z;
    for (let i=0; i<4; i++) {
      const curve=Array.from({length:81},(_,j)=>
        [27+80*affinity(j/80,heights[i],sigma[i]),yAt(j/80)]);
      trace(ctx,[[27,130],...curve,[27,10]],color[i]+'2b');
      trace(ctx,curve,null,color[i],2.2);
      ctx.beginPath();
      ctx.arc(27,yAt(heights[i]),4,0,Math.PI*2);
      ctx.fillStyle=color[i]; ctx.fill();
    }
    for (let k=0; k<16; ++k) {
      const weights=weightsAt(heights,k/15);
      ctx.fillStyle=rgb([0,1,2].map(c=>weights.reduce((s,w,i)=>s+w*palette[i][c],0)));
      ctx.fillRect(118,130-(k+1)*7.5,18,6.9);
    }
    ctx.lineWidth=1.8; ctx.strokeStyle='#20374b';
    ctx.strokeRect(117,130-(index+1)*7.5,20,7.5);
  }

  // Keep the same live diagram when enlarged, including the current slider state.
  const architecture=get('architecture'), framework=get('framework'), zoom=get('framework-zoom');
  if (typeof zoom.showModal==='function') {
    const scroll=zoom.querySelector('.framework-scroll');
    framework.setAttribute('aria-haspopup','dialog');
    framework.addEventListener('click',event=>{
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (zoom.open) { zoom.close(); return; }
      scroll.append(framework);
      framework.title='Close enlarged view';
      framework.setAttribute('aria-label',framework.title);
      zoom.showModal();
      scroll.scrollLeft=0;
    });
    zoom.addEventListener('click',event=>{
      if (event.target===zoom || event.target.closest('button')) zoom.close();
    });
    zoom.addEventListener('close',()=>{
      architecture.prepend(framework);
      framework.title='Enlarge network architecture';
      framework.setAttribute('aria-label',framework.title);
      framework.focus({preventScroll:true});
    });
  }
  const live=['plane-figure','affinity-figure','voxel-figure'].every(id=>get(id).getContext('2d'));
  let previousRatio;
  function update() {
    const r = Number(ratio.value)/100;
    const heights = breakStick([.2,r,.4,.5]);
    const z = Number(level.value)/Number(level.max);
    const increment = displayHeight(heights[1] - heights[0]);
    get('fraction-term').textContent = fmt(r);
    get('increment-result').textContent = increment;
    get('increment-term').textContent = increment;
    get('height-result').textContent = displayHeight(heights[1]);
    get('ratio-value').value = ratio.value+'%';
    get('level-value').value = fmt(z);
    ratio.setAttribute('aria-valuetext', ratio.value+'% of the remaining range');
    level.setAttribute('aria-valuetext', fmt(z)+' normalized height');
    if (r!==previousRatio) {
      drawPlacement(heights);
      if (live) drawSurfaces(r,heights);
      previousRatio = r;
    }
    if (live) {
      drawVolume(r,Number(level.value));
      drawAffinity(heights,Number(level.value));
    }
    drawSplatting(heights,z);
  }
  update();
  framework.classList.toggle('is-live',live);
  for (const input of [ratio,level]) {
    input.closest('figure').hidden = false;
    input.addEventListener('input',update);
  }
})();
