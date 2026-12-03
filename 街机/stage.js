/* Local 1280 × 720 presentation for the fixed-step arcade simulation. */
(function (global) {
  "use strict";
  const W = 1280, H = 720, FLOOR = 608, SCALE = 1.08;
  const digits = n => String(n).padStart(2, "0");
  const cap = (v, min, max) => Math.max(min, Math.min(max, v));
  const url = path => new URL(path, document.baseURI).href;
  const layers = ["01_远景_雨街", "02_中景_窗框卡座", "03_地面_水磨石", "04_近景_桌角"];
  const widgets = ["血条空槽", "血量填充", "未胜", "已胜", "席位_P1", "席位_P2", "时间底框",
    "播报_回合", "播报_開打", "播报_KO", "播报_平局", "播报_時間到", "播报_勝出",
    ...Array.from({length:10}, (_, i) => "计时_" + i)];

  // Fist, shoe or shoulder contact points in the original 512-pixel drawings.
  // P1 and P2 have identical silhouettes. Offline landmarks work when opened via file://.
  const contactPoints = {
    "01": {A06:[356,196], A07:[366,193], A08:[488,404], A09:[451,349], A18:{4:[360,249]}},
    "02": {A06:[363,201], A07:[488,195], A08:[346,434], A09:[440,301], A18:{4:[477,230]}},
    "03": {A06:[363,198], A07:[472,201], A08:[364,442], A09:[441,270], A18:{5:[324,265]}},
    "04": {A06:[361,202], A07:[362,198], A08:[380,399], A09:[439,317], A18:{3:[305,159]}},
    "05": {A06:[366,206], A07:[386,207], A08:[445,396], A09:[436,303], A18:{4:[335,204], 5:[283,230]}},
    "06": {A06:[413,214], A07:[368,212], A08:[460,361], A09:[443,326], A18:{4:[353,210]}},
    "07": {A06:[361,197], A07:[374,205], A08:[466,400], A09:[451,330], A18:{4:[317,200]}},
    "08": {A06:[369,196], A07:[369,202], A08:[461,382], A09:[451,350], A18:{2:[339,251], 4:[332,281], 5:[477,223]}},
    "09": {A06:[349,194], A07:[377,206], A08:[437,418], A09:[454,324], A18:{2:[424,200], 5:[437,208]}},
    "10": {A06:[363,194], A07:[368,195], A08:[455,391], A09:[467,289], A18:{3:[341,355], 4:[321,289], 5:[476,253]}},
    "11": {A06:[435,198], A07:[379,196], A08:[452,398], A09:[426,313], A18:{3:[470,257], 4:[500,262]}},
    "12": {A06:[363,195], A07:[370,199], A08:[485,390], A09:[469,305], A18:{4:[308,256]}}
  };
  function impactPoint(event) {
    const p = event.visual;
    const marks = p && contactPoints[p.id]?.[p.action];
    const tip = p?.action === "A18" ? marks?.[p.frame] : marks;
    if (!tip) return [event.x, event.y];
    // A long extended limb may pass through its opponent at point-blank range.
    const reach = (tip[0] - 256) * SCALE;
    const targetLimit = (event.x - p.x) * p.face + 71;
    return [p.x + p.face * Math.min(reach, targetLimit), FLOOR - p.y + (tip[1] - 460) * SCALE];
  }

  function image(path) {
    return new Promise((resolve, reject) => {
      const pic = new Image();
      pic.onload = () => resolve(pic);
      pic.onerror = () => reject(new Error("未能读取游戏素材：" + path));
      pic.src = url(path);
    });
  }
  function recorded(filename, loop) {
    const sound = new Audio(url("音效/" + filename + ".wav"));
    sound.preload = "auto";
    sound.loop = loop;
    return sound;
  }
  function shadowImage() {
    const bitmap = document.createElement("canvas");
    bitmap.width = 192;
    bitmap.height = 32;
    const ctx = bitmap.getContext("2d");
    ctx.scale(96, 16);
    const shade = ctx.createRadialGradient(1, 1, 0, 1, 1, 1);
    shade.addColorStop(0, "rgba(14,22,22,.46)");
    shade.addColorStop(.53, "rgba(14,22,22,.31)");
    shade.addColorStop(1, "rgba(14,22,22,0)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 2, 2);
    return bitmap;
  }
  function rewind(sound) {
    sound.pause();
    if (sound.readyState && sound.currentTime) sound.currentTime = 0;
  }
  function play(sound) {
    const attempt = sound.play();
    if (attempt) attempt.catch(() => {});
  }
  async function commonAssets() {
    const entries = [
      ...layers.map((name, i) => ["layer" + i, "舞台/" + name + ".png"]),
      ...widgets.map(name => [name, "界面/组件/" + name + ".png"])
    ];
    for (const kind of ["hit", "guard"]) {
      for (let i = 0; i < 3; i++) entries.push([kind + i, "公共特效/" + kind + "_" + digits(i + 1) + ".png"]);
    }
    return Object.fromEntries(await Promise.all(entries.map(async ([key, path]) => [key, await image(path)])));
  }
  function tonedText(ctx, text, x, y, font, color, align = "left") {
    ctx.save();
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.shadowColor = "#122321";
    ctx.shadowBlur = 3;
    ctx.shadowOffsetY = 2;
    ctx.fillText(text, x, y);
    ctx.restore();
  }
  const sans = '"Microsoft YaHei","PingFang SC",sans-serif';
  const serif = '"SimSun","Songti SC",serif';

  class ArcadeStage {
    static impactPoint(event) { return impactPoint(event); }
    constructor(canvas) {
      this.canvas = canvas;
      canvas.width = W;
      canvas.height = H;
      this.ctx = canvas.getContext("2d", {alpha:false});
      this.shadow = shadowImage();
      this.settings = {sound:true, volume:1, shake:1, vibration:true};
      this.reduced = global.matchMedia("(prefers-reduced-motion: reduce)");
      this.common = null;
      this.commonLoad = null;
      this.pair = [];
      this.version = 0;
      this.pending = null;
      this.feedback = [];
      this.shakeAge = 0;
      this.shakeTotal = 0;
      this.shakePower = 0;
      this.clickSound = recorded("点击", false);
      this.footsteps = recorded("移动", true);
      this.moving = false;
      this.audio = null;
      this.master = null;
      this.noise = null;
      this.voices = new Set();
      this.vibrating = false;
      this.lastActuators = [];
      this.configure(this.settings);
    }
    prepare(first, second) {
      const ids = [first, second].map(digits);
      const key = ids.join("/");
      if (this.pending && this.pending.key === key) return this.pending.promise;
      const version = ++this.version;
      this.pending = null;
      if (this.pair.length === 2 && this.pair.every((slot, i) => slot.id === ids[i])) return Promise.resolve(true);
      const promise = this.loadPair(ids, version).finally(() => {
        if (this.version === version) this.pending = null;
      });
      this.pending = {key, promise};
      return promise;
    }
    async loadPair(ids, version) {
      const data = global.GAME_DATA;
      const people = ids.map(id => data.cast.find(p => p.id === id));
      if (people.some(p => !p)) throw new Error("无法识别选中的角色");
      if (!this.commonLoad) {
        this.commonLoad = commonAssets().then(result => (this.common = result))
          .catch(e => { this.commonLoad = null; throw e; });
      }
      const [pair] = await Promise.all([
        Promise.all(people.map((p, i) => this.pair[i]?.id === p.id ? this.pair[i] : this.loadFighter(p, i, data.actions, version))),
        this.commonLoad
      ]);
      if (this.version !== version) return false;
      this.pair = pair;
      this.reset();
      return true;
    }
    async loadFighter(person, slot, actions, version) {
      const root = "角色/" + person.id + "_" + person.name + "/";
      const frames = {};
      const result = {id:person.id, name:person.name, frames, portrait:null};
      const jobs = [[result, "portrait", root + (slot === 0 ? "血条头像.png" : "血条头像_P2.png")]];
      for (const action of actions) {
        frames[action.id] = [];
        for (let i = 1; i <= action.count; i++) {
          jobs.push([frames[action.id], i, root + "动作/P" + (slot + 1) + "/" + action.id + "_" + digits(i) + ".png"]);
        }
      }
      let next = 0;
      async function worker(stage) {
        while (next < jobs.length && stage.version === version) {
          const [target, key, path] = jobs[next++];
          target[key] = await image(path);
        }
      }
      await Promise.all(Array.from({length:6}, () => worker(this)));
      return result;
    }
    configure(settings = {}) {
      const previous = this.settings;
      this.settings = {
        sound:typeof settings.sound === "boolean" ? settings.sound : previous.sound,
        shake:Number.isFinite(settings.shake) ? cap(settings.shake, 0, 1.5) : previous.shake,
        vibration:typeof settings.vibration === "boolean" ? settings.vibration : previous.vibration,
        volume:Number.isFinite(settings.volume) ? cap(settings.volume, 0, 1) : previous.volume
      };
      const s = this.settings;
      const gain = s.sound ? s.volume : 0;
      if (this.clickSound.volume !== gain * .8) this.clickSound.volume = gain * .8;
      if (this.footsteps.volume !== gain * .66) this.footsteps.volume = gain * .66;
      if (this.master && this.master.gain.value !== gain) this.master.gain.value = gain;
      if (!s.sound && previous.sound) {
        this.movement(false);
        rewind(this.clickSound);
        this.stopVoices();
      }
      if (!s.vibration && previous.vibration) this.stopHaptics();
    }
    unlock() {
      if (!this.settings.sound) return;
      try {
        if (!this.audio) {
          const AudioContext = global.AudioContext || global.webkitAudioContext;
          if (!AudioContext) return;
          this.audio = new AudioContext();
          this.master = this.audio.createGain();
          this.master.gain.value = this.settings.volume;
          this.master.connect(this.audio.destination);
          const size = Math.ceil(this.audio.sampleRate * .32);
          this.noise = this.audio.createBuffer(1, size, this.audio.sampleRate);
          const wave = this.noise.getChannelData(0);
          for (let i = 0; i < size; i++) wave[i] = Math.random() * 2 - 1;
        }
        if (this.audio.state !== "running") this.audio.resume().catch(() => {});
      } catch (_) { /* Browsers without a synthesizer can still play the two recordings. */ }
    }
    click() {
      if (!this.settings.sound) return;
      this.unlock();
      rewind(this.clickSound);
      play(this.clickSound);
    }
    movement(on) {
      on = Boolean(on && this.settings.sound);
      if (on === this.moving) return;
      this.moving = on;
      if (on) {
        const attempt = this.footsteps.play();
        if (attempt) attempt.catch(() => {
          if (this.footsteps.paused) this.moving = false;
        });
      } else rewind(this.footsteps);
    }
    voice(shape, from, to, duration, level, delay = 0) {
      if (!this.settings.sound || !this.audio || this.audio.state !== "running") return;
      const audio = this.audio, start = audio.currentTime + delay, end = start + duration;
      const gain = audio.createGain();
      gain.gain.setValueAtTime(.0001, start);
      gain.gain.exponentialRampToValueAtTime(level, start + .005);
      gain.gain.exponentialRampToValueAtTime(.0001, end);
      gain.connect(this.master);
      let source, filter;
      if (shape === "noise") {
        source = audio.createBufferSource();
        source.buffer = this.noise;
        filter = audio.createBiquadFilter();
        filter.type = "bandpass";
        filter.Q.value = .82;
        filter.frequency.setValueAtTime(from, start);
        filter.frequency.exponentialRampToValueAtTime(to, end);
        source.connect(filter).connect(gain);
      } else {
        source = audio.createOscillator();
        source.type = shape;
        source.frequency.setValueAtTime(from, start);
        source.frequency.exponentialRampToValueAtTime(to, end);
        source.connect(gain);
      }
      this.voices.add(source);
      source.onended = () => {
        this.voices.delete(source);
        source.disconnect();
        if (filter) filter.disconnect();
        gain.disconnect();
      };
      source.start(start);
      source.stop(end + .006);
    }
    stopVoices() {
      for (const source of this.voices) {
        try { source.stop(); } catch (_) {}
      }
    }
    soundCue(type, power, state) {
      const heavy = power !== "light";
      if (type === "whiff") this.voice("noise", heavy ? 2400 : 3500, 680, heavy ? .105 : .074, heavy ? .22 : .15);
      if (type === "hit") {
        this.voice("sine", heavy ? 154 : 216, heavy ? 40 : 74, heavy ? .145 : .09, heavy ? .63 : .44);
        this.voice("noise", 3600, heavy ? 340 : 710, heavy ? .115 : .067, .5);
        if (power === "special") this.voice("triangle", 282, 84, .12, .2, .024);
      }
      if (type === "guard") {
        this.voice("triangle", 780, 312, .074, .24);
        this.voice("noise", 5650, 1950, .055, .32);
      }
      if (type === "ko") {
        this.voice("triangle", 165, 44, .31, .42);
        this.voice("noise", 1440, 240, .18, .33);
      }
      if (type === "round") {
        const ending = state?.phase === "roundEnd";
        this.voice("sine", ending ? 660 : 440, ending ? 620 : 440, .1, .24);
        this.voice("sine", ending ? 440 : 660, ending ? 396 : 660, .16, .24, .11);
      }
    }
    haptic(intensity, duration) {
      if (!this.settings.vibration || this.reduced.matches) return;
      try {
        const pads = Array.from(global.navigator.getGamepads?.() || []).filter(Boolean);
        const actuators = pads.map(p => p.vibrationActuator || p.hapticActuators?.[0])
          .filter(a => a && (typeof a.playEffect === "function" || typeof a.pulse === "function"));
        if (actuators.length) {
          this.lastActuators = actuators;
          for (const a of actuators) {
            const result = a.playEffect ? a.playEffect("dual-rumble", {duration, strongMagnitude:intensity, weakMagnitude:intensity * .5}) : a.pulse(intensity, duration);
            result?.catch?.(() => {});
          }
          this.vibrating = true;
        } else if (global.navigator.userActivation?.hasBeenActive && global.navigator.vibrate) {
          this.vibrating = global.navigator.vibrate(duration);
        }
      } catch (_) {}
    }
    stopHaptics() {
      if (!this.vibrating) return;
      try {
        for (const a of this.lastActuators) {
          const result = a.reset ? a.reset() : a.pulse ? a.pulse(0, 0) : a.playEffect("dual-rumble", {duration:0, strongMagnitude:0, weakMagnitude:0});
          result?.catch?.(() => {});
        }
        if (!this.lastActuators.length) global.navigator.vibrate?.(0);
      } catch (_) {}
      this.lastActuators = [];
      this.vibrating = false;
    }
    reset() {
      this.feedback.length = 0;
      this.shakeAge = this.shakeTotal = this.shakePower = 0;
      this.stopVoices();
      this.movement(false);
      this.stopHaptics();
    }
    silence() {
      this.reset();
      rewind(this.clickSound);
    }
    step(events, state, settings, playFeedback = true) {
      if (settings && (settings.sound !== this.settings.sound || settings.shake !== this.settings.shake ||
          settings.vibration !== this.settings.vibration || (settings.volume !== undefined && settings.volume !== this.settings.volume))) this.configure(settings);
      for (const fx of this.feedback) fx.age++;
      this.feedback = this.feedback.filter(fx => fx.age < fx.life);
      if (this.shakeAge < this.shakeTotal) this.shakeAge++;
      for (const event of events || []) {
        const {type, power = "light"} = event;
        if (playFeedback) this.soundCue(type, power, state);
        const contact = type === "hit" || type === "guard";
        if (contact) {
          const [x, y] = impactPoint(event);
          const size = type === "guard" ? 97 : power === "special" ? 164 : power === "heavy" ? 136 : 105;
          this.feedback.push({type, x, y, size, age:0, life:5});
        }
        if (contact || type === "ko") {
          const strength = type === "ko" ? 8 : type === "guard" ? 1.4 : power === "special" ? 7 : power === "heavy" ? 5 : 2.5;
          const span = type === "ko" ? 15 : contact && power === "light" ? 5 : 9;
          const remaining = this.shakeTotal ? this.shakePower * (1 - this.shakeAge / this.shakeTotal) : 0;
          if (strength >= remaining) {
            this.shakePower = strength;
            this.shakeAge = 0;
            this.shakeTotal = span;
          }
          if (playFeedback) this.haptic(Math.min(.88, strength / 9), type === "ko" ? 95 : Math.round(11 + strength * 6));
        }
      }
    }
    draw(state) {
      const ctx = this.ctx;
      ctx.fillStyle = "#182724";
      ctx.fillRect(0, 0, W, H);
      if (!this.common || !state?.fighters || this.pair.length !== 2) return;
      const ui = this.common;
      ctx.save();
      if (!this.reduced.matches && this.settings.shake > 0 && this.shakeAge < this.shakeTotal) {
        const age = this.shakeAge, amp = this.shakePower * this.settings.shake * (1 - age / this.shakeTotal);
        ctx.translate(Math.cos(age * 2.45) * amp, Math.sin(age * 2.02 + .52) * amp * .52);
      }
      for (let i = 0; i < 3; i++) ctx.drawImage(ui["layer" + i], 0, 0, W, H);
      state.fighters.forEach(f => {
        const lift = cap(f.y / 310, 0, .78);
        const width = 193 - lift * 86, height = 22 - lift * 8;
        ctx.globalAlpha = 1 - lift;
        ctx.drawImage(this.shadow, f.x - f.face * 30 - width / 2, FLOOR + 1 - height / 2, width, height);
      });
      ctx.globalAlpha = 1;
      const indices = [0, 1];
      // Keep an airborne silhouette in front when the fighters cross.
      if (state.fighters[0].y > state.fighters[1].y) indices.reverse();
      for (const i of indices) {
        const f = state.fighters[i], art = this.pair[i];
        if (f.id !== art.id) continue;
        let pose = global.Battle.anim(state, i);
        // Show the blow landing for two ticks before the fully extended fall drawing.
        // Derive it from saved simulation state so restoring a match gives the same pose.
        const freshKnockdown = f.action === "A15" && f.age <= 1;
        const impactFreeze = f.hp > 0 ? state.hitstop >= 5 : state.phase === "roundEnd" && state.phaseTick < 2;
        if (freshKnockdown && impactFreeze) pose = {action:f.y > 0 ? "A14" : "A12", frame:2};
        const frame = art.frames[pose.action]?.[pose.frame];
        if (!frame) continue;
        ctx.save();
        ctx.translate(f.x, FLOOR - f.y);
        ctx.scale((f.face < 0 ? -1 : 1) * SCALE, SCALE);
        ctx.drawImage(frame, -256, -460);
        ctx.restore();
      }
      ctx.drawImage(ui.layer3, 0, 0, W, H);
      for (const fx of this.feedback) {
        const frame = fx.age === 0 ? 0 : fx.age <= 2 ? 1 : 2;
        const pic = ui[fx.type + frame];
        ctx.drawImage(pic, fx.x - fx.size / 2, fx.y - fx.size / 2, fx.size, fx.size);
      }
      ctx.restore();
      this.hud(state);
      this.announce(state);
    }
    hud(state) {
      const ctx = this.ctx, ui = this.common;
      const shade = ctx.createLinearGradient(0, 0, 0, 129);
      shade.addColorStop(0, "rgba(12,22,23,.9)");
      shade.addColorStop(.57, "rgba(12,22,23,.55)");
      shade.addColorStop(1, "rgba(12,22,23,0)");
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, W, 129);
      for (let i = 0; i < 2; i++) {
        const right = i === 1;
        const barX = right ? 768 : 112, faceX = right ? 1175 : 27;
        const hp = cap(state.fighters[i].hp / 100, 0, 1);
        ctx.fillStyle = "#122d2c";
        ctx.fillRect(faceX - 2, 16, 80, 80);
        ctx.strokeStyle = "#d4b984";
        ctx.lineWidth = 2;
        ctx.strokeRect(faceX - 2, 16, 80, 80);
        ctx.drawImage(this.pair[i].portrait, faceX, 18, 76, 76);
        ctx.drawImage(ui["血条空槽"], barX, 30);
        if (hp > 0) {
          const pixels = 392 * hp, offset = right ? 392 - pixels : 0;
          ctx.drawImage(ui["血量填充"], offset, 0, pixels, 19, barX + 4 + offset, 34, pixels, 19);
        }
        const seatX = right ? barX + 356 : barX;
        if (right && state.mode === "cpu") {
          ctx.fillStyle = "#32796f";
          ctx.fillRect(seatX, 62, 40, 25);
          tonedText(ctx, "CPU", seatX + 20, 75, "bold 16px Arial,sans-serif", "#ffefcf", "center");
        } else {
          ctx.drawImage(ui["席位_P" + (i + 1)], seatX, 62, 40, 25);
        }
        tonedText(ctx, this.pair[i].name, right ? barX + 346 : barX + 51, 75, "bold 24px " + sans, "#fff0c7", right ? "right" : "left");
        for (let n = 0; n < 2; n++) {
          const x = right ? barX + n * 27 : barX + 377 - n * 27;
          ctx.drawImage(ui[n < state.wins[i] ? "已胜" : "未胜"], x, 65, 21, 21);
        }
      }
      ctx.drawImage(ui["时间底框"], 589, 13);
      const time = digits(cap(Math.ceil(state.time), 0, 99));
      ctx.drawImage(ui["计时_" + time[0]], 607, 20);
      ctx.drawImage(ui["计时_" + time[1]], 638, 20);
      tonedText(ctx, "第 " + state.round + " 回合", 640, 96, "bold 16px " + sans, "#fbebc6", "center");
    }
    announce(state) {
      let stamp, subtitle = "";
      const tick = state.phaseTick;
      if (state.phase === "intro") {
        stamp = "回合";
      } else if (state.phase === "fight" && tick <= 18) {
        stamp = "開打";
      } else if (state.phase === "roundEnd" || state.phase === "matchEnd") {
        const draw = state.winner === -1;
        const timeUp = state.time === 0 && state.fighters.every(f => f.hp > 0);
        const early = state.phase === "roundEnd" && tick < 50;
        stamp = early ? timeUp ? "時間到" : "KO" : draw ? "平局" : "勝出";
        if (!early) subtitle = draw ? "平局重赛" : this.pair[state.winner].name;
      }
      if (!stamp) return;
      const ctx = this.ctx;
      const backdrop = ctx.createLinearGradient(402, 0, 878, 0);
      backdrop.addColorStop(0, "rgba(13,26,25,0)");
      backdrop.addColorStop(.27, "rgba(13,26,25,.75)");
      backdrop.addColorStop(.73, "rgba(13,26,25,.75)");
      backdrop.addColorStop(1, "rgba(13,26,25,0)");
      ctx.fillStyle = backdrop;
      ctx.fillRect(402, 175, 476, subtitle ? 111 : 85);
      const pic = this.common["播报_" + stamp];
      if (stamp === "回合") {
        ctx.drawImage(pic, 361, 158, 494, 117);
        tonedText(ctx, String(state.round), 703, 224, "bold 66px Georgia,serif", "#fbe5ab", "center");
      } else {
        ctx.drawImage(pic, 393, subtitle ? 147 : 158, 494, 117);
        if (subtitle) tonedText(ctx, subtitle, 640, 267, "bold 22px " + serif, "#fbe5ab", "center");
      }
    }
  }
  global.ArcadeStage = ArcadeStage;
})(globalThis);

