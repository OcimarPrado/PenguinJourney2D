/* Fase 5 */
(window.PENGUIN_LEVELS = window.PENGUIN_LEVELS || []).push(
{
  id: 5,
  name: "Penhasco da Tempestade",
  desc: "Nevasca forte, rajadas intensas e armadilhas de gelo no percurso.",
  targetHeight: 1000,
  rewardCrystals: 45,
  palette: {
    skyTop: "#090f1f",
    skyBottom: "#1e293b",
    mountainFar: "#0f172a",
    mountainNear: "#1e293b",
    aurora: "rgba(148, 163, 184, 0.18)",
    snow: "rgba(255, 255, 255, 0.85)",
    solidTop: "#f1f5f9",
    solidBody: "#334155"
  },
  gravity: 1230,
  jumpImpulse: -670,
  springImpulse: -1020,
  abyssSpeed: 31,
  windForce: 68,
  windGusty: true,
  icicleChance: 0.30,
  fishDensity: 0.48,
  snowDensity: 1.0,
  platWidthMin: 84,
  platWidthMax: 116,
  gapMin: 84,
  gapMax: 116,
  moveSpeed: 120,
  platWeights: { solid: 0.40, moving: 0.24, spring: 0.10, fragile: 0.26 }
}
);
