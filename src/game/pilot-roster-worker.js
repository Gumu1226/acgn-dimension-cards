// 新的模块环境只读取本次重试的评分或资料分表，由主线程校验再安装。
import { readPart } from './pilot-roster-parts.js';

self.onmessage = async event => {
  try { self.postMessage(await readPart(event.data)); }
  catch { self.postMessage(null); }
};
