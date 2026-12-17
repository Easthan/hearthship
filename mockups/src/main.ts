import "@fontsource/fredoka/600.css";
import "@fontsource/baloo-2/800.css";
import "@fontsource/im-fell-english-sc/400.css";
import { Application, Container, Graphics } from "pixi.js";
import { PhoneScene } from "./phone";
import { StyleId, STYLES } from "./styles";
import { TVScene } from "./tv";

const W = 1920, H = 1080;

async function start() {
  const app = new Application();
  await app.init({
    resizeTo: window, background: 0x000000, antialias: true, preference: "webgl",
    resolution: Math.min(2, window.devicePixelRatio || 1), autoDensity: true,
  });
  document.getElementById("app")!.appendChild(app.canvas);
  await Promise.all([
    document.fonts.load('600 64px "Fredoka"'),
    document.fonts.load('800 64px "Baloo 2"'),
    document.fonts.load('400 64px "IM Fell English SC"'),
  ]);

  const params = new URLSearchParams(location.search);
  let styleId = (params.get("style") as StyleId) || "diorama";
  let view = params.get("view") === "phone" ? "phone" : "tv";
  const frame = new Container();
  const mask = new Graphics().rect(0, 0, W, H).fill(0xffffff);
  frame.addChild(mask);
  frame.mask = mask;
  if (params.get("ui") === "0") document.getElementById("bar")!.style.display = "none";
  app.stage.addChild(frame);

  let scene: TVScene | PhoneScene | null = null;
  const fixedT = params.get("t");
  let t = fixedT ? Number(fixedT) : 0;

  // ?crop=x,y,w shows a close-up of that part of the frame (for reviewing detail).
  const crop = params.get("crop")?.split(",").map(Number);
  const fit = () => {
    const s = Math.min(app.screen.width / W, app.screen.height / H) * (crop ? W / crop[2] : 1);
    frame.scale.set(s);
    if (crop) frame.position.set(-crop[0] * s, -crop[1] * s);
    else frame.position.set((app.screen.width - W * s) / 2, (app.screen.height - H * s) / 2);
    if (scene instanceof TVScene) scene.setMap(frame.x, frame.y, W * s, H * s);
  };

  const build = () => {
    scene?.destroy();
    const st = STYLES[styleId];
    scene = view === "tv" ? new TVScene(app, st) : new PhoneScene(app, st);
    frame.addChildAt(scene.root, 0);
    (window as any).__scene = scene;
    fit();
    document.querySelectorAll<HTMLButtonElement>("#bar button").forEach((b) => {
      b.classList.toggle("on", b.dataset.style === styleId || b.dataset.view === view);
    });
    const u = new URL(location.href);
    u.searchParams.set("style", styleId); u.searchParams.set("view", view);
    try { history.replaceState(null, "", u); } catch { /* sandboxed viewer */ }
  };

  document.querySelectorAll<HTMLButtonElement>("#bar button").forEach((b) => {
    b.onclick = () => {
      if (b.dataset.style) styleId = b.dataset.style as StyleId;
      if (b.dataset.view) view = b.dataset.view;
      build();
    };
  });
  window.addEventListener("keydown", (e) => {
    const map: Record<string, StyleId> = { "1": "diorama", "2": "paper", "3": "ink" };
    if (map[e.key]) { styleId = map[e.key]; build(); }
    if (e.key === "t") { view = "tv"; build(); }
    if (e.key === "p") { view = "phone"; build(); }
  });
  app.renderer.on("resize", fit);

  build();
  // When ?t= is given, the scene steps to that moment (for screenshots) and keeps going from there.
  if (fixedT) for (let i = 0; i < Math.round(Number(fixedT) * 30); i++) scene!.update(i / 30, 1 / 30);
  app.ticker.add((tk) => {
    const dt = Math.min(0.05, tk.deltaMS / 1000);
    t += dt;
    scene!.update(t, dt);
  });
}

start();
