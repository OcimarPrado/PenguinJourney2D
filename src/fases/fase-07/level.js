/* Fase 7 */
(window.PENGUIN_LEVELS = window.PENGUIN_LEVELS || []).push(
{
  id: 7,
  name: "Aurora Boreal",
  desc: "Luzes da aurora em alta altitude com pingentes e saltos precisos.",
  targetHeight: 1300,
  rewardCrystals: 55,
  palette: {
    skyTop: "#05071f",
    skyBottom: "#171447",
    mountainFar: "#0c0a30",
    mountainNear: "#161347",
    aurora: "rgba(52, 211, 153, 0.28)",
    snow: "rgba(221, 214, 254, 0.76)",
    solidTop: "#ddd6fe",
    solidBody: "#5b21b6"
  },
  gravity: 1240,
  jumpImpulse: -680,
  springImpulse: -1045,
  abyssSpeed: 38,
  windForce: 52,
  windGusty: true,
  icicleChance: 0.34,
  fishDensity: 0.50,
  snowDensity: 0.56,
  platWidthMin: 80,
  platWidthMax: 112,
  gapMin: 86,
  gapMax: 120,
  moveSpeed: 136,
  platWeights: { solid: 0.32, moving: 0.26, spring: 0.14, fragile: 0.28 }
}
);
