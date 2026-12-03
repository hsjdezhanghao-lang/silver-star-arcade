/* Silver Star: fixed 60 Hz simulation. Drawing and sound consume returned events. */
(function (global) {
  "use strict";
  const ROUND = 99 * 60, FLOOR = 608, LEFT = 68, RIGHT = 1212;
  const INTRO = 66, INTERVAL = 112, GAP = 80;
  const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
  const integer = (v, low, high) => Number.isSafeInteger(v) && v >= low && v <= high;
  const real = (v, low, high) => Number.isFinite(v) && v >= low && v <= high;
  const sum = a => a.reduce((x, y) => x + y, 0);
  const idle = {dir:0, down:false, jump:false, light:false, heavy:false, special:false};
  const free = new Set(["A01","A02","A03","A04","A05"]);
  const defense = new Set(["A10","A11"]);
  const offense = new Set(["A06","A07","A08","A09","A18"]);
  const hurt = new Set(["A12","A13","A14"]);
  const downed = new Set(["A15","A16"]);
  const art = Array.from({length:18}, (_, i) => "A" + String(i + 1).padStart(2,"0"));
  let catalog;
  function data() {
    if (!catalog) {
      const source = global.GAME_DATA || (typeof GAME_DATA === "undefined" ? null : GAME_DATA);
      if (!source || !Array.isArray(source.cast) || !Array.isArray(source.actions))
        throw new Error("Load GAME_DATA before using Battle.");
      catalog = {people:new Map(source.cast.map(p => [p.id,p])), times:new Map(source.actions.map(a => [a.id,a.ticks]))};
    }
    return catalog;
  }
  function times(f) {
    return f.action === "A18" ? data().people.get(f.id).skillTicks : data().times.get(f.action);
  }
  function picture(f, age=f.age) {
    const t = times(f), total = sum(t);
    let remaining = ["A01","A02","A03"].includes(f.action) ? age % total : age;
    for (let i = 0; i < t.length; i++) {
      if (remaining < t[i]) return i + 1;
      remaining -= t[i];
    }
    return t.length;
  }
  function anim(s, i) {
    const f = s.fighters[i];
    return {action:f.action,frame:picture(f,Math.max(0,f.age-1))};
  }
  function begin(f,action) {
    f.action=action; f.age=0; f.connected=0; f.counter=false; f.follow=false;
    f.shifted=false; f.stun=0; f.recover=0; f.strong=false; f.airAttack=false;
  }
  function pose(f,action) { if (f.action!==action) begin(f,action); }
  function person(id,i) {
    return {id,x:i===0?401:879,y:0,vy:0,vx:0,face:i===0?1:-1,hp:100,action:"A01",age:0,
      connected:0,counter:false,follow:false,shifted:false,stun:0,recover:0,strong:false,airAttack:false,
      guardWindow:0, charge:0,chargedAt:-100,lastLight:-100, history:[], intentDir:0,intentDown:false,
      buffer:"",bufferUntil:0};
  }
  function create(first,second,mode) {
    const ids = [first,second].map(id=>String(id).padStart(2,"0"));
    if (!ids.every(id=>data().people.has(id)) || !["cpu","versus"].includes(mode)) throw new RangeError("Invalid fighters or mode");
    return {version:1,mode,fighters:ids.map(person),phase:"intro",phaseTick:0,round:1,clock:ROUND,time:99,
      wins:[0,0],winner:null,hitstop:0,frame:0,seed:(0x486b1996 + Number(ids[0])*65537 + Number(ids[1])*257)>>>0,
      ai:{wait:0,dir:0,down:false}};
  }
  function read(raw) {
    if (!raw) return idle;
    return {dir:raw.dir===1?1:raw.dir===-1?-1:0,down:raw.down===true,jump:raw.jump===true,
      light:raw.light===true,heavy:raw.heavy===true,special:raw.special===true};
  }
  function random(s) { s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0; return s.seed / 4294967296; }
  function cpu(s) {
    const brain=s.ai,f=s.fighters[1],enemy=s.fighters[0],toward=enemy.x>=f.x?1:-1;
    if (brain.wait>0) {brain.wait--;return {...idle,dir:brain.dir,down:brain.down};}
    const d=Math.abs(f.x-enemy.x), roll=random(s), reaction=random(s);
    brain.wait=3+Math.floor(random(s)*7);
    let intent={...idle};
    if (d>197) {
      intent.dir=toward;
      if (d<285 && roll>.86) intent.jump=true;
    } else if (offense.has(enemy.action) && roll<.52) {
      intent.dir=-toward; intent.down=enemy.action==="A08" || reaction<.18;
    } else {
      intent.dir=d>115?toward:0;
      if (roll<.19) intent.special=true;
      else if (roll<.43) intent.heavy=true;
      else if (roll<.76) {intent.light=true;intent.down=reaction<.22;}
      else if (roll<.87) {intent.dir=-toward;intent.down=reaction<.4;}
      else if (roll>.95) intent.jump=true;
    }
    brain.dir=intent.dir;brain.down=intent.down;return intent;
  }
  function remember(f,input,now) {
    f.intentDir=input.dir; f.intentDown=input.down;
    const rel=input.dir*f.face, code=(input.down?2:input.jump?8:5)+rel;
    if (!f.history.length || f.history[f.history.length-1].d!==code)
      f.history.push({d:code,t:now});
    f.history=f.history.filter(k=>now-k.t<=32).slice(-12);
    if (rel===-1) {f.charge=Math.min(60,f.charge+1);if(f.charge>=21)f.chargedAt=now;}
    else f.charge=0;
  }
  function pattern(f,codes,now) {
    let j=codes.length-1;
    for(let i=f.history.length-1;i>=0 && j>=0;i--) {
      const k=f.history[i]; if(now-k.t>22)break;
      if(k.d===codes[j])j--;
    }
    return j<0;
  }
  function command(f,enemy,input,now) {
    if(input.special)return true;
    const front=input.dir===f.face, back=input.dir===-f.face;
    switch(f.id) {
      case "01":return input.heavy && front && pattern(f,[2,3,6],now);
      case "02":return input.heavy && front && pattern(f,[4,6],now);
      case "03":return input.light && input.jump && f.history.some(k=>k.d<=3 && now-k.t<=16);
      case "04":return input.heavy && front && Math.abs(enemy.x-f.x)<=111;
      case "05":return input.light && f.guardWindow>0;
      case "06":return input.light && back && pattern(f,[2,1,4],now);
      case "07":return input.light && front && pattern(f,[4,6],now);
      case "08":return input.light && front && pattern(f,[2,3,6],now);
      case "09":return input.light && front && now-f.lastLight<=18;
      case "10":return input.heavy && input.jump && f.history.some(k=>k.d<=3 && now-k.t<=16);
      case "11":return input.light && back && pattern(f,[6,4],now);
      case "12":return input.heavy && front && now-f.chargedAt<=9;
      default:return false;
    }
  }
  function launch(f,enemy,input,speed) {
    const wanted=f.buffer, airborne=f.y>0;
    if ((wanted==="special" || wanted==="series") && !airborne) {
      const confirmed=f.id==="05" && f.guardWindow>0;
      begin(f,"A18"); f.counter=confirmed; f.follow=wanted==="series";
      if(confirmed)f.guardWindow=0;
    } else if(wanted==="jump" && !airborne) {
      begin(f,"A05");f.vy=16;f.vx=input.dir*4.15*speed;
    } else if(wanted==="light" || wanted==="heavy") {
      if(airborne && f.airAttack)return false;
      begin(f,airborne?"A09":input.down?"A08":wanted==="light"?"A06":"A07");
      f.strong=wanted==="heavy";if(airborne)f.airAttack=true;
    } else return false;
    f.buffer="";return true;
  }
  function control(f,enemy,input,now,speed) {
    if(f.guardWindow>0)f.guardWindow--;
    if (f.y===0 && (free.has(f.action)||defense.has(f.action))) f.face=enemy.x>=f.x?1:-1;
    remember(f,input,now);
    const wasConfirm=f.id==="09" && f.action==="A18" && picture(f)<=3 && (input.light || input.special);
    if(wasConfirm)f.follow=true;
    const sig=command(f,enemy,input,now);
    const key=sig?(f.id==="09" && input.light && !input.special?"series":"special"):input.jump?"jump":input.heavy?"heavy":input.light?"light":"";
    if(input.light)f.lastLight=now;
    if(key && !wasConfirm) {f.buffer=key;f.bufferUntil=now+5;}
    if(f.buffer && now>f.bufferUntil)f.buffer="";
    const part=picture(f);
    if(f.action==="A18" && f.id==="09" && part>=4 && !f.follow)begin(f,"A01");
    if(offense.has(f.action) && f.age>=sum(times(f))+f.recover) {
      const aired=f.y>0;begin(f,aired?"A05":"A01");f.airAttack=aired;
    }
    if(defense.has(f.action)||hurt.has(f.action)) {
      if(f.age>=f.stun)begin(f,f.y>0?"A05":"A01");
    } else if(f.action==="A15" && f.y===0 && f.age>=sum(times(f)))begin(f,"A16");
    else if(f.action==="A16" && f.age>=sum(times(f)))begin(f,"A01");
    const specialCancel=(f.buffer==="special" || f.buffer==="series") &&
      ((f.id==="05" && f.guardWindow>0 && defense.has(f.action)) ||
       (f.id==="09" && f.action==="A06" && f.age>=2));
    if(!free.has(f.action) && !specialCancel)return;
    if(f.buffer && launch(f,enemy,input,speed))return;
    if(f.y>0) {pose(f,"A05");return;}
    if(input.down)pose(f,"A04");
    else if(input.dir) {
      pose(f,input.dir===f.face?"A02":"A03");
      f.x+=input.dir*(f.action==="A02"?5:3.65)*speed;
    } else pose(f,"A01");
  }
  function separate(a,b) {
    a.x=clamp(a.x,LEFT,RIGHT);b.x=clamp(b.x,LEFT,RIGHT);
    if(Math.abs(a.y-b.y)>129)return;
    const left=a.x<=b.x?a:b,right=left===a?b:a;
    if(right.x-left.x>=GAP)return;
    const mid=clamp((left.x+right.x)/2,LEFT+GAP/2,RIGHT-GAP/2);
    left.x=mid-GAP/2;right.x=mid+GAP/2;
  }
  function cross(f,target) {
    const side=target.x>=f.x?1:-1;
    const mid=clamp((f.x+target.x)/2,LEFT+GAP/2,RIGHT-GAP/2);
    f.x=mid+side*GAP/2;target.x=mid-side*GAP/2;f.face=-side;
  }
  function mobility(f,target) {
    if(f.action==="A18") {
      const p=picture(f),dist=Math.abs(target.x-f.x);
      switch(f.id) {
        case "01":if(p===2||p===3)f.x+=7*f.face;break;
        case "02":if(p===2||p===3)f.x+=4*f.face;break;
        case "03":
          if(p===1)f.x+=3*f.face;
          if(p===4&&!f.shifted) {f.shifted=true;if(dist<163 && target.y<45)cross(f,target);}
          break;
        case "07":if(p===2)f.x-=3*f.face;else if(p===3)f.x+=6*f.face;break;
        case "10":if(p===3 && !f.shifted) {f.shifted=true;f.vy=8.7;f.vx=5*f.face;}break;
        case "11":if(p===2)f.x+=3*f.face;else if(p>=5)f.x-=4*f.face;break;
        case "12":if(p===2||p===3)f.x+=7*f.face;break;
      }
    }
    if(f.y>0 || f.vy>0 || f.vy<0) {
      f.x+=f.vx;f.y+=f.vy;f.vy-=.88;
      if(f.y<=0) {
        f.y=0;f.vy=0;f.vx=0;f.airAttack=false;
        if(f.action==="A09" || f.action==="A05")begin(f,"A01");
      }
    }
  }
  // Reach is measured between character axes. Height is above the attacker's foot.
  function strike(slot,reach,height,damage,level,power,knock=false,shove=18,stun=10) {
    return {slot,reach,height,damage,level,power,knock,shove,stun};
  }
  function active(f) {
    const p=picture(f);
    switch(f.action) {
      case "A06":return p===2?strike(1,141,155,6,"mid","light",false,9,7):null;
      case "A07":return p===3?strike(1,164,175,12,"mid","heavy",true,31):null;
      case "A08":return p===3?strike(1,157,53,f.strong?10:7,"low",f.strong?"heavy":"light",f.strong,14):null;
      case "A09":return p===3?strike(1,153,72,f.strong?12:9,"high","heavy",false,24):null;
      case "A18":
        switch(f.id) {
          case "01":return p===4?strike(1,165,163,16,"mid","special",true,36):null;
          case "02":return p===4?strike(1,195,207,14,"mid","special",false,25):null;
          case "03":return p===5?strike(1,146,156,14,"mid","special",false,25):null;
          case "04":return p===3?strike(1,110,130,19,"throw","special",true,12):null;
          case "05":return f.counter&&(p===4||p===5)?strike(p===4?1:2,177,148,7,"mid","special",false,5):null;
          case "06":return f.counter&&p===4?strike(1,195,160,17,"mid","special",true,25):null;
          case "07":return p===4?strike(1,156,156,14,"mid","special",false,18):null;
          case "08":return p===2?strike(1,148,151,4,"mid","special",false,4,2):
            p===4?strike(2,166,164,13,"mid","special",true,24):null;
          case "09":return p===2?strike(1,143,149,5,"mid","special",false,4,5):
            p===5&&f.follow?strike(2,172,162,13,"mid","special",false,28):null;
          case "10":return (p===4||p===5)?strike(1,161,106,15,"high","special",true,26):null;
          case "11":return (p===3||p===4)?strike(1,222,153,13,"mid","special",false,20):null;
          case "12":return p===4?strike(1,151,173,16,"mid","special",false,60,13):null;
        }
    }
    return null;
  }
  function notice(type,x,y,power="light") {return {type,x:clamp(x,0,1280),y:clamp(y,0,720),power};}
  function evaluate(f,t) {
    const a=active(f);
    if(!a || (f.connected&a.slot) || downed.has(t.action) || t.hp<=0)return null;
    const dx=(t.x-f.x)*f.face;
    if(dx< -8 || dx>a.reach || (a.level==="throw" && (t.y>0||f.y>0)))return null;
    const part=picture(t), spec=t.action==="A18", h=f.y+a.height;
    if(a.level!=="throw") {
      if(spec && t.id==="07" && part===2 && a.level==="mid")return null;
      if(spec && t.id==="10" && (part===3||part===4) && a.level==="low")return null;
      const crouch=t.action==="A04" || t.action==="A11" || t.action==="A13";
      if(h<t.y+7 || h>t.y+(crouch?171:313))return null;
    }
    const anti=spec && !t.counter && a.level!=="throw" && ((t.id==="05"&&part<=3)||(t.id==="06"&&(part===2||part===3)));
    const back=t.intentDir===(f.x<t.x?1:-1);
    const crouch=defense.has(t.action)?t.action==="A11":t.intentDown;
    const guard=!anti && a.level!=="throw" && t.y===0 && (defense.has(t.action)||(free.has(t.action)&&back)) &&
      (a.level==="mid" || (a.level==="low"&&crouch) || (a.level==="high"&&!crouch));
    const visual={id:f.id,action:f.action,frame:picture(f),x:f.x,y:f.y,face:f.face};
    return {a,anti,guard,crouch,side:f.face,x:t.x-f.face*31,y:FLOOR-h,visual,wasCrouched:t.action==="A04"||t.action==="A11"};
  }
  function apply(s,f,t,r,events) {
    const {a}=r, blocked=r.guard||r.anti;
    events.push({...notice(blocked?"guard":"hit",r.x,r.y,a.power),visual:r.visual});
    s.hitstop=Math.max(s.hitstop,blocked?3:a.power==="light"?3:6);
    if(r.anti) {
      t.counter=true;
      if(t.id==="06")t.age=times(t).slice(0,3).reduce((m,n)=>m+n,0)-1;
      return;
    }
    if(r.guard) {
      begin(t,r.crouch?"A11":"A10");t.stun=a.power==="light"?5:8;
      if(!r.crouch)t.guardWindow=15;
      t.x+=r.side*Math.min(a.shove*.3,10);return;
    }
    t.hp=Math.max(0,t.hp-a.damage);t.guardWindow=0;t.buffer="";
    if(a.level==="throw")cross(f,t);
    t.x+=(a.level==="throw"?f.face:r.side)*a.shove;
    if(a.knock || t.hp===0) {
      begin(t,"A15");t.vy=a.level==="throw"?7:4;t.vx=(a.level==="throw"?f.face:r.side)*2.1;
    } else {
      begin(t,t.y>0?"A14":r.wasCrouched?"A13":"A12");t.stun=a.stun;
    }
  }
  function roundEnd(s,events) {
    const a=s.fighters[0],b=s.fighters[1];
    s.winner=a.hp===b.hp?-1:a.hp>b.hp?0:1;s.phase="roundEnd";s.phaseTick=0;s.hitstop=0;
    if(s.winner>=0)s.wins[s.winner]++;
    s.fighters.forEach((f,i)=>{
      f.buffer="";f.guardWindow=0;f.vx=0;f.vy=0;f.y=0;
      if(i===s.winner)begin(f,"A17");
      else if(f.hp===0)begin(f,"A15");
      else begin(f,"A01");
    });
    events.push(notice((!a.hp||!b.hp)?"ko":"round",640,286,"heavy"));
  }
  function tick(s,inputs,options) {
    if(s.phase==="matchEnd")return [];
    const out=[];s.frame++;
    if(s.phase==="intro") {
      s.phaseTick++;s.fighters.forEach(f=>f.age++);
      if(s.phaseTick===INTRO){s.phase="fight";s.phaseTick=0;out.push(notice("round",640,286));}
      return out;
    }
    if(s.phase==="roundEnd") {
      s.phaseTick++;s.fighters.forEach((f,i)=>{if(i===s.winner || !f.hp)f.age++;});
      if(s.phaseTick>=INTERVAL){
        if(s.wins.some(w=>w>=2)){s.phase="matchEnd";s.phaseTick=0;}
        else {
          s.round++;s.fighters=s.fighters.map((f,i)=>person(f.id,i));s.clock=ROUND;s.time=99;
          s.winner=null;s.phase="intro";s.phaseTick=0;s.ai={wait:0,dir:0,down:false};
        }
      }
      return out;
    }
    if(s.hitstop>0){
      // Preserve button edges during impact freeze. Directional samples resume when motion resumes.
      const seats=[read(inputs?.[0]),s.mode==="versus"?read(inputs?.[1]):idle];
      seats.forEach((k,i)=>{
        const f=s.fighters[i];
        if(f.id==="09"&&f.action==="A18"&&picture(f)<=3&&(k.light||k.special))f.follow=true;
        else if(k.light||k.heavy||k.special||k.jump){
          const sig=command(f,s.fighters[1-i],k,s.frame);
          f.buffer=sig?(f.id==="09" && k.light && !k.special?"series":"special"):k.jump?"jump":k.heavy?"heavy":"light";
          f.bufferUntil=s.frame+s.hitstop+5;
        }
      });
      s.hitstop--;return out;
    }
    const p=[read(inputs?.[0]), s.mode==="cpu"?cpu(s):read(inputs?.[1])];
    const speed=real(options?.walkSpeed,.25,3)?options.walkSpeed:1;
    const [a,b]=s.fighters;s.phaseTick++;
    control(a,b,p[0],s.frame,speed);control(b,a,p[1],s.frame,speed);
    mobility(a,b);mobility(b,a);separate(a,b);
    const contacts=[evaluate(a,b),evaluate(b,a)];
    contacts.forEach((r,i)=>{if(r)s.fighters[i].connected|=r.a.slot;});
    for(let i=0;i<2;i++) {
      const f=s.fighters[i], other=s.fighters[1-i];
      if(f.action==="A18" && f.id==="09" && picture(f)>=5 && f.follow && !(f.connected&1))f.recover=5;
      if(offense.has(f.action) && !f.connected && f.age===sum(times(f))-1) {
        out.push(notice("whiff",f.x+f.face*100,FLOOR-f.y-150,f.action==="A18"?"special":f.strong?"heavy":"light"));
      }
      if(contacts[i])apply(s,f,other,contacts[i],out);
    }
    separate(a,b);
    for(const f of s.fighters)f.age++;
    s.clock=Math.max(0,s.clock-1);s.time=Math.ceil(s.clock/60);
    if(!a.hp || !b.hp || !s.clock)roundEnd(s,out);
    return out;
  }
  function fighterValid(f,now) {
    return f && typeof f==="object" && data().people.has(f.id) && art.includes(f.action) &&
      real(f.x,LEFT,RIGHT) && real(f.y,0,420) && real(f.vx,-30,30) && real(f.vy,-40,22) &&
      (f.face===1||f.face===-1) && integer(f.hp,0,100) && integer(f.age,0,ROUND+200) &&
      integer(f.connected,0,3) && integer(f.stun,0,40) && integer(f.recover,0,16) &&
      ["counter","follow","shifted","strong","airAttack","intentDown"].every(k=>typeof f[k]==="boolean") &&
      integer(f.intentDir,-1,1) && integer(f.guardWindow,0,15) && integer(f.charge,0,60) &&
      integer(f.chargedAt,-100,now) && integer(f.lastLight,-100,now) &&
      ["","light","heavy","special","series","jump"].includes(f.buffer) && integer(f.bufferUntil,0,now+16) &&
      Array.isArray(f.history) && f.history.length<=12 &&
      Array.from(f.history).every((k,i)=>k&&integer(k.d,1,9)&&integer(k.t,0,now)&&(!i || k.t>=f.history[i-1].t));
  }
  function valid(s) {
    if(!s || typeof s!=="object" || s.version!==1 || !["cpu","versus"].includes(s.mode) ||
       !["intro","fight","roundEnd","matchEnd"].includes(s.phase) || !integer(s.frame,0,2147483647) ||
       !integer(s.round,1,10000000) || !integer(s.phaseTick,0,ROUND) || !integer(s.clock,0,ROUND) ||
       s.time!==Math.ceil(s.clock/60) || !integer(s.hitstop,0,6) || !integer(s.seed,0,4294967295) ||
       !Array.isArray(s.wins)||s.wins.length!==2||!integer(s.wins[0],0,2)||!integer(s.wins[1],0,2) ||
       !Array.isArray(s.fighters)||s.fighters.length!==2||!fighterValid(s.fighters[0],s.frame)||!fighterValid(s.fighters[1],s.frame) ||
       !s.ai||!integer(s.ai.wait,0,10)||!integer(s.ai.dir,-1,1)||typeof s.ai.down!=="boolean")return false;
    const ongoing=s.phase==="intro"||s.phase==="fight";
    if(ongoing) return s.winner===null && s.wins.every(w=>w<2) && s.wins[0]+s.wins[1]<s.round &&
      s.clock>0 && s.fighters.every(f=>f.hp>0) &&
      (s.phase==="fight" ? s.phaseTick===ROUND-s.clock :
        s.phaseTick<INTRO && s.clock===ROUND && s.hitstop===0 && s.fighters.every(f=>f.hp===100));
    if(![-1,0,1].includes(s.winner) || s.hitstop!==0)return false;
    const [a,b]=s.fighters, result=a.hp===b.hp?-1:a.hp>b.hp?0:1;
    if(s.winner!==result || (s.clock>0 && a.hp>0 && b.hp>0))return false;
    if(s.phase==="matchEnd")return s.phaseTick===0 && s.winner>=0 && s.wins[s.winner]===2 && s.wins[1-s.winner]<2;
    return s.phaseTick<INTERVAL && (s.winner<0?s.wins.every(w=>w<2):s.wins[s.winner]>=1 && s.wins[1-s.winner]<2);
  }
  global.Battle=Object.freeze({create,tick,anim,valid});
})(globalThis);
