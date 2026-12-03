(() => {
  'use strict';
  const printed = ArcadeTips;
  const dock = document.getElementById('fight-tips');
  const pauseButton = document.getElementById('pause-key');
  const button = document.createElement('button');
  const book = document.createElement('section');
  let pages = [], round = null;
  button.type = 'button';button.id = 'move-book-key';button.setAttribute('aria-controls', 'move-book');
  book.id = 'move-book';book.setAttribute('aria-label','本场招表');
  pauseButton.innerHTML = '<kbd>Esc</kbd> <span>暂停</span>';
  button.dataset.act = 'book';
  for (const b of [button,pauseButton]) b.addEventListener('pointerdown', e => {
    if(e.button === 0) e.preventDefault();
  });
  function close() {
    book.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    button.innerHTML = '<kbd>F</kbd> 招表';
  }
  function build(state) {
    const title = document.createElement('h3');
    title.textContent=state.mode === 'cpu' ? '本场招表 · 对战已暂停' : '本场招表';
    book.replaceChildren(title);
    pages = Array.from(dock.querySelectorAll('.control-ticket'), (ticket,i) => {
      const panel = document.createElement('section');
      panel.innerHTML='<h4></h4><p class="book-jump"></p><p class="book-command"></p><p class="book-note"></p><p class="book-super"></p>';
      panel.querySelector('.book-jump').textContent = i ? '↑ 跳　↓ 蹲' : 'W 跳　S 蹲';
      book.append(panel);
      return {ticket,panel,name:panel.querySelector('h4'),command:panel.querySelector('.book-command'),note:panel.querySelector('.book-note'),superLine:panel.querySelector('.book-super'),
        oldName:ticket.querySelector('.ct-name'),oldSkill:ticket.querySelector('.ct-skill'),oldSeq:ticket.querySelector('.ct-sequence'),oldNote:ticket.querySelector('.ct-note')};
    });
    dock.append(button,book);
    round = state.round;
    close();
  }
  let live;
  function set(node, value) { if(node.textContent !== value) node.textContent = value; }
  function sync(state) {
    pages.forEach((p,i) => {
      const f = state.fighters[i];
      set(p.name,'P'+(i+1)+'　'+p.oldName.textContent);
      set(p.command,p.oldSkill.textContent+'　'+p.oldSeq.textContent);
      set(p.note,p.oldNote.textContent);
      set(p.superLine,'满六格　'+(i?'回车':'空格')+'　'+SUPERS[f.id].name);
    });
  }
  function update(state) {
    printed.update(state);
    live=state;
    if (dock.hidden || !state?.fighters) return;
    if (!dock.contains(button)) build(state);
    if (state.round!==round || state.phase==='roundEnd' || state.phase==='matchEnd') {
      round=state.round;if(!book.hidden)close();
    }
    if (!book.hidden) sync(state);
  }
  function toggle() {
    if (dock.hidden || !live || live.phase==='matchEnd' || live.phase==='roundEnd') return false;
    if (!book.hidden) close();
    else {
      sync(live);
      book.hidden=false;button.setAttribute('aria-expanded','true');button.innerHTML='<kbd>F</kbd> 收起';
    }
    return true;
  }
  close();
  globalThis.ArcadeTips = Object.freeze({
    show(state) { printed.show(state);if (!dock.hidden) update(state); },
    hide() { printed.hide();close();live=null; },
    update, key:printed.key, toggle,
    get holdsFight() { return !book.hidden && live?.mode === 'cpu'; }
  });
})();
