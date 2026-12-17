# Hearthship

*Formerly the placeholder "Hullabaloo".*

A couch co-op roguelite for 2–8 players. Phones are the controllers (join with a room code, nothing to install) and the TV shows a janky little spaceship flying home across a procedurally generated galaxy, one step ahead of the Devourer. Every job the crew does powers the jump drive, and the parts bolted onto the ship boost that power.

**Status:** design, art mockups, and a first lag test.

**Lag test** (one crew member per phone, walking the real 3D ship):
1. On the PC: `npm --prefix mockups run dev`, then open `http://localhost:5173/index.html?view=live&ui=0` in Chrome and keep that window visible.
2. On each phone (up to 3), open the `pad.html` address shown on the TV, hold it sideways and tap Join. The phone shows the round-trip delay.
   Stick walks, hold the big button to work, tap it at the crates to grab ammo and at the gun stool to load it, Shout hops.
   If the iPhone tick doesn't fire on press, add `?tick=up` to the phone's address.

- [Game design document](docs/design.md)
- [Engine and visuals](docs/tech.md): why TypeScript + Three.js over Godot, and the visual bar
- [Feature check](docs/benchmarks.md): PlateUp, Balatro and Jackbox, feature by feature

Private for now. Separate from Yap Trap.
