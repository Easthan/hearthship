// Turning whatever someone typed or scanned into the ship's WebSocket address. All of these work:
//   192.168.1.20                          -> ws://192.168.1.20:5173/hs-ws
//   192.168.1.20:5173                     -> ws://192.168.1.20:5173/hs-ws
//   http://192.168.1.20:5173/pad.html     -> ws://192.168.1.20:5173/hs-ws   (the TV's QR code)
//   hearthship://192.168.1.20:5173        -> ws://192.168.1.20:5173/hs-ws
//   ws://192.168.1.20:5173/hs-ws          -> unchanged
// (No URL class: React Native's is incomplete.)

export const WS_PATH = "/hs-ws";
export const DEV_PORT = 5173;

export function toWsUrl(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  const m = /^(?:([a-z][a-z0-9+.-]*):\/\/)?(\[[0-9a-f:]+\]|[^/:?#\s]+)(?::(\d{1,5}))?(\/[^?#\s]*)?(?:[?#]\S*)?$/i.exec(text);
  if (!m) return null;
  const scheme = (m[1] ?? "").toLowerCase();
  const host = m[2];
  const port = m[3] ? Number(m[3]) : DEV_PORT;
  if (!/^[\w.-]+$|^\[[0-9a-f:]+\]$/i.test(host) || port < 1 || port > 65535) return null;
  const secure = scheme === "https" || scheme === "wss";
  // Only a ws:// address keeps its own path; a page address (the QR's pad.html) means the bridge.
  const path = (scheme === "ws" || scheme === "wss") && m[4] && m[4] !== "/" ? m[4] : WS_PATH;
  return `${secure ? "wss" : "ws"}://${host}:${port}${path}`;
}

/** The short form to show people: just the host (and the port if it's not the usual one). */
export function shortAddr(url: string): string {
  const m = /^wss?:\/\/([^/]+?)(?::(\d+))?(\/.*)?$/.exec(url);
  if (!m) return url;
  return m[2] && Number(m[2]) !== DEV_PORT ? `${m[1]}:${m[2]}` : m[1];
}

/** In Expo Go the app itself came from the PC's Metro server (hostUri "192.168.1.20:8081"), and
 *  that PC is almost always the one running the game too: a good first guess. */
export function guessFromHostUri(hostUri: string | undefined | null): string | null {
  if (!hostUri) return null;
  const host = hostUri.replace(/^[a-z]+:\/\//i, "").split("/")[0].replace(/:\d+$/, "");
  // A tunnel (exp.direct, ngrok) or localhost can't reach the game's dev server.
  if (!host || /localhost|127\.0\.0\.1|exp\.direct|ngrok/i.test(host)) return null;
  return toWsUrl(host);
}
