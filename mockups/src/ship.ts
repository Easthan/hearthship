// The starting wreck: two rooms (Cockpit and Hold), built from parts.
// Coordinates are in the 1920x1080 TV frame; the ship always faces up.
import { circle, ellipse, rect, rotRect, rrect, rng, xform } from "./geom";
import { Mat, Shape } from "./styles";

export const SHIP = {
  cx: 880,
  helm: { x: 880, y: 336 },
  gunStool: { x: 814, y: 428 },
  crank: { x: 760, y: 802 },
  gauge: { x: 760, y: 734 },
  core: { x: 880, y: 772 },
  railTop: 292,
  railBottom: 720,
  sockets: [654, 594],
  bulb: { x: 880, y: 552 },
  cockpitLight: { x: 880, y: 390 },
  gun: { x: 880, y: 178 },
  flood: { x: 1012, y: 302 },
  nozzles: [{ x: 780, y: 926 }, { x: 982, y: 918 }],
  door: { x: 880, y: 486 },
  holdCenter: { x: 880, y: 680 },
};

export const HULL = [690, 470, 752, 470, 752, 292, 788, 228, 838, 186, 880, 170, 922, 186, 972, 228, 1008, 292, 1008, 470,
  1070, 470, 1086, 496, 1086, 858, 1062, 890, 700, 890, 674, 862, 674, 500];
export const COCKPIT_FLOOR = [774, 486, 774, 302, 806, 250, 850, 212, 880, 200, 910, 212, 954, 250, 986, 302, 986, 486];

