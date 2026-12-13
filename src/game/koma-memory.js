// 日常阅读独立保存。只在导出 ACGN1 时附上记录，不携带卡片、台词或时间。
import { stageStorageWrite } from './save-storage.js';

const KEY = 'acgn-first-test-v1-koma-v1';
const STORY = 2, FINALE = 19;
const validScene = id => Number.isInteger(id) && id >= 1 && id <= FINALE;
const validChoice = index => index === 0 || index === 1;
const empty = () => ({ visited: false, choices: {}, opened: false });

function parseRecord(value, legacy = false) {
  const { story, visited, choices, opened } = value;
  if ((story !== STORY && !(legacy && story === undefined)) ||
      typeof visited !== 'boolean' || typeof opened !== 'boolean' ||
      !choices || typeof choices !== 'object' || Array.isArray(choices) ||
      Object.entries(choices).some(([id, index]) => !validScene(+id) || String(+id) !== id ||
        !(validChoice(index) || (story === STORY && index === null))) ||
      (!visited && Object.keys(choices).length) || (opened && !Object.hasOwn(choices, FINALE))) {
    throw Error('Invalid Koma memory');
  }
  // 早期试读稿的选项含义已变。保留已读和拆包，用 null 表示还没在新稿中选过。
  const copy = { ...choices };
  if (story === undefined) for (const id of Object.keys(copy)) copy[id] = null;
  return { visited, choices: copy, opened };
}

function decode(raw) {
  return raw === null ? empty() : parseRecord(JSON.parse(raw), true);
}

// 只有本机旧稿可以没有版本号。显式附在存档里的损坏记录不能当成旧码略过。
export function readKomaArchive(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(k => !['story', 'visited', 'choices', 'opened'].includes(k))) {
    throw Error('Invalid Koma archive');
  }
  return { story: STORY, ...parseRecord(value) };
}

// 试读完全绕过本机记录。存储被禁用、损坏或写不进去时，保留原值，本页继续靠内存阅读。
export function createKomaMemory({ preview = false, storage } = {}) {
  let state = empty(), persistent = !preview;
  function update(change) {
    // 按需读取。同一浏览器开了两页时，先接上另一页的进度。
    if (persistent) {
      try {
        storage ??= globalThis.localStorage;
        state = decode(storage.getItem(KEY));
      } catch { persistent = false; }
    }
    if (change?.(state) && persistent) {
      try { storage.setItem(KEY, JSON.stringify({ story: STORY, ...state })); }
      catch { persistent = false; }
    }
    return { ...state, choices: { ...state.choices }, persistent };
  }
  return {
    read: () => update(),
    preview,
    get persistent() { return persistent; },
    archive() {
      if (preview) return;
      const { visited, choices, opened } = update();
      return { story: STORY, visited, choices, opened };
    },
    // 确认导入时才重新读取目标端。主档写入失败时由调用方撤销本次更改。
    stageImport(record) {
      if (preview || !record.visited) return;
      if (!persistent) throw Error('Koma memory unavailable');
      storage ??= globalThis.localStorage;
      const before = storage.getItem(KEY);
      const local = decode(before);
      let changed = !local.visited || (record.opened && !local.opened);
      for (const [id, choice] of Object.entries(record.choices)) {
        if (!Object.hasOwn(local.choices, id) || (local.choices[id] === null && validChoice(choice))) {
          local.choices[id] = choice;
          changed = true;
        }
      }
      if (!changed) return;
      const next = JSON.stringify({ story: STORY, visited: true, choices: local.choices, opened: local.opened || record.opened });
      return stageStorageWrite(storage, KEY, next, before);
    },
    visit: () => update(s => {
      if (s.visited) return false;
      s.visited = true;
      return true;
    }),
    // 只有看见回应才算读过。重看能试另一个回答，留在手记里的仍是当初那句。
    finish: (id, index) => update(s => {
      if (!validScene(id) || !validChoice(index) || validChoice(s.choices[id])) return false;
      s.visited = true;
      s.choices[id] = index;
      return true;
    }),
    openPack: () => update(s => {
      if (s.opened || !Object.hasOwn(s.choices, FINALE)) return false;
      s.opened = true;
      return true;
    }),
  };
}

// 只在主页被主动点到时，接一句已读场景里的话。索引与 koma-story.js 的两项选择一致。
// 这里只用幕号和首次选择，首页不加载整本剧场。
const ECHOES = {
  1: ['咚、咚。听出来了！这回换我先敲。', '再叫一遍全名？我想再得意一回。'],
  2: ['问号底下那颗雀斑……挑左边的吧！', '今天特意翘高了点。远远就认得我吧？'],
  3: ['我出名了你也照样第一个看！', '你写书签的时候，我可真的闭眼了！'],
  4: ['这回我忍了六秒！有进步吧？', '一、二……瞧，这次没抢跑！'],
  5: ['小包今天看摊，我负责陪你玩。', '我照过镜子啦，鼻子还挺翘的嘛！'],
  6: ['风扇开一档。来，检查一下我的发型！', '白间——哎，后两个字该你啦！'],
  7: ['你挥手那一下，我也想画大一点。', '那张笑脸我画好啦。虎牙也画上了！'],
  8: ['你说最后那招帅。我练了好久呢！', '我回头先看你。嘿，没眨眼吧？'],
  9: ['咬半根冰棒的本事，还是你厉害。', '慢慢吃冰棒，先给手肘垫张纸！'],
  10: ['我刚才试过了，脸还能鼓得更圆！', '这回我光明正大地按。再来一局？'],
  11: ['横线竖着能过门。你当年在就好了！', '鞋尖往坑里一比，瞧！正合适。'],
  12: ['名字写这么大，隔条街都认得我啦！', '可玛在吗？在！我自己先练一遍。'],
  13: ['这圈也等我挥手吗？那我挥两只！', '旁边那匹木马给你。咱俩挨着坐。'],
  14: ['上回你陪我坐着，我心里松快多了。', '咚、咚。嗯，我也听见你了。'],
  15: ['就该听你的躲一躲，雨滴正中鼻尖！', '我一脚踩出三盏灯，换你来试试？'],
  16: ['你再叫我一声？这回等你叫完再答。', '签名旁边那颗小虎牙，只送你。'],
  17: ['一翻到书签背面，我就忍不住笑。', '咚、咚。要不是你提醒，我还真忘了。'],
  18: ['按纸角的那只手，我画了三遍呢。', '头排靠我这边坐。想看你读到哪儿笑。'],
  19: ['头排的，请过目！这次没结巴吧？', '再叫一声老师嘛。笔都拿好啦！'],
};

export function komaEcho({ choices, opened }) {
  const id = Math.max(0, ...Object.keys(choices).filter(k => validChoice(choices[k])));
  if (opened && id === FINALE) return ['刚才读到哪儿笑了？我也想看。', '老师在！下一页……先让我擦干笔。'][choices[id]];
  return ECHOES[id]?.[choices[id]] ?? '';
}
