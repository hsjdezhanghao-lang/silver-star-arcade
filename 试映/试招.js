(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const cast = GAME_DATA.cast, stage = new SuperStage($('preview'));
  const mix = {sound:false,shake:1,vibration:false};
  let selected, battle, serial=0, t=0, hits=0, running=false, last=0, debt=0;
  stage.configure(mix);
  function label() {
    $('pause').disabled = !battle || t >= 133;
    $('pause').textContent = running ? '暂停演示' : '继续演示';
    $('sound').textContent = mix.sound ? '关闭声音' : '开启声音';
  }
  function begin() {
    const rival = cast.find(p=>p.name===selected.rival);
    battle = Battle.create(selected.id,rival.id,'versus');
    while (battle.phase === 'intro') Battle.tick(battle,[{},{}]);
    battle.phaseTick=28;
    battle.fighters[0].x=560;
    battle.fighters[1].x=selected.id==='11' ? 762 : selected.id==='04' ? 652 : 675;
    battle.fighters[0].meter=6;
    t=0; hits=0; running=true; last=0; debt=0;
    $('status').textContent='满格试演'; stage.reset(); stage.draw(battle); label();
  }
  async function select(id) {
    const ticket=++serial;
    selected=cast.find(p=>p.id===id) || cast[0];
    const p=selected, move=SUPERS[p.id], rival=cast.find(f=>f.name===p.rival);
    running=false; battle=null; stage.silence(); label(); $('replay').disabled=true;
    for (const b of $('cast').children) b.setAttribute('aria-pressed',String(b.dataset.id===p.id));
    $('who').textContent=p.name+'　/　'+p.job; $('move').textContent=move.name;
    $('combat').textContent=move.desc; $('story').textContent=move.story; $('effect').textContent=move.visual;
    $('card').style.setProperty('--accent',move.color); $('status').textContent='正在装入动作…';
    try {
      await stage.prepare(p.id,rival.id);
      if (ticket===serial) { $('replay').disabled=false; begin(); }
    } catch { if (ticket===serial) $('status').textContent='动作未能读取，请完整解压试映包。'; }
  }
  function frame(now) {
    if (running && battle && !document.hidden) {
      debt += last ? Math.min(now-last,100) : 0; last=now;
      // Slow projection lets the reader see wind-up, contact and recovery.
      while (debt >= 1000/44 && running) {
        debt-=1000/44; t++;
        const events=Battle.tick(battle,[{ultimate:t===9},{light:selected.id==='05'&&t===11}]);
        stage.step(events,battle,mix);
        hits+=events.filter(e=>e.type==='superHit').length;
        if (t===133) {
          running=false; $('status').textContent='演示结束　·　命中 '+hits+' 段'; label();
        }
      }
      stage.draw(battle);
    } else last=0;
    requestAnimationFrame(frame);
  }
  for (const p of cast) {
    const b=document.createElement('button'); b.dataset.id=p.id; b.textContent=p.name;
    b.onclick=()=>{const url=new URL(location.href);url.hash=p.id;history.replaceState(null,'',url.href);select(p.id);}; $('cast').append(b);
  }
  $('replay').onclick=()=>{if(mix.sound) stage.unlock();begin();};
  $('pause').onclick=()=>{running=!running;last=0;debt=0;if(!running)stage.silence();label();};
  $('sound').onclick=()=>{mix.sound=!mix.sound; stage.configure(mix); if(mix.sound)stage.unlock();label();};
  document.addEventListener('visibilitychange',()=>{if(document.hidden){last=0;stage.silence();}});
  select(location.hash.slice(1)); requestAnimationFrame(frame);
})();
