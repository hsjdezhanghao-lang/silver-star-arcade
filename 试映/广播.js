(() => {
  'use strict';
  const records = [
    {title:'散场前的灯', use:'入场与选人', file:'试映/散场前的灯.ogg', photo:'街机/银星戏院封面.jpg'},
    {title:'雨棚下开擂', use:'擂台对战', file:'音乐/雨棚下开擂.ogg', photo:'舞台/01_远景_雨街.png'}
  ];
  const menuScenes = new Set(['title','select','profile','versus','settings','slots','confirm','radio','result']);
  const clock = time => Number.isFinite(time) ? Math.floor(time / 60) + ':' + String(Math.floor(time % 60)).padStart(2,'0') : '–:––';
  function radioPage() {
    const tracks = records.map((record,i) =>
      '<button class="sr-record" type="button" data-act="record-' + i + '" aria-pressed="false">' +
      '<img src="' + record.photo + '" alt=""><span><small>' + record.use + '</small><b>' + record.title +
      '</b></span><i aria-hidden="true">▶</i></button>').join('');
    return '<section class="sr-room" aria-label="戏院广播"><header class="sr-mast">' +
      '<span>銀星戲院 <i>／</i> 放映室</span><button class="sr-back" data-act="back">‹　返回节目单</button></header>' +
      '<div class="sr-grid"><div class="sr-player"><figure><img src="试映/放映室收音机.jpg" alt="放映室里的老式收音机和胶片盘"></figure>' +
      '<div class="sr-transport"><button id="radio-play" data-act="radio-play" aria-label="暂停试听">Ⅱ</button>' +
      '<div class="sr-track"><small id="radio-state"></small><b id="radio-title"></b></div>' +
      '<div class="sr-timeline"><span id="radio-clock"></span><input type="range" id="radio-seek" aria-label="试听进度" min="0" max="1000" step="1"></div></div></div>' +
      '<div class="sr-list"><header><p lang="en">Projection booth</p><h2>戏院广播</h2></header>' +
      '<div class="sr-records" aria-label="节目表">' + tracks + '</div>' +
      '<div class="sr-volume"><label>音乐音量</label><span><button data-act="vol-down" aria-label="降低音乐音量">−</button>' +
      '<output id="radio-volume"></output><button data-act="vol-up" aria-label="提高音乐音量">＋</button></span></div></div></div></section>';
  }
  class CinemaBroadcast {
    constructor(deck, bell, volume, notify) {
      this.deck = deck;
      this.bell = bell;
      this.notify = notify;
      this.volume = volume;
      this.lastVolume = volume || 0.5;
      this.selected = 0;
      this.positions = [0,0];
      this.resumeAt = null;
      this.view = '';
      this.allowed = false;
      this.activated = false;
      this.bellPlayed = false;
      this.radioPaused = false;
      this.focused = !document.hidden && document.hasFocus();
      this.generation = 0;
      this.pending = false;
      this.warned = false;
      deck.volume = volume;
      bell.volume = volume * 0.76;
      const refresh = () => this.refresh();
      for (const event of ['timeupdate','durationchange','play','pause','ended','seeked']) deck.addEventListener(event,refresh);
      deck.addEventListener('loadedmetadata',() => {
        if (this.resumeAt !== null && Number.isFinite(deck.duration)) {
          deck.currentTime = Math.min(this.resumeAt, Math.max(0,deck.duration - .1));
          this.resumeAt = null;
        }
        refresh();
      });
    }
    shouldPlay() {
      return this.activated && this.allowed && this.focused && !document.hidden && this.volume > 0 &&
        !(this.view === 'radio' && this.radioPaused);
    }
    play() {
      if (!this.shouldPlay() || this.pending || !this.deck.paused) return;
      const request = ++this.generation;
      this.pending = true;
      this.deck.play().catch(error => {
        if (request !== this.generation || error.name === 'AbortError' || this.warned) return;
        this.warned = true;
        this.notify(error.name === 'NotAllowedError' ? '点一下页面即可启声。' : '菜单音乐未能播放，请检查试映文件夹中的音轨。');
      }).finally(() => {
        if (request === this.generation) this.pending = false;
        this.refresh();
      });
    }
    stop() {
      ++this.generation;
      this.pending = false;
      if (!this.deck.paused) this.deck.pause();
      if (!this.bell.paused) this.bell.pause();
    }
    unlock() {
      this.activated = true;
      if (!document.hidden && document.hasFocus()) this.focused = true;
      if (this.shouldPlay() && !this.bellPlayed) {
        this.bellPlayed = true;
        this.bell.play().catch(error => { if (error.name === 'NotAllowedError') this.bellPlayed = false; });
      }
      this.play();
      this.refresh();
    }
    changeTrack(index) {
      if (this.selected === index) return;
      if (this.deck.readyState >= 1) this.positions[this.selected] = this.deck.currentTime;
      this.stop();
      this.selected = index;
      this.resumeAt = this.positions[index];
      this.warned = false;
      this.deck.src = records[index].file;
      this.deck.load();
    }
    scene(view, inMatch) {
      const previous = this.view;
      this.view = view;
      this.allowed = menuScenes.has(view) && (!inMatch || view === 'result');
      if (previous === 'radio' && view !== 'radio') {
        this.radioPaused = false;
        this.changeTrack(0);
      }
      if (!this.shouldPlay()) this.stop();
      else this.play();
      this.refresh();
    }
    focus(value) {
      this.focused = value;
      if (value) this.play(); else this.stop();
      this.refresh();
    }
    setVolume(value) {
      this.volume = value;
      if (value) this.lastVolume = value;
      this.deck.volume = value;
      this.bell.volume = value * .76;
      if (this.shouldPlay()) this.play(); else this.stop();
      this.refresh();
    }
    select(index) {
      this.radioPaused = false;
      this.changeTrack(index);
      this.unlock();
    }
    toggleTransport() {
      this.radioPaused = !this.deck.paused && !this.radioPaused;
      if (this.radioPaused) this.stop(); else this.unlock();
      this.refresh();
    }
    seek(ratio) {
      if (Number.isFinite(this.deck.duration)) this.deck.currentTime = ratio * this.deck.duration;
    }
    refresh() {
      const status = document.querySelector('[data-sound-status]');
      if (status) {
        const word = !this.activated ? '开启入场音乐' : this.volume > 0 ? '关闭音乐' : '开启音乐';
        if (status.textContent !== word) status.textContent = word;
      }
      const title = document.querySelector('#radio-title');
      if (!title) return;
      const playing = !this.deck.paused && this.volume > 0 && this.focused;
      const state = document.querySelector('#radio-state');
      title.textContent = records[this.selected].title;
      state.textContent = playing ? '正在播送' : '暂停播送';
      state.dataset.playing = String(playing);
      const control = document.querySelector('#radio-play');
      control.textContent = playing ? 'Ⅱ' : '▶';
      control.setAttribute('aria-label',playing ? '暂停试听' : '开始试听');
      document.querySelector('#radio-volume').value = Math.round(this.volume * 100) + '%';
      document.querySelector('#radio-clock').textContent = clock(this.deck.currentTime) + '　/　' + clock(this.deck.duration);
      const seek = document.querySelector('#radio-seek');
      seek.disabled = !Number.isFinite(this.deck.duration);
      seek.value = seek.disabled ? '0' : String(Math.round(1000 * this.deck.currentTime / this.deck.duration));
      seek.setAttribute('aria-valuetext',clock(this.deck.currentTime));
      document.querySelectorAll('.sr-record').forEach((b,i) => b.setAttribute('aria-pressed',String(i === this.selected)));
    }
  }
  globalThis.ScreeningRadio = {CinemaBroadcast,radioPage};
})();
