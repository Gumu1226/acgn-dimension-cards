// Add an independent, immutable preview to an existing release. No root HTML switch.
import assert from 'node:assert/strict';
import {gzipSync,gunzipSync} from 'node:zlib';
import {inspect} from './deploy.mjs';
import {posix} from 'node:path';
import {rollup} from 'rollup';
import {digest,homeType,immutable,noCache,readFile} from './bundle.mjs';

function replaceOnce(text,from,to) {
  assert.equal(text.split(from).length,2,'发布版已变化，请核对 '+from);
  return text.replace(from,()=>to);
}

async function startup(bundle,inline) {
  const prefix=inline?'./src/':'../';
  const get=id=>readFile(bundle.assets.get(bundle.page+'/src/'+id)).toString();
  const build=await rollup({
    input:'main.js',treeshake:false,
    onwarn(warning){throw Error(warning.message);},
    plugins:[{
      name:'published-sources',
      resolveId(name,parent){
        const id=parent?posix.join(posix.dirname(parent),name):name;
        assert(bundle.assets.has(bundle.page+'/src/'+id),'未登记的静态模块 '+id);
        return id;
      },
      load(id) {
        let code=get(id);
        // Keep the journal and roster retry paths relative to their original modules.
        if(id==='game.js')code=replaceOnce(code,"import('./game/koma-journal.js?retry='","import('"+prefix+"game/koma-journal.js?retry='");
        return code;
      },
      resolveImportMeta(property,{moduleId}) {
        assert.equal(property,'url');
        return 'new URL('+JSON.stringify(prefix+moduleId)+',import.meta.url).href';
      },
      resolveDynamicImport(name,parent){
        if(typeof name!=='string'){
          assert.equal(parent,'game.js');
          return false;
        }
        // These remain on-demand modules in the original version (including optional languages).
        const id=posix.join(posix.dirname(parent),name);
        assert(!id.startsWith('../') && name.startsWith('.'));
        return {id:prefix+id,external:true};
      },
    }],
  });
  try {
    const {output}=await build.generate({format:'es',entryFileNames:'main.js',chunkFileNames:'[name].js',
      manualChunks:inline?undefined:{'data/pilot-draw':['data/pilot-draw.js'],game:['game.js']}});
    assert.deepEqual(output.map(o=>o.fileName).sort(),inline?['main.js']:['data/pilot-draw.js','game.js','main.js']);
    return output.map(o=>{
      assert(o.type==='chunk' && !o.code.includes('file:///'));
      return [o.fileName,Buffer.from(o.code)];
    });
  }finally{await build.close();}
}

function asset(key,bytes,type,encode) {
  const body=encode?gzipSync(bytes,{level:9}):bytes;
  return {key,body,type,cache:encode?immutable:noCache,encoding:encode?'gzip':null,
    sha256:digest(body),md5:digest(body,'md5'),size:body.length,decoded:bytes};
}

export async function fastPreview(bundle,{inline=false}={}) {
  const {page,index}=bundle;
  const scripts=await startup(bundle,inline);
  const styles=['game','archive','neptunia','pilot','card-faces'];
  const css=Buffer.from(styles.map(n=>{
    const s=readFile(bundle.assets.get(page+'/src/styles/'+n+'.css')).toString();
    assert(!/@(?:charset|import)\b/i.test(s));
    return s;
  }).join('\n'));
  const files=new Map(), add=f=>{assert(!bundle.files.has(f.key));files.set(f.key,f)};
  let html=replaceOnce(index.toString(),'<base href="./'+page+'/">','<base href="./">');
  const lines=styles.map(n=>'<link rel="stylesheet" href="./src/styles/'+n+'.css">');
  lines.push(...['pilot-draw','work-index'].map(n=>'<link rel="modulepreload" href="./src/data/'+n+'.js">'));
  let id;
  if(inline){
    const code=scripts[0][1].toString();
    const sheet=css.toString().replaceAll('../../../fonts-','../fonts-');
    assert(!/<\/style/i.test(sheet) && !/<\/script/i.test(code),'不能安全内嵌脚本或样式');
    html=replaceOnce(html,lines.join('\n'),'<style>\n'+sheet+'\n</style>');
    html=replaceOnce(html,'<script type="module" src="./src/main.js"></script>',
      '<script type="module">\n'+code+'\n</script>');
  }else{
    id=digest(Buffer.from(JSON.stringify(scripts.map(([name,b])=>[name,digest(b)])))).slice(0,16);
    const folder='src/fast-'+id;
    for(const [name,bytes] of scripts)add(asset(page+'/'+folder+'/'+name,bytes,'text/javascript; charset=utf-8',true));
    const style='src/styles/fast-'+digest(css).slice(0,16)+'.css';
    add(asset(page+'/'+style,css,'text/css; charset=utf-8',true));
    html=replaceOnce(html,lines.join('\n'),['<link rel="stylesheet" href="./'+style+'">',
      ...['game.js','data/pilot-draw.js','main.js'].map(n=>'<link rel="modulepreload" href="./'+folder+'/'+n+'">')].join('\n'));
    html=replaceOnce(html,'src="./src/main.js"','src="./'+folder+'/main.js"');
  }
  // The original performance script matches only the old filenames. Keep its clocks and metric definitions.
  let probe=readFile(bundle.assets.get(page+'/src/game/pilot-perf.js')).toString();
  assert(!/<\/script|^import\b/im.test(probe));
  probe=probe.replaceAll('export function ','function ');
  if(!inline)probe=replaceOnce(probe,'/src\\/(?:main','/src\\/fast-'+id+'\\/(?:main');
  probe=replaceOnce(probe,"data.release.replace('release-','')","data.release.replace('release-','"+(inline?'单':'快')+"·')");
  const start=html.indexOf('    const pending = [];'),end=html.indexOf('\n  }',start);
  assert(start>0 && end>start && html.slice(start,end).includes("import(new URL('./src/game/pilot-perf.js'"));
  html=html.slice(0,start)+'    try {\n'+probe+'\nstartPilotPerf();\n    } catch { delete window.__acgnPerf; }'+html.slice(end);
  const body=Buffer.from(html);
  const entry=page+(inline?'/single-':'/fast-')+digest(body).slice(0,16)+'.html';
  add(asset(entry,body,homeType,inline));
  const fingerprint=digest(Buffer.from(JSON.stringify([...files.values()].map(f=>[f.key,f.type,f.encoding,f.cache,f.sha256]))));
  return {files,entry,fingerprint,base:digest(index)};
}

