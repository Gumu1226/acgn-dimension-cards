// Ignore only the synthetic backdrop click that opened a dialog on touch.
export function initDialogGestures(){
    var dialog = document.getElementById('dialog');
    if(dialog && typeof MutationObserver !== 'undefined'){
      var lastDownAt = -1, lastDownType = '', openAt = -1;
      document.addEventListener('pointerdown', function(ev){
        lastDownAt = performance.now();
        lastDownType = ev.pointerType || '';
      }, true);
      new MutationObserver(function(muts){
        muts.forEach(function(m){
          if(m.attributeName === 'open') openAt = dialog.open ? performance.now() : -1;
        });
      }).observe(dialog, {attributes:true, attributeFilter:['open']});
      document.addEventListener('click', function(ev){
        if(!dialog.open) return;
        if(ev.target !== dialog) return;
        if(performance.now() - openAt >= 500) return;
        if(!(lastDownAt < openAt) || lastDownType !== 'touch') return;
        ev.stopPropagation();
        ev.preventDefault();
      }, true);
    }
  }

// Native pinch and a game gesture can begin on the same element. Cancel the
// first finger as soon as the second lands, even before the browser starts zooming.
export const zoomedTouch = event => event.pointerType==='touch' && window.visualViewport?.scale>1.01;

export function initTouchGestures(){
  let interrupted=false;
  const interrupt=()=>{
    if(interrupted)return;
    interrupted=true;
    document.dispatchEvent(new Event('acgn:cancel-gesture'));
  };
  document.addEventListener('pointerdown',event=>{
    if(event.pointerType==='touch'&&!event.isPrimary)interrupt();
    else interrupted=false;
  },true);
  document.addEventListener('touchstart',event=>{
    if(event.touches.length>1)interrupt();
  },{capture:true,passive:true});
  window.addEventListener('blur',interrupt);
  document.addEventListener('click',event=>{
    if(!interrupted||!event.detail)return;
    event.preventDefault();
    event.stopImmediatePropagation();
  },true);

  const viewport=window.visualViewport;
  if(!viewport)return;
  const root=document.documentElement;
  function syncViewport(){
    const zoomed=viewport.scale>1.01;
    root.classList.toggle('page-zoomed',zoomed);
    if(!zoomed&&document.activeElement?.matches('#dialog :is(input,textarea)')){
      root.style.setProperty('--visible-height',viewport.height+'px');
      root.style.setProperty('--keyboard-inset',Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop)+'px');
    }else{
      root.style.removeProperty('--visible-height');
      root.style.removeProperty('--keyboard-inset');
    }
  }
  for(const event of ['resize','scroll'])viewport.addEventListener(event,syncViewport);
  for(const event of ['focusin','focusout'])document.addEventListener(event,syncViewport);
  syncViewport();
}
