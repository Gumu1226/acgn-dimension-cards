// All coordinates are in the wrapper's 104 × 150 print area, shared by WebGL and thumbnails.
// Each plate has a base colour, shadow, paper and spot ink.
const plates = {
  acgn:        ['#348783','#17484d','#f3efce','#f3b273'],
  acgnRare:    ['#5268a8','#28365e','#eef2ff','#96e1d8'],
  acgnTen:     ['#725889','#3e304f','#fff0d4','#edac8e'],
  acgnStar:    ['#626898','#302f5b','#fff1cf','#c4afe6'],
  acgnSSR:     ['#a66b35','#553517','#fff1bf','#eac57c'],
  acgnPremium: ['#615581','#312b56','#faf3e2','#8cd3c8'],
  acgnAnime:   ['#b3534c','#612e37','#fff0cb','#f5b16c'],
  acgnGame:    ['#39778b','#164452','#eaf7e3','#93dcad'],
  acgnManga:   ['#545968','#262b3b','#fcf1d8','#f29881'],
  acgnNovel:   ['#8c5874','#4b314e','#f9ebd6','#ebb293'],
  acgnTales:   ['#368477','#1a4947','#fff0c9','#e7bd76'],
  acgnClass:   ['#586e53','#273e3b','#fff1aa','#ecb856'],
};

