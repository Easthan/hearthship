// A pretend phone, for testing the PC side without an iPhone: it joins through the same Link class
// the app uses (src/link.ts, over ws://<PC>:5173/hs-ws), then walks right, walks down, taps the
// big button, shouts and leaves, printing what the TV tells it.
//   node scripts/probe.mjs [address] [seconds per step]
//   npm run probe -- 192.168.1.20
import { toWsUrl } from "../src/address.ts";
import { Link } from "../src/link.ts";

const url = toWsUrl(process.argv[2] ?? "localhost");
const per = Number(process.argv[3] ?? 2) * 1000;
const id = `probe-${Math.random().toString(36).slice(2, 7)}`;
const t0 = Date.now();
const log = (...a) => console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(5)}s`, ...a);
let last = "";
const link = new Link(url, id, {
  status: (s) => log("status", s),
  rtt: () => undefined,
  buzz: (k) => log("buzz", k),
  state: (s) => {
    const line = `state icon=${s.icon} carry=${s.carry} phase=${s.phase} color=#${s.color.toString(16).padStart(6, "0")} acc=${s.acc} ready=${s.ready} hold=${s.hold}`;
    if (line !== last) { last = line; log(line); }
  },
});
log("joining", url, "as", id);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Hold the stick at (sx, sy) for `ms`, sending like a thumb would (60 a second). */
async function stick(sx, sy, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) { link.thumbs(sx, sy, false); await sleep(16); }
  link.thumbs(0, 0, false);
}

await sleep(1500);
if (link.status !== "aboard") log("not aboard yet:", link.status);
log("stick right"); await stick(1, 0, per);
log("stick down"); await stick(0, 1, per);
log("big button"); link.thumbs(0, 0, true); await sleep(300); link.thumbs(0, 0, false);
log("shout"); link.tapShout(); await sleep(500);
log("idle (keep-alives only)"); await sleep(per);
link.close();
log("bye");
await sleep(200);
process.exit(0);