/** Layers, bottom to top. Each layer gets its own shadows, so props shadow the floor but not the reverse. */
export function shipLayers(): Shape[][] {
  const r = rng(42);

  // 0: hull and engines, casting onto space
  const hull: Shape[] = [
    { poly: rrect(736, 870, 88, 52, 12), mat: "metalDark", lift: 1.2 },
    { poly: rrect(948, 870, 68, 44, 10), mat: "hullAlt", lift: 1.2 },
    { poly: HULL, mat: "hull", lift: 2.2 },
    { poly: [1078, 556, 1104, 562, 1106, 652, 1080, 660], mat: "hullAlt", lift: 1.4 },
    { poly: xform(rect(664, 690, 26, 96), 0, 0, -0.04, 677, 738), mat: "hullAlt", lift: 1.1 },
    { poly: [844, 192, 880, 180, 906, 190, 902, 218, 852, 220], mat: "hullAlt", lift: 0.6 },
    { poly: ellipse(780, 920, 30, 9), mat: "hullDark", noEdge: true },
    { poly: ellipse(982, 912, 22, 7), mat: "hullDark", noEdge: true },
    { poly: rrect(1000, 288, 24, 30, 5), mat: "metal", lift: 0.8 },
    { poly: ellipse(712, 846, 20, 12, 24, 0.4), mat: "scorch", alpha: 0.45, noEdge: true },
    { poly: ellipse(1050, 520, 16, 9, 24, -0.6), mat: "scorch", alpha: 0.4, noEdge: true },
  ];

  // 1: floors (no shadows)
  const floors: Shape[] = [
    { poly: COCKPIT_FLOOR, mat: "floorGap", flat: true },
    { poly: rect(700, 496, 360, 370), mat: "floorGap", flat: true },
    { poly: rect(852, 466, 56, 36), mat: "floorGap", flat: true },
  ];
  // Hold floor plates, a few mismatched and crooked (old ship).
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const x = 704 + col * 89, y = 536 + row * 82;
      const odd = r() < 0.22;
      const rot = odd ? (r() - 0.5) * 0.05 : 0;
      floors.push({ poly: xform(rrect(x, y, 85, 78, 4), 0, 0, rot, x + 42, y + 39), mat: odd ? "floorAlt" : "floor", flat: false });
    }
  }
  // Cockpit plates
  floors.push({ poly: [778, 300, 808, 254, 852, 218, 880, 208, 908, 218, 952, 254, 982, 300, 982, 482, 778, 482], mat: "floor" });
  floors.push({ poly: rrect(860, 470, 40, 28, 3), mat: "floorAlt" });
  // Canopy glass at the nose
  floors.push({ poly: [812, 252, 852, 218, 880, 208, 908, 218, 948, 252, 930, 266, 880, 254, 830, 266], mat: "glass", flat: true });
  floors.push({ poly: [838, 236, 860, 222, 868, 226, 846, 242], mat: "trim", alpha: 0.5, noEdge: true });

  // 2: wall face along the hold's top wall, pipes, rug
  const walls: Shape[] = [
    { poly: rect(700, 496, 360, 38), mat: "wall" },
    { poly: [702, 508, 1058, 508], mat: "pipe", line: 7, lift: 0.3 },
    { poly: [702, 522, 840, 522, 846, 530, 1058, 530], mat: "pipe", line: 5, lift: 0.3 },
    { poly: circle(962, 512, 9), mat: "hazard", lift: 0.4 },
    { poly: rrect(722, 690, 116, 76, 10), mat: "rug", flat: true },
    { poly: rect(732, 712, 96, 6), mat: "rugAlt", noEdge: true, flat: true },
    { poly: rect(732, 740, 96, 6), mat: "rugAlt", noEdge: true, flat: true },
  ];

  // 3: props
  const props: Shape[] = [
    // Cockpit: console with screens, helm chair, yoke, gun stool and its control box
    { poly: [824, 266, 880, 254, 936, 266, 944, 292, 880, 282, 816, 292], mat: "metalDark", lift: 0.8 },
    { poly: rrect(840, 266, 24, 12, 3), mat: "screen", noEdge: true, flat: true },
    { poly: rrect(868, 262, 24, 12, 3), mat: "screenWarm", noEdge: true, flat: true },
    { poly: rrect(896, 266, 24, 12, 3), mat: "screen", noEdge: true, flat: true },
    { poly: rrect(864, 292, 32, 10, 4), mat: "metal", lift: 0.5 },
    { poly: circle(880, 340, 27), mat: "seat", lift: 0.7 },
    { poly: rrect(854, 356, 52, 18, 7), mat: "seat", lift: 1.1 },
    { poly: circle(814, 436, 18), mat: "seat", lift: 0.6 },
    { poly: rrect(792, 384, 40, 24, 5), mat: "metalDark", lift: 0.9 },
    { poly: rrect(800, 389, 22, 12, 3), mat: "screen", noEdge: true, flat: true },
    // Cables across the cockpit floor
    { poly: [794, 408, 790, 452, 812, 474, 852, 478], mat: "cable", line: 5, lift: 0.15 },
    { poly: [944, 290, 968, 330, 962, 400, 978, 440], mat: "cable", line: 4, lift: 0.15 },
    // Hold: the Core
    { poly: circle(880, 772, 56), mat: "metalDark", lift: 1.0 },
    { poly: circle(880, 772, 45), mat: "metal", lift: 0.3 },
    { poly: circle(880, 772, 31), mat: "core", flat: true },
    // The spine rail from the Core to the console, with its two sockets
    { poly: [880, 716, 880, 300], mat: "metalDark", line: 14, lift: 0.2 },
    { poly: [880, 712, 880, 304], mat: "pipe", line: 4, flat: true, noEdge: true },
    { poly: rrect(860, 634, 40, 40, 9), mat: "metalDark", lift: 0.6 },
    { poly: rrect(860, 574, 40, 40, 9), mat: "metalDark", lift: 0.6 },
    // Module in socket 1: an oil can
    { poly: rrect(870, 646, 18, 18, 4), mat: "hazard", lift: 0.3 },
    { poly: [886, 648, 896, 640, 898, 644, 889, 652], mat: "hazard", lift: 0.3 },
    // Engine crank base and gauge post
    { poly: rrect(722, 768, 76, 70, 12), mat: "metalDark", lift: 0.9 },
    { poly: circle(760, 734, 22), mat: "helmet", lift: 0.8 },
    // Crates, a mug, a plant in a can
    { poly: rrect(986, 556, 62, 58, 4), mat: "crate", lift: 1.3 },
    { poly: [992, 572, 1042, 572], mat: "crateDark", line: 3 },
    { poly: [992, 598, 1042, 598], mat: "crateDark", line: 3 },
    { poly: rrect(996, 622, 54, 54, 4), mat: "crate", lift: 1.2 },
    { poly: [1000, 626, 1046, 672], mat: "crateDark", line: 3 },
    { poly: rrect(940, 812, 42, 40, 4), mat: "crate", lift: 0.9 },
    { poly: circle(1034, 570, 8), mat: "mug", lift: 0.5 },
    { poly: circle(1034, 570, 4.5), mat: "crateDark", noEdge: true, flat: true },
    { poly: circle(960, 790, 11), mat: "metal", lift: 0.6 },
    { poly: ellipse(954, 778, 9, 4, 18, -0.6), mat: "plant", lift: 0.4 },
    { poly: ellipse(968, 776, 9, 4, 18, 0.7), mat: "plant", lift: 0.4 },
    { poly: ellipse(960, 772, 4, 9, 18, 0), mat: "plant", lift: 0.4 },
    // The hatch in the left wall, with hazard stripes
    { poly: rrect(672, 606, 34, 92, 6), mat: "hullDark", lift: 0.5 },
    { poly: rotRect(689, 624, 28, 6, -0.6), mat: "hazard", noEdge: true },
    { poly: rotRect(689, 652, 28, 6, -0.6), mat: "hazard", noEdge: true },
    { poly: rotRect(689, 680, 28, 6, -0.6), mat: "hazard", noEdge: true },
    // Hanging bulb
    { poly: circle(880, 552, 10), mat: "glass", lift: 1.6 },
    // Lived-in clutter: toolbox, a wrench, loose bolts, an oil drip, a sock, a kid's drawing, a bunk
    { poly: rrect(712, 548, 60, 36, 6), mat: "seat", lift: 1.0 },
    { poly: rrect(714, 548, 56, 9, 3), mat: "trim", alpha: 0.35, noEdge: true },
    { poly: [726, 552, 726, 542, 758, 542, 758, 552], mat: "metalDark", line: 4, lift: 0.4 },
    { poly: [930, 718, 962, 702], mat: "metal", line: 6, lift: 0.3 },
    { poly: circle(964, 701, 7), mat: "metal", lift: 0.3 },
    { poly: circle(964, 701, 3), mat: "floorGap", noEdge: true, flat: true },
    ...[[818, 612], [826, 622], [946, 760], [792, 860], [1040, 728]].map(([x, y]) => ({ poly: circle(x, y, 3.4, 10), mat: "metal" as Mat, lift: 0.25 })),
    { poly: ellipse(812, 640, 22, 12, 28, 0.3), mat: "scorch", alpha: 0.55, noEdge: true, flat: true },
    { poly: ellipse(806, 636, 6, 3, 14, 0.3), mat: "glass", alpha: 0.5, noEdge: true, flat: true },
    { poly: [842, 812, 858, 806, 864, 818, 856, 830, 846, 826], mat: "scarf", lift: 0.25 },
    { poly: xform(rect(1006, 498, 30, 24), 0, 0, 0.08, 1021, 510), mat: "mug", lift: 0.2 },
    { poly: [1012, 506, 1020, 512, 1030, 504], mat: "rug", line: 2 },
    { poly: circle(1016, 516, 3, 10), mat: "hazard", noEdge: true, flat: true },
    // Bunk along the bottom-right with a rumpled blanket and pillow
    { poly: rrect(998, 742, 56, 116, 8), mat: "metalDark", lift: 1.0 },
    { poly: rrect(1002, 772, 48, 82, 10), mat: "rugAlt", lift: 0.35 },
    { poly: [1004, 800, 1030, 790, 1050, 806, 1050, 812, 1004, 812], mat: "rug", alpha: 0.6, noEdge: true },
    { poly: rrect(1006, 748, 40, 20, 8), mat: "mug", lift: 0.4 },
  ];

  // 4: small details on the hull: rivets and tape
  const details: Shape[] = [];
  const rivet = (x: number, y: number) => details.push({ poly: circle(x, y, 3.2, 12), mat: "trim", lift: 0.15 });
  for (let y = 520; y <= 850; y += 28) { rivet(687, y); rivet(1073, y); }
  for (let x = 724; x <= 1040; x += 28) rivet(x, 879);
  for (let y = 306; y <= 456; y += 28) { rivet(763, y); rivet(997, y); }
  details.push({ poly: rotRect(946, 214, 50, 13, 0.62), mat: "tape", lift: 0.1 });
  details.push({ poly: rotRect(1092, 606, 40, 11, 0.8), mat: "tape", lift: 0.1 });
  details.push({ poly: rotRect(1092, 606, 40, 11, -0.8), mat: "tape", lift: 0.1 });
  details.push({ poly: rotRect(679, 600, 34, 11, -0.3), mat: "tape", lift: 0.1 });

  return [hull, floors, walls, props, details];
}

