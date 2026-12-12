import { decodePrint, resolvePrint } from './print-media.js';

// An album page keeps its previous cards until a full viewport of new prints can replace them.
let stopCurrent;
export function cancelAlbumPage() {
  stopCurrent?.();
  stopCurrent=null;
}

export function showAlbumPage(list, status, scrollRoot, staging, nextFronts) {
  cancelAlbumPage();
  const controller=new AbortController(), signal=controller.signal;
  const nodes=Array.from(staging.children);
  const columns=getComputedStyle(list).gridTemplateColumns.split(' ').filter(Boolean).length||2;
  const cardHeight=(list.clientWidth/columns)*1.4+50;
  const group=Math.max(columns,columns*Math.ceil((scrollRoot.clientHeight||innerHeight)/cardHeight));
  const scrolled=Math.max(0,scrollRoot.getBoundingClientRect().top-list.getBoundingClientRect().top);
  const firstGroup=group+columns*Math.ceil(scrolled/cardHeight);
  const tail=document.createElement('div');
  tail.className='album-tail';
  let start=0,monitor=null,active=null,resume=null,retried=false;
  const clearRetry=()=>{
    if(resume)window.removeEventListener('online',resume);
    resume=null;
  };
  stopCurrent=()=>{
    clearRetry();
    active?.abort();
    controller.abort();monitor?.disconnect();tail.remove();
    list.removeAttribute('aria-busy');status.replaceChildren();status.hidden=true;
  };
  function nearEnd(callback) {
    if(signal.aborted)return;
    if(!window.IntersectionObserver){callback();return;}
    monitor=new IntersectionObserver(items=>{
      if(items.some(item=>item.isIntersecting)){monitor.disconnect();callback();}
    },{root:scrollRoot,rootMargin:Math.round(scrollRoot.clientHeight||innerHeight)+'px'});
    monitor.observe(tail);
  }
  async function loadGroup(){
    if(signal.aborted||active)return;
    clearRetry();
    const attempt=active=new AbortController();
    const batch=nodes.slice(start,start+(start?group:firstGroup));
    const notice=start?tail:status;
    notice.textContent='正在准备图鉴…';notice.hidden=false;
    list.setAttribute('aria-busy','true');
    try{
      let index=0,failure;
      async function loadNext(){
        while(index<batch.length&&!attempt.signal.aborted){
          const img=batch[index++].querySelector('img');
          if(!img)continue;
          if(img.dataset.albumPrint)img.dataset.deferredPrint=img.dataset.albumPrint;
          try{await decodePrint(img,attempt.signal,Boolean(img.dataset.albumPrint));}
          catch(error){
            // 停止本轮全部任务，等各路退出后才允许重试。
            failure??=error;
            attempt.abort();
          }
        }
      }
      await Promise.all(Array.from({length:Math.min(4,batch.length)},loadNext));
      active=null;
      if(signal.aborted)return;
      if(failure)throw failure;
      retried=false;
      if(!start)list.replaceChildren();
      list.append(...batch,tail);start+=batch.length;
      if(start===batch.length&&window.__acgnPerf)requestAnimationFrame(()=>{
        if(!signal.aborted&&!document.hidden)window.__acgnPerf?.('album');
      });
      list.removeAttribute('aria-busy');status.hidden=true;tail.textContent='';
      if(start<nodes.length){nearEnd(loadGroup);return;}
      if(nextFronts.length){
        nearEnd(async ()=>{
          tail.remove();
          for(const path of nextFronts.slice(0,group)){
            if(signal.aborted)return;
            try{await resolvePrint(path,signal);}catch{return;}
          }
        });
      }else tail.remove();
    }catch{
      active=null;
      if(signal.aborted)return;
      list.removeAttribute('aria-busy');
      const retry=document.createElement('button');retry.type='button';retry.className='pc-print-retry';
      window.__acgnPerf?.('album-error');
      retry.textContent='图鉴卡图暂未载入 · 重试';
      const again=()=>{
        if(signal.aborted||active||retry.disabled)return;
        retry.disabled=true;
        if(!start)window.__acgnPerf?.('album-open');
        return loadGroup();
      };
      retry.onclick=again;
      // 每组最多自动恢复一次，保留手动重试。切页和手动操作都会解绑。
      if(!retried){
        resume=()=>{retried=true;void again();};
        window.addEventListener('online',resume,{once:true});
      }
      notice.replaceChildren(retry);notice.hidden=false;
    }
  }
  void loadGroup();
}
