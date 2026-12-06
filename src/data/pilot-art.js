// A permanent card ID has one published pair. Both the album and the game use these files.
export function pilotPrint(id, side = 'front', revision = 1) {
  const version = revision > 1 ? '?v=' + revision : '';
  return './assets/card-prints/' + id + '/' + side + '.png' + version;
}
