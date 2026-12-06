export const ARCHIVE_FORMAT='neptunia-community-save',ARCHIVE_VERSION=1;
export const PILOT_ARCHIVE_FORMAT='acgn-first-test';

function checksum(bytes){
  let crc=0xffffffff;
  for(const byte of bytes){
    crc^=byte;
    for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  return ((crc^0xffffffff)>>>0).toString(16).padStart(8,'0');
}
function toBase64(bytes){
  let binary='';
  for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
  return btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function fromBase64(text){
  const binary=atob(text.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-text.length%4)%4));
  return Uint8Array.from(binary,char=>char.charCodeAt(0));
}
async function gzip(bytes,Stream){
  const stream=new Blob([bytes]).stream().pipeThrough(new Stream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function encodeArchive(save, format=ARCHIVE_FORMAT){
  if(format!==ARCHIVE_FORMAT && format!==PILOT_ARCHIVE_FORMAT)throw Error('Unknown save format');
  const prefix=format===PILOT_ARCHIVE_FORMAT?'ACGN1':'NEP1';
  let bytes=new TextEncoder().encode(JSON.stringify(save)),mode='u';
  // Browsers without compression streams can still export an encoded save.
  if(typeof CompressionStream==='function'&&typeof DecompressionStream==='function'){
    try{
      const compressed=await gzip(bytes,CompressionStream);
      if(compressed.length<bytes.length){bytes=compressed;mode='g';}
    }catch{}
  }
  return `${prefix}.${mode}.${toBase64(bytes)}.${checksum(bytes)}`;
}

export async function decodeArchive(text){
  text=text.trim();
  // Keep files and pasted JSON exported by this edition readable.
  if(text.startsWith('{'))return JSON.parse(text);
  const match=text.replace(/\s/g,'').match(/^(NEP1|ACGN1)\.([gu])\.([A-Za-z0-9_-]+)\.([a-fA-F0-9]{8})$/);
  if(!match)throw Error('Unknown save code');
  let bytes=fromBase64(match[3]);
  if(checksum(bytes)!==match[4].toLowerCase())throw Error('Damaged save code');
  if(match[2]==='g'){
    if(typeof DecompressionStream!=='function')throw Error('This browser cannot decompress save codes');
    bytes=await gzip(bytes,DecompressionStream);
  }
  const save=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  return {format:match[1]==='NEP1'?ARCHIVE_FORMAT:PILOT_ARCHIVE_FORMAT,version:ARCHIVE_VERSION,save};
}
