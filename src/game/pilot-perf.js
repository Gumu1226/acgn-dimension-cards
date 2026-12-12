// 仅 ?perf=1 由入口异步加载。值以本次导航为起点，仅供页面内查看。
const errors = {
  'startup-error':'启动', 'pack-error':'开包', 'album-error':'图鉴', 'roster-error':'名单',
  'font-error':'字体', 'offline':'断网', 'hidden':'切后台', 'resource-error':'资源',
};

export function frameP95(intervals) {
  // 与 check-site-standard.mjs 一致，先略过 5 个间隔，再取排序后的 95% 位置。
  const frames = intervals.slice(5).sort((a,b) => a-b);
  return frames[Math.floor(frames.length * .95)];
}

export function cacheHint(resources) {
  // 重载不一定命中缓存。只统计同站关键脚本确有正文且可读传输大小的条目。
  const scripts = resources.filter(r => /\/src\/(?:main|game|data\/pilot-draw)\.js$/.test(r.name)
    && r.encodedBodySize > 0 && Number.isFinite(r.transferSize));
  return scripts.length ? scripts.filter(r => r.transferSize === 0).length + '/' + scripts.length : '—';
}

export function startPilotPerf(pending = [], host = window) {
  const {document:doc, performance:clock} = host;
  if (doc.getElementById('pilotPerf')) return;
  const badge = doc.createElement('div');
  badge.id = 'pilotPerf';
  badge.setAttribute('role','note');
  badge.setAttribute('translate','no');
  badge.style.cssText = 'position:fixed;z-index:2147483646;right:env(safe-area-inset-right,0px);' +
    'top:env(safe-area-inset-top,0px);pointer-events:none;user-select:none;white-space:pre;' +
    'font:11px/1.35 system-ui,sans-serif;font-variant-numeric:tabular-nums;padding:3px 6px;' +
    'background:rgba(13,23,35,.86);color:white;border-radius:0 0 0 6px;text-align:left';
  doc.body.append(badge);
  const data = badge.dataset;
  data.errors = '0';
  data.release = doc.baseURI.match(/\/(release-[a-f0-9]{12})\//)?.[1] || '源码';
  const navigation = clock.getEntriesByType('navigation')[0]?.type;
  const nav = {navigate:'导航', reload:'刷新', back_forward:'返回'}[navigation] || '访问';
  const reduced = host.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let waiting = '—', lcp = '—', openAt, albumAt, sampling, frame;
  const seconds = (ms, fallback = '—') => ms == null ? fallback : (Number(ms)/1000).toFixed(2)+'s';
  function render() {
    data.zeroTransfer = cacheHint(clock.getEntriesByType('resource'));
    badge.textContent = [
      data.release.replace('release-','') + ' · ' + nav + ' · 0 B 脚本 ' + data.zeroTransfer,
      '可点 ' + seconds(data.readyMs,waiting) + '  LCP ' + seconds(data.lcpMs,lcp),
      '首卡 ' + seconds(data.firstMs) + '  P95 ' + (data.p95Ms ? data.p95Ms+'ms' : sampling ? '采样' : '—'),
      '图鉴 ' + seconds(data.albumMs) + '  名单 ' + seconds(data.rosterMs),
      [reduced ? '减弱动效' : '', data.lastError ? '异常 '+data.errors+' · '+data.lastError : ''].filter(Boolean).join(' '),
    ].filter(Boolean).join('\n');
  }

  function stopFrames() {
    if (sampling) host.cancelAnimationFrame(frame);
    sampling = false;
  }
  function sample(start) {
    const intervals = [];
    let previous = start;
    sampling = true;
    const tick = now => {
      if (now > previous) { intervals.push(now-previous); previous = now; }
      if (intervals.length < 240 && now-start < 3500) {
        frame = host.requestAnimationFrame(tick);
        return;
      }
      sampling = false;
      const value = frameP95(intervals);
      if (value != null) data.p95Ms = value.toFixed(1);
      render();
    };
    frame = host.requestAnimationFrame(tick);
  }

  function mark(kind, at = clock.now(), replay = false) {
    if (kind === 'ready') data.readyMs ??= String(Math.round(at));
    else if (kind === 'unavailable') waiting = '不可开';
    else if (kind === 'roster') data.rosterMs ??= String(Math.round(at));
    else if (kind === 'open') {
      openAt = at;
      stopFrames();
      delete data.firstMs;
      delete data.p95Ms;
      // 诊断脚本若来迟，不能用残缺的帧序列冒充整次采样。
      if (!replay && !doc.hidden) sample(at);
    } else if (kind === 'first' && openAt != null) {
      data.firstMs = String(Math.round(at-openAt));
      openAt = undefined;
    } else if (kind === 'album-open') {
      albumAt = at;
      delete data.albumMs;
    } else if (kind === 'album' && albumAt != null) {
      data.albumMs = String(Math.round(at-albumAt));
      albumAt = undefined;
    } else if (Object.hasOwn(errors,kind)) {
      data.errors = String(Number(data.errors)+1);
      data.lastError = errors[kind];
      if (kind === 'hidden' || kind === 'pack-error') { openAt = undefined; stopFrames(); }
      if (kind === 'hidden' || kind === 'album-error') albumAt = undefined;
    } else return;
    render();
  }

  try {
    if (!host.PerformanceObserver?.supportedEntryTypes?.includes('largest-contentful-paint')) lcp = '不支持';
    else new host.PerformanceObserver(list => {
      for (const entry of list.getEntries()) data.lcpMs = String(Math.round(entry.startTime));
      render();
    }).observe({type:'largest-contentful-paint', buffered:true});
  } catch { lcp = '不支持'; }
  host.addEventListener('offline', () => mark('offline'));
  host.addEventListener('error', event => {
    if (['SCRIPT','LINK','VIDEO','IMG'].includes(event.target?.tagName)) mark('resource-error');
  }, true);
  doc.fonts?.addEventListener?.('loadingerror', () => mark('font-error'));
  doc.addEventListener('visibilitychange', () => {
    if (doc.hidden && (sampling || openAt != null || albumAt != null || data.readyMs == null)) mark('hidden');
  });
  host.__acgnPerf = kind => mark(kind);
  for (const [kind, at] of pending) mark(kind, at, true);
  render();
}
