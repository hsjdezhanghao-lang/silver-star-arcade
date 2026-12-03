(() => {
  'use strict';
  const paper = '#f5e8cd';
  const ink = '#201a17';
  const copper = '#b69e76';
  const serif = 'Georgia,"SimSun",serif';
  const sans = 'Arial,"Microsoft YaHei",sans-serif';

  class ScreeningStage extends ArcadeStage {
    async loadFighter(person, slot, actions, version) {
      const fighter = await super.loadFighter(person, slot, actions, version);
      const suite = {'03':['SX','双袖换边'],'04':['LX','卸膊还山']}[person.id];
      if (!suite || version !== this.version) return fighter;
      const poses = await Promise.all([1, 2, 3, 4].map(async index => {
        const frame = new Image();
        frame.src = new URL('试映/' + suite[1] + '/P' + (slot + 1) + '/' + index + '.png', document.baseURI);
        await frame.decode();
        return frame;
      }));
      fighter.frames[suite[0]] = [null, ...poses];
      return fighter;
    }

    hud(state) {
      const ctx = this.ctx;
      const compact = this.canvas.clientWidth > 0 && this.canvas.clientWidth < 700;
      ctx.save();
      const shade = ctx.createLinearGradient(0, 0, 0, 118);
      shade.addColorStop(0, 'rgba(17,25,23,.94)');
      shade.addColorStop(.43, 'rgba(17,24,18,.84)');
      shade.addColorStop(.79, 'rgba(16,21,16,.34)');
      shade.addColorStop(1, 'rgba(16,21,16,0)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, 1280, 118);
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 1;
      for (let i = 0; i < 2; i++) {
        const right = i === 1, f = state.fighters[i], player = this.pair[i];
        const color = right ? '#99ddd8' : '#ffae79';
        const face = right ? 1194 : 26, x = right ? 701 : 97, width = 482, edge = right ? x + width : x;
        const cpu = right && state.mode === 'cpu';
        ctx.textAlign = right ? 'right' : 'left';
        ctx.fillStyle = '#b4a58c';
        ctx.fillRect(face, 18, 60, 67);
        ctx.drawImage(player.portrait, face + 1, 19, 58, 63);
        ctx.fillStyle = color;
        ctx.fillRect(face, 82, 60, 3);
        const tagWidth = compact ? 50 : 30;
        ctx.fillRect(right ? edge - tagWidth : edge, compact ? 20 : 25, tagWidth, compact ? 29 : 19);
        ctx.font = 'bold ' + (compact ? 21 : 13) + 'px ' + sans;
        ctx.textAlign = 'center';
        ctx.fillStyle = ink;
        ctx.fillText(cpu ? 'CPU' : 'P' + (i + 1), edge + (right ? -1 : 1)*tagWidth/2, 35);
        ctx.textAlign = right ? 'right' : 'left';
        ctx.font = 'bold ' + (compact ? 33 : 27) + 'px ' + serif;
        ctx.fillStyle = paper;
        ctx.fillText(player.name, edge + (right ? -1 : 1)*(tagWidth+10), 34);
        for (let w = 0; w < 2; w++) {
          const mark = right ? x + 5 + 15*w : x + width - 5 - 15*w;
          ctx.beginPath();ctx.moveTo(mark,30);ctx.lineTo(mark+4,34);ctx.lineTo(mark,38);ctx.lineTo(mark-4,34);ctx.closePath();
          ctx.fillStyle = w < state.wins[i] ? color : '#17201b'; ctx.fill();
          ctx.strokeStyle = w < state.wins[i] ? color : copper; ctx.stroke();
        }
        ctx.fillStyle = '#bbae93';ctx.fillRect(x, 51, width, 12);
        ctx.fillStyle = '#1b2421';ctx.fillRect(x+1, 52, width-2, 10);
        const life = Math.round((width-2) * Math.max(0, Math.min(100, f.hp)) / 100);
        ctx.fillStyle = right ? '#6eb6ba' : '#e88f63';
        ctx.fillRect(right ? edge-1-life : x+1, 52, life, 10);
        const count = Math.max(0, Math.min(6, f.meter || 0));
        const textX = edge + (right ? -115 : 115);
        const move = SUPERS[f.id].name;
        ctx.fillStyle = 'rgba(19,26,22,.85)';
        const status = f.superActive ? '发动中' : count + ' / 6';
        ctx.font = 'bold ' + (compact ? 25 : 16) + 'px ' + sans;
        const wordWidth = Math.ceil(ctx.measureText(move).width);
        const chipWidth = count === 6 ? (compact ? 58 : 42) : Math.ceil(ctx.measureText(status).width);
        const captionWidth = 20 + chipWidth + wordWidth;
        ctx.fillRect(right ? textX-captionWidth : textX-4, compact ? 68 : 69, captionWidth+4, compact ? 33 : 24);
        for (let n = 0; n < 6; n++) {
          const chip = right ? edge - 15 - n*18 : edge + n*18;
          ctx.fillStyle = n < count ? color : '#1c2522';
          ctx.fillRect(chip, 78, 15, compact ? 11 : 7);
          ctx.strokeStyle = n < count ? color : '#a29f88';
          ctx.strokeRect(chip+.5, 78.5, 14, compact ? 10 : 6);
        }
        if (count === 6) {
          const key = cpu ? '就绪' : right ? '回车' : '空格';
          ctx.fillStyle = color;ctx.fillRect(right ? textX-chipWidth : textX, 71, chipWidth, compact ? 26 : 20);
          ctx.textAlign = 'center';ctx.fillStyle=ink;ctx.font='bold '+(compact ? 24 : 15)+'px '+sans;
          ctx.fillText(key, textX+(right ? -chipWidth/2 : chipWidth/2),82);
        } else {
          ctx.fillStyle=paper;ctx.fillText(status, textX, 82);
        }
        ctx.textAlign = right ? 'right' : 'left';ctx.fillStyle=paper;
        ctx.font='bold '+(compact ? 24 : count === 6 ? 18 : 15)+'px '+(count === 6 ? serif : sans);
        ctx.fillText(move, textX+(right ? -1 : 1)*(chipWidth+8),82);
      }
      const remaining = Math.max(0, Math.min(99, Math.ceil(state.time)));
      ctx.fillStyle = 'rgba(18,26,23,.91)';ctx.fillRect(603,13,74,61);
      ctx.fillStyle = copper;ctx.fillRect(603,13,74,1);
      ctx.textAlign='center';ctx.fillStyle=remaining<=15?'#ff9b72':paper;ctx.font='bold 37px '+serif;
      ctx.fillText(String(remaining).padStart(2,'0'),640,38);
      ctx.fillStyle=paper;ctx.font='bold '+(compact ? 20 : 13)+'px '+sans;ctx.fillText('第 '+state.round+' 回合',640,65,compact ? 91 : 74);
      ctx.restore();
    }
  }
  globalThis.ScreeningStage = ScreeningStage;
})();
