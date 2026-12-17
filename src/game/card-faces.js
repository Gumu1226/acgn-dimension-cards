import { pilotPrint } from '../data/pilot-art.js';
import { pilotScores } from '../data/pilot-score-store.js';
import { printAttribute } from './print-media.js';

export const escape = value => String(value ?? '').replace(/[&<>"']/g, ch =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

export const scoreAxes = ['战力', '智略', '共情', '人气', '幸运', '魅力'];
const labels = [[150,14], [256,62], [256,151], [150,221], [44,151], [44,62]];

export function formatAxisValue(axis, value) {
  return axis === '人气' ? value.toFixed(2) : String(value);
}

export function scoreSummary(card) {
  const scores = pilotScores[card.id];
  if (!scores) return '六维还在下载';
  return scoreAxes.map(axis => axis + ' ' + formatAxisValue(axis, scores[axis])).join('，');
}

function plotPoint(index, fraction) {
  const radians = (-90 + 60 * index) * Math.PI / 180;
  return [150 + 77 * Math.cos(radians) * fraction, 122 + 77 * Math.sin(radians) * fraction];
}

function radar(card) {
  const scores = pilotScores[card.id];
  const rings = [.25,.5,.75,1].map(fraction => {
    const points = scoreAxes.map((_, i) => plotPoint(i, fraction).join(',')).join(' ');
    return `<polygon points="${points}" fill="none" stroke="${fraction === 1 ? '#a4b4a2' : '#ccd3c1'}"/>`;
  });
  const spokes = scoreAxes.map((_, i) => {
    const [x,y] = plotPoint(i, 1);
    return `<line x1="150" y1="122" x2="${x}" y2="${y}" stroke="#bdc8b9" stroke-width=".9"/>`;
  });
  const points = scoreAxes.map((axis, i) => plotPoint(i, scores[axis] / 100));
  const shape = `<polygon class="score-shape" points="${points.map(p => p.join(',')).join(' ')}" fill="#468d76" fill-opacity=".18" stroke="#286a56" stroke-width="1.8" stroke-linejoin="round"/>`;
  const values = scoreAxes.map((axis, i) => {
    const [x,y] = points[i], [lx,ly] = labels[i];
    return `<circle cx="${x}" cy="${y}" r="3.2" fill="#23614f" stroke="#f8f6eb" stroke-width="1"/>
      <text x="${lx}" y="${ly}" text-anchor="middle" class="axis-name">${axis}</text>
      <text x="${lx}" y="${ly+20}" text-anchor="middle" class="axis-value">${formatAxisValue(axis, scores[axis])}</text>`;
  });
  return `<svg viewBox="0 0 300 250" role="img" aria-label="${escape(scoreSummary(card))}">${rings.join('')}${spokes.join('')}${shape}${values.join('')}</svg>`;
}

export function cardFaces(card, prepared = false) {
  const summary = pilotScores[card.id] ? scoreSummary(card) : '';
  const faces = ['front','back'].map((side, index) => {
    const label = index ? (summary ? '卡背，'+summary : '卡背') : card.rarity+' 正面'+(card.art?.alt ? '，'+card.art.alt : '');
    const source = prepared ? '' : printAttribute(pilotPrint(card.id,side,card.printRevision));
    return `<span class="face ready-print pc-${side}" aria-hidden="${Boolean(index)}"><img class="original-face" draggable="false" ${source} alt="${escape(card.name+' · '+label)}"></span>`;
  }).join('');
  return `<span class="pc-turner">${faces}</span>`;
}

// 天赋只印名称，放在六维图下方；没有天赋时整行不出现。
function talentRow(talents) {
  if (!talents?.length) return '';
  return '<span class="talents"><strong>天赋</strong><span class="talent-list">'
    + talents.map(t => '<span class="talent">' + escape(t) + '</span>').join('') + '</span></span>';
}

// Production of a new print uses the same v1.4 windows and archived dossier.
// Existing finished pairs are looked up before this renderer is called.
export function composeCard(card, work, cropUrl) {
  const sample = card.printedSample, art = card.art;
  const grade = card.rarity, scene = grade === 'SSR' || grade === 'UR';
  const collab = art.page.includes('project-voltage.jp');
  const badge = `<i aria-hidden="true"></i>${grade}`;
  const name = escape(card.name), long = card.name.length > 12, mid = !long && card.name.length > 7 ? (card.name.length > 9 ? ' mid-name wide-name' : ' mid-name') : '';
  const workLabel = card.printWorkLabel ?? work.short;
  const displayWork = sample?.workLabel ?? (collab ? '宝可梦 × 初音未来 Project VOLTAGE' : workLabel);
  const edition = sample?.nameplate ?? art.edition;
  const caption = `<span class="front-caption${long?' caption-long':card.name.length>=7?' caption-medium':''}"><span class="name-line"><span class="front-name">${name}</span><span class="card-form">${escape(edition)}</span>${scene?'<span class="grade">'+badge+'</span>':''}</span><span class="work-label">${escape(displayWork)}</span></span>`;
  const url = cropUrl;
  const picture = url ? `<img class="window-art" draggable="false" src="${escape(url)}" alt="${escape(art.alt)}">` : `<span class="awaiting-art">${escape(art.title)}</span>`;
  const frame = scene ? 'scene-window' : 'art-field';
  const observation = sample?.observation ?? [workLabel,work.year,'通常形象'].filter(Boolean).join(' · ');
  return `<span class="face front pc-front" aria-label="正面"><span class="face-frame ${scene?'scene-frame':''}">
    <span class="${frame}${url?'':' pending-art'}">${picture}</span>${scene?'':'<span class="front-top"><span class="grade">'+badge+'</span></span>'}${caption}</span></span>
    <span class="face back pc-back" hidden aria-label="背面"><span class="face-frame dossier">
    <span class="back-header"><span class="person-id">次元图鉴　/　人物 ${escape(card.bgmId)}</span><span class="back-grade">${badge}</span></span>
    <span class="back-name${long?' long-name':mid}">${name}</span><span class="observation">${escape(observation)}</span>
    <span class="chart-heading"><strong>角色六维</strong><small>0 — 100</small></span><span class="chart">${radar(card)}</span>${talentRow(card.talents)}
    <span class="back-caption"><strong>${escape(sample?.title ?? card.title)}</strong><span>${escape(sample?.caption ?? card.description)}</span></span>
    <span class="imprint">${escape(sample?.imprint ?? art.credit)}</span></span></span>`;
}
