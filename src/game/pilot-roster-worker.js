// 仅在网络版完整名单下载失败后启动。只传数据，页面收到后结束这个 worker。
// 动态加载，子文件再次断网时也把失败交回页面处理。
Promise.all([import('../data/pilot.js'), import('../data/pilot-scores.js')]).then(
  ([{pilotCards, pilotWorks}, {pilotScores}]) => self.postMessage([{pilotCards, pilotWorks}, {pilotScores}]),
  () => self.postMessage(null),
);
