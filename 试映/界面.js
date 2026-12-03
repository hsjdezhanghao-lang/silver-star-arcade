/* Reuse the same focus targets, selection states and actions as the arcade cabinet. */
(() => {
  "use strict";
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }
  function button(action, className, label) {
    const b = el("button", className, label);
    b.type = "button";
    b.dataset.act = action;
    return b;
  }
  function masthead() {
    const header = el("header", "sc-mast");
    const brand = el("div", "sc-brand");
    const mark = el("i", "sc-brandmark");
    mark.setAttribute("aria-hidden", "true");
    brand.append(mark, el("strong", "", "銀星戲院"), el("small", "", "SILVER STAR CINEMA"));
    const place = el("div", "sc-location");
    place.append(el("span", "", "香港旺角"), el("b", "", "1996"));
    header.append(brand,el("span", "sc-mast-rule"),place);
    return header;
  }
  function poster() {
    const image = el("img","ss-key-art");
    image.src = "试映/街坊拳赛主视觉.jpg";
    image.alt = "银星街坊拳赛群像海报";
    return image;
  }
  function cover(page) {
    const nav = page.querySelector("nav");
    const title = page.querySelector("h1"), eng = page.querySelector(".eng");
    title.className = "sc-title";
    eng.textContent = "The Last Show at Silver Star";
    const menu = [...nav.children];
    const levels = el("div", "sc-playing"), secondary = el("div", "sc-secondary");
    menu[0].dataset.first = "";
    menu.slice(0, 2).forEach(b => levels.append(b));
    menu.slice(2).forEach(b => secondary.append(b));
    const broadcast = button("radio", "menu sc-radio-link", "");
    broadcast.append(el("span", "", "戏院广播"), el("b", "", "RADIO"));
    secondary.append(broadcast);
    nav.replaceChildren(levels, secondary);
    const lead = el("section", "sc-lead");
    lead.append(title,eng,el("p","sc-logline","拆卸前的最后一场街坊拳赛"));
    const body = el("div","ss-attract");
    body.append(poster(),lead);
    nav.className="ss-mode-menu";
    const footer = el("footer", "sc-colophon");
    const guide = el("span", "sc-keys");
    const arrows = el("kbd","","↑ ↓"), enter = el("kbd","","Enter");
    guide.append(arrows,document.createTextNode("选择"),enter,document.createTextNode("确认"));
    const listen = button("listen","sc-listen","");
    const icon = el("i","sc-speaker"); icon.setAttribute("aria-hidden","true");
    const status = el("span","","开启入场音乐"); status.dataset.soundStatus = "";
    listen.append(icon,status);
    footer.append(guide, listen);
    page.replaceChildren(masthead(),body,nav,footer);
  }
  // The 512px combat cels include transparent padding around the body's axis.
  // Centre the visible pose so each side can face its opponent across the roster.
  const poseBounds=[[112,314],[116,317],[134,350],[107,323],[142,326],[169,334],
                    [154,310],[158,315],[160,307],[129,305],[151,333],[162,313]];
  function prepareSelect(page) {
    const layout = page.querySelector(".select-layout");
    const roster = layout.querySelector(".roster");
    const active = layout.querySelector("#bio");
    const inactive = el("article","ss-fighter");
    inactive.id="ss-opponent";
    const centre = el("div","ss-lineup");
    centre.append(roster);
    active.className = "ss-fighter";
    layout.replaceChildren(active,centre,inactive);
    const header=page.querySelector(".top>div");
    const words=el("span","ss-select-wordmark","CHARACTER SELECT");
    words.lang="en";
    header.prepend(words);
  }
  function fighterCard(box, id, side, status, cpu) {
    const p=GAME_DATA.cast.find(item=>item.id===id);
    const superMove=globalThis.SUPERS?.[id];
    const hue=side===1?"p1":"p2";
    box.dataset.seat=hue;
    const nameplate=el("header","ss-nameplate");
    const label=el("div","ss-seat-info");
    label.append(el("b","",cpu?"CPU":"P"+side),el("span","",status));
    nameplate.append(label,el("h3","",p.name));
    const art=el("div","ss-stand");
    const figure=el("img","");
    figure.alt=p.name+"的出场姿势";
    const pose=id==="04" ? "A06_01" : "A01_01";
    figure.src="角色/"+id+"_"+p.name+"/动作/P"+side+"/"+pose+".png";
    const [start,end]=poseBounds[Number(id)-1];
    art.style.setProperty("--centre",(-(start+end)/1024*100)+"%");
    art.style.setProperty("--pose-cap",(512*96/(end-start))+"cqw");
    art.append(figure);
    const legend=el("div","ss-legend");
    const trade=el("p","ss-trade"); trade.append(el("b","",p.job),el("span","",p.type));
    legend.append(trade);
    if(superMove){
      const title=el("p","ss-ult"); title.append(el("span","","大招"),el("strong","",superMove.name));
      legend.append(title,el("p","ss-effect",superMove.desc));
    }
    box.replaceChildren(nameplate,art,legend);
  }
  function detail(id,pick,player,mode,firstOpponent) {
    const current=document.getElementById("bio"), other=document.getElementById("ss-opponent");
    if(!current||!other)return;
    const left = pick===0 ? id : player;
    const right = pick===1 ? id : mode==="cpu" ? firstOpponent : left==="02"?"03":"02";
    fighterCard(pick===0?current:other,left,1,pick===0?"正在挑选":"已锁定",false);
    fighterCard(pick===1?current:other,right,2,pick===1?"正在挑选":mode==="cpu"?"首幕对手":"候选预览",mode==="cpu");
    const roster=document.querySelector(".sc-select .roster");
    roster.dataset.picking=pick===1?"p2":"p1";
    for(const tile of roster.querySelectorAll("[data-pick]")) {
      const seat=tile.dataset.pick;
      tile.classList.toggle("ss-locked",pick===1 && seat===left);
    }
  }
  function columns(){
    const roster=document.querySelector(".sc-select .roster");
    return roster ? getComputedStyle(roster).gridTemplateColumns.split(" ").length : 4;
  }
  function render(name, screen) {
    if (name === "radio") return;
    const page = screen.querySelector(".page");
    const overlay = screen.querySelector(".overlay");
    if (page) page.classList.add("sc-page", "sc-" + name);
    if (overlay) overlay.classList.add("sc-overlay");
    if (name === "title" && page && !page.querySelector(".sc-mast")) cover(page);
    if (name === "select" && page && !page.querySelector(".ss-lineup")) prepareSelect(page);
  }
  globalThis.ScreeningUI = Object.freeze({render,detail,columns});
})();

