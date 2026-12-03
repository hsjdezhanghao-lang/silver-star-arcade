(() => {
  'use strict';
  class ArcadeMusic {
    constructor(track, volume, notify) {
      this.track = track;
      this.notify = notify;
      this.active = false;
      this.urgent = false;
      this.roundMix = 1;
      this.request = 0;
      this.pending = false;
      this.warned = false;
      track.preservesPitch = true;
      this.setVolume(volume);
    }
    setVolume(level) {
      this.level = level;
      this.track.volume = level * this.roundMix;
      if (!level) this.halt();
      else this.unlock();
    }
    unlock() {
      if (!this.active || !this.level || document.hidden || this.pending || !this.track.paused) return;
      const request = ++this.request;
      this.pending = true;
      this.track.play().catch(error => {
        if (this.request !== request || error.name === 'AbortError' || this.warned) return;
        this.warned = true;
        this.notify(error.name === 'NotAllowedError' ? '按一个操作键启用战斗音乐。' : '战斗曲未能播放，请检查音乐文件是否已完整解压。');
      }).finally(() => {
        if (this.request === request) this.pending = false;
      });
    }
    start(battle) {
      this.active = true;
      this.update(battle);
      this.unlock();
    }
    update(battle) {
      if (battle.phase === 'intro') this.urgent = false;
      else if (battle.phase === 'fight') {
        this.urgent = battle.time <= 15 || battle.fighters.some(f => f.hp <= 25);
      }
      const tempo = this.urgent ? 1.10 : 1;
      const roundMix = battle.phase === 'roundEnd' ? 0.48 : 1;
      if (tempo !== this.track.playbackRate) this.track.playbackRate = tempo;
      if (roundMix !== this.roundMix) {
        this.roundMix = roundMix;
        this.track.volume = this.level * roundMix;
      }
    }
    halt() {
      ++this.request;
      this.pending = false;
      this.track.pause();
    }
    pause() {
      this.active = false;
      this.halt();
    }
    reset() {
      this.pause();
      this.warned = false;
      this.urgent = false;
      this.roundMix = 1;
      this.track.playbackRate = 1;
      this.track.volume = this.level;
      if (this.track.currentTime) this.track.currentTime = 0;
    }
  }
  globalThis.ArcadeMusic = ArcadeMusic;
})();
