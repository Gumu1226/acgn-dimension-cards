const jump = document.querySelector('#jump');
const list = document.querySelector('#list');
for (const card of SAMPLES) {
  const {id, name, wave, rarity, work} = card;
  const link = document.createElement('a');
  link.href = '#' + id;
  link.textContent = name;
  jump.append(link);
  const section = document.createElement('section');
  section.id = id;
  section.dataset.tier = rarity;
  section.innerHTML = '<h2><strong></strong><span></span><a>单卡预览 ↗</a></h2><p></p><div class="row"></div>';
  section.querySelector('strong').textContent = rarity;
  section.querySelector('span').textContent = name;
  section.querySelector('a').href = 'index.html#' + id;
  section.querySelector('p').textContent = '第' + wave + '批 · ' + work;
  for (const [label, src] of [[card.originalLabel, card.original], ['静态', card.still],
    ['左上光', 'proofs/' + id + '-left.png'], ['右下光', 'proofs/' + id + '-right.png']]) {
    const cell = document.createElement('a');
    cell.href = src;
    cell.target = '_blank';
    cell.rel = 'noopener';
    const image = new Image();
    image.loading = 'lazy';
    image.width = 1000;
    image.height = 1400;
    image.alt = name + ' · ' + label;
    image.src = src;
    cell.append(label, image);
    section.querySelector('.row').append(cell);
  }
  list.append(section);
}
function focusHash() {
  const id = location.hash.slice(1);
  if (SAMPLES.some(c => c.id === id)) {
    document.getElementById(id).scrollIntoView();
    document.querySelector('#back').href = 'index.html#' + id;
  }
}
addEventListener('hashchange', focusHash);
focusHash();
