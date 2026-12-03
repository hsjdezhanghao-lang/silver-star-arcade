(() => {
  'use strict';
  const arcadeEntry = globalThis.location?.pathname.endsWith(encodeURIComponent('开始游戏.html'));
  const classic = 'hk.silverstar.arcade.1.', screening = 'hk.silverstar.screening.1.';
  const prefix = arcadeEntry ? classic : screening, previous = arcadeEntry ? screening : classic;
  const memory = new Map();
  const transient = new Set();
  const ids = new Set(GAME_DATA.cast.map(person => person.id));
  const speeds = [0.75, 1, 1.25, 1.5];
  const rates = [0.75, 1, 1.25];
  const shakes = [0, 0.5, 1, 1.5];
  const musicLevels = [0, 0.25, 0.5, 0.75, 1];
  const defaults = {
    walkSpeed: 1, rate: 1, sound: true, musicVolume: 0.5,
    shake: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1,
    vibration: true
  };
  function get(key) {
    if (transient.has(key)) return memory.get(key);
    try {
      return localStorage.getItem(prefix + key) ?? localStorage.getItem(previous + key);
    } catch { return memory.get(key) ?? null; }
  }
  function put(key, value) {
    const text = JSON.stringify(value);
    memory.set(key, text);
    try {
      localStorage.setItem(prefix + key, text);
      transient.delete(key);
      return true;
    } catch { transient.add(key); return false; }
  }
  function readSettings() {
    let raw;
    try { raw = JSON.parse(get('settings')); } catch { raw = null; }
    const settings = {...defaults};
    if (!raw || typeof raw !== 'object') return settings;
    if (raw.sound === false && !Object.hasOwn(raw, 'musicVolume')) settings.musicVolume = 0;
    for (const [key, choices] of Object.entries({walkSpeed:speeds, rate:rates, shake:shakes, musicVolume:musicLevels})) {
      if (choices.includes(raw[key])) settings[key] = raw[key];
    }
    for (const key of ['sound','vibration']) {
      if (typeof raw[key] === 'boolean') settings[key] = raw[key];
    }
    return settings;
  }
  function valid(save) {
    if (!save || save.game !== 'silver-star-hk' || save.version !== 1 ||
        !Number.isSafeInteger(save.at) || save.at < 0 || save.at > 8640000000000000 ||
        !Array.isArray(save.route) || !save.route.every(id => ids.has(id)) ||
        !Number.isInteger(save.leg) || save.leg < 0 || save.leg >= save.route.length ||
        !Battle.valid(save.battle)) return false;
    const battle = save.battle;
    if (battle.mode === 'cpu') {
      if (save.route.length !== 3 || new Set(save.route).size !== 3 ||
          save.route.includes(battle.fighters[0].id)) return false;
    } else if (battle.mode !== 'versus' || save.route.length !== 1) return false;
    return save.route[save.leg] === battle.fighters[1].id;
  }
  function readSlot(id) {
    const raw = get('slot.' + id);
    if (raw === null) return {status:'empty'};
    try {
      const save = JSON.parse(raw);
      if (valid(save)) return {status:'ok', save};
    } catch { /* Show the damaged slot without disturbing the others. */ }
    return {status:'damaged'};
  }
  function capture(battle, route, leg) {
    return {game:'silver-star-hk', version:1, at:Date.now(),
            battle:JSON.parse(JSON.stringify(battle)), route:[...route], leg};
  }
  globalThis.ArcadeSaves = {
    speeds, rates, shakes, musicLevels, readSettings, valid, readSlot, capture,
    settings: value => put('settings', value),
    write: (id, save) => { if (!valid(save)) throw Error('当前对局数据不完整'); return put('slot.' + id, save); }
  };
})();
