/* Fase 8 */
(window.PENGUIN_LEVELS = window.PENGUIN_LEVELS || []).push(
{
  id: 8,
  name: "Pico das Avalanches",
  desc: "Encosta perigosa com blocos vermelhos, pingentes e rajadas fortes.",
  targetHeight: 1450,
  rewardCrystals: 60,
  palette: {
    skyTop: "#081226",
    skyBottom: "#162d4c",
    mountainFar: "#0b1a33",
    mountainNear: "#13294a",
    aurora: "rgba(56, 189, 248, 0.18)",
    snow: "rgba(255, 255, 255, 0.84)",
    solidTop: "#e0f2fe",
    solidBody: "#1e40af"
  },
  gravity: 1260,
  jumpImpulse: -685,
  springImpulse: -1050,
  abyssSpeed: 42,
  windForce: 62,
  windGusty: true,
  icicleChance: 0.36,
  fishDensity: 0.52,
  snowDensity: 0.76,
  platWidthMin: 78,
  platWidthMax: 110,
  gapMin: 88,
  gapMax: 122,
  moveSpeed: 144,
  platWeights: { solid: 0.28, moving: 0.26, spring: 0.12, fragile: 0.34 }
}
);
