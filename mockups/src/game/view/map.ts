// The way ahead, flat over the picture (DOM, in the 1920x1080 stage), readable from the couch:
// - the SECTOR MAP at launch: all ten columns in one wide strip, big icons with their names under
//   them, the dark swallowing what's behind, the dream planet at the far end, and which stretch
//   you're at in words;
// - the same strip at the FORK, one icon a column ("?" for the one you're choosing), with a CARD
//   for each lane under it: what kind of stretch, its condition and set-piece, its job and what the
//   job earns, and what it pays. The cards sit at fixed places, so a grown ship never hides one.
// Nodes are read fresh every time (the rules re-deal lanes ahead). hud.ts calls the two draws.
import { T } from "../sim/tuning.ts";
import type { ConditionKind, GameState, MapNode, MissionKind, MissionReward, SetpieceKind, SystemKind } from "../sim/types.ts";
import { CONDITION_ICONS, MISC, PLACE_ICONS, SETPIECE_ICONS, SHOP_ICONS, SYSTEM_ICONS, THING_ICONS } from "../ui/icons.ts";
import { REWARD_WORDS, missionWords } from "../ui/words.ts";
import { biomeLook } from "./biomes";
import { clamp } from "./common";

export const KIND_WORDS: Record<SystemKind, string> = { calm: "Calm", pirate: "Raiders", nebula: "Nebula", port: "Port", boss: "Mother Moth" };
export const CONDITION_WORDS: Record<ConditionKind, string> = {
  clear: "Clear skies", meteors: "Meteors", ionStorm: "Ion storm", graveyard: "Wrecks", whales: "Whales", convoy: "Traders", pirates: "Patrols",
};
export const SETPIECE_WORDS: Record<SetpieceKind, string> = {
  derelict: "Dead ship", canyon: "Canyon", island: "Giant rock", leviathan: "Great whale", moth: "The Moth", none: "",
};
const JOB_ICONS: Record<MissionKind, string> = {
  rescue: PLACE_ICONS.pod, hunt: MISC.kill, salvage: SETPIECE_ICONS.derelict, mine: PLACE_ICONS.rock, outrun: MISC.devourer, catch: THING_ICONS.hatch,
};
/** A room: a little bolt-on cabin with a door and a lit window. */
export const ROOM = `<g stroke="#16120e" stroke-width="5" stroke-linejoin="round"><rect x="-38" y="-28" width="76" height="58" rx="12" fill="#b8bcc4"/>
  <rect x="-44" y="-12" width="12" height="28" rx="3" fill="#e9b43a"/><circle cx="12" cy="-2" r="14" fill="#ffd27a"/><path d="M-26 30 V38 M26 30 V38" stroke-linecap="round"/></g>`;
const REWARD_ICONS: Record<MissionReward, string> = {
  room: ROOM, gun: THING_ICONS.gun, hatch: THING_ICONS.hatch, part: MISC.star, repair: SHOP_ICONS.repair, scrap: MISC.nut,
};
const pic = (body: string, cls = "") => `<svg class="${cls}" viewBox="-50 -50 100 100">${body}</svg>`;
const hex = (c: number) => "#" + c.toString(16).padStart(6, "0");

// ------------------------------------------------------------------ the strip

/** Which stretch the crew are at, or about to choose. */
function stretchAt(s: GameState) {
  const cur = s.map.nodes[s.map.current];
  if (s.phase === "fork" && s.fork) return s.map.nodes[s.fork.lanes[0].node].stretch ?? 1;
  return cur?.stretch ?? 1;
}

