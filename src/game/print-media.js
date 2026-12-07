// Hosted editions can put several WebP prints in one file. Each image keeps its own slot.
const bundles = new Map();
const loading = new WeakMap();
export const isPackedPrint = path => path.startsWith('./assets/print-bundles/') ||
  /^\.\.\/release-[0-9a-f]{12}\/assets\/print-bundles\//.test(path);

function openBundle(path) {
  if (bundles.has(path)) {
    const cached = bundles.get(path);
    bundles.delete(path);
    bundles.set(path, cached);
    return cached;
  }
  const request = fetch(path).then(async response => {
    if (!response.ok) throw Error('卡图读取失败 ' + response.status);
    const bytes = await response.arrayBuffer();
    const view = new DataView(bytes);
    const count = view.getUint32(0, true);
    if (!count || count > 64 || bytes.byteLength < 4 * (count + 1)) throw Error('卡图索引无效');
    return { bytes, view, count };
  });
  bundles.set(path, request);
  if (bundles.size > 16) bundles.delete(bundles.keys().next().value);
  request.catch(() => { if (bundles.get(path) === request) bundles.delete(path); });
  return request;
}

export async function resolvePrint(path) {
  if (!isPackedPrint(path)) return path;
  const [file, index] = path.split('#');
  const { bytes, view, count } = await openBundle(file);
  const slot = Number(index);
  if (!Number.isInteger(slot) || slot < 0 || slot >= count) throw Error('未知卡图位置');
  const start = slot ? view.getUint32(4 * slot, true) : 4 * (count + 1);
  const end = view.getUint32(4 * (slot + 1), true);
  if (start < 4 * (count + 1) || end <= start || end > bytes.byteLength) throw Error('卡图内容不完整');
  const reader = new FileReader();
  const done = new Promise((resolve, reject) => {
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
  });
  reader.readAsDataURL(new Blob([new Uint8Array(bytes, start, end - start)], { type: 'image/webp' }));
  return done;
}

export function printAttribute(path) {
  return (isPackedPrint(path) ? 'data-packed-print' : 'src') + '="' + path.replaceAll('&', '&amp;').replaceAll('"', '&quot;') + '"';
}

export function decodePrint(image) {
  const path = image.dataset?.packedPrint;
  if (!path) return image.decode();
  if (loading.has(image)) return loading.get(image);
  const ready = resolvePrint(path).then(src => {
    image.src = src;
    return image.decode();
  });
  loading.set(image, ready);
  ready.catch(() => loading.delete(image));
  return ready;
}

export function observePrints() {
  const selector = 'img[data-packed-print]';
  const load = image => decodePrint(image).catch(() => {});
  const visible = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) { visible.unobserve(target); load(target); }
    }
  }, { rootMargin: '160px' });
  const watch = image => image.loading === 'lazy' && visible ? visible.observe(image) : load(image);
  const observer = new MutationObserver(changes => {
    for (const change of changes) for (const node of change.addedNodes) {
      if (node.nodeType !== 1) continue;
      if (node.matches(selector)) watch(node);
      else node.querySelectorAll(selector).forEach(watch);
    }
    if (visible) for (const change of changes) for (const node of change.removedNodes) {
      if (node.nodeType !== 1 || node.isConnected) continue;
      if (node.matches(selector)) visible.unobserve(node);
      else node.querySelectorAll(selector).forEach(image => visible.unobserve(image));
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  document.querySelectorAll(selector).forEach(watch);
}
