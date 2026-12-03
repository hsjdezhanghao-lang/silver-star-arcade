/* Silver Star: fixed 60 Hz simulation. Drawing and sound consume returned events. */
(function (global) {
  "use strict";
  const ROUND = 99 * 60, FLOOR = 608, LEFT = 68, RIGHT = 1212;
  const INTRO = 66, INTERVAL = 112, GAP = 80;
  const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
  const integer = (v, low, high) => Number.isSafeInteger(v) && v >= low && v <= high;
  const real = (v, low, high) => Number.isFinite(v) && v >= low && v <= high;
  const sum = a => a.reduce((x, y) => x + y, 0);
  const idle = {dir:0, down:false, jump:false, light:false, heavy:false, special:false, ultimate:false};
  const METER_MAX = 6, FX_LIFE = 48, CONTACT_LIFE = 32, MAX_FREEZE = 12;
  // Contact weight drives the stage and sound. Freeze is measured in fixed 60 Hz ticks.
  const impacts={
    jab:[.28,3],heavy:[.69,7],low:[.32,3],sweep:[.66,7],air:[.44,4],airHeavy:[.72,7],
    skillBeat:[.39,3],skill:[.66,6],skillFinish:[.77,7],throw:[.84,8],
    superBeat:[.61,3],superFinish:[.93,9],slam:[1,11],
    guard:[.21,2],superGuard:[.38,3],whiff:[0,0],superMiss:[0,0],superStart:[0,0],ko:[1,0],none:[0,0]
  };
  const skillWeights={"01":[.81,8],"02":[.68,6],"03":[.62,5],"06":[.83,8],"07":[.52,5],
    "10":[.78,7],"11":[.57,5],"12":[.82,8]};
  const twoPartSkills=new Set(["05","08","09"]);
  const skillLastActiveFrame={"01":4,"02":4,"03":5,"04":3,"05":5,"06":4,"07":4,"08":4,"09":5,"10":5,"11":4,"12":4};
  function missedBeat(f) {
    if(f.superActive || !offense.has(f.action))return 0;
    const frame=picture(f);
    if(frame===picture(f,f.age+1))return 0;
    let last=f.action==="A06"?2:3, slot=1;
    if(f.action==="A18"){
      last=skillLastActiveFrame[f.id];
      if(twoPartSkills.has(f.id)){
        const first=f.id==="05"?4:2;
        if(frame===first && (f.id!=="05" || f.counter))last=first;
        else slot=2;
      }
    }
    return frame===last && !(f.connected&slot)?slot:0;
  }
  function profile(event) {
    const e=event||{}, action=e.action??e.visual?.action, id=e.id??e.visual?.id;
    const strong=e.strong??(e.power==="heavy" || action==="A07");
    let key="none";
    switch(e.type) {
      case "hit":
        if(action==="A08")key=strong?"sweep":"low";
        else if(action==="A09")key=strong?"airHeavy":"air";
        else if(action==="A18" || e.power==="special") {
          if(e.level==="throw" || id==="04")key="throw";
          else if(e.total>1)key=(e.finisher??e.beat===e.total)?"skillFinish":"skillBeat";
          else if(e.total===undefined && twoPartSkills.has(id) && e.visual?.frame)
            key=e.visual.frame===skillLastActiveFrame[id]?"skillFinish":"skillBeat";
          else key="skill";
        } else key=strong?"heavy":"jab";
        break;
      case "superHit":key=(e.finisher??!(e.beat<e.total))?(id==="04"?"slam":"superFinish"):"superBeat";break;
      case "guard":case "superGuard":case "superStart":case "superMiss":case "whiff":case "ko":key=e.type;break;
    }
    let [weight,freeze]=key==="skill" && Object.hasOwn(skillWeights,id)?skillWeights[id]:impacts[key];
    if(key==="guard" && (strong || e.power==="special" || e.counter)){weight=.34;freeze=3;}
    if(key==="superBeat" && e.total>=4){weight=.45+.04*(e.beat||1);freeze=2;}
    if(key==="superGuard" && e.total>=4 && !e.finisher){weight=.28;freeze=2;}
    if(e.ko && (e.type==="hit" || e.type==="superHit")){
      weight=Math.max(.87,weight);freeze=Math.min(MAX_FREEZE,Math.max(8,freeze+2));
    }
    return {key,weight,freeze};
  }
  global.ImpactFeel=Object.freeze({profile});
  function beat(at, reach, damage, pose, extra={}) {
    return {at,reach,damage,pose,level:"mid",height:151,shove:4,...extra};
  }
  // Active windows are three simulation ticks. Intermediate contacts leave the target standing.
  const ultimateMoves = {
    "01": {end:33, beats:[beat(13,172,31,4,{shove:48})]},
    "02": {end:35, beats:[beat(8,165,11,4),beat(20,195,17,4,{height:162,shove:30})]},
    "03": {end:40, beats:[beat(12,152,12,5),beat(24,169,16,5,{shove:27})]},
    "04": {end:38, beats:[beat(6,113,33,3,{level:"throw",height:114,shove:20})]},
    "05": {end:38, beats:[beat(23,195,35,4,{shove:38})]},
    "06": {end:45, beats:[beat(26,210,33,5,{shove:53})]},
    "07": {end:31, beats:[beat(8,160,12,4),beat(16,174,15,4,{shove:23})]},
    "08": {end:44, beats:[beat(5,143,4,2),beat(12,153,5,4),beat(21,166,7,2),beat(31,180,14,5,{shove:38})]},
    "09": {end:42, beats:[beat(8,151,10,2),beat(26,186,22,5,{shove:36})]},
    "10": {end:40, beats:[beat(21,183,30,5,{height:95,level:"high",shove:35})]},
    "11": {end:36, beats:[beat(13,248,27,4,{shove:25})]},
    "12": {end:42, beats:[beat(19,166,32,4,{shove:72})]}
  };
  function ultimatePicture(f,age) {
    const move=ultimateMoves[f.id];
    if(f.id==="05" && !f.counter) return age<4?1:age<9?2:age<19?3:6;
    if(age<3)return 1;
    for(const contact of move.beats) {
      if(age<contact.at-3)return 2;
      if(age<contact.at)return 3;
      if(age<contact.at+3)return contact.pose;
    }
    return age<move.end-6?5:6;
  }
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
    if(f.superActive)return ultimatePicture(f,age);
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
    const age = Math.max(0, f.age - 1);
    if (s.lift && s.lift.side !== i) {
      return s.lift.step < 14 ? {action:"A14",frame:2} : {action:"A15",frame:3};
    }
    if (f.id === "04" && f.superActive) {
      if (s.lift) return {action:"LX",frame:s.lift.step < 4 ? 1 : s.lift.step < 14 ? 2 : 3};
      return {action:"LX",frame:age < 10 && !f.connected ? 1 : 4};
    }
    if (f.id === "03" && f.superActive) {
      if (age < 5) return {action:"SX",frame:1};
      if (age < 12) return {action:"SX",frame:f.shifted ? 4 : 2};
      if (age >= 21 && age < 37) return {action:"SX",frame:3};
    }
    return {action:f.action,frame:picture(f,age)};
  }
  function begin(f,action) {
    f.superActive=false;
    f.action=action; f.age=0; f.connected=0; f.counter=false; f.follow=false;
    f.shifted=false; f.stun=0; f.recover=0; f.strong=false; f.airAttack=false;
  }
  function pose(f,action) { if (f.action!==action) begin(f,action); }
  function person(id,i) {
    return {id,x:i===0?401:879,y:0,vy:0,vx:0,face:i===0?1:-1,hp:100,action:"A01",age:0,
      connected:0,counter:false,follow:false,shifted:false,stun:0,recover:0,strong:false,airAttack:false,
      guardWindow:0, charge:0,chargedAt:-100,lastLight:-100, history:[], intentDir:0,intentDown:false,
      buffer:"",bufferUntil:0,meter:0,superActive:false};
  }
  function create(first,second,mode) {
    const ids = [first,second].map(id=>String(id).padStart(2,"0"));
    if (!ids.every(id=>data().people.has(id)) || !["cpu","versus"].includes(mode)) throw new RangeError("Invalid fighters or mode");
    return {version:1,mode,fighters:ids.map(person),phase:"intro",phaseTick:0,round:1,clock:ROUND,time:99,
      wins:[0,0],winner:null,hitstop:0,frame:0,seed:(0x486b1996 + Number(ids[0])*65537 + Number(ids[1])*257)>>>0,
      ai:{wait:0,dir:0,down:false},superFX:[],contactFX:[]};
  }
  function read(raw) {
    if (!raw) return idle;
    return {dir:raw.dir===1?1:raw.dir===-1?-1:0,down:raw.down===true,jump:raw.jump===true,
      light:raw.light===true,heavy:raw.heavy===true,special:raw.special===true,ultimate:raw.ultimate===true};
  }
  function random(s) { s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0; return s.seed / 4294967296; }
  function cpu(s) {
    const brain=s.ai,f=s.fighters[1],enemy=s.fighters[0],toward=enemy.x>=f.x?1:-1;
    if (brain.wait>0) {brain.wait--;return {...idle,dir:brain.dir,down:brain.down};}
    const d=Math.abs(f.x-enemy.x), roll=random(s), reaction=random(s);
    brain.wait=3+Math.floor(random(s)*7);
    let intent={...idle};
    const inSuperRange = d <= ultimateMoves[f.id].beats[0].reach + (f.id==="01" || f.id==="12" ? 52 : 0);
    const counterReady = f.id!=="05" || offense.has(enemy.action);
    if(f.meter===METER_MAX && inSuperRange && f.y===0 && free.has(f.action) && counterReady && roll<.68) {
      intent.ultimate=true;
    } else if (d>197) {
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
    if(wanted==="ultimate" && f.meter===METER_MAX && !airborne) {
      begin(f,"A18");
      f.superActive=true; f.meter=0; f.face=enemy.x>=f.x?1:-1;
    } else if ((wanted==="special" || wanted==="series") && !airborne) {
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
    if(f.superActive) {
      if(f.age<ultimateMoves[f.id].end)return;
      begin(f,f.y>0?"A05":"A01");
    }
    const wasConfirm=f.id==="09" && f.action==="A18" && picture(f)<=3 && (input.light || input.special);
    if(wasConfirm)f.follow=true;
    const sig=command(f,enemy,input,now);
    const key=sig?(f.id==="09" && input.light && !input.special?"series":"special"):input.jump?"jump":input.heavy?"heavy":input.light?"light":"";
    if(input.light)f.lastLight=now;
    if(input.ultimate && f.meter===METER_MAX) {f.buffer="ultimate";f.bufferUntil=now+12;}
    else if(key && !wasConfirm) {f.buffer=key;f.bufferUntil=now+5;}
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
    if(f.superActive) {
      const a=f.age, front=f.face;
      switch(f.id) {
        case "01": if(a>=4 && a<=12)f.x+=front*8;break;
        case "02": if((a>=2 && a<=7)||(a>=12 && a<=19))f.x+=front*7.5;break;
        case "03":
          if(a<6)f.x+=front*3.5;
          if(a===8 && Math.abs(target.x-f.x)<=200 && target.y<55) {
            cross(f,target);
            f.shifted=true;
          }
          break;
        case "07": if(a<4)f.x-=front*4;else if(a<9 || (a>=12 && a<16))f.x+=front*8;break;
        case "10": if(a===4){f.vy=11.3;f.vx=front*4.5;}break;
        case "11": if(a>=5 && a<=12)f.x+=front*3.5;else if(a>=19 && a<=28)f.x-=front*4;break;
        case "12": if(a>=4 && a<=18)f.x+=front*5;break;
      }
    } else if(f.action==="A18") {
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
    if(f.superActive) {
      if(f.id==="05" && !f.counter)return null;
      const beats=ultimateMoves[f.id].beats;
      const index=beats.findIndex(b=>f.age>=b.at && f.age<b.at+3);
      if(index<0)return null;
      const b=beats[index], final=index===beats.length-1;
      return {...strike(1<<index,b.reach,b.height,b.damage,b.level,"special",final,b.shove,8),beat:index+1,final};
    }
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
    const part=picture(t), spec=t.action==="A18"&&!t.superActive, h=f.y+a.height;
    if(a.level!=="throw") {
      if(spec && t.id==="07" && part===2 && a.level==="mid")return null;
      if(spec && t.id==="10" && (part===3||part===4) && a.level==="low")return null;
      const crouch=t.action==="A04" || t.action==="A11" || t.action==="A13";
      if(h<t.y+7 || h>t.y+(crouch?171:313))return null;
    }
    const anti=a.level!=="throw" && !t.counter && ((t.superActive && t.id==="05" && t.age<=18) ||
      (spec && ((t.id==="05"&&part<=3)||(t.id==="06"&&(part===2||part===3)))));
    const back=t.intentDir===(f.x<t.x?1:-1);
    const crouch=defense.has(t.action)?t.action==="A11":t.intentDown;
    const guard=!anti && a.level!=="throw" && t.y===0 && (defense.has(t.action)||(free.has(t.action)&&back)) &&
      (a.level==="mid" || (a.level==="low"&&crouch) || (a.level==="high"&&!crouch));
    const visual={id:f.id,action:f.action,frame:picture(f),x:f.x,y:f.y,face:f.face};
    return {a,anti,guard,crouch,side:f.face,strong:f.strong,ultimate:f.superActive,x:t.x-f.face*31,y:FLOOR-h,visual,wasCrouched:t.action==="A04"||t.action==="A11"};
  }
  function superEvent(s,events,f,type,x,y,beat=0,visual=null,ko=false,counter=false) {
    const beats=ultimateMoves[f.id].beats, total=beats.length;
    const e={...notice(type,x,y,"special"),frame:s.frame,side:s.fighters.indexOf(f),id:f.id,
      action:"A18",strong:true,level:beats[Math.max(0,beat-1)].level,ko,counter,
      face:visual?.face??f.face,beat,total,finisher:beat>0 && beat===total};
    if(visual)e.visual=visual;
    s.superFX.push(e);
    if(s.superFX.length>16)s.superFX.shift();
    events.push(e);
    return e;
  }
  // A successful grip is resolved once. Until release, both fighters follow the
  // saved choreography instead of accepting input or colliding with each other.
  const dropTick=23;
  function captureLift(s,f,t,events) {
    if(t.superActive && !t.connected)superEvent(s,events,t,"superMiss",t.x,FLOOR-145);
    s.lift={side:s.fighters.indexOf(f),step:0,face:f.face,start:f.x,target:t.x};
    begin(t,"A14");t.buffer="";t.guardWindow=0;t.vx=0;t.vy=0;t.y=0;
    t.face=-f.face;
  }
  function advanceLift(s,events) {
    const g=s.lift,f=s.fighters[g.side],t=s.fighters[1-g.side];
    const n=++g.step, dir=g.face, distance=157;
    const settle=clamp(g.start+dir*32,LEFT+(dir===1?distance:0),RIGHT-(dir===-1?distance:0));
    const ease=v=>{v=clamp(v,0,1);return v*v*(3-2*v);};
    f.x=g.start+(settle-g.start)*ease(n/14);f.age++;t.age++;
    const hoist=ease(n/7), release=clamp((n-13)/(dropTick-13),0,1);
    const shoulder=f.x-dir*7, turn=ease((n-11)/9);
    t.x=clamp(g.target+(shoulder-g.target)*hoist-dir*(distance-7)*turn,LEFT,RIGHT);
    t.y=196*hoist*(1-release*release);
    if(n>=14)f.face=-dir;
    if(n<dropTick)return;
    delete s.lift;
    t.hp=Math.max(0,t.hp-ultimateMoves["04"].beats[0].damage);t.y=0;
    begin(t,"A15");
    const landingAge=times(t)[0]+times(t)[1]+1;
    const visual={id:f.id,action:"A18",frame:4,x:f.x,y:0,face:f.face,landed:true};
    const contact=superEvent(s,events,f,"superHit",t.x,FLOOR-21,1,visual,t.hp===0);
    s.hitstop=profile(contact).freeze;
    if(t.hp===0)roundEnd(s,events);
    t.age=landingAge;
  }
  function apply(s,f,t,r,events) {
    const {a}=r, blocked=r.guard||r.anti, ko=!blocked && t.hp<=a.damage;
    let contact;
    if(r.ultimate) {
      contact=superEvent(s,events,f,blocked?"superGuard":"superHit",r.x,r.y,a.beat,r.visual,ko,r.anti);
    } else {
      const total=r.visual.action==="A18" && twoPartSkills.has(f.id)?2:1, beat=a.slot===2?2:1;
      contact={...notice(blocked?"guard":"hit",r.x,r.y,a.power),frame:s.frame,side:s.fighters.indexOf(f),
        id:f.id,face:r.side,action:r.visual.action,level:a.level,strong:r.strong,beat,total,finisher:beat===total,
        counter:r.anti,ko,visual:r.visual};
      events.push(contact);s.contactFX.push(contact);
      if(s.contactFX.length>12)s.contactFX.shift();
      if(!blocked)f.meter=Math.min(METER_MAX,f.meter+1);
    }
    s.hitstop=Math.max(s.hitstop,profile(contact).freeze);
    if(r.anti) {
      t.counter=true;
      if(t.superActive && t.id==="05")t.age=18;
      else if(t.id==="06")t.age=times(t).slice(0,3).reduce((m,n)=>m+n,0)-1;
      return;
    }
    if(r.guard) {
      begin(t,r.crouch?"A11":"A10");t.stun=a.power==="light"?5:8;
      if(!r.crouch)t.guardWindow=15;
      t.x+=r.side*Math.min(a.shove*.3,10);return;
    }
    if(t.superActive && !t.connected)superEvent(s,events,t,"superMiss",t.x,FLOOR-t.y-145);
    t.hp=Math.max(0,t.hp-a.damage);t.guardWindow=0;t.buffer="";
    if(a.level==="throw"){
      cross(f,t);
      contact.visual.x=f.x;contact.visual.face=contact.face=f.face;
      contact.x=clamp(t.x-f.face*31,0,1280);
    }
    t.x+=(a.level==="throw"?f.face:r.side)*a.shove;
    if(a.knock || t.hp===0) {
      begin(t,"A15");t.vy=a.level==="throw"?7:4;t.vx=(a.level==="throw"?f.face:r.side)*2.1;
    } else {
      begin(t,t.y>0?"A14":r.wasCrouched?"A13":"A12");t.stun=a.stun;
    }
  }
  function roundEnd(s,events) {
    const a=s.fighters[0],b=s.fighters[1];
    const knockout=!a.hp || !b.hp;
    s.winner=a.hp===b.hp?-1:a.hp>b.hp?0:1;s.phase="roundEnd";s.phaseTick=0;
    if(!knockout)s.hitstop=0;
    if(s.winner>=0)s.wins[s.winner]++;
    s.fighters.forEach((f,i)=>{
      f.buffer="";f.guardWindow=0;f.vx=0;f.vy=0;if(!s.hitstop)f.y=0;
      if(i===s.winner){if(!s.hitstop)begin(f,"A17");}
      else if(f.hp===0)pose(f,"A15");
      else begin(f,"A01");
    });
    const finisher=knockout && events.find(e=>e.ko && e.side===s.winner);
    events.push({...notice(knockout?"ko":"round",640,286,"heavy"),frame:s.frame,
      ...(finisher?{side:finisher.side,id:finisher.id,face:finisher.face,action:finisher.action}: {})});
  }
  function tick(s,inputs,options) {
    normalize(s);
    if(s.phase==="matchEnd")return [];
    const out=[];s.frame++;
    while(s.superFX.length && s.frame-s.superFX[0].frame>=FX_LIFE)s.superFX.shift();
    while(s.contactFX.length && s.frame-s.contactFX[0].frame>=CONTACT_LIFE)s.contactFX.shift();
    if(s.phase==="intro") {
      s.phaseTick++;s.fighters.forEach(f=>f.age++);
      if(s.phaseTick===INTRO){s.phase="fight";s.phaseTick=0;out.push(notice("round",640,286));}
      return out;
    }
    if(s.phase==="roundEnd") {
      s.phaseTick++;
      if(s.hitstop>0) {
        s.hitstop--;
        if(!s.hitstop) {
          s.fighters.forEach(f=>{f.y=0;});
          if(s.winner>=0)begin(s.fighters[s.winner],"A17");
        }
      } else s.fighters.forEach((f,i)=>{if(i===s.winner || !f.hp)f.age++;});
      if(s.phaseTick>=INTERVAL){
        if(s.wins.some(w=>w>=2)){s.phase="matchEnd";s.phaseTick=0;}
        else {
          s.round++;s.fighters=s.fighters.map((f,i)=>person(f.id,i));s.clock=ROUND;s.time=99;
          s.winner=null;s.phase="intro";s.phaseTick=0;s.ai={wait:0,dir:0,down:false};s.superFX=[];s.contactFX=[];
        }
      }
      return out;
    }
    if(s.lift){advanceLift(s,out);return out;}
    if(s.hitstop>0){
      // Preserve button edges during impact freeze. Directional samples resume when motion resumes.
      const seats=[read(inputs?.[0]),s.mode==="versus"?read(inputs?.[1]):idle];
      seats.forEach((k,i)=>{
        const f=s.fighters[i];
        if(f.superActive)return;
        if(k.ultimate && f.meter===METER_MAX) {f.buffer="ultimate";f.bufferUntil=s.frame+s.hitstop+12;}
        else if(f.id==="09"&&f.action==="A18"&&picture(f)<=3&&(k.light||k.special))f.follow=true;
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
    for(const f of s.fighters) {
      if(f.superActive && f.age===0)superEvent(s,out,f,"superStart",f.x,FLOOR-f.y-165);
    }
    mobility(a,b);mobility(b,a);separate(a,b);
    const contacts=[evaluate(a,b),evaluate(b,a)];
    // A blow on the grip frame interrupts the catch. Two simultaneous grips
    // cancel each other instead of playing competing lifts on the same actors.
    if(contacts[0] && contacts[1]) {
      contacts.forEach((r,i)=>{if(r.ultimate && r.a.level==="throw")contacts[i]=null;});
    }
    contacts.forEach((r,i)=>{if(r)s.fighters[i].connected|=r.a.slot;});
    for(let i=0;i<2;i++) {
      const f=s.fighters[i], other=s.fighters[1-i];
      if(!f.superActive && f.action==="A18" && f.id==="09" && picture(f)>=5 && f.follow && !(f.connected&1))f.recover=5;
      const missed=missedBeat(f);
      if(missed) {
        const action=f.action,skill=action==="A18";
        const level=action==="A08"?"low":action==="A09" || (skill && f.id==="10")?"high":
          skill && f.id==="04"?"throw":"mid";
        out.push({...notice("whiff",f.x+f.face*100,FLOOR-f.y-150,skill?"special":f.strong?"heavy":"light"),
          frame:s.frame,side:i,id:f.id,face:f.face,action,level,strong:f.strong,beat:missed,
          total:skill && twoPartSkills.has(f.id)?2:1,finisher:false,ko:false});
      }
      const contact=contacts[i];
      if(contact) {
        if(contact.ultimate && contact.a.level==="throw")captureLift(s,f,other,out);
        else apply(s,f,other,contact,out);
      }
    }
    if(!s.lift)separate(a,b);
    for(const f of s.fighters) {
      if(f.superActive && f.age===ultimateMoves[f.id].end-1 && !f.connected) {
        superEvent(s,out,f,"superMiss",f.x+f.face*88,FLOOR-f.y-145);
      }
      f.age++;
    }
    if(s.lift){s.phaseTick--;return out;}
    s.clock=Math.max(0,s.clock-1);s.time=Math.ceil(s.clock/60);
    if(!a.hp || !b.hp || !s.clock)roundEnd(s,out);
    return out;
  }
  function normalize(s) {
    for(const f of s.fighters) {
      if(f.meter===undefined)f.meter=0;
      if(f.superActive===undefined)f.superActive=false;
    }
    if(s.superFX===undefined)s.superFX=[];
    if(s.contactFX===undefined)s.contactFX=[];
    return s;
  }
  function validContacts(s) {
    if(s.contactFX===undefined)return true;
    return Array.isArray(s.contactFX) && s.contactFX.length<=12 && Array.from(s.contactFX).every((e,i)=>
      e && (e.type==="hit" || e.type==="guard") && ["light","heavy","special"].includes(e.power) &&
      integer(e.side,0,1) && e.id===s.fighters[e.side].id && (e.face===1 || e.face===-1) &&
      integer(e.frame,Math.max(0,s.frame-CONTACT_LIFE+1),s.frame) && (!i || e.frame>=s.contactFX[i-1].frame) &&
      real(e.x,0,1280) && real(e.y,0,720) && offense.has(e.action) &&
      ["mid","high","low","throw"].includes(e.level) && typeof e.strong==="boolean" &&
      typeof e.counter==="boolean" && typeof e.ko==="boolean" && (!e.ko || e.type==="hit") &&
      integer(e.beat,1,e.total) && e.total===(e.action==="A18" && twoPartSkills.has(e.id)?2:1) &&
      e.finisher===(e.beat===e.total) && e.visual && e.visual.id===e.id && e.visual.action===e.action &&
      e.visual.face===e.face && real(e.visual.x,LEFT,RIGHT) && real(e.visual.y,0,420) &&
      integer(e.visual.frame,1,times({id:e.id,action:e.action}).length));
  }
  function validFX(s) {
    if(s.superFX===undefined)return true;
    return Array.isArray(s.superFX) && s.superFX.length<=16 && Array.from(s.superFX).every((e,i)=>
      e && integer(e.side,0,1) && e.id===s.fighters[e.side].id &&
      integer(e.frame,Math.max(0,s.frame-FX_LIFE+1),s.frame) && (!i||e.frame>=s.superFX[i-1].frame) &&
      (e.face===1||e.face===-1) && real(e.x,0,1280) && real(e.y,0,720) && e.power==="special" &&
      ["superStart","superHit","superGuard","superMiss"].includes(e.type) && e.total===ultimateMoves[e.id].beats.length &&
      integer(e.beat,0,e.total) && (e.beat===0)===(e.type==="superStart"||e.type==="superMiss") &&
      e.finisher===(e.beat!==0 && e.beat===e.total) &&
      (!e.beat || (e.visual && e.visual.action==="A18" && e.visual.id===e.id &&
        e.visual.face===e.face && integer(e.visual.frame,1,6) && real(e.visual.x,LEFT,RIGHT) && real(e.visual.y,0,420))));
  }
  function fighterValid(f,now) {
    return f && typeof f==="object" && data().people.has(f.id) && art.includes(f.action) &&
      real(f.x,LEFT,RIGHT) && real(f.y,0,420) && real(f.vx,-30,30) && real(f.vy,-40,22) &&
      (f.face===1||f.face===-1) && integer(f.hp,0,100) && integer(f.age,0,ROUND+200) &&
      ((f.meter===undefined && f.superActive===undefined) ||
       (integer(f.meter,0,METER_MAX) && typeof f.superActive==="boolean")) &&
      (!f.superActive || (f.action==="A18" && f.meter===0 && f.age<=ultimateMoves[f.id].end)) &&
      integer(f.connected,0,f.superActive?(1<<ultimateMoves[f.id].beats.length)-1:3) && integer(f.stun,0,40) && integer(f.recover,0,16) &&
      ["counter","follow","shifted","strong","airAttack","intentDown"].every(k=>typeof f[k]==="boolean") &&
      integer(f.intentDir,-1,1) && integer(f.guardWindow,0,15) && integer(f.charge,0,60) &&
      integer(f.chargedAt,-100,now) && integer(f.lastLight,-100,now) &&
      ["","light","heavy","special","series","jump","ultimate"].includes(f.buffer) && integer(f.bufferUntil,0,now+MAX_FREEZE+12) &&
      Array.isArray(f.history) && f.history.length<=12 &&
      Array.from(f.history).every((k,i)=>k&&integer(k.d,1,9)&&integer(k.t,0,now)&&(!i || k.t>=f.history[i-1].t));
  }
  function valid(s) {
    if(!s || typeof s!=="object" || s.version!==1 || !["cpu","versus"].includes(s.mode) ||
       !["intro","fight","roundEnd","matchEnd"].includes(s.phase) || !integer(s.frame,0,2147483647) ||
       !integer(s.round,1,10000000) || !integer(s.phaseTick,0,ROUND) || !integer(s.clock,0,ROUND) ||
       s.time!==Math.ceil(s.clock/60) || !integer(s.hitstop,0,MAX_FREEZE) || !integer(s.seed,0,4294967295) ||
       !Array.isArray(s.wins)||s.wins.length!==2||!integer(s.wins[0],0,2)||!integer(s.wins[1],0,2) ||
       !Array.isArray(s.fighters)||s.fighters.length!==2||!fighterValid(s.fighters[0],s.frame)||!fighterValid(s.fighters[1],s.frame) ||
       !s.ai||!integer(s.ai.wait,0,10)||!integer(s.ai.dir,-1,1)||typeof s.ai.down!=="boolean"||!validFX(s)||!validContacts(s))return false;
    if(s.lift!==undefined) {
      const g=s.lift;
      if(!g || !integer(g.side,0,1) || !integer(g.step,0,dropTick-1) || ![1,-1].includes(g.face) ||
         !real(g.start,LEFT,RIGHT) || !real(g.target,LEFT,RIGHT) || s.phase!=="fight" || s.hitstop ||
         !s.fighters[g.side].superActive || s.fighters[g.side].id!=="04" || s.fighters[g.side].connected!==1 ||
         s.fighters[g.side].age-g.step<7 || s.fighters[g.side].age-g.step>9 ||
         s.fighters[1-g.side].action!=="A14")return false;
    }
    const ongoing=s.phase==="intro"||s.phase==="fight";
    if(ongoing) return s.winner===null && s.wins.every(w=>w<2) && s.wins[0]+s.wins[1]<s.round &&
      s.clock>0 && s.fighters.every(f=>f.hp>0) &&
      (s.phase==="fight" ? s.phaseTick===ROUND-s.clock :
        s.phaseTick<INTRO && s.clock===ROUND && s.hitstop===0 && s.fighters.every(f=>f.hp===100));
    if(![-1,0,1].includes(s.winner))return false;
    const [a,b]=s.fighters, result=a.hp===b.hp?-1:a.hp>b.hp?0:1;
    if(s.hitstop && (s.phase!=="roundEnd" || (a.hp && b.hp) || s.phaseTick+s.hitstop>MAX_FREEZE))return false;
    if(s.winner!==result || (s.clock>0 && a.hp>0 && b.hp>0))return false;
    if(s.phase==="matchEnd")return s.phaseTick===0 && s.winner>=0 && s.wins[s.winner]===2 && s.wins[1-s.winner]<2;
    return s.phaseTick<INTERVAL && (s.winner<0?s.wins.every(w=>w<2):s.wins[s.winner]>=1 && s.wins[1-s.winner]<2);
  }
  global.Battle=Object.freeze({create,tick,anim,valid,normalize});
})(globalThis);
