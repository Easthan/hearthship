// Hearthship launcher: starts the game and the phone-controller app server, then opens the TV
// picture in the browser. Works on Windows and macOS. Double-click "Start Hearthship (Windows).bat"
// or "Start Hearthship (Mac).command", or run `node launch.mjs`.
//
// Options:  --host 100.x.x.x   use this address for phones (e.g. a Tailscale address)
//           --no-app           don't start the Expo Go app server (browser/gamepad controllers only)
//           --no-open          don't open the browser
//           --game-port N / --app-port N   only for testing; the app expects the game on 5173
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { networkInterfaces, platform } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(fileURLToPath(import.meta.url));
const GAME_DIR = join(ROOT, "mockups");
const APP_DIR = join(ROOT, "controller");
const WIN = platform() === "win32";
const MAC = platform() === "darwin";

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const flag = (name) => args.includes(name);
const GAME_PORT = Number(opt("--game-port") ?? 5173);
const APP_PORT = Number(opt("--app-port") ?? 8081);
const WANT_APP = !flag("--no-app");

const say = (s = "") => console.log(s);
const bold = (s) => `\x1b[1m${s}\x1b[0m`;
const pink = (s) => `\x1b[95m${s}\x1b[0m`;
const dim = (s) => `\x1b[2m${s}\x1b[0m`;

// ---- checks ------------------------------------------------------------------------------------
const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 18)) {
  say(`Hearthship needs Node.js 22.18 or newer (you have ${process.versions.node}).`);
  say("Get the LTS version from https://nodejs.org, install it, then double-click the launcher again.");
  process.exit(1);
}

// ---- addresses ---------------------------------------------------------------------------------
function addresses() {
  const out = [];
  for (const [name, list] of Object.entries(networkInterfaces())) {
    for (const a of list ?? []) {
      if (a.family !== "IPv4" || a.internal) continue;
      const ip = a.address;
      const [p, q] = ip.split(".").map(Number);
      let kind = "other";
      if (p === 192 && q === 168) kind = "wifi";
      else if (p === 10) kind = "wifi";
      else if (p === 172 && q >= 16 && q <= 31) kind = "wifi";
      else if (p === 100 && q >= 64 && q <= 127) kind = "tailscale";
      else if (p === 169 && q === 254) continue;
      // Skip virtual adapters (WSL, Hyper-V, VirtualBox, Docker) when we can tell.
      if (/vethernet|wsl|hyper-v|virtualbox|vmware|docker|vbox|utun|bridge/i.test(name) && kind !== "tailscale") continue;
      out.push({ ip, kind, name });
    }
  }
  const rank = { wifi: 0, tailscale: 1, other: 2 };
  return out.sort((a, b) => rank[a.kind] - rank[b.kind]);
}
const addrs = addresses();
const HOST = opt("--host") ?? addrs[0]?.ip ?? "127.0.0.1";

// ---- helpers -----------------------------------------------------------------------------------
async function answers(url) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return r.status < 500;
  } catch { return false; }
}
async function waitFor(url, seconds, label, child) {
  const until = Date.now() + seconds * 1000;
  let dots = 0;
  while (Date.now() < until) {
    if (child?.exited) return false;
    if (await answers(url)) { if (dots) process.stdout.write("\n"); return true; }
    await new Promise((r) => setTimeout(r, 1000));
    if (++dots % 5 === 0) process.stdout.write(dim(`  still starting the ${label}…\n`));
  }
  return false;
}
function ensureInstalled(dir, label) {
  if (existsSync(join(dir, "node_modules"))) return;
  say(`First run: installing the ${label}'s pieces (this takes a minute or two)…`);
  const r = WIN
    ? spawnSync("cmd.exe", ["/d", "/s", "/c", "npm", "install", "--no-audit", "--no-fund"], { cwd: dir, stdio: "inherit" })
    : spawnSync("npm", ["install", "--no-audit", "--no-fund"], { cwd: dir, stdio: "inherit" });
  if (r.status !== 0) { say(`Couldn't install the ${label}. Check the internet connection and try again.`); process.exit(1); }
}

const children = [];
function start(cmd, cmdArgs, dir, env, logName) {
  // On Windows npx is a .cmd file, so run it through cmd.exe ourselves (no shell option).
  const [exe, exeArgs] = WIN ? ["cmd.exe", ["/d", "/s", "/c", cmd, ...cmdArgs]] : [cmd, cmdArgs];
  const child = spawn(exe, exeArgs, {
    cwd: dir, env: { ...process.env, ...env }, detached: !WIN,
    stdio: ["ignore", "pipe", "pipe"], windowsHide: true,
  });
  const tail = [];
  const keep = (d) => { for (const line of String(d).split(/\r?\n/)) if (line.trim()) { tail.push(line); if (tail.length > 30) tail.shift(); } };
  child.stdout.on("data", keep);
  child.stderr.on("data", keep);
  child.on("exit", (code) => {
    child.exited = true;
    if (stopping) return;
    say(`\nThe ${logName} stopped (code ${code}). Its last lines:`);
    for (const l of tail.slice(-12)) say(dim("  " + l));
  });
  children.push(child);
  return child;
}
let stopping = false;
function stopAll() {
  if (stopping) return;
  stopping = true;
  for (const c of children) {
    try {
      if (WIN) spawnSync("taskkill", ["/pid", String(c.pid), "/T", "/F"], { stdio: "ignore" });
      else process.kill(-c.pid, "SIGTERM");
    } catch { /* already gone */ }
  }
}
for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(sig, () => { stopAll(); process.exit(0); });
process.on("exit", stopAll);

