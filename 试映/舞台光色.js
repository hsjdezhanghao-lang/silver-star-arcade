/* Tea-house light and contact rendering at the arcade's 1280 × 720 logical resolution. */
(() => {
  'use strict';
  const width=1280, height=720, floor=608, scale=1.08;
  const backgrounds=new WeakMap();
  const gradedSprites=new Map();
  const svgNS='http://www.w3.org/2000/svg';
  let inkFilter;

  function surface(w,h) {
    const canvas=document.createElement('canvas');
    canvas.width=w; canvas.height=h;
    return canvas;
  }
  function backdrop(art) {
    if(backgrounds.has(art)) return backgrounds.get(art);
    const full=surface(width,height),ctx=full.getContext('2d');
    for(let i=0;i<3;i++)ctx.drawImage(art['layer'+i],0,0,width,height);
    const band=surface(width,height),b=band.getContext('2d');
    b.filter='blur(1px) saturate(.85) brightness(.75) contrast(.93)';
    b.drawImage(full,-2,-2,width+4,height+4); b.filter='none';
    const mask=b.createLinearGradient(0,80,0,610);
    for(const [stop,a] of [[0,0],[.21,.39],[.34,.87],[.57,1],[.77,.85],[1,0]])
      mask.addColorStop(stop,'rgba(0,0,0,'+a+')');
    b.globalCompositeOperation='destination-in';b.fillStyle=mask;b.fillRect(0,0,width,height);
    ctx.drawImage(band,0,0);backgrounds.set(art,full);
    return full;
  }
  function edgeFilter() {
    if (inkFilter) return inkFilter;
    const svg=document.createElementNS(svgNS,'svg'),filter=document.createElementNS(svgNS,'filter');
    const kernel=document.createElementNS(svgNS,'feConvolveMatrix');
    svg.setAttribute('width','0');svg.setAttribute('height','0');
    svg.style.position='absolute';svg.setAttribute('aria-hidden','true');
    filter.id='silver-star-ink-detail';filter.setAttribute('color-interpolation-filters','sRGB');
    kernel.setAttribute('order','3');kernel.setAttribute('kernelMatrix','0 -.24 0 -.24 1.96 -.24 0 -.24 0');
    kernel.setAttribute('preserveAlpha','true');
    filter.append(kernel);svg.append(filter);document.body.append(svg);
    const ref=new URL(location.href);ref.hash=filter.id;
    inkFilter='url("'+ref.href+'") contrast(1.05) brightness(1.026)';
    return inkFilter;
  }
  function graded(frame,bounds) {
    if(gradedSprites.has(frame)) {
      const cached=gradedSprites.get(frame);
      gradedSprites.delete(frame);gradedSprites.set(frame,cached);
      return cached;
    }
    const [x,y,w,h]=bounds;
    const result=surface(w,h),ctx=result.getContext('2d');
    ctx.filter=edgeFilter();
    ctx.drawImage(frame,x,y,w,h,0,0,w,h);
    if(gradedSprites.size>=48)gradedSprites.delete(gradedSprites.keys().next().value);
    gradedSprites.set(frame,result);
    return result;
  }
  function figures(stage,s,impulses) {
    const actors=s.fighters.map((f,i)=>{
      const art=stage.pair[i];
      if(f.id!==art.id)return null;
      let pose=Battle.anim(s,i);
      const impactFreeze=s.hitstop>0 || (f.hp===0&&s.phase==='roundEnd'&&s.phaseTick<2);
      if(f.action==='A15'&&f.age<=1&&impactFreeze)pose={action:f.y>0?'A14':'A12',frame:2};
      const frame=stage.fighterFrame(s,i,pose);
      if(!frame)return null;
      const bounds=globalThis.StageFootprints?.[f.id]?.[pose.action]?.[pose.frame-1]||[0,0,512,512,460];
      return {f,bounds,image:graded(frame,bounds),carried:!!s.lift && s.lift.side!==i,impulse:impulses[i]};
    }).filter(Boolean);
    const ctx=stage.ctx;
    for(const {f,bounds} of actors) {
      const lift=Math.max(0,Math.min(.78,f.y/310)),w=169-lift*83,h=19-lift*8;
      ctx.globalAlpha=1-lift;ctx.drawImage(stage.shadow,f.x-f.face*11-w/2,floor+1-h/2,w,h);
      // Keep airborne shadows projected onto the floor. An exact shoe shadow is only needed at contact.
      if(f.y>5)continue;
      ctx.globalAlpha=(1-f.y/6)*.94;
      const ground=floor+(bounds[4]-460)*scale;
      for(let j=5;j+1<bounds.length;j+=2){
        const left=bounds[j],right=bounds[j+1];
        const x=f.x+f.face*((left+right)*.5-256)*scale;
        const contact=(right-left+13)*1.45;
        ctx.drawImage(stage.shadow,x-contact/2,ground-4,contact,9);
      }
    }
    ctx.globalAlpha=1;
    actors.sort((a,b)=>s.lift?Number(b.carried)-Number(a.carried):a.f.y-b.f.y);
    for(const {f,bounds,image,carried,impulse} of actors){
      ctx.save();ctx.translate(f.x,floor-f.y);ctx.scale(f.face*scale,scale);
      if(impulse && !carried) {
        // Pivot at the planted foot so the chin yields while the shoe keeps contact.
        ctx.transform(1+impulse.squash,0,-impulse.lean*f.face,1-impulse.squash,0,0);
      }
      if(carried) {
        const n=s.lift.step;
        const hoist=Math.min(1,n/7),fall=Math.max(0,(n-13)/10);
        const attached=hoist*(1-fall*fall);
        // Register each opponent's own drawing by its trunk rather than its feet.
        const px=bounds[0]+bounds[2]*.46-256, py=bounds[1]+bounds[3]*.49-460;
        const rotation=n<14?-.94*hoist:(-.35+.97*fall)*(1-fall);
        ctx.translate(px*(1-attached),py+(-156/scale-py)*attached);
        ctx.rotate(rotation);ctx.translate(-px,-py);
      }
      ctx.drawImage(image,bounds[0]-256,bounds[1]-460);ctx.restore();
    }
  }
  function polygon(ctx, points, color, ink) {
    ctx.beginPath(); ctx.moveTo(...points[0]);
    for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);
    ctx.closePath();ctx.fillStyle=color;ctx.fill();
    if(ink){ctx.strokeStyle=ink;ctx.lineWidth=1.6;ctx.stroke();}
  }
  const stop=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
  function contact(e,frame) {
    if(!['hit','guard','superHit','superGuard'].includes(e.type))return null;
    const {key,weight}=ImpactFeel.profile(e),age=frame-e.frame;
    const guard=e.type==='guard'||e.type==='superGuard';
    const life=guard?7:key==='slam'||e.ko?15:Math.round(5+weight*8);
    if(age<0||age>=life)return null;
    const air=e.action==='A09'||key==='air'||key==='airHeavy';
    const low=e.level==='low'||e.action==='A08';
    const face=e.face??e.visual?.face??1;
    return {e,age,life,key,weight,guard,face,low,air};
  }
  function recentContacts(stage,s) {
    const ordinary=s.contactFX || stage.feedback.map(f=>f.event).filter(Boolean);
    return [...ordinary,...(s.superFX||[])].map(e=>contact(e,s.frame)).filter(Boolean);
  }
  // A single push, a shorter recoil and a soft return, sampled from the simulation clock.
  function kickback(t) {
    if(t<.18)return .78+.22*Math.sin(t/.18*Math.PI/2);
    if(t<.53)return .28+.72*Math.cos((t-.18)/.35*Math.PI);
    return -.44*Math.cos((t-.53)/.47*Math.PI/2)**2;
  }
  function forces(contacts,amount,reduced) {
    const camera={x:0,y:0},actors=[null,null];
    if(reduced)return {camera,actors};
    for(const fx of contacts) {
      const {e,age,life,weight,face,guard,key,low,air}=fx, t=age/life;
      const ground=key==='slam', kick=kickback(t),strength=(guard?.42:1)*weight;
      const dx=ground?.12:air?.65:low?.95:1;
      const dy=ground?1.12:air?.67:low?.09:key==='throw'?-.62:-.16;
      camera.x+=kick*strength*face*dx*8.1;
      camera.y+=kick*strength*dy*7.2;
      if(e.side!==0&&e.side!==1)continue;
      const reaction={lean:kick*face*strength*(ground?.008:.026),
        squash:kick*strength*(ground?.027:air?.017:low?.009:.006),strength:Math.abs(kick*strength)};
      if(!actors[1-e.side]||reaction.strength>=actors[1-e.side].strength)actors[1-e.side]=reaction;
    }
    camera.x=stop(camera.x,-8.3,8.3)*amount;
    camera.y=stop(camera.y,-7.7,7.7)*amount;
    return {camera,actors};
  }
  function contactMark(ctx,fx,reduced) {
    const {e,age,life,weight,guard,face,key,air,low}=fx;
    let [x,y]=ArcadeStage.impactPoint(e);
    if(e.visual)x=e.visual.x+face*Math.min((x-e.visual.x)*face,(e.x-e.visual.x)*face+49);
    const t=age/life,progress=reduced?0:t;
    if(key==='sweep'&&!reduced&&y>floor-115){
      ctx.save();ctx.translate(x,floor-2);ctx.scale(face,1);
      ctx.globalAlpha=.70*(1-t);
      for(const [start,travel,rise] of [[-17,42,4],[0,52,8],[21,39,5]]){
        const dx=start+travel*progress, dy=-rise*Math.sin(Math.PI*progress);
        polygon(ctx,[[dx-9,dy+1],[dx+4,dy-2],[dx+13,dy],[dx,dy+2]],'#e6c6a1');
      }
      ctx.restore();
    }
    ctx.save();ctx.translate(x,y);ctx.scale(face,1);
    ctx.globalAlpha=(1-t*t);ctx.lineJoin='round';
    if(guard) {
      const r=19+weight*13+progress*12;
      ctx.lineCap='round';
      for(const [offset,width,color] of [[0,4.5,'#7cb8ce'],[-2.4,2,'#f3fffa'],[5,1.2,'#b6ebf0']]){
        ctx.beginPath();ctx.ellipse(9+offset,0,r*.54,r,-.13,1.72,4.52);
        ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
      }
      if(age<3)polygon(ctx,[[-9,1],[-2,-3],[0,-12],[3,-4],[11,-2],[3,2],[1,9],[-2,3]],'#f3fffa');
    } else {
      const colored=e.action==='A18'&&globalThis.SUPERS?.[e.id]?.color;
      const tint=colored||'#ff678f', short=key==='jab'||key==='low'||key==='skillBeat';
      ctx.rotate(air?.39:low?-.055:key==='throw'?-.77:-.12);
      const size=.50+weight*.73;
      ctx.scale(size*(1+progress*.33),size*(1-progress*.17));
      if(key==='throw'){
        ctx.beginPath();ctx.ellipse(-3,-1,22+12*progress,30+14*progress,.25,-2.5,.35);
        ctx.strokeStyle=tint;ctx.lineWidth=3*(1-t)+1;ctx.stroke();
      }
      if(!short && !reduced) {
        const halo=ctx.createRadialGradient(0,0,1,0,0,49);
        halo.addColorStop(0,'#ffc3a55c');halo.addColorStop(1,'#ff967500');
        ctx.fillStyle=halo;ctx.fillRect(-49,-49,98,98);
      }
      if(t<.75) {
        ctx.save();ctx.scale(1-t*.69,1-t*.69);
        polygon(ctx,[[-38,5],[-12,-2],[-19,-12],[-5,-6],[-1,-22],[4,-7],[23,-19],[11,-4],[54,-6],[14,2],[29,12],[7,6],[9,20],[0,8],[-16,18],[-7,6],[-31,10],[-16,4]],tint,'#653e49');
        polygon(ctx,[[-20,2],[-5,-2],[-7,-7],[0,-3],[12,-11],[6,-2],[26,-3],[6,2],[10,6],[1,4],[-4,10],[-2,4]],'#fff6da');
        ctx.restore();
      }
      const rays=short?2:4;
      for(let i=0;i<rays;i++) {
        ctx.save();ctx.rotate([-.46,.26,-.91,.82][i]);
        const tail=15+progress*(short?22:40)+i*2;
        const length=(short?13:25)*(1-t)+1;
        polygon(ctx,[[tail,-1],[tail+length,-3],[tail+4,2]],i===0||i===3?'#ffe3b0':tint);
        ctx.restore();
      }
    }
    ctx.restore();
  }
  function drawWorld(stage,s) {
    const ctx=stage.ctx,art=stage.common;
    ctx.fillStyle='#182724';ctx.fillRect(0,0,width,height);
    if(!art||!s?.fighters||stage.pair.length!==2)return;
    ctx.save();
    const reduced=stage.reduced.matches,contacts=recentContacts(stage,s);
    const {camera,actors}=forces(contacts,stage.settings.shake,reduced);
    // Paint the few exposed border pixels with the film itself when the camera recoils.
    if(camera.x||camera.y)ctx.drawImage(backdrop(art),-14,-12,width+28,height+24);
    ctx.translate(camera.x,camera.y);ctx.drawImage(backdrop(art),0,0);
    figures(stage,s,actors);ctx.drawImage(art.layer3,0,0,width,height);
    for(const fx of contacts)if(fx.e.type==='hit'||fx.e.type==='guard')contactMark(ctx,fx,reduced);
    stage.worldEffects(s);
    ctx.restore();stage.hud(s);stage.announce(s);
  }
  function calibrate(feedback,events) {
    // ArcadeStage appends one feedback record per ordinary contact, in event order.
    const contacts=events.filter(e=>e.type==='hit'||e.type==='guard');
    const first=feedback.length-contacts.length;
    contacts.forEach((e,i)=>{
      if(feedback[first+i])feedback[first+i].event=e;
    });
  }
  globalThis.SilverStagePaint={drawWorld,calibrate};
})();
