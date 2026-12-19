// Aurora Post tuning and palette: one dusk look (indigo sky, amber horizon,
// teal sea, cream-and-teal mail plane) and the flight envelope every other
// module reads, so handling numbers live in exactly one place.

export const PALETTE = {
  skyTop: "#101d3d", skyMid: "#274b73", skyLow: "#7d7f9e", horizon: "#f2a65a",
  sunCore: "#fff3c4", sunGlow: "rgba(255,166,88,0.55)",
  seaDeep: "#14344f", seaShallow: "#1d5a73", seaGlitter: "rgba(255,190,110,0.5)",
  sand: "#d9b77c", fieldA: "#7fa653", fieldB: "#a9b95c", fieldC: "#c9b458",
  grass: "#5d8f4e", forest: "#2f5d3a", rock: "#6d6a72", snow: "#e8ecf2",
  townWall: "#e6d7bd", townRoof: "#8c4a3c", windowLit: "#ffd98a",
  planeCream: "#f4ead2", planeTeal: "#14707e", planeStripe: "#e2603f",
  glass: "#9fd8e8", ringGold: "#ffc845", ringTeal: "#2fe0c8", ringDone: "#7be495",
  hudPanel: "rgba(8,24,38,0.72)", hudEdge: "rgba(120,220,230,0.55)",
  hudText: "#eaf7ff", hudDim: "#9fc4d4", hudAmber: "#ffc845", hudRed: "#ff5a4e",
  hudGreen: "#7be495",
};

export const PLANE_LIMITS = {
  stallSpeed: 27,        // m/s, about 52 kt: below this the wing lets go
  cruiseSpeed: 58,       // m/s, about 113 kt
  maxSpeed: 108,         // m/s before the airframe complains
  rotateSpeed: 30,       // m/s to lift off
  maxRoll: 1.15,         // radians of bank the controls can hold
  maxPitch: 0.62,        // radians nose up or down
  fuelBurnPerSecond: 0.22, // percent of tank at full throttle
  gearHeight: 2.2,       // metres from belly reference to wheels
};

export const WORLD = {
  seaLevel: 0,
  meshStep: 160,         // terrain grid spacing in metres
  meshCells: 62,         // grid is meshCells x meshCells quads around the plane
  viewDistance: 15000,
};

export const GAME_TITLE = "AURORA POST";
export const GAME_SUBTITLE = "Sky Courier · Archipelago Mail Service";
