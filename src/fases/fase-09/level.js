/* Fase 9 */
(window.PENGUIN_LEVELS = window.PENGUIN_LEVELS || []).push(
{
  id: 9,
  name: "Estratosfera Congelada",
  desc: "Gravidade reduzida, ventos estratosféricos e armadilhas de gelo.",
  targetHeight: 1650,
  rewardCrystals: 70,
  palette: {
    skyTop: "#020410",
    skyBottom: "#0c1438",
    mountainFar: "#060b24",
    mountainNear: "#0c153d",
    aurora: "rgba(167, 139, 250, 0.25)",
    snow: "rgba(199, 210, 254, 0.78)",
    solidTop: "#c7d2fe",
    solidBody: "#3730a3"
  },
  gravity: 1040,
  jumpImpulse: -640,
  springImpulse: -990,
  abyssSpeed: 45,
  windForce: 72,
  windGusty: true,
  icicleChance: 0.38,
  fishDensity: 0.52,
  snowDensity: 0.62,
  platWidthMin: 76,
  platWidthMax: 106,
  gapMin: 94,
  gapMax: 130,
  moveSpeed: 152,
  platWeights: { solid: 0.28, moving: 0.28, spring: 0.14, fragile: 0.30 }
}
);
