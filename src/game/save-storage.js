const retiredNeptuniaKeys = new Set([
  'neptunia-community-v1', 'neptunia-community-v1-backup',
  'neptunia-community-v1-damaged', 'neptunia-community-lang',
]);

export function retireNeptuniaStorage(browser) {
  const clear = () => {
    try {
      for (const key of retiredNeptuniaKeys) browser.localStorage.removeItem(key);
    } catch {
      // Browsers that disable storage can still run the game.
    }
  };
  clear();
  browser.addEventListener('pageshow', clear);
  browser.addEventListener('storage', event => {
    if (event.newValue !== null && retiredNeptuniaKeys.has(event.key)) clear();
  });
}

// Keep storage separate from game rules so loading never silently replaces a broken save.
export function createSaveStorage(key, normalize, fresh, guardConcurrent = false) {
  const backupKey=key+'-backup', damagedKey=key+'-damaged';
  let lastGood=null, lastRead=null, blocked=false, recovered=false;
  const decode=text=>{
    const raw=JSON.parse(text);
    if(!raw||typeof raw!=='object'||Array.isArray(raw)||!Array.isArray(raw.keys))throw Error('Invalid save');
    return normalize(raw);
  };
  return {
    load(){
      let primary;
      try{
        primary=localStorage.getItem(key);
        lastRead=primary;
        if(primary!==null){
          try{const restored=decode(primary);lastGood=primary;return restored;}catch{}
        }
        const backup=localStorage.getItem(backupKey);
        if(backup!==null){
          const restored=decode(backup);
          // Preserve the damaged original before allowing recovered progress to be saved.
          if(primary!==null)localStorage.setItem(damagedKey,primary);
          lastGood=backup;
          recovered=true;
          return restored;
        }
        if(primary===null)return fresh();
      }catch{}
      blocked=true;
      return fresh();
    },
    write(save, replace=false){
      if(blocked&&!replace)throw Error('Original save could not be recovered');
      const text=JSON.stringify(save);
      if(guardConcurrent && !replace && localStorage.getItem(key)!==lastRead) {
        throw new DOMException('The save changed in another tab','InvalidStateError');
      }
      if(lastGood!==null)localStorage.setItem(backupKey,lastGood);
      localStorage.setItem(key,text);
      lastRead=text;
      lastGood=text;
      blocked=false;
    },
    get blocked(){return blocked;},
    get recovered(){return recovered;},
  };
}
