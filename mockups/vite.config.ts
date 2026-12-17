import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";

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
    server.ws.on("hs:gtv", (data: { to?: string }, client: Client) => {
      tvs.add(client);
      const phone = data.to ? phones.get(data.to) : undefined;
      if (phone) { try { phone.send("hs:gtv", data); } catch { phones.delete(data.to!); } }
      else if (!data.to) server.ws.send("hs:gtv", data);
    });
    server.ws.on("hs:gpad", (data: { id: string }, client: Client) => {
      phones.set(data.id, client);
      for (const tv of tvs) { try { tv.send("hs:gpad", data); } catch { tvs.delete(tv); } }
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
