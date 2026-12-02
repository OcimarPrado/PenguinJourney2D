/* Fase 2 */
(window.PENGUIN_LEVELS = window.PENGUIN_LEVELS || []).push(
{
  id: 2,
  name: "Geleira Azul",
  desc: "Plataformas móveis, blocos vermelhos e pingentes sobre vales glaciais.",
  targetHeight: 550,
  rewardCrystals: 30,
  palette: {
    skyTop: "#031029",
    skyBottom: "#0c356a",
    mountainFar: "#071c40",
    mountainNear: "#0b2c5e",
    aurora: "rgba(56, 189, 248, 0.17)",
    snow: "rgba(224, 242, 254, 0.72)",
    solidTop: "#bae6fd",
    solidBody: "#0369a1"
  },
  gravity: 1200,
  jumpImpulse: -655,
  springImpulse: -990,
  abyssSpeed: 17,
  windForce: 0,
  windGusty: false,
  icicleChance: 0.22,
  fishDensity: 0.46,
  snowDensity: 0.42,
  platWidthMin: 94,
  platWidthMax: 128,
  gapMin: 78,
  gapMax: 108,
  moveSpeed: 94,
  platWeights: { solid: 0.46, moving: 0.26, spring: 0.08, fragile: 0.20 }
}
);