// Only add new content-addressed objects. Publish the link last, leaving index.html and its rollback intact.
export async function addPreview(store,state,preview,expected) {
  assert.equal(expected,preview.base,'本机构建与测试首页不同');
  const snapshot=async()=>{
    const {remote,current}=await inspect(store,state);
    assert.equal(current,expected,'测试首页版本已变化');
    return remote;
  };
  let remote=await snapshot(),created=0;
  const {files,entry}=preview;
  const folder=entry.split('/')[0];
  assert(/^release-[a-f0-9]{12}\/(?:fast|single)-[a-f0-9]{16}\.html$/.test(entry));
  const inline=entry.includes('/single-');
  assert(files.size===(inline?1:5) && files.has(entry));
  const assets=[...files.values()].filter(f=>f.key!==entry);
  for(const [key,f] of files) {
    assert.equal(key,f.key);
    if(key===entry){
      assert(f.type===homeType);
      if(inline){
        assert(f.cache===immutable && f.encoding==='gzip' && gunzipSync(f.body).equals(f.decoded));
        assert.equal(entry,folder+'/single-'+digest(f.decoded).slice(0,16)+'.html');
      }else assert(f.cache===noCache && !f.encoding);
    }
    else {
      assert(key.startsWith(folder+'/')&&/^src\/(?:styles\/fast-[0-9a-f]{16}\.css|fast-[0-9a-f]{16}\/(?:main|game|data\/pilot-draw)\.js)$/.test(key.slice(folder.length+1)));
      assert(f.encoding==='gzip' && f.cache===immutable && gunzipSync(f.body).equals(f.decoded));
    }
    assert.equal(digest(f.body),f.sha256);
    const saved=state.assets[key];
    if(saved)assert.equal(saved.sha256,f.sha256,'与历史版本路径冲突');
  }
  async function write(items) {
    const missing=items.filter(f=>!remote.has(f.key));
    for(const {key,sha256,md5,size,type,cache,encoding} of missing)
      state.assets[key]={sha256,md5,size,type,cache,encoding};
    if(missing.length)store.save(state);
    for(const f of missing){await store.create(f,f.body);created++;}
    remote=await snapshot();
    for(const f of items){
      const found=remote.get(f.key);
      assert(found && found.md5===f.md5 && found.size===f.size,'未通过回读 '+f.key);
      await store.check(f,found);
    }
  }
  if(assets.length)await write(assets);
  await write([files.get(entry)]);
  return {created,objects:remote.size,entry,current:state.current};
}

export async function verifyPreview(base,preview) {
  for(const [key,file] of preview.files) {
    const r=await fetch(new URL(key,base),{redirect:'error',signal:AbortSignal.timeout(35000),
      headers:{'Accept-Encoding':'gzip','Cache-Control':'no-cache'}});
    const printed=value=>value?.replace(/\s/g,'').toLowerCase();
    assert.equal(r.status,200,key);
    assert.equal(printed(r.headers.get('content-type')),printed(file.type),key);
    assert.equal(printed(r.headers.get('cache-control')),printed(file.cache),key);
    assert(!/attachment/i.test(r.headers.get('content-disposition')));
    if(file.encoding)assert.equal(r.headers.get('content-encoding'),file.encoding);
    assert(Buffer.from(await r.arrayBuffer()).equals(file.decoded),'解压后字节不符 '+key);
  }
}
