/* Fase 3 */
(window.PENGUIN_LEVELS = window.PENGUIN_LEVELS || []).push(
{
  id: 3,
  name: "Fendas do Vento",
  desc: "Rajadas de vento laterais com aviso prévio, pingentes e pontes de 4 blocos.",
  targetHeight: 700,
  rewardCrystals: 35,
  palette: {
    skyTop: "#071329",
    skyBottom: "#163a5f",
    mountainFar: "#0b1f3a",
    mountainNear: "#132f52",
    aurora: "rgba(125, 211, 252, 0.15)",
    snow: "rgba(241, 245, 249, 0.75)",
    solidTop: "#e0f2fe",
    solidBody: "#1d4ed8"
  },
  gravity: 1210,
  jumpImpulse: -660,
  springImpulse: -1000,
  abyssSpeed: 22,
  windForce: 54,
  windGusty: true,
  icicleChance: 0.25,
  fishDensity: 0.46,
  snowDensity: 0.56,
  platWidthMin: 90,
  platWidthMax: 124,
  gapMin: 80,
  gapMax: 112,
  moveSpeed: 104,
  platWeights: { solid: 0.40, moving: 0.20, spring: 0.10, fragile: 0.30 }
}
);
