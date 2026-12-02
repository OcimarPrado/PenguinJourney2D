/* Fase 4 */
(window.PENGUIN_LEVELS = window.PENGUIN_LEVELS || []).push(
{
  id: 4,
  name: "Cavernas de Cristal",
  desc: "Gêiseres cristalinos e estacas de gelo nas cavernas iluminadas.",
  targetHeight: 850,
  rewardCrystals: 40,
  palette: {
    skyTop: "#04081c",
    skyBottom: "#112d4e",
    mountainFar: "#081733",
    mountainNear: "#0e2647",
    aurora: "rgba(45, 212, 191, 0.24)",
    snow: "rgba(153, 246, 228, 0.68)",
    solidTop: "#99f6e4",
    solidBody: "#0f766e"
  },
  gravity: 1220,
  jumpImpulse: -665,
  springImpulse: -1040,
  abyssSpeed: 26,
  windForce: 28,
  windGusty: false,
  icicleChance: 0.28,
  fishDensity: 0.48,
  snowDensity: 0.34,
  platWidthMin: 88,
  platWidthMax: 120,
  gapMin: 82,
  gapMax: 115,
  moveSpeed: 112,
  platWeights: { solid: 0.38, moving: 0.18, spring: 0.22, fragile: 0.22 }
}
);
