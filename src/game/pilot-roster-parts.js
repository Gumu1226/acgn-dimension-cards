// 相对路径用字面量，单文件离线版可沿用同一套 import map。
export const detailReaders = [
  async () => (await import('../data/initial-cards.js')).initialCards,
  async () => (await import('../data/pilot-roster.js')).rosterCards,
  async () => (await import('../data/pilot-wave2.js')).waveTwoCards,
  async () => (await import('../data/pilot-wave3.js')).waveThreeCards,
  async () => (await import('../data/pilot-wave4.js')).waveFourCards,
];

export async function readPart(part) {
  if (part === 'scores') return (await import('../data/pilot-scores.js')).pilotScores;
  return detailReaders[part]();
}