// Paper forms the silhouette. Spot ink and knockout lines describe details inside it.
const symbols = {
  acgn: {
    paper:'M-22 -13 L-8 -21 L1 1 L-13 11 Z M-13 -19 L4 -22 L9 2 L-8 6 Z M-6 -14 H16 L20 -10 V19 H-6 Z',
    spot:'M7 -8 L10 -1 L16 2 L10 5 L7 12 L4 5 L-2 2 L4 -1 Z',
    line:'M-2 15 H14',
  },
  acgnRare: {
    paper:'M-25 -6 L-14 -17 H13 L25 -6 L0 21 Z',
    spot:'M-11 -5 L0 -15 L11 -5 L0 17 Z',
    line:'M-24 -6 H24 M-13 -16 L-10 -6 L0 20 L10 -6 L13 -16 M-10 -6 L0 -16 L10 -6',
  },
  acgnTen: {
    paper:'M-26 -5 L-17 -13 L-4 7 L-12 14 Z M-22 -12 L-11 -18 L-3 6 L-11 11 Z M-15 -19 L-3 -22 L0 5 L-9 9 Z M-6 -21 H6 V5 H-6 Z M3 -21 L15 -18 L7 7 L-2 5 Z M11 -17 L22 -11 L10 12 L2 8 Z M18 -12 L27 -4 L14 15 L6 10 Z',
    spot:'M-19 6 Q0 -2 20 6 L18 21 H-17 Z',
    line:'M-19 -11 L-11 2 M-12 -17 L-6 1 M-4 -20 L-1 -1 M4 -20 L4 -1 M13 -17 L9 1 M20 -11 L14 3',
  },
  acgnStar: {
    paper:'M0 -24 L5 -8 L16 -16 L9 -5 L25 0 L9 5 L16 16 L5 9 L0 24 L-5 9 L-16 16 L-9 5 L-25 0 L-9 -5 L-16 -16 L-5 -8 Z',
    spot:'M0 -14 L4 -3 L13 0 L3 4 L0 15 L-3 4 L-13 0 L-4 -3 Z',
    line:'M0 -9 L0 9 M-7 0 H7',
  },
  acgnSSR: {
    paper:'M-27 -15 L-8 -9 L0 -14 L8 -9 L27 -15 L24 -5 L15 0 L21 -1 L16 6 L9 9 L0 21 L-9 9 L-16 6 L-21 -1 L-15 0 L-24 -5 Z',
    spot:'M0 -8 L8 0 L0 13 L-8 0 Z',
    line:'M-22 -10 L-10 -5 M22 -10 L10 -5 M-17 -1 L-9 3 M17 -1 L9 3 M0 -4 V7',
  },
  acgnPremium: {
    paper:'M-25 -12 L-12 -2 L0 -21 L12 -2 L25 -12 L18 13 H-18 Z M-18 16 H18 V21 H-18 Z',
    spot:'M0 -10 L8 0 L0 10 L-8 0 Z M-18 -4 L-13 1 L-16 5 Z M18 -4 L13 1 L16 5 Z',
    line:'M-14 10 H-8 M8 10 H14',
  },
  acgnAnime: {
    paper:'M-24 -10 L17 -23 L20 -15 L-21 -2 Z M-21 0 H22 V19 Q22 21 19 21 H-18 Q-21 21 -21 18 Z',
    spot:'M-20 -10 L-14 -12 L-10 -6 L-16 -4 Z M-7 -14 L0 -16 L4 -10 L-3 -8 Z M7 -19 L14 -21 L18 -15 L11 -12 Z M-3 5 L9 11 L-3 17 Z',
    line:'M-16 5 V16 M17 5 V16',
  },
  acgnGame: {
    paper:'M-23 -1 Q-20 -17 -10 -15 L-3 -12 H3 L10 -15 Q20 -17 23 -1 L26 12 Q27 22 20 20 Q16 19 10 10 H-10 Q-17 20 -21 20 Q-28 19 -26 11 Z',
    spot:'M-14 -8 H-10 V-4 H-6 V0 H-10 V4 H-14 V0 H-18 V-4 H-14 Z M11 -6 A2.8 2.8 0 1 0 16.6 -6 A2.8 2.8 0 1 0 11 -6 M6 1 A2.8 2.8 0 1 0 11.6 1 A2.8 2.8 0 1 0 6 1',
    line:'M-3 6 H3',
  },
  acgnManga: {
    paper:'M-22 -20 H19 V20 H-22 Z',
    spot:'M-18 -15 H4 L-2 -2 H-18 Z M8 -15 H15 V-8 L1 0 Z M-18 3 H-6 L-17 15 H-18 Z M-11 15 L-1 4 L9 1 L4 7 Z',
    line:'M-17 -8 H-7 M-17 -5 H-11 M-18 0 L3 0',
    detail:'M0 17 L5 7 L18 -7 L23 -2 L10 12 Z M18 -7 L21 -10 Q23 -12 25 -9 L26 -8 Q27 -6 24 -3 L23 -2 Z',
  },
  acgnNovel: {
    paper:'M-26 -14 Q-12 -18 -2 -10 V19 Q-13 11 -26 14 Z M1 -10 Q12 -19 25 -20 V9 Q11 10 1 19 Z',
    spot:'M13 -17 L19 -19 V-4 L16 -5 L13 -1 Z',
    line:'M-21 -8 Q-12 -10 -6 -5 M-21 -2 Q-12 -4 -6 1 M-21 4 Q-12 2 -6 7 M5 -4 L10 -7 M5 3 L16 -2',
  },
  acgnTales: {
    paper:'M-23 -22 L-13 -18 L12 7 L16 3 L19 6 L14 11 L23 19 L19 23 L10 14 L5 19 L2 16 L7 12 L-17 -13 Z M23 -22 L17 -13 L9 -4 L4 -9 L13 -18 Z M-4 8 L-11 15 L-6 19 L-3 16 L-7 12 L0 5 L-4 1 L-12 8 L-16 4 L-19 7 L-14 12 L-23 20 L-19 24 L-11 15 Z',
    spot:'M0 -20 L5 -14 L0 -8 L-5 -14 Z',
    line:'M-16 -15 L8 9 M16 -15 L10 -9',
  },
  acgnClass: {
    paper:'M-26 -15 L0 -24 L26 -15 L0 -6 Z M-17 -6 Q0 2 17 -6 Q22 13 7 19 Q-1 22 -11 17 Q-20 10 -17 -6 Z',
    spot:'M20 -11 L23 -12 V1 L25 7 H19 L21 1 Z',
    line:'M-10 7 Q0 17 10 7 M-8 2 H-6 M6 2 H8',
  },
};

function fillPath(ctx, path, colour) {
  if (!path) return;
  ctx.fillStyle = colour;
  ctx.fill(new Path2D(path));
}

