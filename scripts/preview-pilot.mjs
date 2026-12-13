// 独立站完整包或增量包的手机预览。默认仅本机。--lan 才监听一个私网地址，Ctrl+C 停止。
// 只读构建产物，成卡只转发已核对索引的固定分段，不接收上传或转发客户端凭据。
import { createReadStream, existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { join, posix } from 'node:path';
import { parseArgs } from 'node:util';
import { gzipSync } from 'node:zlib';
import { checkPilotIndex, checkPrintIndex, checkRange } from './check-pilot-release.mjs';
import { fontFolderIn } from './pilot-fonts.mjs';
import { projectRoot } from './project.mjs';

const {values:{release,lan,port,showcase,koma}} = parseArgs({options:{
  koma:{type:'boolean'},showcase:{type:'boolean'},release:{type:'string'}, lan:{type:'boolean'}, port:{type:'string',default:'5174'},
}});
if (!/^release-[0-9a-f]{12}$/.test(release) || !/^\d+$/.test(port) || +port>65535) {
  throw Error('用法 node scripts/preview-pilot.mjs --release release-xxxxxxxxxxxx [--lan] [--port 5174] [--showcase]');
}
const root = join(projectRoot,'outputs/站点发布/跨作品首测-' + release.slice(8));
const page = readFileSync(join(root,'index.html'),'utf8');
checkPilotIndex(page,release);
const fonts = fontFolderIn(page);
if (!fonts) throw Error('找不到构建版字体目录');
const data = name => readFileSync(join(root,release,'src/data',name+'.js'),'utf8');
const {offsets} = checkPrintIndex(data('pilot-art'),data('print-offsets'));
const bundles = new Map();
for (const [file,ends] of Object.entries(offsets)) {
  const name=posix.join('/',release,file);
  const local=file.startsWith('./assets/print-bundles/') || existsSync(join(root,name)) ? join(root,name) : null;
  if (local && statSync(local).size!==ends.at(-1)) throw Error('本地成卡包长度不符 '+name);
  bundles.set(name,{ends,local});
}

const types = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.txt':'text/plain',
  '.woff':'font/woff','.mp4':'video/mp4','.webp':'image/webp','.png':'image/png'};
const files = new Map();
function include(path, file) {
  const type = types[posix.extname(file)];
  if (!type) return;
  const raw = readFileSync(join(root,file));
  files.set(path,{type,raw,gzip:type.startsWith('text/') && gzipSync(raw)});
}
include('/','index.html');
// 只有显式开启的本机服务提供全幕试读，绝不在构建或游戏存档中植入高等级。
if (koma) {
  const raw = Buffer.from(page.replace('<html ', '<html data-koma-preview '));
  files.set('/read',{type:'text/html',raw,gzip:gzipSync(raw)});
}
// 仅本机专用预览提供。只在空白来源创建体验档，保留已存在的进度。
if (showcase) {
  const motion=existsSync(join(root,release,'src/game/foil-motion.js'));
  const raw=readFileSync(join(projectRoot,motion?'scripts/motion-showcase.html':'scripts/foil-showcase.html'));
  files.set('/try',{type:'text/html',raw,gzip:gzipSync(raw)});
}
for (const folder of [release,fonts]) {
  const base = join(root,folder);
  for (const item of readdirSync(base,{recursive:true,withFileTypes:true})) {
    if (!item.isFile()) continue;
    const name = join(item.parentPath,item.name).slice(root.length+1).replaceAll('\\','/');
    include('/'+name,name);
  }
}

async function servePrint(req,res,path,{ends,local}) {
  const index = ends.findIndex((end,i) => req.headers.range ===
    'bytes='+(i ? ends[i-1] : 4*(ends.length+1))+'-'+(end-1));
  if (index < 0) return res.writeHead(400).end();
  if (local) {
    const start=index ? ends[index-1] : 4*(ends.length+1), end=ends[index]-1;
    res.writeHead(206,{'Content-Type':'application/octet-stream','Content-Length':end-start+1,
      'Content-Range':'bytes '+start+'-'+end+'/'+ends.at(-1),'Accept-Ranges':'bytes','Cache-Control':'no-store'});
    const stream=createReadStream(local,{start,end});
    res.once('close',()=>stream.destroy());
    stream.on('error',()=>res.destroy()).pipe(res);
    return;
  }
  const controller = new AbortController();
  res.once('close',()=>controller.abort());
  const response = await fetch('https://unbound-sketch-yeg9.here.now'+path,{
    headers:{'Accept-Encoding':'identity',Range:req.headers.range},redirect:'error',
    signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]),
  });
  if (response.status!==206) {
    await response.body?.cancel();
    return res.writeHead(502).end();
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  checkRange(response,bytes,index ? ends[index-1] : 4*(ends.length+1),ends[index]-1,ends.at(-1),path);
  res.writeHead(206,{'Content-Type':'application/octet-stream','Content-Length':bytes.length,
    'Content-Range':response.headers.get('content-range'),'Cache-Control':'no-store'}).end(bytes);
}

const host = lan ? Object.values(networkInterfaces()).flat().find(n =>
  n.family==='IPv4' && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(n.address))?.address : '127.0.0.1';
if (!host) throw Error('未找到私网 IPv4 地址，请连接 Wi-Fi');
const server = createServer((req,res)=>{
  if (req.method!=='GET' && req.method!=='HEAD') return res.writeHead(405).end();
  if (req.headers.host!==host+':'+server.address().port) return res.writeHead(400).end();
  const path = req.url.split('?')[0];
  if (bundles.has(path) && req.method==='GET') {
    servePrint(req,res,path,bundles.get(path)).catch(()=>{if(!res.destroyed) res.writeHead(502).end();});
    return;
  }
  const file = files.get(path);
  if (!file) return res.writeHead(404).end();
  const gzip = file.gzip && /\bgzip\b/.test(req.headers['accept-encoding']);
  let bytes = gzip ? file.gzip : file.raw, status=200;
  const headers = {'Content-Type':file.type,'Cache-Control':file.type==='text/html'?'no-store':'public, max-age=3600',
    'X-Content-Type-Options':'nosniff','Vary':'Accept-Encoding'};
  if (gzip) headers['Content-Encoding']='gzip';
  if (file.type==='video/mp4') {
    headers['Accept-Ranges']='bytes';
    if (req.headers.range) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
      const start = Number(match?.[1]), end = match?.[2] ? Math.min(+match[2],bytes.length-1) : bytes.length-1;
      if (!match || start>end) return res.writeHead(416,{'Content-Range':'bytes */'+bytes.length}).end();
      headers['Content-Range']='bytes '+start+'-'+end+'/'+bytes.length;
      bytes=bytes.subarray(start,end+1);status=206;
    }
  }
  res.writeHead(status,{...headers,'Content-Length':bytes.length}).end(req.method==='HEAD'?undefined:bytes);
});
server.listen(+port,host,()=>console.log('预览 http://'+host+':'+server.address().port+(koma?'/read':showcase?'/try':'/?perf=1')));
