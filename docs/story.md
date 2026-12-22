# The story, and where its scenes go

Settled 2026-12-22. Short and plain: a caption is one line, a scene is 4 to 25 seconds, and holding
the button skips any of them. The rules stand still while one plays.

**In one breath:** everyone on a small world had the same dream, of a pink planet at the end of the
galaxy. Then the dark came for their home. They ran to an old ship whose fire, the Hearth, was still
burning. The fire is what the dark eats, and the only thing that holds it off. Keep it fed, stay
ahead of the dark, reach the planet, and carry the fire home.

| When | Scene | Captions | What it tells you about the game |
|---|---|---|---|
| The game opens | Title | *Hearthship* | |
| Characters picked (once per sitting) | **The dream** | We all had the same dream. / Then the dark came for our home. / We ran to an old ship. / Its fire was still burning. / Keep it fed, and it'll take us there. | Feed the Hearth; the dark is chasing you |
| First port | **The port** | A safe port, for now. / Others had the same dream. | Why there are people to carry, and why they pay |
| Halfway, in a quiet break | **The dream again** | We slept by the fire. / The dream came back. It's closer now. | You're getting somewhere |
| Arriving at the last stretch | **The Moth** | There it is. / Something else wants our fire. | Who the boss is, and what she's after |
| Moth beaten | **Home** | We made it. / The dream was real. / Home. | The fire ends up on a hill like the one you left |
| Ship lost | **One spark** | One spark got away. | |
| Flying again after a loss | **Another ship** | It found another old ship. | Why every run has a different ship |

**The shape of a run** (8 stretches, 15 to 20 minutes): you start in **one small, shabby room** with a
helm, the fire, a gun and a hatch. At every stop a few loose rooms drift by and there's only time to
haul in **one**: a gun room or an airlock? An engine or a workshop? Anyone can carry any of them about
while you argue; the first one bolted on is the choice, and the rest float away. By the Moth she's a
ship with wings of rooms, and no two runs end with the same one. Along the way: a choice of lanes, the
first port (three rooms to choose from), the dream again, harder country, the second port, then the
Moth in front of the planet.

| Room | Brings | Always | Good for a run where |
|---|---|---|---|
| Gun room | a gun | guns in it fire faster | you shoot your way through |
| Magazine | a shell crate | every gun holds more shells | you have more guns than hands |
| Airlock | a hatch | hatches in it reach further | you live off salvage |
| Bunk room | a bunk | everyone you take home pays more | you're the ferry |
| Workshop | | the hull is mended more in every break | you take the hits |
| Engine room | | the ship flies faster (at the back only) | you outrun the dark |
| Lookout | a lamp | you see further ahead | you pick your way |

Every room is the same clean square with one door, on one grid: two places down each side, more on the
outer wall of any room already there, and two engines at the stern. Each also makes the hull tougher
and adds a slot on the power line.

Each scene in the middle of a run shows once per sitting, so a second run isn't slowed down. The two
endings always play. `view/intro.ts` holds the scenes; `watchStory` in `main.ts` decides when.
`game.html?scenes=0` turns them off, and `hs.scene("home")` plays one by hand.

## The crew

They aren't astronauts. They're neighbors who made their own suits out of what they had, so everyone's
is different and none is standard issue. All are sealed boots to helmet, with the same neck ring and
air pack, and the suit is always the player's color. Kept very simple
(Ethan, 22 Dec): smooth slim bodies, a round head with two dot eyes, one shape of hair, and one idea each
for the helmet.

| Who | What they made |
|---|---|
| Pip | a plain bowl and a big scarf (always cold) |
| Dot | a listening dish on each side |
| Bramble | an old copper diving helmet |
| Tock | a hard hat with a lamp |
| Moss | a glass jar with a cork, and a sprout on the air pack |
| Clover | two little wings |
| Finn | a gold visor pushed up, and a fleece collar |
| Juno | a knitted hat pulled over the helmet |
