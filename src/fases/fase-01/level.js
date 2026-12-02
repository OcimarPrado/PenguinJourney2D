/* Fase 1 */
(window.PENGUIN_LEVELS = window.PENGUIN_LEVELS || []).push(
{
  id: 1,                                                name: "Encosta Gelada",
  desc: "Subida inicial com plataformas firmes, pontes de 4 blocos vermelhos e primeiros pingentes.",
  targetHeight: 400,
  rewardCrystals: 25,
  palette: {
    skyTop: "#040b1e",
    skyBottom: "#0e2954",
    mountainFar: "#091836",
    mountainNear: "#0f274d",
    aurora: "rgba(52, 211, 153, 0.14)",
    snow: "rgba(255, 255, 255, 0.68)",
    solidTop: "#e0f2fe",
    solidBody: "#0284c7"
  },
  gravity: 1180,
  jumpImpulse: -650,
  springImpulse: -980,
  abyssSpeed: 12,
  windForce: 0,
  windGusty: false,
  icicleChance: 0.16,
  fishDensity: 0.46,
  snowDensity: 0.35,
  platWidthMin: 100,
  platWidthMax: 136,
  gapMin: 74,
  gapMax: 102,
  moveSpeed: 74,
  platWeights: { solid: 0.62, moving: 0.14, spring: 0.08, fragile: 0.16 }
}
);