export function paintPilotCover(ctx, id, title, size, back) {
  const rareMedium = id.endsWith('Rare') && id !== 'acgnRare';
  const family = rareMedium ? id.slice(0,-4) : id;
  const [base, shadow, paper, spot] = plates[family];
  const symbol = symbols[family];
  ctx.save();
  const field = ctx.createLinearGradient(0,0,92,150);
  field.addColorStop(0,base); field.addColorStop(.58,shadow); field.addColorStop(1,base);
  ctx.fillStyle=field; ctx.fillRect(0,0,104,150);
  if(id==='acgnSSR') {
    ctx.save(); ctx.globalAlpha=.2;
    fillPath(ctx,'M9 18 H16 L49 86 Z M28 17 H32 L50 82 Z M76 17 H72 L54 82 Z M95 18 H88 L55 86 Z',spot);
    ctx.restore();
  } else if(id==='acgnPremium') {
    const prism=ctx.createLinearGradient(10,12,95,88);
    prism.addColorStop(0,'#90dcd6'); prism.addColorStop(.48,'#f4d59c'); prism.addColorStop(1,'#d3a7e6');
    ctx.save(); ctx.globalAlpha=.24;
    fillPath(ctx,'M6 58 L45 17 H54 L6 72 Z M21 91 L92 17 H98 V23 L34 91 Z M67 91 L98 57 V64 L75 91 Z',prism);
    ctx.restore();
  }

  // A die-cut paper field, zigzag foil edges and a dark title band stay legible at tray size.
  ctx.strokeStyle=spot; ctx.lineWidth=.65; ctx.strokeRect(5,15,94,120);
  if (rareMedium) {
    fillPath(ctx,'M6 18 H98 V72 L74 90 H6 Z',paper);
    fillPath(ctx,'M6 75 L22 60 L17 72 L6 83 Z M6 85 L21 72 L17 83 L9 90 H6 Z M78 90 L98 72 V80 L87 90 Z M90 90 L98 83 V90 Z',spot);
  } else {
    ctx.save(); ctx.globalAlpha=.17; ctx.strokeStyle=paper; ctx.lineWidth=.6;
    for(let i=0;i<4;i++) {
      const inset=i*3;
      ctx.beginPath(); ctx.moveTo(8,50+inset); ctx.lineTo(8,24+inset); ctx.lineTo(27+inset,18); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(96,61-inset); ctx.lineTo(96,83-inset); ctx.lineTo(78-inset,90); ctx.stroke();
    }
    ctx.restore();
  }
  ctx.fillStyle=rareMedium?shadow:paper; ctx.textAlign='center';
  ctx.font='700 5px system-ui,sans-serif'; ctx.fillText('A C G N',52,28);
  ctx.save(); ctx.translate(52,61);
  if (back) ctx.scale(.77,.77);
  const face=rareMedium?shadow:paper;
  fillPath(ctx,symbol.paper,face);
  fillPath(ctx,symbol.spot,rareMedium?base:spot);
  if(symbol.line) {
    ctx.strokeStyle=rareMedium?paper:shadow; ctx.lineWidth=1.6; ctx.lineCap='round'; ctx.lineJoin='round';
    ctx.stroke(new Path2D(symbol.line));
  }
  if(symbol.detail) {
    ctx.strokeStyle=shadow; ctx.lineWidth=2; ctx.stroke(new Path2D(symbol.detail));
    fillPath(ctx,symbol.detail,spot);
  }
  if(family==='acgnTen') {
    ctx.fillStyle=shadow; ctx.font='bold 17px Georgia,serif'; ctx.fillText('10',0,18);
  }
  ctx.restore();
  ctx.fillStyle=shadow; ctx.fillRect(6,92,92,40);
  ctx.fillStyle=spot; ctx.fillRect(6,92,92,1.1);
  ctx.fillStyle=paper; ctx.font='750 9px system-ui,sans-serif';
  ctx.fillText(back?'跨作品 · 角色收藏卡':title,52,105,85);
  ctx.font='600 6px system-ui,sans-serif'; ctx.fillText(back?title:size+' 张',52,116,80);
  for(const y of [2,139]) {
    for(let i=0;i<5;i++) {
      ctx.fillStyle=i%2?'#ffffff52':'#15182859';
      ctx.fillRect(0,y+i*1.8,104,.75);
    }
  }
  ctx.restore();
}