/** The sector map. `full`: every lane (launch); otherwise one icon a column (the fork). */
export function mapHtml(s: GameState, full: boolean, dream: string) {
  const { nodes, stretches } = s.map;
  const cols = Math.max(...nodes.map((n) => n.col)) + 1;
  const visited = new Set(s.map.visited);
  const curCol = s.map.nodes[s.map.current]?.col ?? -1;
  const choosing = full ? -1 : curCol + 1;
  const W = 1800, X0 = 86, STEP = (W - 280 - X0) / (cols - 1), LANE = 138;
  const H = full ? Math.max(...nodes.map((n) => n.lane + 1)) * LANE + 10 : 168;
  const mid = full ? H / 2 - 14 : 58;
  const x = (c: number) => X0 + c * STEP;
  const inCol = (c: number) => nodes.filter((n) => n.col === c);
  const y = (n: MapNode) => (full ? mid + (n.lane - (inCol(n.col).length - 1) / 2) * LANE : mid);
  const R = full ? 46 : 44;
  let lines = "", dots = "";
  if (full) {
    for (const n of nodes) for (const m of n.next.map((i) => nodes[i])) {
      const a = x(n.col) + R + 4, b = x(m.col) - R - 4, c = (a + b) / 2;
      const on = visited.has(n.id) && visited.has(m.id);
      lines += `<path d="M${a} ${y(n)} C${c} ${y(n)} ${c} ${y(m)} ${b} ${y(m)}" class="${on ? "on" : n.id === s.map.current ? "next" : ""}"/>`;
    }
  } else for (let c = 1; c < cols; c++) lines += `<path d="M${x(c - 1) + R + 6} ${mid} H${x(c) - R - 6}" class="${c <= curCol ? "on" : c === choosing ? "next" : ""}"/>`;

  const node = (n: MapNode, cx: number, cy: number, r: number, name = true) => {
    const here = n.id === s.map.current, been = visited.has(n.id), gone = n.col <= curCol && !been;
    return `<g transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)})" class="node${here ? " here" : ""}${been ? " been" : ""}${gone ? " gone" : ""}">
      <circle r="${r}" class="disc"/><g transform="scale(${(r / 60).toFixed(3)})">${SYSTEM_ICONS[n.system]}</g>${name ? `<text y="${r + 30}">${KIND_WORDS[n.system]}</text>` : ""}</g>`;
  };
  for (let c = 0; c < cols; c++) {
    const list = inCol(c);
    if (full) { for (const n of list) dots += node(n, x(c), y(n), R); continue; }
    const taken = list.find((n) => visited.has(n.id));
    if (taken) dots += node(taken, x(c), mid, R);
    else if (c === choosing) dots += `<g transform="translate(${x(c)} ${mid})" class="node choose"><circle r="${R}" class="disc"/><text class="q" y="19">?</text><text y="${R + 30}">You pick</text></g>`;
    else if (list.length === 1) dots += node(list[0], x(c), mid, R);
    // A column with a choice still to come: its lanes, smaller, side by side.
    else list.forEach((n, i) => { dots += node(n, x(c) + (i - (list.length - 1) / 2) * (list.length > 2 ? 46 : 54), mid + (list.length > 2 && i === 1 ? -22 : list.length > 2 ? 18 : 0), 29, false); });
  }
  const dx = W - 92;
  const last = x(cols - 1) + R + 8;
  lines += `<path d="M${last} ${mid} H${dx - 76}" class="dreamway"/>`;
  dots += `<g transform="translate(${dx} ${mid - 6}) scale(${full ? 1.75 : 1.2})" class="dream">${dream}</g><text x="${dx}" y="${mid + (full ? 112 : 88)}" class="home">The dream</text>`;
  const dark = curCol >= 1 ? x(curCol) - STEP * 0.55 : 0; // the Devourer has eaten all but where you are
  const at = stretchAt(s);
  const say = s.phase === "fork" ? `Next: stretch ${at} of ${stretches}` : `Stretch ${at} of ${stretches}`;
  return `<div class="say"><b>${say}</b><span>${s.phase === "fork" ? "Everyone: lean your stick to pick the way" : "Reach the world from the dream"}</span></div>
    <svg viewBox="0 0 ${W} ${H}"><defs><linearGradient id="dev" x1="0" x2="1"><stop offset="0" stop-color="#030205" stop-opacity=".9"/><stop offset=".75" stop-color="#1a0c2c" stop-opacity=".78"/><stop offset="1" stop-color="#7a4ab8" stop-opacity="0"/></linearGradient></defs>
      <g class="lines">${lines}</g>${dots}${dark > 0 ? `<rect x="-20" y="-6" width="${dark + 20}" height="${H + 6}" rx="16" fill="url(#dev)"/>` : ""}</svg>`;
}

