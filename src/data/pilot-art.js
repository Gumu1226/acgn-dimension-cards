// A permanent card ID has one published pair. Both the album and the game use these files.
export function pilotPrint(id, side = 'front') {
  return './assets/card-prints/' + id + '/' + side + '.png';
}
