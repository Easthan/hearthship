import "@fontsource/im-fell-english-sc/400.css";
import "@fontsource/fredoka/600.css";
import * as THREE from "three";
import { InkPipeline } from "./three/ink";
import { ControllersView } from "./three/controllers";
import { CrewView, Hud, TVView, View } from "./three/scenes";
import { Live } from "./live/live";

const W = 1920, H = 1080;

async function start() {
  await document.fonts.load('400 64px "IM Fell English SC"').catch(() => undefined);
  const params = new URLSearchParams(location.search);
  const stage = document.getElementById("stage")!;
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  stage.appendChild(renderer.domElement);
  const ink = new InkPipeline(renderer);

  const pv = params.get("view");
  let viewName = pv === "crew" || pv === "phones" || pv === "live" ? pv : "tv";
  let view: View;
  let hud: Hud | null = null;
  let ctls = null as ControllersView | null;
  let live = null as Live | null;
  const build = () => {
    hud?.el.remove();
    hud = null;
    ctls?.dispose();
    ctls = null;
    live?.dispose();
    live = null;
    stage.classList.toggle("ctlview", viewName === "phones");
    if (viewName === "phones") { hud = new Hud(stage); view = new TVView(hud); ctls = new ControllersView(stage); }
    else if (viewName === "live") {
      // Lag test: phones drive the crew; the story holds at a calm moment.
      hud = new Hud(stage);
      const tv = new TVView(hud);
      tv.world.storyTime = 1.2;
      view = tv;
      live = new Live(tv.world, stage);
    } else if (viewName === "tv") { hud = new Hud(stage); view = new TVView(hud); }
    else view = new CrewView();
    fit();
    ink.uniforms.devourAmt.value = view.devour ? 1 : 0;
    document.querySelectorAll<HTMLButtonElement>("#bar button").forEach((b) => b.classList.toggle("on", b.dataset.view === viewName));
    try { const u = new URL(location.href); u.searchParams.set("view", viewName); history.replaceState(null, "", u); } catch { /* sandboxed */ }
  };
  document.querySelectorAll<HTMLButtonElement>("#bar button").forEach((b) => { b.onclick = () => { viewName = b.dataset.view!; build(); }; });
  if (params.get("ui") === "0") document.getElementById("bar")!.style.display = "none";

  // ?crop=x,y,w zooms into a part of the frame (for reviewing detail).
  const crop = params.get("crop")?.split(",").map(Number);
  const fit = () => {
    let s = Math.min(innerWidth / W, innerHeight / H), ox = (innerWidth - W * s) / 2, oy = (innerHeight - H * s) / 2;
    if (crop) { s = innerWidth / crop[2]; ox = -crop[0] * s; oy = -crop[1] * s; }
    stage.style.transform = `translate(${ox}px, ${oy}px) scale(${s})`;
    // Render at twice the shown size and let the browser scale it down: smooth ink edges.
    const pr = Math.min(crop ? 4 : 2, s * (devicePixelRatio || 1) * 2);
    renderer.setPixelRatio(pr);
    view.scene.traverse((o) => { if (o instanceof THREE.Points) (o.material as THREE.PointsMaterial).size = (o.userData.base as number) * pr; });
    renderer.setSize(W, H, false);
    const v = renderer.getDrawingBufferSize(new THREE.Vector2());
    ink.setSize(v.x, v.y);
  };
  addEventListener("resize", fit);
  build();

  let t = 0;
  const fixed = Number(params.get("t") || 0);
  if (fixed) for (let i = 0; i < Math.round(fixed * 30); i++) view!.update(i / 30, 1 / 30);
  t = fixed;
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    // ?t= holds that exact moment (for reviews); add &play=1 to keep it running from there.
    const dt = fixed && !params.get("play") ? 0 : Math.min(0.05, clock.getDelta());
    t += dt;
    (live as Live | null)?.frame(dt);
    view.update(t, dt);
    (ctls as ControllersView | null)?.frame(t);
    ink.render(view.scene, view.camera, t);
  });
}

start();
