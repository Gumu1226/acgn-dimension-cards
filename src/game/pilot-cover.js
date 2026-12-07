import { packScopeLines } from './pilot-packs.js';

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
  acgnAnimeRare: ['#187f94','#083e54','#fff7d7','#ff876b'],
  acgnMangaRare: ['#bc4067','#502147','#fff1c4','#61ded9'],
  acgnGameRare:  ['#564ca2','#252253','#effbc7','#adf86a'],
  acgnNovelRare: ['#9b5a61','#502944','#fff0c9','#f2c464'],
  acgnDebut:     ['#ca5948','#672b42','#fff4c7','#f9bd5e'],
  acgnTheme:     ['#337a86','#193d57','#f5eed1','#81ddd0'],
  themeEmpathy:  ['#a94c77','#512140','#fff0d9','#fab2ba'],
  themePower:    ['#ab543a','#4e2831','#fff1c6','#ffb950'],
  acgnComplete:  ['#477b63','#213f42','#fff5d6','#a8deb5'],
  acgnTales:   ['#368477','#1a4947','#fff0c9','#e7bd76'],
  acgnClass:   ['#586e53','#273e3b','#fff1aa','#ecb856'],
};

// Paper forms the silhouette. Spot ink and knockout lines describe details inside it.
const symbols = {
  acgnTen: {
    paper:'M-26 -5 L-17 -13 L-4 7 L-12 14 Z M-22 -12 L-11 -18 L-3 6 L-11 11 Z M-15 -19 L-3 -22 L0 5 L-9 9 Z M-6 -21 H6 V5 H-6 Z M3 -21 L15 -18 L7 7 L-2 5 Z M11 -17 L22 -11 L10 12 L2 8 Z M18 -12 L27 -4 L14 15 L6 10 Z',
    spot:'M-19 6 Q0 -2 20 6 L18 21 H-17 Z',
    line:'M-19 -11 L-11 2 M-12 -17 L-6 1 M-4 -20 L-1 -1 M4 -20 L4 -1 M13 -17 L9 1 M20 -11 L14 3',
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
// The alternate editions have their own silhouettes, including at inventory size.
  acgn: {
    paper:'M-24 -20 H-10 L-15 10 L-24 17 Z M24 -20 H10 L15 10 L24 17 Z M-11 18 Q-10 6 0 5 Q10 6 11 18 Z M-6 -4 A6 6 0 1 0 6 -4 A6 6 0 1 0 -6 -4',
    spot:'M-25 -22 H25 V-17 H-25 Z M-19 21 H19 L24 25 H-24 Z M11 -7 L14 -12 L17 -7 L14 -3 Z',
  },
  acgnRare: {
    paper:'M-26 -13 L-15 -19 L-8 -2 L-20 5 Z M-13 -17 L0 -21 L5 -4 L-8 0 Z M-4 -13 H15 V10 H-4 Z',
    spot:'M4 1 H13 V-7 L27 5 L13 18 V11 H4 Z M-21 11 H-11 L-8 14 H-18 Z M-19 17 H-5 L-2 20 H-15 Z',
    line:'M0 -8 H10 M0 -4 H7',
  },
  acgnStar:{
    paper:'M-24 16 L-4 -19 Q0 -25 4 -19 L24 16 Q26 21 20 21 H-20 Q-26 21 -24 16 Z',
    spot:'M2 -14 L-9 5 H-1 L-4 15 L10 -3 H2 Z',
    line:'M-18 16 H-12 M12 16 H18',
  },
  acgnSSR:{
    paper:'M-23 -20 H-11 V-16 H-19 V-8 H-23 Z M11 -20 H23 V-8 H19 V-16 H11 Z M-23 9 H-19 V17 H-11 V21 H-23 Z M19 9 H23 V21 H11 V17 H19 Z M-13 -1 H13 V15 H-13 Z',
    spot:'M-9 -1 V-8 A9 9 0 0 1 9 -8 V-1 H5 V-8 A5 5 0 0 0 -5 -8 V-1 Z',
    line:'M0 5 V10',
  },
  acgnPremium:{
    paper:'M-25 13 L-4 -18 Q-2 -21 0 -18 L12 7 L8 11 L-2 -9 L-15 10 L6 10 L9 15 H-25 Z',
    spot:'M3 -9 L21 -21 L26 -18 L7 -3 Z M7 0 L27 -4 L28 0 L9 5 Z M11 8 L26 12 L26 17 L13 13 Z',
    line:'M-27 2 L-16 2 M-27 5 L-18 5',
  },
  acgnAnimeRare:{
    paper:'M-24 -13 H21 Q24 -13 24 -10 V15 Q24 18 21 18 H-21 Q-24 18 -24 15 Z M-17 19 H17 V22 H-17 Z',
    spot:'M-19 -8 H9 V12 H-19 Z M14 -7 H19 V-4 H14 Z M14 0 H19 V3 H14 Z',
    line:'M-10 -23 L0 -14 L9 -24 M-11 -4 L0 2 L-11 8 Z',
  },
  acgnMangaRare:{
    paper:'M-20 -19 L18 -22 L22 15 L-16 20 Z M-25 -12 L-22 -12 L-19 20 L15 18 V21 L-21 24 Z',
    spot:'M-13 -13 L12 -15 L9 -8 L14 -9 L8 -3 L14 -2 L7 2 L10 8 L3 6 L-1 12 L-3 6 L-10 10 L-7 3 L-15 3 L-9 -2 Z',
    line:'M-8 15 L11 13 M-12 -9 L-17 -9 M14 4 L18 2',
  },
  acgnGameRare:{
    paper:'M-23 20 V-7 H-18 V-14 H-12 V-21 H13 V-15 H19 V-8 H24 V20 H15 V-6 H10 V-12 H-8 V-7 H-14 V20 Z',
    spot:'M-9 16 L1 5 L-4 5 L6 -7 L4 2 L10 2 L1 16 Z M-24 22 H24 V25 H-24 Z',
  },
  acgnNovelRare:{
    paper:'M-21 -15 L8 -21 L22 -15 V15 L-8 22 L-21 15 Z',
    spot:'M-18 -13 L-8 -9 L16 -15 L8 -18 Z M-6 -6 L18 -12 V13 L-6 18 Z',
    line:'M-16 -9 V12 M-2 0 L13 -4 M-2 4 L9 1',
    detail:'M6 -15 L11 -16 V-4 L8 -6 L6 -3 Z',
  },
  acgnDebut:{
    paper:'M-21 3 L-8 -2 L0 5 L8 -2 L22 3 L18 9 V18 L0 24 L-18 18 V9 Z',
    spot:'M-5 -22 H5 V-12 H13 L0 0 L-13 -12 H-5 Z',
    line:'M-18 8 L0 14 L18 8 M0 15 V21',
  },
  acgnTheme:{
    paper:'M-15 15 L-6 5 L-1 -4 L-9 0 L-16 -4 L-9 -14 L-4 -17 L-3 -23 L3 -18 L7 -20 Q22 -3 13 14 Z M-17 17 H16 L21 22 H-21 Z',
    spot:'M-8 -10 L-3 -12 L-4 -8 Z',
    line:'M5 -14 Q15 -3 9 9',
  },
  themeEmpathy:{
    paper:'M-24 -6 Q-24 -23 -11 -20 Q-4 -19 0 -11 Q6 -22 15 -20 Q28 -16 22 -3 Q18 8 0 21 Q-18 8 -24 -6 Z',
    spot:'M-21 -1 H-9 L-5 -9 L2 8 L6 -2 H21 V2 H9 L2 16 L-5 0 L-7 3 H-21 Z',
  },
  themePower:{
    paper:'M-22 15 L-16 4 L-23 5 L-10 -10 L-12 -2 L0 -24 L4 -11 L12 -20 L11 -6 L21 -12 L17 0 L24 -2 L14 16 L3 23 L-11 21 Z',
    spot:'M-7 13 L2 -4 L2 3 L10 -1 L3 14 L-3 18 Z',
  },
  acgnComplete:{
    paper:'M-25 -17 Q-12 -22 -2 -14 V21 Q-14 13 -25 15 Z M1 -14 Q13 -22 24 -18 V15 Q11 13 1 21 Z',
    spot:'M-21 -12 L-9 -11 V2 L-21 0 Z M5 -9 L20 -12 V6 L5 9 Z',
    line:'M7 -1 L11 3 L18 -6 M-21 6 L-9 8',
  },
};

function fillPath(ctx, path, colour) {
  if (!path) return;
  ctx.fillStyle = colour;
  ctx.fill(new Path2D(path));
}

const coverPattern={
  acgn:'stage',acgnRare:'speed',acgnTen:'burst',acgnStar:'hazard',acgnSSR:'frame',acgnPremium:'prism',
  acgnAnime:'stage',acgnAnimeRare:'signal',acgnManga:'speed',acgnMangaRare:'burst',
  acgnGame:'grid',acgnGameRare:'grid',acgnNovel:'frame',acgnNovelRare:'frame',
  acgnDebut:'speed',acgnTheme:'grid',themeEmpathy:'signal',themePower:'burst',acgnComplete:'frame',
};
function printField(ctx,type,colour){
  ctx.save();ctx.beginPath();ctx.rect(5,15,94,70);ctx.clip();ctx.fillStyle=ctx.strokeStyle=colour;ctx.globalAlpha=.24;
  if(type==='grid'){
    ctx.lineWidth=.55;
    for(let i=-30;i<125;i+=9){ctx.beginPath();ctx.moveTo(i,14);ctx.lineTo(i,86);ctx.moveTo(5,i);ctx.lineTo(99,i);ctx.stroke();}
  }else if(type==='frame'){
    for(let i=0;i<3;i++){ctx.lineWidth=i===1 ? .55 : 1.1;ctx.strokeRect(9+i*3,20+i*2,86-i*6,59-i*4);}
  }else if(type==='signal'){
    for(let i=0;i<8;i++){ctx.beginPath();ctx.arc(77,52,9+i*7,0,2*Math.PI);ctx.lineWidth=.8;ctx.stroke();}
  }else if(type==='burst'){
    for(let i=0;i<18;i++){ctx.save();ctx.translate(52,61);ctx.rotate(i*Math.PI/9);fillPath(ctx,'M-2 -28 L-4 -70 L2 -70 Z',colour);ctx.restore();}
  }else if(type==='prism'){
    const g=ctx.createLinearGradient(14,86,92,22);
    for(const [n,c] of [[0,'#ffbc72'],[.25,'#f7db7c'],[.48,'#71f6b0'],[.66,'#80eafa'],[.81,'#a6acff'],[1,'#ff9fc4']])g.addColorStop(n,c);
    ctx.globalAlpha=.8;fillPath(ctx,'M4 66 L72 17 H94 L6 82 Z M31 84 L98 35 V44 L43 84 Z M58 84 L98 55 V59 L64 84 Z',g);
  }else if(type==='hazard'||type==='speed'){
    for(let i=-60;i<120;i+=13)fillPath(ctx,'M'+i+' 86 l48 -70 h5 l-43 70 Z',colour);
  }else{
    fillPath(ctx,'M9 16 H24 L61 80 H28 Z M75 16 H90 L75 80 H42 Z',colour);
  }
  // A small screen-tone corner stays visible even on the narrow inventory covers.
  ctx.globalAlpha=.46;
  for(let y=27;y<74;y+=4)for(let x=9;x<21-(y-27)/5;x+=4){ctx.beginPath();ctx.arc(x,y,.7,0,2*Math.PI);ctx.fill();}
  ctx.restore();
}
export function paintPilotCover(ctx,kind,size,back=false){
  const id=kind.cover||kind.id;
  const [base,shadow,paper,spot]=plates[id],symbol=symbols[id];
  ctx.save();
  const field=ctx.createLinearGradient(4,15,97,139);
  field.addColorStop(0,base);field.addColorStop(.59,shadow);field.addColorStop(1,base);
  ctx.fillStyle=field;ctx.fillRect(0,0,104,150);
  printField(ctx,coverPattern[id],spot);
  ctx.strokeStyle=spot;ctx.lineWidth=.75;ctx.strokeRect(4,13,96,123);
  ctx.fillStyle=shadow;ctx.fillRect(6,15,92,11);
  ctx.textAlign='center';ctx.fillStyle=paper;ctx.font='800 6px system-ui,sans-serif';ctx.fillText('乱入企划！',52,23);
  ctx.save();ctx.translate(52,55);const symbolScale=back ? .87 : 1.05;ctx.scale(symbolScale,symbolScale);
  ctx.shadowColor=shadow;ctx.shadowBlur=2;ctx.shadowOffsetY=1;
  fillPath(ctx,symbol.paper,paper);ctx.shadowBlur=0;ctx.shadowOffsetY=0;
  fillPath(ctx,symbol.spot,spot);
  if(symbol.line){ctx.strokeStyle=shadow;ctx.lineWidth=1.6;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke(new Path2D(symbol.line));}
  if(symbol.detail){ctx.strokeStyle=shadow;ctx.lineWidth=2;ctx.stroke(new Path2D(symbol.detail));fillPath(ctx,symbol.detail,spot);}
  if(id==='acgnTen'){ctx.fillStyle=shadow;ctx.font='bold 15px Georgia,serif';ctx.fillText('10',0,17);}
  ctx.restore();
  fillPath(ctx,'M5 88 L41 83 H99 V135 H5 Z',paper);
  fillPath(ctx,'M5 86 L41 81 H99 V84 H41 L5 90 Z',spot);
  ctx.fillStyle=shadow;ctx.font='850 11px system-ui,sans-serif';ctx.fillText(kind.name,52,101,88);
  ctx.font='750 7.6px system-ui,sans-serif';
  const special=['acgnDebut','acgnTheme','acgnComplete'].includes(kind.id);
  ctx.fillText(size+' 张 · '+(special?kind.range:kind.scope),52,113,89);
  const lines=special?packScopeLines(kind):[kind.range];
  ctx.font='700 7px system-ui,sans-serif';lines.forEach((line,i)=>ctx.fillText(line,52,124+i*8,90));
  for(const y of [2,139])for(let i=0;i<5;i++){ctx.fillStyle=i%2?'#ffffff52':'#15182859';ctx.fillRect(0,y+i*1.8,104,.75);}
  ctx.restore();
}
export function renderPilotWrapper(canvas,kind,size){
  // Same press plate as the 3D pouch, independent of device pixel ratio.
  canvas.width=208;canvas.height=300;
  const ctx=canvas.getContext('2d');ctx.scale(2,2);paintPilotCover(ctx,kind,size);
}
