/* Fase 10 */
(window.PENGUIN_LEVELS = window.PENGUIN_LEVELS || []).push(
{
  id: 10,
  name: "Cume Celestial",
  desc: "Uma foca-leopardo de presas e garras persegue você! Familiares jogam gelo nela para ajudar!",
  targetHeight: 2000,
  rewardCrystals: 100,
  hasSealBoss: true,
  palette: {
    skyTop: "#090418",
    skyBottom: "#2b123d",
    mountainFar: "#150829",
    mountainNear: "#240e3d",
    aurora: "rgba(250, 204, 21, 0.25)",
    snow: "rgba(254, 240, 138, 0.82)",
    solidTop: "#fef08a",
    solidBody: "#854d0e"
  },
  gravity: 1220,
  jumpImpulse: -685,
  springImpulse: -1060,
  abyssSpeed: 42,
  windForce: 58,
  windGusty: true,
  icicleChance: 0.30,
  fishDensity: 0.56,
  snowDensity: 0.82,
  platWidthMin: 76,
  platWidthMax: 106,
  gapMin: 88,
  gapMax: 122,
  moveSpeed: 154,
  platWeights: { solid: 0.28, moving: 0.28, spring: 0.16, fragile: 0.28 }
}
);
