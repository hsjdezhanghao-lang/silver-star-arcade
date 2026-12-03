/* The cabinet's printed control strips. The simulator owns every input and facing. */
(function (global) {
  "use strict";
  const dock = document.getElementById("fight-tips");
  const players = new Map(global.GAME_DATA.cast.map(person => [person.id, person]));
  const mirror = {"←":"→", "→":"←", "↙":"↘", "↘":"↙"};
  const bindings = [
    {walk:["A", "D"], down:"S", up:"W", light:"J", heavy:"K", special:"L"},
    {walk:["←", "→"], down:"↓", up:"↑", light:"U", heavy:"I", special:"O"}
  ];
  const specialNotes = {
    "01":"踏步肩撞，留意挥空", "02":"转身横踢，打中距离", "03":"近身戏步换边", "04":"贴身抱摔，交换位置",
    "05":"架住来招，再出短桥", "06":"等对手出手，再拨掌", "07":"先侧闪，再抢掌", "08":"两掌之间留一拍",
    "09":"首段出手后可再按轻击", "10":"提膝越过低踢", "11":"探掌后自动回撤", "12":"压进后推开对手"
  };
  const lettersP1 = {KeyA:"A", KeyD:"D", KeyS:"S", KeyW:"W", KeyJ:"J", KeyK:"K", KeyL:"L"};
  const arrowsP1 = {ArrowLeft:"A", ArrowRight:"D", ArrowDown:"S", ArrowUp:"W"};
  const codesP2 = {ArrowLeft:"←", ArrowRight:"→", ArrowDown:"↓", ArrowUp:"↑",
    KeyU:"U", KeyI:"I", KeyO:"O", Numpad1:"U", Numpad2:"I", Numpad3:"O"};
  const held = new Map();
  let seats = [], mode = null;
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    node.className = cls;
    if (text) node.textContent = text;
    return node;
  }
  function group(keycaps, cls, keyList, action) {
    const node = el("span", "ct-bind " + cls);
    for (const key of keyList) {
      const cap = el("kbd", "ct-key", key);
      keycaps.set(key, cap);
      node.append(cap);
    }
    node.append(el("span", "ct-label", action));
    return node;
  }
  function makeSeat(i) {
    const keys = bindings[i], node = el("section", "control-ticket");
    const keycaps = new Map();
    const stub = el("div", "ct-stub");
    const name = el("span", "ct-name");
    stub.append(el("b", "ct-seat", "P" + (i + 1)), name);
    const core = el("div", "ct-core"), binds = el("div", "ct-binds");
    const directions = el("div", "ct-group ct-directions");
    directions.append(group(keycaps, "", keys.walk, "走"), group(keycaps, "", [keys.down], "蹲"), group(keycaps, "", [keys.up], "跳"));
    const strikes = el("div", "ct-group ct-strikes");
    strikes.append(group(keycaps, "ct-light", [keys.light], "轻"), group(keycaps, "ct-heavy", [keys.heavy], "重"), group(keycaps, "ct-special", [keys.special], "技"));
    binds.append(directions, strikes);
    const command = el("div", "ct-command");
    const skill = el("b", "ct-skill");
    const sequence = el("span", "ct-sequence");
    command.append(skill, sequence);
    core.append(binds, command);
    const note = el("span", "ct-note");
    node.append(stub, core, note);
    dock.append(node);
    return {node, name, skill, sequence, note, keycaps, id:null, face:null, noteText:null};
  }
  function direction(symbol, face, keys) {
    const displayed = face < 0 ? mirror[symbol] || symbol : symbol;
    switch (displayed) {
      case "↑": return keys.up;
      case "↓": return keys.down;
      case "←": return keys.walk[0];
      case "→": return keys.walk[1];
      case "↙": return keys.down + "+" + keys.walk[0];
      case "↘": return keys.down + "+" + keys.walk[1];
    }
    return symbol;
  }
  function sequence(p, face, keys) {
    let text = p.input;
    if (p.id === "09") text = "轻 → + 轻";
    if (p.id === "12") text = text.replace("蓄", "蓄0.35秒");
    if (p.id === "05") return direction("←", face, keys) + " 站挡成功后按 " + keys.light;
    text = text.replace(/[↑↓←→↙↘]/g, c => direction(c, face, keys))
      .replace(/轻/g, keys.light).replace(/重/g, keys.heavy).replace(/\s*\+\s*/g, "+");
    if (p.id === "04") return text;
    return text.trim().split(/\s+/).join(" › ");
  }
  function hint(f, keys) {
    const back = direction("←", f.face, keys), low = direction("↙", f.face, keys);
    if (f.id === "05" && f.guardWindow > 0) return "站挡成功，按 " + keys.light + " 还手";
    if (f.id === "12" && f.charge >= 21) return "蓄力就绪";
    if (f.action === "A18") return specialNotes[f.id];
    return back + " 站防　" + low + " 蹲防";
  }
  function update(state) {
    if (!state?.fighters || dock.hidden) return;
    if (mode !== state.mode) {
      show(state);
      return;
    }
    seats.forEach((seat, i) => {
      const f = state.fighters[i], keys = bindings[i];
      const changed = f.id !== seat.id;
      if (changed || seat.face !== f.face) {
        const person = players.get(f.id);
        if (!person) return;
        if (changed) {
          seat.id = f.id;
          seat.name.textContent = person.name;
          seat.skill.textContent = person.skill;
          seat.node.setAttribute("aria-label", "P" + (i + 1) + " " + person.name);
        }
        const seq = sequence(person, f.face, keys);
        seat.sequence.textContent = seq;
        seat.face = f.face;
      }
      const text = hint(f, keys);
      if (seat.noteText !== text) {
        seat.noteText = text;
        seat.note.textContent = text;
      }
    });
  }
  function show(state) {
    if (!state?.fighters) return hide();
    if (mode !== state.mode) {
      clearHeld();
      mode = state.mode;
      dock.dataset.mode = mode;
      dock.replaceChildren();
      seats = Array.from({length:mode === "versus" ? 2 : 1}, (_, i) => makeSeat(i));
    }
    dock.hidden = false;
    update(state);
  }
  function key(code, down) {
    if (dock.hidden) return;
    const letter = lettersP1[code] || (mode === "cpu" && arrowsP1[code]);
    const cap = letter ? seats[0]?.keycaps.get(letter) : mode === "versus" && seats[1]?.keycaps.get(codesP2[code]);
    if (!cap) return;
    if (down) {
      if (held.has(code)) return;
      held.set(code, cap);
      cap.classList.add("is-down");
    } else if (held.delete(code)) {
      if (![...held.values()].includes(cap)) cap.classList.remove("is-down");
    }
  }
  function clearHeld() {
    for (const cap of held.values()) cap.classList.remove("is-down");
    held.clear();
  }
  function hide() {
    clearHeld();
    dock.hidden = true;
  }
  global.ArcadeTips = Object.freeze({show, update, hide, key});
})(globalThis);

