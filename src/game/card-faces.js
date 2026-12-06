import { pilotPrint } from '../data/pilot-art.js';

export const escape = value => String(value ?? '').replace(/[&<>"']/g, ch =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

const axes = ['战力', '智略', '共情', '人气', '幸运', '魅力'];
const labels = [[150,13], [256,58], [256,155], [150,216], [44,155], [44,58]];
const ink = { 已核: '#1d6a58', 估算: '#915532', 基准: '#63716b', 区间: '#806339' };

function printedAxes(card) {
  if (card.printedSample) return card.printedSample.axes;
  return axes.map(axis => {
    if (axis === '人气') return { axis, state: '已核', value: Number(card.popularity.toFixed(2)) };
    const range = card.axisEvidence?.[axis]?.range;
    return range ? { axis, state: '区间', range } : { axis, state: '待考', value: null };
  });
}

function plotPoint(index, fraction) {
  const radians = (-90 + 60 * index) * Math.PI / 180;
  return [150 + 72 * Math.cos(radians) * fraction, 123 + 72 * Math.sin(radians) * fraction];
}

function radar(values) {
  const outline = fraction => values.map((_, i) => plotPoint(i, fraction).join(',')).join(' ');
  const grid = [.25,.5,.75,1].map(n => `<polygon points="${outline(n)}" fill="none" stroke="${n === 1 ? '#a4b4a2' : '#ccd3c1'}"/>`);
  const dots = values.map((a, i) => Number.isFinite(a.value) ? plotPoint(i, a.value / 100) : null);
  values.forEach((_, i) => {
    const [x,y] = plotPoint(i,1);
    grid.push(`<line x1="150" y1="123" x2="${x}" y2="${y}" stroke="#bdc8b9" stroke-width=".9"/>`);
  });
  if (dots.every(Boolean)) grid.push(`<polygon points="${dots.map(p=>p.join(',')).join(' ')}" fill="#658878" fill-opacity=".09"/>`);
  values.forEach(({ axis, state, value, range }, i) => {
    const [lx, ly] = labels[i], dot = dots[i], next = dots[(i+1)%6];
    if (dot && next) grid.push(`<line x1="${dot[0]}" y1="${dot[1]}" x2="${next[0]}" y2="${next[1]}" stroke="#667f70" stroke-width="1.55" stroke-dasharray="3 3"/>`);
    if (range) {
      const [lower,upper] = range.map(n => plotPoint(i,n/100));
      grid.push(`<line class="interval" x1="${lower[0]}" y1="${lower[1]}" x2="${upper[0]}" y2="${upper[1]}"/>`);
    } else if (dot) {
      const [x,y] = dot;
      grid.push(state === '估算' ? `<path d="M${x} ${y-3.8}l3.8 3.8 -3.8 3.8 -3.8 -3.8z" fill="#f3d8b5" stroke="${ink[state]}"/>` :
        `<circle cx="${x}" cy="${y}" r="3.4" fill="${state==='基准'?'#faf8ed':ink[state]}" stroke="${ink[state]}" stroke-width="1.8"/>`);
    }
    grid.push(`<text x="${lx}" y="${ly}" text-anchor="middle" class="axis-name">${axis}</text>`);
    if (dot || range) {
      grid.push(`<text x="${lx}" y="${ly+20}" text-anchor="middle" class="axis-value">${range ? range.join('–') : value}</text><text x="${lx}" y="${ly+34}" text-anchor="middle" class="axis-state" fill="${ink[state]}">${state}</text>`);
    } else {
      grid.push(`<text x="${lx}" y="${ly+21}" text-anchor="middle" class="no-value">${state}</text><rect x="${lx-3}" y="${ly+28}" width="6" height="6" rx=".8" fill="#9a9e98"/>`);
    }
  });
  return `<svg viewBox="0 0 300 254" role="img" aria-label="${escape(summary(values))}">${grid.join('')}</svg>`;
}

function summary(values) {
  return values.map(a => [a.axis, a.range?.join('–') ?? a.value, a.state].filter(v=>v!=null).join(' ')).join('，');
}

export function cardFaces(card) {
  const values = printedAxes(card);
  const faces = ['front','back'].map((side, index) => {
    const label = index ? '卡背，'+summary(values) : card.rarity+' 正面，'+card.art.alt;
    return `<span class="face ready-print pc-${side}" aria-hidden="${Boolean(index)}"><img class="original-face" draggable="false" src="${escape(pilotPrint(card.id,side,card.printRevision))}" alt="${escape(card.name+' · '+label)}"></span>`;
  }).join('');
  return `<span class="pc-turner">${faces}</span>`;
}

// Production of a new print uses the same v1.4 windows and archived dossier.
// Existing finished pairs are looked up before this renderer is called.
export function composeCard(card, work, cropUrl) {
  const sample = card.printedSample, art = card.art;
  const values = printedAxes(card);
  const grade = card.rarity, scene = grade === 'SSR' || grade === 'UR';
  const collab = art.page.includes('project-voltage.jp');
  const badge = `<i aria-hidden="true"></i>${grade}${sample?'<small>试评</small>':''}`;
  const name = escape(card.name), long = card.name.length > 12;
  const displayWork = sample?.workLabel ?? (collab ? '宝可梦 × 初音未来 Project VOLTAGE' : work.short);
  const edition = sample?.nameplate ?? art.edition;
  const caption = `<span class="front-caption${long?' caption-long':card.name.length>=7?' caption-medium':''}"><span class="name-line"><span class="front-name">${name}</span><span class="card-form">${escape(edition)}</span>${scene?'<span class="grade">'+badge+'</span>':''}</span><span class="work-label">${escape(displayWork)}</span></span>`;
  const url = cropUrl;
  const picture = url ? `<img class="window-art" draggable="false" src="${escape(url)}" alt="${escape(art.alt)}">` : `<span class="awaiting-art">${escape(art.title)}</span>`;
  const frame = scene ? 'scene-window' : 'art-field';
  const observation = sample?.observation ?? work.short+' · '+work.year+' · 通常形象';
  return `<span class="face front pc-front" aria-label="正面"><span class="face-frame ${scene?'scene-frame':''}">
    <span class="${frame}${url?'':' pending-art'}">${picture}</span>${scene?'':'<span class="front-top"><span class="grade">'+badge+'</span></span>'}${caption}</span></span>
    <span class="face back pc-back" hidden aria-label="背面"><span class="face-frame dossier">
    <span class="back-header"><span class="person-id">次元图鉴　/　人物 ${escape(card.bgmId)}</span><span class="back-grade">${badge}</span></span>
    <span class="back-name${long?' long-name':''}">${name}</span><span class="observation">${escape(observation)}</span>
    <span class="chart-heading"><strong>角色六维</strong><small>0 — 100</small></span><span class="chart">${radar(values)}</span>
    <span class="back-caption"><strong>${escape(sample?.title ?? card.title)}</strong><span>${escape(sample?.caption ?? card.description)}</span></span>
    <span class="imprint">${escape(sample?.imprint ?? art.credit)}</span></span></span>`;
}
