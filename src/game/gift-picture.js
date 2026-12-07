import { pilotPrint } from '../data/pilot-art.js';
import { resolvePrint } from './print-media.js';
import { giftBits, giftBitCount, giftFromBits } from './card-gifts.js';

const paper = '#f7f4ed', ink = '#233e37', accent = '#31736b';
const trim = { N: '#a2a398', R: '#89adb5', SR: '#997ba6', SSR: '#bb9149', UR: '#8abdb2' };
const sans = 'system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';

function drawMark(g, code, x, y, cell) {
  const n=12;
  g.fillStyle='#fff';
  g.fillRect(x-2*cell,y-2*cell,(n+4)*cell,(n+4)*cell);
  g.fillStyle='#17201e';
  g.fillRect(x-cell,y-cell,(n+2)*cell,(n+2)*cell);
  g.fillStyle='#fff';
  g.fillRect(x,y,n*cell,n*cell);
  const bits=giftBits(code);
  g.fillStyle='#17201e';
  for(let i=0;i<n*n;i++) {
    if(bits[i] ?? i%2) g.fillRect(x+(i%n)*cell,y+Math.floor(i/n)*cell,cell,cell);
  }
}

// The same print that the recipient will collect; only the footer carries gift data.
export async function giftPicture(card, workName, code) {
  const image=new Image();
  image.src=await resolvePrint(pilotPrint(card.id,'front',card.printRevision));
  await image.decode();
  const canvas=document.createElement('canvas');
  canvas.width=720;canvas.height=990;
  const g=canvas.getContext('2d');
  g.fillStyle=paper;g.fillRect(0,0,720,990);
  g.fillStyle=trim[card.rarity];g.fillRect(0,0,720,10);
  g.fillStyle=ink;g.textBaseline='middle';g.font='700 27px '+sans;
  g.fillText('次元图鉴  /  角色赠礼',35,55);
  g.fillStyle=accent;g.textAlign='right';g.font='700 24px '+sans;
  g.fillText(card.rarity,684,55);
  g.textAlign='left';
  g.drawImage(image,150,101,420,588);
  g.strokeStyle='#c9d1c4';g.lineWidth=2;g.beginPath();g.moveTo(36,724);g.lineTo(684,724);g.stroke();
  drawMark(g,code,53,769,13);
  g.fillStyle=ink;g.font='700 24px '+sans;
  g.fillText(card.name,250,786,430);
  g.fillStyle='#53665d';g.font='20px '+sans;g.fillText(workName,250,824,430);
  g.fillStyle=ink;g.font='700 20px '+sans;g.fillText('礼物码',250,881);
  g.font='17px Menlo, Consolas, monospace';g.fillText(code,250,918,433);
  return canvas;
}

// Finds the mark anywhere in a picture (the saved image, a screenshot, a cropped or recompressed copy) and reads its bits.
export function readGiftPicture(image, lookup){
  const w0=image.naturalWidth||image.width,h0=image.naturalHeight||image.height;if(!w0||!h0)return null;
  for(const limit of [1400,2400,800]){
    const k=Math.min(1,limit/Math.max(w0,h0)),w=Math.round(w0*k),h=Math.round(h0*k);
    if(w<56||h<56)continue;
    const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});
    g.drawImage(image,0,0,w,h);
    const px=g.getImageData(0,0,w,h).data,lum=new Uint8Array(w*h),seen=new Uint8Array(w*h);
    for(let i=0;i<w*h;i++)lum[i]=px[i*4]*.3+px[i*4+1]*.59+px[i*4+2]*.11;
    const stack=new Int32Array(w*h);
    for(let start=0;start<w*h;start++){
      if(seen[start]||lum[start]>=70)continue;
      let top=0,x0=w,x1=0,y0=h,y1=0,count=0;stack[top++]=start;seen[start]=1;
      while(top){const p=stack[--top],x=p%w,y=(p-x)/w;count++;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
        if(x>0&&!seen[p-1]&&lum[p-1]<70){seen[p-1]=1;stack[top++]=p-1;}if(x<w-1&&!seen[p+1]&&lum[p+1]<70){seen[p+1]=1;stack[top++]=p+1;}
        if(y>0&&!seen[p-w]&&lum[p-w]<70){seen[p-w]=1;stack[top++]=p-w;}if(y<h-1&&!seen[p+w]&&lum[p+w]<70){seen[p+w]=1;stack[top++]=p+w;}}
      const bw=x1-x0+1,bh=y1-y0+1;
      if(bw<56||Math.abs(bw-bh)>bw*.06||count<bw*bh*.2)continue;
      // a dark frame one cell thick around 12x12 cells
      const cw=bw/14,ch=bh/14,at=(cx,cy)=>{let s=0,n=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const X=Math.round(cx+dx*cw*.18),Y=Math.round(cy+dy*ch*.18);if(X>=0&&Y>=0&&X<w&&Y<h){s+=lum[Y*w+X];n++;}}return n?s/n:255;};
      let ring=0;for(let i=0;i<14;i++){ring+=at(x0+(i+.5)*cw,y0+ch/2)<110;ring+=at(x0+(i+.5)*cw,y1+1-ch/2)<110;ring+=at(x0+cw/2,y0+(i+.5)*ch)<110;ring+=at(x1+1-cw/2,y0+(i+.5)*ch)<110;}
      if(ring<52)continue;
      const list=[];for(let i=0;i<giftBitCount;i++)list.push(at(x0+(1.5+i%12)*cw,y0+(1.5+Math.floor(i/12))*ch)<128?1:0);
      const code=giftFromBits(list);
      if(lookup(code))return code;
    }
  }
  return null;
}
