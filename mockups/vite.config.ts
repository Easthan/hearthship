import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import { WebSocketServer, type WebSocket } from "ws";

/** Where the controller app (controller/, through Expo Go) connects: ws://<this PC>:5173/hs-ws. */
const APP_WS_PATH = "/hs-ws";

/**
 * Lag test relay (dev server only): phones send "hs:pad" messages, the TV page sends "hs:tv"
 * messages, and the dev server passes each one on to every open page. The real game will have
 * its own host app; this is just enough to feel a phone driving the TV over the network.
 */
const relay: Plugin = {
  name: "hearthship-relay",
  configureServer(server) {
    server.ws.on("hs:pad", (data) => server.ws.send("hs:pad", data));
    server.ws.on("hs:tv", (data) => server.ws.send("hs:tv", data));
    // The game (game.html + pad.html): phone messages go only to TV pages, and TV messages only
    // to the phone they're addressed to, so phones don't hear each other's thumbs.
    type Client = { send: (event: string, payload?: unknown) => void };
    const tvs = new Set<Client>();
    const phones = new Map<string, Client>();
    /** The controller app's sockets (plain WebSockets, JSON messages without the event name). */
    const apps = new Set<WebSocket>();
    const toApps = (data: unknown) => {
      const text = JSON.stringify(data);
      for (const a of apps) if (a.readyState === a.OPEN) a.send(text);
    };
    const fromPad = (data: { id: string }, client: Client) => {
      phones.set(data.id, client);
      for (const tv of tvs) { try { tv.send("hs:gpad", data); } catch { tvs.delete(tv); } }
    };
    server.ws.on("hs:gtv", (data: { to?: string }, client: Client) => {
      tvs.add(client);
      const phone = data.to ? phones.get(data.to) : undefined;
      if (phone) { try { phone.send("hs:gtv", data); } catch { phones.delete(data.to!); } }
      else if (!data.to) { server.ws.send("hs:gtv", data); toApps(data); }
    });
    server.ws.on("hs:gpad", fromPad);

    // The controller app: a plain WebSocket bridged both ways to the same game events, so to the
    // TV page an app is exactly like a pad.html phone. Each socket sends PadMsg JSON and hears
    // TvMsg JSON (net/protocol.ts). A socket that closes says "bye" for the phone ids it carried.
    const wss = new WebSocketServer({ noServer: true });
    server.httpServer?.on("upgrade", (req, socket, head) => {
      if (new URL(req.url ?? "/", "http://x").pathname !== APP_WS_PATH) return; // Vite's HMR has its own
      wss.handleUpgrade(req, socket, head, (ws) => {
        apps.add(ws);
        const ids = new Set<string>();
        const client: Client = {
          send: (_event, payload) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(payload)); else throw new Error("closed"); },
        };
        ws.on("message", (raw) => {
          let m: { id?: unknown };
          try { m = JSON.parse(String(raw)); } catch { return; }
          if (!m || typeof m.id !== "string" || m.id.length > 64) return;
          ids.add(m.id);
          fromPad(m as { id: string }, client);
        });
        ws.on("close", () => {
          apps.delete(ws);
          for (const id of ids) {
            if (phones.get(id) !== client) continue; // it already came back on a newer socket
            phones.delete(id);
            for (const tv of tvs) { try { tv.send("hs:gpad", { k: "bye", id }); } catch { tvs.delete(tv); } }
          }
        });
        ws.on("error", () => ws.terminate());
      });
    });

    // The TV page asks which addresses phones can reach this PC on.
    server.middlewares.use("/hs-addr", (_req, res) => {
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(server.resolvedUrls?.network ?? []));
    });
  },
};

export default defineConfig({
  base: "./",
  plugins: [relay],
  build: {
    outDir: "dist",
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        flat: resolve(__dirname, "2d.html"),
        pad: resolve(__dirname, "pad.html"),
        sound: resolve(__dirname, "sound.html"),
        game: resolve(__dirname, "game.html"),
      },
    },
  },
});
