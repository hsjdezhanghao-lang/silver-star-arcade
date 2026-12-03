(() => {
  'use strict';
  const screen = document.querySelector('#screen');
  const arena = document.querySelector('#arena');
  const pauseKey = document.querySelector('#pause-key');
  const fileInput = document.querySelector('#import-file');
  const notice = document.querySelector('#notice');
  const art = new SuperStage(arena);
  const saves = ArcadeSaves;
  const cast = GAME_DATA.cast;
  const person = id => cast.find(fighter => fighter.id === id);
  const portrait = (id, kind = '肖像') => '角色/' + id + '_' + person(id).name + '/' + kind + '.png';
  const chapters = [
    {name:'半份叉烧饭', still:'半份叉烧饭', brief:'一九九六年，银星戏院即将拆卸。放映员从旧片盒里翻出三年前的善款副联，约街坊在茶餐厅碰面。', finding:'车费单上的钟点，和何彩珍交更簿上的记录对上了。'},
    {name:'还戏带', still:'还戏带', brief:'何彩珍约摄记唐绮文回银星。要看清那晚侧门的情形，得先请陈竞帆找出当年的交片签收条。', finding:'唐绮文取回整卷底片。三年前报上那张照片，裁去了侧门旁的人影。'},
    {name:'把名字念出来', still:'把名字念出来', brief:'最后一场拳赛开台前，街坊带着底片到银星找裁缝莫咏兰辨认戏服。放映员许应声也到了，等着上台作证。'}
  ];
  const held = new Set();
  const pressed = new Set();
  const settings = saves.readSettings();
  const music = new ArcadeMusic(document.getElementById('battle-bgm'),settings.musicVolume,alertText);
  const broadcast = new ScreeningRadio.CinemaBroadcast(document.getElementById('lobby-bgm'),
    document.getElementById('entry-chime'),settings.musicVolume,alertText);
  const ids = cast.map(fighter => fighter.id);
  let view = '', session = null, route = [], leg = 0;
  let mode = 'cpu', pick = 0, choice = '01', player = '01';
  let parent = 'title', slotPage = 'load', pending = null;
  let ticket = 0, prev = 0, debt = 0, autosaveClock = 0, noticeTimer;
  art.configure(settings);

  function alertText(text) {
    clearTimeout(noticeTimer);
    notice.textContent = text;
    noticeTimer = setTimeout(() => { notice.textContent = ''; }, 2800);
  }
  function show(name, html, focus) {
    view = name;
    document.getElementById('cabinet').dataset.view = name;
    if (name !== 'fight') music.pause();
    broadcast.scene(name,Boolean(session));
    if (name === 'fight') {
      ArcadeTips.show(session);
      music.start(session);
    } else {
      ArcadeTips.hide();
    }
    arena.hidden = !(session && ['fight','pause','settings','slots','confirm','result'].includes(name));
    pauseKey.hidden = name !== 'fight';
    screen.innerHTML = html;
    globalThis.ScreeningUI?.render(name,screen);
    broadcast.refresh();
    const target = screen.querySelector(focus || '[data-first]') || screen.querySelector('button:not(:disabled)');
    if (target) target.focus({preventScroll:true});
  }
  function btn(id, label, primary = false) {
    return '<button type="button" class="action' + (primary ? ' primary' : '') + '" data-act="' + id + '">' + label + '</button>';
  }
  function head(tag, title, backLabel = '返回') {
    return '<div class="top"><div><p class="tag">' + tag + '</p><h2>' + title +
      '</h2></div><button class="back" data-act="back">' + backLabel + '　Esc</button></div>';
  }
  function clearInput() {
    for (const code of held) ArcadeTips.key(code,false);
    held.clear(); pressed.clear(); debt = 0; prev = 0;
  }
  function resetKeys() {
    clearInput(); art.silence();
  }
  function toggleBook() {
    if (view !== 'fight' || !ArcadeTips.toggle() || mode !== 'cpu') return;
    clearInput();
    if (ArcadeTips.holdsFight) {
      art.stopVoices(); art.movement(false); art.stopHaptics(); music.pause();
    } else music.start(session);
  }
  function title() {
    ++ticket;
    resetKeys(); art.reset(); session = null; route = []; pending = null; parent = 'title';
    const choices = [['solo','街机故事','STORY'],['duo','本地双人','VERSUS'],
                     ['load','读取存档','LOAD'],['settings','设置与操作','OPTIONS']];
    show('title','<section class="page cover"><p class="eyebrow">香港旺角　·　一九九六</p>' +
      '<h1 aria-label="银星最后一场"><span>銀星</span><span>最後一場</span></h1>' +
      '<p class="eng" lang="en">The Last Show at Silver Star</p><nav aria-label="主菜单">' +
      choices.map(([action,label,en]) => '<button class="menu" data-act="' + action + '"><span>' + label + '</span><b>' + en + '</b></button>').join('') +
      '</nav><footer class="keyline"><span>↑ ↓ 选择　 /　 Enter 确认</span><span>键盘街机　·　1—2 人</span></footer></section>');
  }
  function startSelect(kind) {
    resetKeys(); leg = 0; mode = kind; pick = 0; choice = player = '01'; session = null; route = []; selectPage();
  }
  function selectPage() {
    const label = pick === 0 ? 'P1 选择出场人物' : 'P2 选择出场人物';
    show('select','<section class="page">' + head(mode === 'cpu' ? '街机故事　/　STORY' : '本地双人　/　VERSUS',label) +
      '<div class="select-layout"><div class="roster" aria-label="十二人名单">' +
      cast.map(p => '<button type="button" class="fighter-card" aria-pressed="' + (p.id === choice) +
        '" data-pick="' + p.id + '"><img src="' + portrait(p.id, pick ? '血条头像_P2' : '血条头像') + '" alt=""><span>' + p.name +
        '</span></button>').join('') + '</div><article class="dossier" id="bio"></article></div>' +
      '<div class="bottom"><p class="foot">方向键或 WASD 选人　·　Enter 锁定　·　F 人物小传</p><div class="buttons">' +
      btn('profile','人物与招式') + btn('lock','锁定' + (pick ? ' P2' : ' P1') + '　↵',true) + '</div></div></section>','[data-pick="' + choice + '"]');
    detail();
  }
  function profile() {
    const p = person(choice);
    show('profile','<section class="page">' + head(p.job + '　/　' + p.age + ' 岁',p.name,'返回选人') +
      '<div class="profile"><img src="' + portrait(p.id,pick ? '肖像_P2' : '肖像') + '" alt=""><div><h3>银星旧事</h3><p>' +
      p.past + '</p><p>' + p.cause + '</p><h3>' + p.skill + '　/　' + p.type + '</h3><p>' +
      p.origin + '</p><p>' + p.play + '</p><p class="quote">' + p.input + '　·　P1 快捷键 L，P2 快捷键 O</p>' +
      '<h3>大招　' + SUPERS[p.id].name + '</h3><p>' + SUPERS[p.id].story + '</p><p>' + SUPERS[p.id].desc +
      '　<a style="color:inherit" href="试映/大招图鉴.html#' + p.id + '" target="_blank" rel="noopener">看实招 ↗</a></p></div></div></section>');
  }
  function detail() {
    ScreeningUI.detail(choice,pick,player,mode,mode === 'cpu' ? itinerary(choice)[0] : null);
  }
  function choose(id, focus = true) {
    choice = id;
    screen.querySelectorAll('[data-pick]').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.pick === id)));
    if (focus) screen.querySelector('[data-pick="' + id + '"]').focus({preventScroll:true});
    detail();
  }
  function itinerary(id) {
    const last = id === '12' ? '09' : '12';
    const rival = cast.find(p => p.name === person(id).rival).id;
    const second = [rival,'06','07'].find(i => i !== id && i !== last);
    const first = ['02','04','05','01'].find(i => ![id,last,second].includes(i));
    return [first,second,last];
  }
  function lock() {
    if (!pick) {
      player = choice;
      if (mode === 'versus') {
        pick = 1; choice = player === '02' ? '03' : '02'; selectPage(); return;
      }
      route = itinerary(player);
    } else route = [choice];
    leg = 0; versus();
  }
  const openingLines = {
    '01':'我寫低嘅嘢，我自己認。', '02':'嗰程車，我仲記得。', '03':'等埋我，先開鑼。',
    '04':'我喺度。你慢慢講。', '05':'交更簿我帶咗嚟。', '06':'等我放多一次。',
    '07':'成格底片，今次睇清楚。', '08':'聽清楚，今次係四響。', '09':'副聯喺我度。',
    '10':'份報紙，我親手送。', '11':'件戲服，我認得。', '12':'支咪俾我。'
  };
  function meetingLines(left, right) {
    if (left.id === right.id) return ['街坊切磋，請。','請指教。'];
    if (left.id === '03' && right.id === '04') return ['嗰晚，你明明見到個票袋。','我見到。今次我自己講。'];
    if (left.id === '04' && right.id === '03') return ['個票袋，我見到。','望住我，再講一次。'];
    return [left.rival === right.name ? left.quote : openingLines[left.id],
            right.rival === left.name ? right.quote : openingLines[right.id]];
  }
  function duelPortrait(p, side) {
    return '<div class="duel-panel duel-panel-' + side + '"><img class="duel-portrait" src="' +
      portrait(p.id, side === 2 ? '肖像_P2' : '肖像') + '" alt=""></div>';
  }
  function duelBilling(p, side, line) {
    const seat = side === 1 ? 'P1' : mode === 'cpu' ? 'CPU' : 'P2';
    return '<article class="duel-side duel-side-' + side + ' duel-line"><div class="duel-identity">' +
      '<small><b>' + seat + '</b><span>' + p.job + '</span></small><h3>' + p.name + '</h3></div>' +
      '<p lang="yue">「' + line + '」</p></article>';
  }
  function versus() {
    resetKeys(); session = null;
    const chapter = chapters[leg], story = mode === 'cpu';
    const left = person(player), right = person(route[leg]), lines = meetingLines(left,right);
    show('versus','<section class="page versus duel-program"><header class="duel-head">' +
      '<div class="duel-house"><i aria-hidden="true">★</i><span>銀星戲院<small lang="en">SILVER STAR CINEMA</small></span></div><h2>' +
      (story ? '第' + (leg + 1) + '幕 · ' + chapter.name : '街坊對陣') +
      '</h2><span class="duel-year">香港旺角 <b>1996</b></span></header><div class="duel-rain">' +
      duelPortrait(left,1) + duelPortrait(right,2) + '<span class="duel-vs" aria-label="对阵">VS</span></div>' +
      '<div class="duel-dialog">' + duelBilling(left,1,lines[0]) + duelBilling(right,2,lines[1]) + '</div>' +
      '<footer class="duel-footer"><button type="button" data-act="back"><kbd>Esc</kbd> 主菜单</button><p>' +
      (story ? chapter.brief : '<strong>旺角茶餐厅</strong><span>每回合 99 秒　／　先赢两局</span>') + '</p>' +
      '<button type="button" class="action primary" data-act="start">开打 <kbd>↵</kbd></button></footer></section>','[data-act="start"]');
  }
  async function prepare(battle, restored) {
    const current = ++ticket;
    music.reset();
    resetKeys(); session = battle;
    show('loading','<div class="overlay"><section class="card"><p class="tag">银星戏院</p><h2>准备开场</h2><p>正在装入两位角色的动作与茶餐厅布景…</p></section></div>');
    try {
      await art.prepare(battle.fighters[0].id,battle.fighters[1].id);
      if (current !== ticket) return;
      art.reset(); art.draw(session);
      if (session.phase === 'matchEnd') result();
      else if (restored || document.hidden || !document.hasFocus()) pause();
      else fight();
      auto();
    } catch (error) {
      if (current !== ticket) return;
      console.error(error);
      show('error','<div class="overlay"><div class="card"><h2>素材未能装入</h2><p>请将整份压缩包解压到同一文件夹，再打开「开始游戏.html」。</p><div class="buttons">' +
        btn('retryassets','重新装入',true) + btn('home','主菜单') + '</div></div></div>');
    }
  }
  function freshBattle() { prepare(Battle.create(player,route[leg],mode),false); }
  function fight() {
    resetKeys(); show('fight',''); art.draw(session);
  }
  function pause() {
    if (!session) return;
    resetKeys(); art.draw(session); parent = 'pause';
    show('pause','<div class="overlay"><section class="card"><p class="tag">PAUSE　/　回合 ' + session.round +
      '</p><h2>对战暂停</h2><div class="stack">' + btn('resume','继续对战　Esc',true) + btn('save','选择位置存档') +
      btn('load','读取存档') + btn('settings','设置与操作') + btn('leave','回到封面') + '</div></section></div>');
    auto();
  }
  function auto() {
    if (session && route.length) saves.write('auto',saves.capture(session,route,leg));
    autosaveClock = 0;
  }
  function result() {
    resetKeys(); auto();
    const win = session.winner, lead = person(player);
    const continuing = mode === 'cpu' && win === 0 && leg < 2;
    const ending = mode === 'cpu' && win === 0 && leg === 2;
    const tag = mode === 'cpu' ? '第 ' + (leg + 1) + ' 幕　/　' + chapters[leg].name : '本地双人　/　终场';
    const winnerName = win === -1 ? '平局' : person(session.fighters[win].id).name + ' 胜';
    let body = mode === 'versus' ? '街坊收拳致意。' : '散场钟还没响，同一场对阵可以再打一次。';
    let quote = '';
    if (continuing) body = chapters[leg].finding;
    if (ending) { body = '底片、副联和交更簿终于对上。高兆麟签下说明，报馆为看更何启明刊出具名更正。'; quote = lead.ending; }
    show('result','<section class="page story-page"><img class="story-still" src="设定/剧情过场/' + chapters[leg].still +
      '.png" alt=""><p class="eyebrow">' + tag + '</p><div class="story-copy"><p class="tag">' +
      winnerName + '　·　' + session.wins.join(' – ') + '</p><h2>' + (ending ? '银星散场' : continuing ? '散场线索' : '对阵结算') +
      '</h2><p>' + body + '</p>' + (quote ? '<blockquote>' + quote + '</blockquote>' : '') +
      '<div class="buttons">' + (continuing ? btn('next','进入下一幕',true) : ending ? btn('home','回到封面',true) : btn('again','再战一场',true)) +
      (mode === 'versus' ? btn('duo','换人再战') : '') +
      (ending ? '' : btn('home','回到封面')) + btn('save','存档') + '</div></div></section>');
  }

  const config = [
    ['walkSpeed','人物步速',saves.speeds,v => v + '×'],
    ['rate','整场速度',saves.rates,v => v + '×'],
    ['shake','打击震屏',saves.shakes,v => ({0:'关闭',0.5:'轻',1:'标准',1.5:'强'})[v]],
    ['vibration','设备震动',[true,false],v => v ? '开启' : '关闭'],
    ['sound','操作与打击音效',[true,false],v => v ? '开启' : '关闭'],
    ['musicVolume','音乐音量',saves.musicLevels,v => v ? Math.round(v * 100) + '%' : '关闭']
  ];
  function settingsPage(focus = 'walkSpeed') {
    const p = session ? person(session.fighters[0].id) : null;
    show('settings','<section class="page">' + head('OPTIONS　/　操作表','设置与操作','完成') +
      '<div class="settings-layout"><div class="stack">' + config.map(([key,label,,fmt]) =>
        '<button class="setting" data-setting="' + key + '"><span>' + label + '</span><strong>‹　' + fmt(settings[key]) + '　›</strong></button>').join('') +
      '</div><div class="keylist"><h3>P1　方向与出招</h3><p>A / D 左右，W 起跳，S 下蹲。J 轻击，K 重击，L 特色技。单人也可用方向键移动。</p>' +
      '<h3>P2　同键盘对战</h3><p>方向键移动、跳、蹲。U / I / O 或小键盘 1 / 2 / 3 依次为轻击、重击、特色技。</p>' +
      '<h3>攻防与暂停</h3><p>按住背离对手的方向格挡，后下挡低招。蹲攻出低踢，空中攻击出跳踢。Esc 或 P 暂停。' +
      (p ? '<br>' + p.name + '「' + p.skill + '」　' + p.input : '') + '</p></div></div>' +
      '<p class="foot">大招每回合蓄六次有效命中。满格后 P1 按空格，P2 按 Enter。　↑ ↓ 选择设置　·　← → 调整</p></section>','[data-setting="' + focus + '"]');
  }
  function adjust(key, dir) {
    const opts = config.find(row => row[0] === key)[2];
    settings[key] = opts[(opts.indexOf(settings[key]) + dir + opts.length) % opts.length];
    const persisted = saves.settings(settings);
    art.configure(settings); music.setVolume(settings.musicVolume); broadcast.setVolume(settings.musicVolume); settingsPage(key);
    if (!persisted) alertText('浏览器存储不可用，设置将在本次打开期间生效。');
  }
  function returnParent() {
    if (parent === 'result') result();
    else if (parent === 'pause' && session) pause();
    else title();
  }
  const slotName = id => id === 'auto' ? '自动存档' : '档位 ' + id;
  function slotText(s) {
    const b = s.battle;
    const date = new Date(s.at).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
    return (b.mode === 'cpu' ? '故事第 ' + (s.leg + 1) + ' 幕' : '本地双人') + '　' + b.fighters.map(f => person(f.id).name).join(' / ') +
      '　·　第 ' + b.round + ' 局　·　' + date;
  }
  function slots(kind) {
    slotPage = kind;
    const write = kind === 'save';
    const entries = (write ? ['1','2','3'] : ['auto','1','2','3']).map(id => {
      const info = saves.readSlot(id);
      const text = info.status === 'ok' ? slotText(info.save) : info.status === 'empty' ? '空档位' : '档案损坏';
      return '<button class="slot" data-slot="' + id + '"' + (!write && info.status !== 'ok' ? ' disabled' : '') + '><b>' +
        slotName(id) + '</b><small>' + text + '</small></button>';
    }).join('');
    show('slots','<section class="page">' + head('MEMORY　/　街机记录',write ? '选择位置存档' : '读取存档') +
      '<div class="slot-list">' + entries + '</div><div class="bottom"><p class="foot">档案保留双方位置、血量、局分、剩余时间和故事进度。</p><div class="buttons">' +
      (write ? btn('export','导出当前对局') : btn('import','从文件读取')) + '</div></div></section>', '.slot:not(:disabled),.buttons button');
  }
  function confirmPage(text, yes, no) {
    pending = {yes,no};
    show('confirm','<div class="overlay"><section class="card"><h2>请确认</h2><p>' + text +
      '</p><div class="buttons">' + btn('no','取消') + btn('yes','确认',true) + '</div></section></div>');
  }
  function storeSlot(id) {
    const ok = saves.write(id,saves.capture(session,route,leg));
    slots('save'); alertText(ok ? '已存入' + slotName(id) : '当前仅在内存保留，请使用「导出当前对局」保存文件。');
  }
  function restore(save) {
    Battle.normalize(save.battle);
    player = save.battle.fighters[0].id; mode = save.battle.mode; leg = save.leg; route = [...save.route];
    prepare(save.battle,true);
  }
  function chooseSlot(id) {
    if (slotPage === 'save') {
      if (saves.readSlot(id).status === 'empty') storeSlot(id);
      else confirmPage('要用当前对局覆盖' + slotName(id) + '吗？',() => storeSlot(id),() => slots('save'));
    } else {
      const entry = saves.readSlot(id);
      if (entry.status !== 'ok') { slots('load'); return; }
      if (session) confirmPage('读取后将切换到' + slotName(id) + '的对局。',() => restore(entry.save),() => slots('load'));
      else restore(entry.save);
    }
  }
  function exportSave() {
    const blob = new Blob([JSON.stringify(saves.capture(session,route,leg))],{type:'application/json'});
    const href = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = href;
    a.download = '银星存档_' + person(player).name + '_' + Date.now() + '.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(href),1000);
  }
  fileInput.addEventListener('change',async () => {
    const file = fileInput.files[0]; fileInput.value = '';
    if (!file || view !== 'slots') return;
    try {
      if (file.size > 512 * 1024) throw Error();
      const save = JSON.parse(await file.text());
      if (!saves.valid(save)) throw Error();
      if (view !== 'slots') return;
      if (session) confirmPage('要切换到导入文件中的对局吗？',() => restore(save),() => slots('load'));
      else restore(save);
    } catch { alertText('无法读取这份档案，请选择本游戏导出的完整 JSON 文件。'); }
  });
  function back() {
    if (view === 'fight') pause();
    else if (view === 'pause') fight();
    else if (view === 'profile') selectPage();
    else if (view === 'select' && pick) { pick = 0; choice = player; selectPage(); }
    else if (view === 'settings' || view === 'slots') returnParent();
    else if (view === 'confirm') { const fn = pending.no; pending = null; fn(); }
    else if (['select','result','versus','error','radio'].includes(view)) title();
  }
  function level(value) {
    settings.musicVolume = value;
    saves.settings(settings);
    music.setVolume(value);
    broadcast.setVolume(value);
  }
  function action(id) {
    switch(id) {
      case 'listen':
        if (broadcast.activated && settings.musicVolume > 0) level(0);
        else { level(settings.musicVolume || broadcast.lastVolume); broadcast.unlock(); }
        break;
      case 'radio': show('radio',ScreeningRadio.radioPage(),'[data-act="record-0"]'); break;
      case 'record-0': case 'record-1':
        if (!settings.musicVolume) level(broadcast.lastVolume);
        broadcast.select(id === 'record-0' ? 0 : 1); break;
      case 'radio-play':
        if (!settings.musicVolume) { level(broadcast.lastVolume); broadcast.select(broadcast.selected); }
        else broadcast.toggleTransport();
        break;
      case 'vol-down': case 'vol-up':
        level(Math.max(0,Math.min(1,settings.musicVolume + (id === 'vol-down' ? -.25 : .25)))); break;
      case 'solo': startSelect('cpu'); break;
      case 'duo': startSelect('versus'); break;
      case 'lock': lock(); break;
      case 'profile': profile(); break;
      case 'book': toggleBook(); break;
      case 'start': case 'again': freshBattle(); break;
      case 'retryassets': prepare(session,true); break;
      case 'next': leg++; versus(); break;
      case 'resume': fight(); break;
      case 'settings': parent = view; settingsPage(); break;
      case 'save': case 'load': parent = view; slots(id); break;
      case 'yes': case 'no': { const fn = pending[id]; pending = null; fn(); break; }
      case 'leave': confirmPage('本场已自动存档，回到封面吗？',title,pause); break;
      case 'home': title(); break;
      case 'import': fileInput.click(); break;
      case 'export': exportSave(); break;
      case 'back': back(); break;
    }
  }
  pauseKey.addEventListener('click',() => { if (view === 'fight') pause(); });
  function unlockAudio(target) {
    art.unlock(); music.unlock();
    if (!target?.closest?.('[data-act="listen"]')) broadcast.unlock();
  }
  window.addEventListener('pointerdown',e => unlockAudio(e.target));
  screen.addEventListener('input',e => { if (e.target.id === 'radio-seek') broadcast.seek(Number(e.target.value) / 1000); });
  document.addEventListener('click',e => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (e.detail > 0) art.click();
    if (b.dataset.act) action(b.dataset.act);
    if (b.dataset.pick) choose(b.dataset.pick);
    if (b.dataset.setting) adjust(b.dataset.setting,1);
    if (b.dataset.slot) chooseSlot(b.dataset.slot);
  });

  const p1 = {left:'KeyA',right:'KeyD',up:'KeyW',down:'KeyS',light:['KeyJ'],heavy:['KeyK'],special:['KeyL'],ultimate:['Space']};
  const p2 = {left:'ArrowLeft',right:'ArrowRight',up:'ArrowUp',down:'ArrowDown',
              light:['KeyU','Numpad1'],heavy:['KeyI','Numpad2'],special:['KeyO','Numpad3'],ultimate:['Enter','NumpadEnter']};
  const dirCodes = new Set(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyA','KeyD','KeyW','KeyS']);
  const fightCodes = new Set([...dirCodes,...p1.light,...p1.heavy,...p1.special,...p1.ultimate,...p2.light,...p2.heavy,...p2.special,...p2.ultimate]);
  function sample(keys, dualDirs = false) {
    const read = (key,set) => set.has(keys[key]) || (dualDirs && set.has(p2[key]));
    return {dir:Number(read('right',held)) - Number(read('left',held)), down:read('down',held),
            jump:read('up',pressed),light:keys.light.some(k => pressed.has(k)),
            heavy:keys.heavy.some(k => pressed.has(k)),special:keys.special.some(k => pressed.has(k)),
            ultimate:keys.ultimate.some(k => pressed.has(k))};
  }
  function menuMove(code) {
    const left = code === 'ArrowLeft' || code === 'KeyA';
    const right = code === 'ArrowRight' || code === 'KeyD';
    const up = code === 'ArrowUp' || code === 'KeyW';
    const dir = left || up ? -1 : 1;
    const active = document.activeElement;
    if (view === 'select' && active.dataset.pick) {
      const index = ids.indexOf(choice);
      choose(ids[(index + (left || right ? dir : dir * ScreeningUI.columns()) + ids.length) % ids.length]); return;
    }
    if (active.dataset.setting && (left || right)) { adjust(active.dataset.setting,dir); return; }
    const buttons = [...screen.querySelectorAll('button:not(:disabled)')];
    if (buttons.length) buttons[(buttons.indexOf(active) + dir + buttons.length) % buttons.length].focus();
  }
  window.addEventListener('keydown',e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const code = e.code;
    const pressButton = ['Space','Enter','NumpadEnter'].includes(code);
    if (!e.repeat) unlockAudio(pressButton ? document.activeElement : null);
    if (view === 'fight' && code === 'KeyF') {
      e.preventDefault(); if (!e.repeat) toggleBook(); return;
    }
    if (view === 'fight' && pressButton && document.activeElement?.matches('#move-book-key,#pause-key')) {
      e.preventDefault(); if (!e.repeat) document.activeElement.click(); return;
    }
    if (code === 'Escape' || (code === 'KeyP' && ['fight','pause'].includes(view))) {
      e.preventDefault(); if (!e.repeat) back(); return;
    }
    if (view === 'fight' && fightCodes.has(code)) {
      e.preventDefault();
      if (ArcadeTips.holdsFight) return;
      if (!e.repeat && !held.has(code)) {
        pressed.add(code); held.add(code); ArcadeTips.key(code,true);
      }
      return;
    }
    if (view === 'fight' || view === 'loading') return;
    if (view === 'radio' && document.activeElement?.id === 'radio-seek' && ['ArrowLeft','ArrowRight','Home','End'].includes(code)) return;
    if (code === 'KeyF' && view === 'select') { e.preventDefault(); if (!e.repeat) profile(); return; }
    if (dirCodes.has(code)) { e.preventDefault(); menuMove(code); return; }
    if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') {
      e.preventDefault(); if (e.repeat) return;
      if (view === 'select' && document.activeElement.dataset.pick) lock();
      else if (document.activeElement?.matches('button:not(:disabled)')) document.activeElement.click();
    }
  });
  window.addEventListener('keyup',e => {
    if (held.delete(e.code)) ArcadeTips.key(e.code,false);
  });
  function loseFocus() { broadcast.focus(false); if (view === 'fight') pause(); else resetKeys(); }
  window.addEventListener('blur',loseFocus);
  window.addEventListener('focus',() => broadcast.focus(!document.hidden));
  document.addEventListener('visibilitychange',() => { if (document.hidden) loseFocus(); else broadcast.focus(document.hasFocus()); });
  window.addEventListener('pagehide',() => {
    broadcast.focus(false);
    if (view === 'fight') pause();
    else {
      music.pause();
      if (session && Battle.valid(session)) auto();
    }
  });
  const tickMs = 1000 / 60;
  function frame(now) {
    if (view === 'fight' && session && !ArcadeTips.holdsFight) {
      if (prev) debt += Math.min(100,now - prev) * settings.rate;
      prev = now;
      while (debt >= tickMs && view === 'fight') {
        debt -= tickMs;
        const inputs = [sample(p1,mode === 'cpu'),sample(p2)];
        pressed.clear();
        const xBefore = session.fighters.map(f => f.x);
        const events = Battle.tick(session,inputs,settings);
        art.step(events,session,settings);
        const walking = inputs.some((input,i) => {
          if (i === 1 && mode === 'cpu') return false;
          const f = session.fighters[i];
          return input.dir && Math.abs(f.x - xBefore[i]) > 0.08 && ['A02','A03'].includes(f.action);
        });
        art.movement(Boolean(walking && session.phase === 'fight' && settings.sound));
        if (++autosaveClock >= 300) auto();
        if (session.phase === 'matchEnd') { art.draw(session); result(); }
      }
      if (view === 'fight') {
        art.draw(session);
        ArcadeTips.update(session);
        music.update(session);
      }
    }
    requestAnimationFrame(frame);
  }
  title();
  requestAnimationFrame(frame);
})();
