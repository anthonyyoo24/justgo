export const challengeScale = (width: number) => Math.min(width / 320, 1.2);
// Boards A5 and A6 draw at a 1.2 scale: a 356px stage around a 268 x 324 card.
export const challengeDeckStage = { height: 356 / 1.2, paddingTop: 0 } as const;
export const challengeDeckCard = {
  width: 268 / 1.2,
  height: 324 / 1.2,
  radius: 26 / 1.2,
} as const;
// The source peach panel is raster artwork. Preserve its gently uneven silhouette
// with one stable contour, rather than a rounded rectangle or randomized corners.
export const panelOutline =
  'M27 2C66 0 110 3 153 2C177 1 186 10 187 30L186 73C186 94 180 104 157 104C111 106 67 103 29 105C9 106 2 95 1 74L2 31C2 12 10 3 27 2Z';