// ------------------------------------------------------------------ the fork's cards

/** The lane the nose points at (the rules' own choice if time ran out now). */
export function forkPick(s: GameState) {
  const f = s.fork!;
  let best = 0;
  f.lanes.forEach((l, i) => { if (Math.abs(l.angle - f.nose) < Math.abs(f.lanes[best].angle - f.nose)) best = i; });
  return best;
}

function cardInner(n: MapNode) {
  const tags: string[] = [];
  if (n.condition !== "clear") tags.push(`<i>${pic(CONDITION_ICONS[n.condition])}${CONDITION_WORDS[n.condition]}</i>`);
  if (n.setpiece !== "none" && n.setpiece !== "moth") tags.push(`<i>${pic(SETPIECE_ICONS[n.setpiece])}${SETPIECE_WORDS[n.setpiece]}</i>`);
  if (!tags.length) tags.push(`<i>${CONDITION_WORDS.clear}</i>`);
  const m = n.mission;
  const job = m ? `<div class="job"><div class="do">${pic(JOB_ICONS[m.kind])}<span><small>Job</small>${missionWords(m)}</span></div>
    <div class="get"><em></em>${pic(REWARD_ICONS[m.reward])}<span>${REWARD_WORDS[m.reward]}</span></div></div>` : "";
  return `<div class="top">${pic(SYSTEM_ICONS[n.system], "kind")}<div><h3>${KIND_WORDS[n.system]}</h3>${n.quiet ? `<p>A quiet stretch</p>` : ""}</div>
    ${n.pay ? `<div class="pay">+${n.pay} scrap${pic(MISC.nut)}</div>` : ""}</div><div class="tags">${tags.join("")}</div>${job}`;
}

/** The lanes' cards, left to right as the lanes fan out. What's in them only changes with the map. */
export function forkCardsHtml(s: GameState) {
  return s.fork!.lanes.map((l) => {
    const n = s.map.nodes[l.node];
    return `<div class="lane" style="--bio:${hex(biomeLook(n.biome).lane)}">${cardInner(n)}<div class="clock"><b></b></div></div>`;
  }).join("");
}

/** Every frame: which card is picked, and the time left running out along its foot. */
export function forkCardsTick(el: HTMLElement, s: GameState) {
  const pick = forkPick(s), k = clamp(s.fork!.timeLeft / T.forkTime);
  el.querySelectorAll<HTMLElement>(".lane").forEach((c, i) => {
    c.classList.toggle("on", i === pick);
    (c.querySelector(".clock b") as HTMLElement).style.width = `${i === pick ? k * 100 : 0}%`;
  });
}