/** Moving parts, drawn in their own local space. */
export const parts = {
  gunBase: (): Shape[] => [{ poly: circle(0, 0, 22), mat: "metal", lift: 0.8 }, { poly: circle(0, 0, 11), mat: "metalDark" }],
  gunBarrel: (): Shape[] => [
    { poly: rrect(-6, -54, 12, 46, 4), mat: "metalDark", lift: 0.8 },
    { poly: rrect(-8, -58, 16, 10, 3), mat: "metal", lift: 0.8 },
  ],
  crankWheel: (): Shape[] => [
    { poly: circle(0, 0, 27), mat: "metal", lift: 0.6 },
    { poly: circle(0, 0, 19), mat: "metalDark", noEdge: true },
    { poly: rect(-3, -24, 6, 48), mat: "metal" },
    { poly: rect(-24, -3, 48, 6), mat: "metal" },
    { poly: circle(0, -22, 7), mat: "seat", lift: 0.6 },
  ],
  needle: (): Shape[] => [{ poly: [-2, 2, 0, -17, 2, 2], mat: "seat", noEdge: true }],
  pod: (): Shape[] => [
    { poly: rrect(-34, -22, 68, 44, 12), mat: "pod", lift: 1 },
    { poly: rect(-12, -22, 7, 44), mat: "crateDark", noEdge: true },
    { poly: rect(8, -22, 7, 44), mat: "crateDark", noEdge: true },
    { poly: circle(-24, 0, 4), mat: "screenWarm", noEdge: true },
  ],
  module: (): Shape[] => [
    { poly: rrect(-14, -14, 28, 28, 6), mat: "hazard" },
    { poly: [10, -10, 22, -20, 25, -16, 13, -6], mat: "hazard" },
    { poly: rect(-8, -2, 16, 4), mat: "crateDark", noEdge: true },
  ],
};
