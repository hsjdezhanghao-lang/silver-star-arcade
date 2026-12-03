/* Silver Star. All painted frames below are functions of the saved simulation clock. */
(() => {
  'use strict';
  const ink = '#271d24', paper = '#fff0ce', cold = '#b7f3f3', tau = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const serif = 'Georgia,"SimSun",serif', sans = 'Arial,"Microsoft YaHei",sans-serif';

  function polygon(ctx, points, fill, edge = null, width = 1.5) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = width; ctx.stroke(); }
  }
  function stroke(ctx, color, width, outlined = true) {
    if (outlined) { ctx.strokeStyle = ink; ctx.lineWidth = width + 2.5; ctx.stroke(); }
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  }
  function line(ctx, x, y, x2, y2, color, width, outlined = true) {
    ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x2,y2); stroke(ctx,color,width,outlined);
  }
  function ellipse(ctx, x, y, rx, ry, color, width, a = 0, b = tau) {
    ctx.beginPath(); ctx.ellipse(x,y,rx,ry,0,a,b); stroke(ctx,color,width);
  }
  function sheet(ctx, x, y, w, h, tilt, color) {
    ctx.save(); ctx.translate(x,y); ctx.rotate(tilt);
    ctx.fillStyle = color; ctx.strokeStyle = ink; ctx.lineWidth = 2;
    ctx.fillRect(-w/2,-h/2,w,h); ctx.strokeRect(-w/2,-h/2,w,h);
    ctx.fillStyle = ink;
    ctx.fillRect(-w*.36,-h*.31,w*.56,3);
    for (let r = 0; r < 3; r++) ctx.fillRect(-w*.36,(r-1)*h*.16+3,w*(r===2?.43:.71),1.5);
    ctx.restore();
  }
  function brackets(ctx, w, h, color, width) {
    for (const x of [-1,1]) for (const y of [-1,1]) {
      ctx.beginPath(); ctx.moveTo(x*w*.63,y*h); ctx.lineTo(x*w,y*h);
      ctx.lineTo(x*w,y*h*.58); stroke(ctx,color,width);
    }
  }

  // Each plate has its own construction, silhouette and direction of travel.
  const plates = {
    door(ctx,p,c) {
      const open = 12 + 46*p;
      polygon(ctx,[[0,-77],[-31-open,-84],[-49-open,68],[-11,79]],'#a666394d',c,3);
      polygon(ctx,[[6,-67],[17+open,-97],[31+open,31],[15,72]],'#b35b3f3d',c,2);
      for (const y of [-51,21]) {
        line(ctx,-12,y,-27-open,y-9,c,3); line(ctx,14,y,15+open,y-18,c,3);
      }
      ctx.save();ctx.globalAlpha*=.63;
      const ray=ctx.createLinearGradient(0,0,118+80*p,0);
      ray.addColorStop(0,paper);ray.addColorStop(.52,c+'85');ray.addColorStop(1,c+'00');
      polygon(ctx,[[-5,-73],[100+90*p,-121],[76+83*p,10],[4,64]],ray);ctx.restore();
      line(ctx,-3,-68,5,62,paper,4);
    },
    alley(ctx,p,c) {
      for (const [n,offset] of [[0,-12],[1,17]]) {
        const ext=95+p*88-n*15;
        polygon(ctx,[[-ext,offset+9],[-18,offset-7],[45,offset-6],[-12,offset+1]],c,ink);
        line(ctx,-ext*.66,offset+7,32,offset-4,paper,2,false);
      }
      sheet(ctx,30+p*49,-28-46*p,30,47,-.33+p*.85,paper);
      sheet(ctx,-22-p*31,30+18*p,18,28,.25-p*.45,'#debd87');
    },
    sleeve(ctx,p,c) {
      for (const sign of [-1,1]) {
        ctx.save();ctx.scale(1,sign);
        ctx.beginPath();ctx.moveTo(-142,-7);
        ctx.bezierCurveTo(-75,-(78+36*p),15,62,92+42*p,-38);
        ctx.bezierCurveTo(38,75,-72,-32,-142,-7);ctx.closePath();
        ctx.fillStyle=sign===1?c:'#b35378';ctx.fill();
        ctx.lineWidth=2.2;ctx.strokeStyle=ink;ctx.stroke();
        ctx.beginPath();ctx.moveTo(-108,-13);
        ctx.bezierCurveTo(-46,-41,32,52,88+21*p,-29);stroke(ctx,paper,2,false);
        ctx.restore();
      }
    },
    dock(ctx,p,c,beat,floor) {
      ctx.save();ctx.rotate(-.24);ellipse(ctx,-6,-12,56+p*31,25+p*12,c,6);
      ctx.setLineDash([4,10]);ellipse(ctx,-6,-12,56+p*31,25+p*12,paper,2);ctx.restore();
      ctx.save();ctx.translate(0,floor-63);ctx.globalAlpha*=Math.min(1,.35+3*p);
      ellipse(ctx,0,52,62+98*p,6+9*p,c,2.5,.15,Math.PI*.94);
      for(let i=-2;i<=2;i++){
        const x=i*34,shift=i%2===0?10:0;
        polygon(ctx,[[x-19,36+shift],[x+5,27],[x+35+p*7,40],[x+9,53+shift+p*11]],i%2===0?c:'#a56e47',ink,2);
        line(ctx,x-4,39+shift,x+19,45+shift,'#65412e',2,false);
      }
      ctx.restore();
    },
    taxi(ctx,p,c) {
      const far=142+56*p;
      ctx.save();ctx.globalAlpha*=.69;
      polygon(ctx,[[-far,-63],[-far,-42],[14,1],[0,-10]],c);
      polygon(ctx,[[-far,58],[-far,35],[15,-3],[0,9]],paper);ctx.restore();
      for(const y of [-47,43]) line(ctx,-far,y,-far+24,y-1,paper,5);
      ctx.save();ctx.translate(28+22*p,-49-13*p);ctx.rotate(-.09);
      ctx.fillStyle='#163d37';ctx.fillRect(-36,-15,72,31);ctx.strokeStyle=c;ctx.lineWidth=2;ctx.strokeRect(-36,-15,72,31);
      for(let i=0;i<3;i++) {
        const x=-23+i*17; const bits=[[0,0,9,0],[10,1,10,6],[10,9,10,14],[0,15,9,15],[-1,9,-1,14],[-1,1,-1,6],[0,7,9,7]];
        const masks=[0x3f,0x06,0x6d]; bits.forEach((b,j)=>{if(masks[i] & (1<<j))line(ctx,x+b[0],b[1]-7,x+b[2],b[3]-7,c,2,false);});
      }
      ctx.restore();
    },
    film(ctx,p,c) {
      ctx.save();ctx.rotate(-.16);ctx.translate(-14+20*p,0);
      ctx.fillStyle='rgba(30,22,19,.78)';ctx.fillRect(-119,-30,193,60);
      for(const y of [-27,22]){
        line(ctx,-117,y-3,75,y-3,c,2);
        for(let x=-115;x<68;x+=14){ctx.fillStyle=paper;ctx.fillRect(x,y,7,5);}
      }
      for(let x=-106;x<68;x+=42){ctx.strokeStyle=c;ctx.lineWidth=1.6;ctx.strokeRect(x,-17,34,34);}
      ctx.restore(); brackets(ctx,38+24*p,33+16*p,paper,4);
    },
    shutter(ctx,p,c) {
      brackets(ctx,45+70*p,30+39*p,c,4);
      ctx.save();ctx.rotate(-.4+p*.8);
      for(let i=0;i<6;i++){
        ctx.rotate(tau/6);
        polygon(ctx,[[8,-11],[21,-35],[39,-7],[18,2]],i%2?c:'#547d8b',ink);
      }
      ctx.restore();
      line(ctx,-91-17*p,8,-64-17*p,8,paper,2);
      line(ctx,57+23*p,-12,79+23*p,-12,paper,2);
    },
    gong(ctx,p,c,beat) {
      const count=clamp(beat || 1,1,4);
      if(count===4){
        // The open side leaves the attacker's wrist and both faces visible.
        for(const [rx,ry,start,end,width,color] of [[38,64,-1.08,.49,3,c],[52,80,-1.12,-.34,2.2,'#ffdea2'],[53,80,-.18,.67,3.6,'#d9874e'],[63,93,-.61,.11,1.8,'#ffe9ba']]){
          ctx.beginPath();ctx.ellipse(2,0,rx*(.82+p*.55),ry*(.82+p*.55),-.11,start,end);
          stroke(ctx,color,width,false);
        }
        if(p>.15)for(const [x,y] of [[52,-46],[68,-16],[55,32],[35,57]]){
          const dx=x*(.9+p*.55),dy=y*(.9+p*.55);
          polygon(ctx,[[dx,dy],[dx+10,dy+Math.sign(y)*7],[dx+5,dy+4]],'#fed792');
        }
      }else{
        ctx.beginPath();ctx.ellipse(1,0,23+6*count+12*p,18+5*count+10*p,0,-.79,.52);
        stroke(ctx,'#ffcf81',2,false);
      }
      ctx.scale(.52+.12*count,.52+.12*count);
      polygon(ctx,[[-23,4],[-8,-2],[-13,-10],[-2,-5],[3,-17],[6,-5],[22,-13],[14,-2],[31,-1],[12,4],[18,13],[5,7],[-3,17],[-2,6]],'#e8a257','#6a4639',1.3);
      polygon(ctx,[[-11,3],[-2,-2],[2,-8],[5,-2],[17,-3],[6,2],[7,7],[1,4]],'#fff0bd');
    },
    ledger(ctx,p,c) {
      const slip=2+(1-p)*27;
      sheet(ctx,-slip,-12,91,48,-.13,'#d0a799');
      sheet(ctx,slip,5,94,51,.06,paper);
      ctx.save();ctx.rotate(-.16);
      ctx.translate(18,-1);ctx.strokeStyle='#a64945';ctx.lineWidth=5;ctx.strokeRect(-20,-18,42,38);
      line(ctx,-13,-6,13,-6,'#a64945',3,false); line(ctx,-11,5,12,5,'#a64945',3,false);
      line(ctx,4,-12,4,13,'#a64945',3,false);ctx.restore();
    },
    wheel(ctx,p,c) {
      ctx.save();ctx.translate(-22,-3); ctx.rotate(-.28+p*.48);
      const r=53+20*p;
      ellipse(ctx,0,0,r,r,c,5,Math.PI*.75,Math.PI*1.94);
      ellipse(ctx,0,0,r-7,r-7,paper,2,Math.PI*.75,Math.PI*1.94);
      for(let i=0;i<8;i++){
        const a=Math.PI*(.77+i*.16);
        line(ctx,0,0,(r-6)*Math.cos(a),(r-6)*Math.sin(a),c,1.8);
      }
      ctx.restore();
      sheet(ctx,29+53*p,20-17*p,43,28,-.36+p*.6,paper);
      sheet(ctx,10+21*p,39+24*p,31,21,.22+p*.6,'#c3c8b9');
    },
    thread(ctx,p,c) {
      const reach=133+19*p;
      for(let i=0;i<2;i++){
        ctx.beginPath();ctx.moveTo(-reach,20+i*6);
        ctx.bezierCurveTo(-20,18+35*i,33,-65+22*p,65,0);
        ctx.bezierCurveTo(98,66-23*p,8,52,-7,8-i*2);
        stroke(ctx,i===0?c:paper,i===0?3:1.5);
      }
      for(let i=0;i<8;i++)line(ctx,-55+i*15,11-i*2,-49+i*15,-1-i*2,c,2);
      polygon(ctx,[[38,-4],[105+12*p,-34],[47,3]],paper,ink);
    },
    gate(ctx,p,c) {
      const bottom=5+35*p;
      for(let i=0;i<5;i++){
        const y=bottom-i*13,w=73-i*6;
        polygon(ctx,[[-w,y-4],[w+10,y-17],[w+5,y-8],[-w-2,y+5]],i%2?c:'#ac6351',ink,2);
      }
      for(let i=0;i<7;i++) {
        const dx=(i-3)*24;const dy=19+Math.abs(i-3)*5;
        polygon(ctx,[[dx*.63,bottom+5],[dx*(1+p),bottom+dy+20*p],[dx*.66+3,bottom+3]],paper,ink,1);
      }
    }
  };

  // Calibrated knuckle, shoe or shoulder tips on the existing 512px A18 drawings.
  const tips = {
    '01':{4:[360,249]},'02':{4:[477,230]},'03':{5:[324,265]},'04':{3:[305,159]},
    '05':{4:[335,204],5:[283,230]},'06':{4:[353,210]},'07':{4:[334,227]},
    '08':{2:[339,251],4:[332,281],5:[477,223]},'09':{2:[424,200],5:[437,208]},
    '10':{4:[321,289],5:[476,253]},'11':{3:[470,257],4:[500,262]},'12':{4:[308,256]}
  };
  function point(e) {
    const pose=e.visual;
    if(!pose || (e.id==='04' && pose.landed))return [e.x,e.y];
    const mark=e.id==='03' && e.beat===2 ? [384,187] : tips[e.id]?.[pose?.frame];
    if(e.id==='08' && e.beat>=1 && e.beat<=4) {
      const [x,y]=[[82,-222],[97,-202],[84,-223],[192,-253]][e.beat-1];
      // The event holds the victim's position before recoil; the contact frame already shows that recoil.
      const recoil=e.type==='superHit'?(e.finisher?38:4):0;
      const limit=(e.x-pose.x)*pose.face+49+recoil;
      return [pose.x+pose.face*Math.min(x,limit),608-pose.y+y];
    }
    if (!mark) return [e.x,e.y];
    const reach=Math.min((mark[0]-256)*1.08,(e.x-pose.x)*pose.face+71);
    return [pose.x+pose.face*reach,608-pose.y+(mark[1]-460)*1.08];
  }
  function burst(ctx, age, c, heavy, reduced) {
    const t=clamp(age/14,0,1), scale=heavy?1:.76;
    ctx.save(); ctx.scale(scale,scale);
    if (!reduced) for (let i=0;i<8;i++) {
      const a=i*tau/8+.18, inner=17+49*t, outer=inner+(i%3===0?67:36)*(1-t);
      ctx.save();ctx.rotate(a);
      polygon(ctx,[[inner,-3.1],[outer,-2.5-i%3],[inner+6,2.1]],i%3===1?paper:c,ink,1);
      ctx.restore();
    }
    const r=Math.max(3,(1-t)*(heavy?40:29));
    polygon(ctx,[[-r,1],[-7,-7],[3,-r*.95],[9,-8],[r*1.21,-4],[12,6],[-2,r*.82],[-7,8]],paper,ink,2.2);
    ctx.restore();
  }
  function radiance(ctx,c,p,heavy,reduced) {
    const reach=heavy?130:88;
    ctx.save();ctx.globalCompositeOperation='screen';
    ctx.scale(1,.77);
    const light=ctx.createRadialGradient(0,0,2,0,0,reach);
    light.addColorStop(0,paper+'d6');light.addColorStop(.18,c+'af');light.addColorStop(.52,c+'4d');light.addColorStop(1,c+'00');
    ctx.fillStyle=light;ctx.fillRect(-reach,-reach,reach*2,reach*2);
    if(!reduced) for(let i=0;i<13;i++){
      const a=i*2.39996+.27;
      ctx.save();ctx.rotate(a);
      const start=57+(i%3)*11+65*p;
      line(ctx,start,-1,start+7+(i%4)*4,-3,c,i%3===0?2:1,false);
      ctx.restore();
    }
    ctx.restore();
  }
  function sceneEffect(ctx, e, age, reduced) {
    const skill=SUPERS[e.id];
    const start=e.type==='superStart', miss=e.type==='superMiss', guard=e.type==='superGuard', hit=e.type==='superHit';
    const isGong=hit&&skill?.fx==='gong';
    const ticks=start?17:miss?10:guard?13:isGong?(e.finisher?13:7):e.finisher?28:18;
    if (!skill || age<0 || age>=ticks) return;
    const [x,y]=point(e), t=age/ticks;
    const p=reduced?.4:1-(1-t)*(1-t);
    const beatStrength=hit?ImpactFeel.profile(e).weight:0;
    ctx.save();
    ctx.translate(x,y);ctx.scale(e.face,1);
    ctx.globalAlpha=clamp((1-t)*3,0,1);
    if (guard) {
      const radius=31+19*p;
      ellipse(ctx,14,0,radius*.76,radius,cold,6,Math.PI*.53,Math.PI*1.56);
      ellipse(ctx,19,1,radius*.78,radius,paper,1.5,Math.PI*.66,Math.PI*1.41);
    } else if (miss) {
      ctx.globalAlpha*=.62;
      for(let j=0;j<3;j++)line(ctx,-42-j*6-16*p,j*7,5-j*12,j*7-5,skill.color,1.9,false);
    } else if(isGong) {
      plates.gong(ctx,p,skill.color,e.beat);
    } else {
      const size=start?.5+.16*p:hit&&!e.finisher?.64+.24*beatStrength:1;
      ctx.scale(size,size);
      ctx.globalAlpha*=start?.72:1;
      if (hit) radiance(ctx,skill.color,p,e.finisher,reduced);
      ctx.save();ctx.globalCompositeOperation='screen';
      plates[skill.fx](ctx,p,skill.color,e.beat,(608-y)/size);
      ctx.restore();
      if (hit && age<12) burst(ctx,age,skill.color,e.finisher,reduced);
    }
    ctx.restore();
  }
  function titleStrip(ctx, pair, e, age, reduced) {
    if (age>=42) return;
    const right=e.side===1, skill=SUPERS[e.id];
    if (!skill) return;
    ctx.save();
    const shift=reduced?0:Math.max(0,1-age/6)**2*37;
    ctx.translate(right?1280-29-318+shift:29-shift,121);
    ctx.globalAlpha=Math.min(1,(42-age)/9);
    polygon(ctx,[[0,0],[318,0],[306,48],[0,48]],'#292024',skill.color,1.4);
    ctx.save();ctx.beginPath();ctx.rect(2,1,61,46);ctx.clip();
    ctx.drawImage(pair[e.side].portrait,2,-1,62,62);ctx.restore();
    ctx.fillStyle=skill.color;ctx.fillRect(66,4,3,40);
    ctx.fillStyle=paper;ctx.textBaseline='middle';ctx.font='bold 27px '+serif;ctx.textAlign='left';
    ctx.fillText(skill.name,79,26,158);
    ctx.fillStyle=skill.color;ctx.font='bold 12px '+sans;ctx.textAlign='right';
    ctx.fillText('绝 招',297,24);
    ctx.restore();
  }
  const cues = {
    // Oscillator, opening pitch, destination pitch, short physical resonance.
    door:['triangle',225,89,.18], alley:['sawtooth',141,304,.12],
    sleeve:['sine',431,658,.16], dock:['triangle',149,61,.15],
    taxi:['square',482,552,.065], film:['triangle',639,318,.06],
    shutter:['noise',6200,1130,.053], gong:['sine',272,243,.32],
    ledger:['noise',2820,705,.08], wheel:['triangle',224,558,.17],
    thread:['sine',892,673,.19], gate:['sawtooth',161,50,.18]
  };
  // Attack, body and floor resonate at different pitches. Short jabs leave room for the next beat.
  const bodySounds = {
    // Body pitch, final pitch, tail (seconds), surface noise pitch.
    jab:        [218,101,.079,4520], low:        [167,79,.091,2900],
    heavy:      [159,52,.165,3270],  sweep:      [129,50,.145,2240],
    air:        [234,88,.108,5050],  airHeavy:   [185,55,.159,4180],
    skillBeat:  [212,92,.082,3840],  skill:      [164,57,.149,3520],
    skillFinish:[144,51,.171,3360],  throw:      [113,43,.208,1750],
    superBeat:  [191,76,.101,3910],  superFinish:[134,44,.209,3650],
    slam:       [106,37,.265,1560]
  };
  const rumble = {
    // Low motor, high motor, pulse length in milliseconds.
    jab:[.11,.32,23], low:[.16,.28,27], heavy:[.61,.42,56], sweep:[.48,.33,50],
    air:[.22,.43,31], airHeavy:[.55,.55,57], skillBeat:[.22,.33,25], skill:[.51,.48,49],
    skillFinish:[.65,.52,62], throw:[.73,.33,73], superBeat:[.29,.44,31],
    superFinish:[.84,.56,86], slam:[.92,.49,97], guard:[.07,.28,18], superGuard:[.14,.43,27],
    ko:[.9,.61,96]
  };
  async function driveMotor(actuator, pulse, current) {
    const [strongMagnitude,weakMagnitude,duration]=pulse;
    if (typeof actuator.playEffect==='function') {
      try {
        const result=await actuator.playEffect('dual-rumble',{duration,strongMagnitude,weakMagnitude});
        if (result!==false && result!=='not-supported' && result!=='invalid-parameter') return true;
      } catch (_) { /* Some legacy actuators only implement pulse. */ }
    }
    if (current() && typeof actuator.pulse==='function') {
      try { return (await actuator.pulse(Math.max(strongMagnitude,weakMagnitude),duration))!==false; }
      catch (_) { /* The device may have disconnected. */ }
    }
    return false;
  }

  class SuperStage extends ScreeningStage {
    fighterFrame(state,index,pose) {
      return this.pair[index].frames[pose.action]?.[pose.frame];
    }
    impactSound(e,key,weight,mix) {
      const note=(shape,a,b,t,vol,delay=0)=>this.voice(shape,a,b,t,vol*mix,delay);
      const cue=cues[SUPERS[e.id]?.fx];
      if (key==='superStart') {
        if (cue) {
          const [wave,a,b,len]=cue;
          note(wave,a,b,len,.21);
          note('triangle',a*1.5,b*1.5,len*.68,.10,.042);
        }
        return;
      }
      if (key==='whiff' || key==='superMiss') {
        const broad=e.strong || e.power==='heavy' || e.power==='special', low=e.action==='A08';
        note('noise',low?1940:broad?2800:4260,low?510:broad?790:1350,broad?.112:.066,broad?.22:.16);
        if (key==='superMiss') note('noise',1450,590,.100,.09,.035);
        return;
      }
      if (key==='guard' || key==='superGuard') {
        const hard=weight>.26;
        note('noise',hard?6450:5160,2250,hard?.078:.054,hard?.53:.41);
        note('triangle',e.counter?1255:925,e.counter?1030:570,hard?.103:.079,hard?.26:.21,.004);
        if (hard) note('sine',347,157,.076,.17,.011);
        return;
      }
      if (key==='ko') {
        // The contacting blow already played. Open a short gap before the resonant tail.
        note('triangle',127,46,.31,.35,.058);
        note('noise',1370,245,.21,.26,.073);
        return;
      }
      const body=bodySounds[key];
      if (!body) return;
      const [start,end,tail,edge]=body;
      note('noise',edge,edge*.29,tail*.63,.35+.26*weight);
      note('sine',start,end,tail,.21+.34*weight,.004);
      note('triangle',start*2.7,end*2.1,tail*.64,.105+.105*weight,.008);
      if (key==='sweep' || key==='throw' || key==='slam')
        note('noise',key==='sweep'?2310:1210,355,tail*.86,.27,.025);
      if (cue && (e.action==='A18' || e.type==='superHit' || e.power==='special')) {
        const [wave,a,b,len]=cue;
        const big=e.type==='superHit';
        note(wave,a*(1+.04*(e.beat||1)),b,len*(big?1:.69),big?.21:.135,.018);
        if (big && e.finisher) note('sine',end*1.57,end*.91,tail*.94,.21,.044);
      }
    }
    impactHaptics(pulse) {
      if (!this.settings.vibration || this.reduced.matches) return;
      const now=performance.now(), strength=Math.max(pulse[0],pulse[1]);
      if (now<this.motorUntil && strength<this.motorStrength*.8) return;
      this.motorUntil=now+pulse[2];
      this.motorStrength=strength;
      const token=this.motorToken=(this.motorToken||0)+1;
      const current=()=>token===this.motorToken && this.settings.vibration && !this.reduced.matches;
      const phone=()=>{
        if (!current() || navigator.userActivation?.hasBeenActive===false) return;
        try { this.phonePulse=Boolean(navigator.vibrate?.(pulse[2])); }
        catch (_) { /* Vibration is optional on desktop and in embedded pages. */ }
      };
      let devices=[];
      try {
        devices=Array.from(navigator.getGamepads?.()||[]).filter(Boolean)
          .map(p=>p.vibrationActuator||p.hapticActuators?.[0])
          .filter(a=>a && (a.playEffect || a.pulse));
      } catch (_) { /* Gamepads may be denied while phone vibration remains available. */ }
      if (!devices.length) { phone(); return; }
      this.lastActuators=devices;
      this.vibrating=true;
      Promise.all(devices.map(a=>driveMotor(a,pulse,current))).then(played=>{
        if (!played.some(Boolean)) phone();
      });
    }
    stopHaptics() {
      this.motorToken=(this.motorToken||0)+1;
      this.motorUntil=this.motorStrength=0;
      super.stopHaptics();
      if (this.phonePulse) {
        try { navigator.vibrate?.(0); } catch (_) {}
        this.phonePulse=false;
      }
    }
    step(events,state,settings) {
      super.step(events,state,settings,false);
      SilverStagePaint.calibrate(this.feedback,events);
      if (!events.length) return;
      // A mirror match can land identical, phase-aligned sounds on the same sample.
      const mix=1/Math.max(1,events.filter(e=>e.type!=='ko').length);
      let strongest=null;
      for (const e of events) {
        const {key,weight}=ImpactFeel.profile(e);
        if (e.type==='round') this.soundCue('round',e.power,state);
        else if (this.settings.sound) this.impactSound(e,key,weight,mix);
        let pulse=rumble[key];
        if (key==='guard' && weight>.26) pulse=[.13,.38,24];
        if (pulse && (!strongest || Math.max(pulse[0],pulse[1])>Math.max(strongest[0],strongest[1]))) strongest=pulse;
      }
      if (strongest) this.impactHaptics(strongest);
    }
    draw(state) {
      if (!state) return super.draw(state);
      SilverStagePaint.drawWorld(this,state);
    }
    worldEffects(state) {
      const latest=[null,null];
      for(const e of state.superFX||[])latest[e.side]=e;
      for(const e of latest)if(e)sceneEffect(this.ctx,e,state.frame-e.frame,this.reduced.matches);
    }
    hud(state) {
      super.hud(state);
      const titles=[null,null];
      for(const e of state.superFX||[])if(e.type==='superStart')titles[e.side]=e;
      for(const title of titles)if(title)titleStrip(this.ctx,this.pair,title,state.frame-title.frame,this.reduced.matches);
    }
  }
  globalThis.SuperStage=SuperStage;
})();
