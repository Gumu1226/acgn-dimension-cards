// 六维在后台名单到达后填进这个对象。开站时是空的，不挡进站。
export const pilotScores = Object.create(null);

export function installPilotScores(source) {
  Object.assign(pilotScores, source);
}
