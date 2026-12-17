# Hearthship controller (iPhone / Android, through Expo Go)

The phone controller as a real app: a floating stick under your left thumb, one big button under
your right, Shout in the corner, your crew member in the middle, real haptics, and nothing on the
screen that can be selected or zoomed. It runs inside **Expo Go**, so there's nothing to build and
no Mac or Apple developer account needed.

## Run it

1. **On the iPhone:** install **Expo Go** from the App Store (free).
2. **On the PC, start the game** (first terminal):
   ```
   cd mockups
   npm install
   npm run dev
   ```
   Open `http://localhost:5173/game.html` on the PC (that's the TV picture).
3. **On the PC, start the controller app** (second terminal):
   ```
   cd controller
   npm install
   npx expo start
   ```
   It prints a big QR code.
4. **On the iPhone:** open the normal **Camera** app, point it at that QR code and tap the
   "Open in Expo Go" banner. The first load takes a few seconds.
5. **Join the game:** the app opens on the join screen. It already guesses the PC's address (the
   PC that sent the app is usually the one running the game), so just tap the pink check. Or tap
   the scan button and point it at the QR code on the TV, or type the address the TV shows
   (like `192.168.1.20`). The address is remembered for next time.

Hold the phone sideways. Left thumb anywhere on the left half is the stick; right thumb anywhere
on the right half is the big button.

### If it can't connect

- **Same Wi-Fi:** the phone and the PC must be on the same Wi-Fi network (a phone on mobile data
  can't see the PC). Tailscale works too if both are on it: use the PC's `100.x.x.x` address.
- **Windows Firewall:** the first time `npm run dev` and `npx expo start` run, Windows asks
  whether Node.js may use the network. Tick **Private networks** and allow it. If you clicked
  Cancel, allow "Node.js JavaScript Runtime" in *Windows Security > Firewall > Allow an app
  through firewall*.
- **Expo Go can't load the app:** try `npx expo start --tunnel` (slower to load, but gets past
  tricky networks). The game itself still needs the same Wi-Fi.
- The app shows a little ship with its headlamp on when it can't find the game, and says whether
  the PC didn't answer (game not running, wrong address, firewall) or the PC answered but the game
  page isn't open.
- Shaking the phone opens Expo Go's developer menu; you can turn that off in the menu.

## Other ways to play

- **pad.html** still works in the phone's browser (scan the TV's QR with the Camera app): no
  install, but no real haptics on iPhone.
- **Game controllers** (Xbox, PlayStation, Switch Pro) connected to the PC join by pressing any
  button: left stick moves, A / Cross is the big button, B or X / Circle or Square shouts,
  Start / Options is Ready. They rumble when the ship is hit.

## For developers

- `npm run check`: type-check. `npx expo-doctor`: dependency check.
  `npx expo export --platform ios`: proves the bundle builds.
- `npm run probe -- 192.168.1.20`: a pretend phone (Node) that joins through the same code the
  app uses, walks, presses, shouts and leaves, printing what the TV sends back.
- `npm run art`: re-copies the button icons and crew portraits from the game
  (`mockups/src/game/ui/icons.ts`) into `src/art.gen.ts` after they change.
- The app talks to `ws://<PC>:5173/hs-ws`, a plain WebSocket that `mockups/vite.config.ts` bridges
  to the TV page, so to the game the app is just another phone. Messages: `src/protocol.ts`
  (a copy of `mockups/src/game/net/protocol.ts`; keep them in step).
- Turn on "Delay readout" on the join screen to see the round trip in the corner while playing.