function openBrowser(url) {
  if (WIN) spawn("cmd", ["/c", "start", "", url], { stdio: "ignore", detached: true }).unref();
  else if (MAC) spawn("open", [url], { stdio: "ignore", detached: true }).unref();
  else spawn("xdg-open", [url], { stdio: "ignore", detached: true }).unref();
}

async function terminalQr(text) {
  try {
    const { qrMatrix } = await import("./mockups/src/game/ui/qr.ts");
    const m = qrMatrix(text);
    const n = m.length, pad = 2;
    const at = (y, x) => (y >= 0 && y < n && x >= 0 && x < n ? m[y][x] : false);
    const lines = [];
    for (let y = -pad; y < n + pad; y += 2) {
      let row = "  ";
      for (let x = -pad; x < n + pad; x++) {
        const top = at(y, x), bot = at(y + 1, x);
        // Light background, dark modules: draw the light parts so it scans on dark terminals.
        row += !top && !bot ? "█" : !top ? "▀" : !bot ? "▄" : " ";
      }
      lines.push(row);
    }
    return lines.join("\n");
  } catch { return null; }
}

// ---- go ----------------------------------------------------------------------------------------
say();
say(bold(pink("  HEARTHSHIP")));
say();

const gameLocal = `http://localhost:${GAME_PORT}/game.html`;
if (await answers(gameLocal)) {
  say(`The game is already running on this computer. Using it.`);
} else {
  ensureInstalled(GAME_DIR, "game");
  say("Starting the game…");
  const game = start("npx", ["vite", "--host", "--port", String(GAME_PORT), "--strictPort", "--bypass-lock"], GAME_DIR, {}, "game");
  if (!(await waitFor(gameLocal, 60, "game", game))) { say("The game didn't start. See the lines above."); stopAll(); process.exit(1); }
}

let appUrl = null;
if (WANT_APP) {
  const appLocal = `http://localhost:${APP_PORT}/`;
  appUrl = `exp://${HOST}:${APP_PORT}`;
  if (await answers(appLocal)) {
    say("The phone app server is already running. Using it.");
  } else {
    ensureInstalled(APP_DIR, "phone app");
    say("Starting the phone app server…");
    const app = start("npx", ["expo", "start", "--port", String(APP_PORT)], APP_DIR,
      { CI: "1", REACT_NATIVE_PACKAGER_HOSTNAME: HOST, EXPO_NO_TELEMETRY: "1" }, "phone app server");
    if (!(await waitFor(appLocal, 90, "phone app server", app))) say("The phone app server didn't start; browser and gamepad controllers still work.");
  }
}

if (!flag("--no-open")) openBrowser(gameLocal);

say();
say(bold("  The TV picture is open in your browser.") + dim(MAC ? "  (Ctrl+Cmd+F for full screen)" : "  (F11 for full screen)"));
say();
if (appUrl) {
  say(bold("  iPhone or Android with Expo Go:"));
  say("  Point the phone's Camera at this code and tap \"Open in Expo Go\",");
  say(`  or in Expo Go tap "Enter URL manually" and type  ${pink(appUrl)}`);
  const qr = await terminalQr(appUrl);
  if (qr) { say(); say(qr); }
  say();
  say("  Then tap the pink check to join. Next time it's in Expo Go's list.");
  say();
}
say(bold("  Any phone, no app:") + "  scan the code on the TV (opens the browser controller).");
say(bold("  Game controllers:") + "  plug into this computer and press any button.");
say();
if (addrs.length > 1) {
  say(dim("  This computer's addresses (phones must be on the same network):"));
  for (const a of addrs) say(dim(`    ${a.ip}  ${a.kind === "tailscale" ? "(Tailscale)" : a.kind === "wifi" ? "(Wi-Fi / home network)" : ""}`));
  say(dim(`  Using ${HOST}. To use another, start with:  node launch.mjs --host <address>`));
  say();
}
if (WIN) say(dim("  If Windows asks whether Node.js may use the network, allow Private networks."));
if (MAC) say(dim("  If macOS asks whether node may accept incoming connections, click Allow."));
say();
say(bold("  Leave this window open while you play. Close it (or press Ctrl+C) to stop."));

if (children.length === 0) process.exit(0);
await new Promise(() => {});
