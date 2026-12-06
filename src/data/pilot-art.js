// A permanent card ID has one published pair. Both the album and the game use these files.
// The hosted build serves compressed copies and a small gallery image.
const hostedPrints = false;

export function pilotPrint(id, side = 'front', revision = 1) {
  const version = revision > 1 ? '?v=' + revision : '';
  return './assets/card-prints/' + id + '/' + side + (hostedPrints ? '.webp' : '.png') + version;
}

export function pilotThumbnailPath(id, revision = 1) {
  return pilotPrint(id, hostedPrints ? 'thumb' : 'front', revision);
}
