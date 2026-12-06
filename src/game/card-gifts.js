const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const prefix = 'ACG1-';
export const giftBitCount = 125;
export const giftDailyLimit = 3;
export const giftUnlockLevel = 3;

function formatGift(digits) {
  return prefix + digits.match(/.{5}/g).join('-');
}

// A portable FNV-1a fingerprint of the permanent identity. A print revision or
// translation can change without invalidating a gift already in someone's album.
export function giftCodeFor({ id, characterId, formId }) {
  let hash = 0x6c62272e07bb014262b821756295c58dn;
  const identity = JSON.stringify(['ACGN gift 1', id, characterId, formId]);
  for (const byte of new TextEncoder().encode(identity)) {
    hash = BigInt.asUintN(128, (hash ^ BigInt(byte)) * ((1n << 88n) + 0x13bn));
  }
  let digits = '';
  for (let i=0; i<giftBitCount/5; i++) {
    digits = alphabet[Number(hash & 31n)] + digits;
    hash >>= 5n;
  }
  return formatGift(digits);
}

export function createGiftCatalog(cards) {
  const byCode = new Map();
  const clean = text => text.toUpperCase().replace(/[\s-]/g,'');
  for (const card of cards) {
    const code = clean(giftCodeFor(card));
    if (byCode.has(code)) throw Error('礼物卡号冲突：'+card.id);
    byCode.set(code,card);
  }
  return text => typeof text === 'string' && text.length <= 150 ? byCode.get(clean(text)) : undefined;
}

export function giftBits(code) {
  return [...code.slice(prefix.length).replace(/-/g,'')].flatMap(char => {
    const n=alphabet.indexOf(char);
    return [4,3,2,1,0].map(bit => n >> bit & 1);
  });
}

export function giftFromBits(bits) {
  if (bits.length !== giftBitCount) return null;
  let digits='';
  for (let i=0;i<bits.length;i+=5) {
    const index = bits.slice(i,i+5).reduce((n,bit) => n*2+bit,0);
    digits += alphabet[index];
  }
  return formatGift(digits);
}

export function receivedToday(save, day) {
  return save.giftDay?.day === day ? save.giftDay.count : 0;
}

export function giftRefusal(save, card, day) {
  if (save.level.lv < giftUnlockLevel) return '达到 3 级后可以收礼';
  if (!card) return '无法识别这份礼物，请使用本站的礼物码或分享图。';
  if (save.keys.includes(card.id)) return '已拥有这张卡';
  if (receivedToday(save,day) >= giftDailyLimit) return '今日礼物已领完';
  return '';
}