const CSS = `
.hud .map { left: 30px; top: 24px; width: 1860px; margin-left: 0; padding: 18px 30px 14px; border-radius: 24px; background: rgba(21,18,26,.94);
  box-shadow: inset 0 0 0 6px rgba(21,18,26,.94), inset 0 0 0 7.5px rgba(232,220,192,.4), 0 10px 30px rgba(0,0,0,.45); }
.hud .map svg { width: 1800px; }
.map .say { display: flex; align-items: baseline; gap: 34px; margin: 0 8px 12px; white-space: nowrap; }
.map .say b { font: 400 58px/1 "IM Fell English SC", serif; color: #ffe2a0; }
.map .say span { font: 600 30px/1 Fredoka, sans-serif; color: #e8dcc0; }
.map.strip .say { margin-bottom: 8px; } .map.strip .say b { font-size: 48px; }
.map text { font: 600 27px Fredoka, sans-serif; fill: #f6ecd2; text-anchor: middle; paint-order: stroke; stroke: #15121a; stroke-width: 7px; stroke-linejoin: round; }
.map .disc { fill: #241e2c; stroke: rgba(232,220,192,.65); stroke-width: 4; }
.map .node.been .disc { stroke: #ffd27a; }
.map .node.here .disc, .map .node.choose .disc { stroke: #86f4ff; stroke-width: 7; filter: drop-shadow(0 0 10px #86f4ff); }
.map .node.here text, .map .node.choose text { fill: #bff6ff; }
.map .node .q { font-size: 56px; }
.map .home { fill: #ffd8c8; }
/* (The join corner would sit under the map: it waits.) */
.hud:has(.map.on) .join { opacity: 0; }
.hud .lanecards { position: absolute; left: 0; right: 0; top: 318px; display: flex; justify-content: center; gap: 30px; }
.lane { position: relative; width: 560px; min-height: 236px; box-sizing: border-box; padding: 20px 24px 34px; border-radius: 22px; background: rgba(30,25,36,.96); border: 4px solid rgba(232,220,192,.55);
  font: 600 29px/1.1 Fredoka, sans-serif; color: #f6ecd2; transform: translateY(14px) scale(.95); transition: transform .18s; box-shadow: inset 0 10px 0 -2px var(--bio), 0 10px 0 rgba(0,0,0,.4); }
.lane.on { transform: none; border-color: #86f4ff; background: #2b2536; box-shadow: inset 0 10px 0 -2px var(--bio), 0 0 0 5px rgba(134,244,255,.35), 0 0 46px rgba(134,244,255,.5); }
.lane svg { flex: none; overflow: visible; }
.lane .top { display: flex; align-items: center; gap: 18px; margin-top: 6px; }
.lane .kind { width: 96px; height: 96px; }
.lane h3 { margin: 0; font: 400 58px/1 "IM Fell English SC", serif; white-space: nowrap; }
.lane p { margin: 4px 0 0; font-size: 26px; color: #a8e8c0; white-space: nowrap; }
.lane .pay { margin-left: auto; align-self: flex-start; display: flex; align-items: center; gap: 8px; color: #ffd27a; white-space: nowrap; font-size: 30px; }
.lane .pay svg { width: 42px; height: 42px; }
.lane .tags { display: flex; gap: 22px; margin-top: 14px; }
.lane .tags i { display: flex; align-items: center; gap: 10px; font-style: normal; white-space: nowrap; min-height: 52px; }
.lane .tags svg { width: 52px; height: 52px; }
.lane .job { margin: 14px -8px 0; padding: 12px 16px; border-radius: 16px; background: rgba(255,210,122,.13); border: 2.5px solid rgba(255,210,122,.6); }
.lane .job > div { display: flex; align-items: center; gap: 14px; white-space: nowrap; }
.lane .job svg { width: 54px; height: 54px; }
.lane .job small { display: block; font-size: 24px; color: #ffd27a; }
.lane .get { margin-top: 8px; color: #ffe2a0; font-size: 32px; }
.lane .get em { width: 34px; height: 22px; margin-left: 16px; background: #ffd27a; clip-path: polygon(0 34%, 55% 34%, 55% 0, 100% 50%, 55% 100%, 55% 66%, 0 66%); }
.lane .clock { position: absolute; left: 22px; right: 22px; bottom: 12px; height: 12px; border-radius: 6px; background: rgba(0,0,0,.45); overflow: hidden; }
.lane .clock b { display: block; height: 100%; border-radius: 6px; background: #86f4ff; }
`;
let styled = false;
/** Add this file's styles to the page (once). */
export function mapStyles() {
  if (styled) return;
  styled = true;
  const st = document.createElement("style");
  st.textContent = CSS;
  document.head.appendChild(st);
}
