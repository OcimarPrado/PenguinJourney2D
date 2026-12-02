/* Fase 6 */
(window.PENGUIN_LEVELS = window.PENGUIN_LEVELS || []).push(
{
  id: 6,
  name: "Crepúsculo Polar",
  desc: "Céu alaranjado-violeta com pontes de 4 blocos e correntes de ar.",
  targetHeight: 1150,
  rewardCrystals: 50,
  palette: {
    skyTop: "#140826",
    skyBottom: "#4c1d4b",
    mountainFar: "#230d38",
    mountainNear: "#36144a",
    aurora: "rgba(251, 146, 60, 0.20)",
    snow: "rgba(254, 215, 170, 0.72)",
    solidTop: "#fed7aa",
    solidBody: "#9a3412"
  },
  gravity: 1240,
  jumpImpulse: -675,
  springImpulse: -1030,
  abyssSpeed: 35,
  windForce: 46,
  windGusty: true,
  icicleChance: 0.32,
  fishDensity: 0.50,
  snowDensity: 0.48,
  platWidthMin: 82,
  platWidthMax: 114,
  gapMin: 85,
  gapMax: 118,
  moveSpeed: 128,
  platWeights: { solid: 0.34, moving: 0.26, spring: 0.12, fragile: 0.28 }
}
);
