'use strict';

const $ = id => document.getElementById(id);
const source = $('source'), view = $('view');
const work = document.createElement('canvas');
const ctx = work.getContext('2d', { willReadFrequently: true });
const out = view.getContext('2d');
const methods = document.querySelectorAll('input[name=method]');
const ranges = document.querySelectorAll('#levels input[type=range]');
const palette = [
  ['Acid', '#d1ff44', '#0d0e0c'], ['Newsprint', '#fcfaf0', '#191916'],
  ['Signal', '#ff5635', '#221212'], ['Cobalt', '#2247ed', '#f4f1de'],
  ['Bloom', '#ffabdf', '#421855'], ['Ice', '#9affff', '#13273e']
];
let mask, pending, timeout, request = 0;
let name = 'Trefoil';

function notify(text) {
  $('message').textContent = text;
  clearTimeout(timeout);
  timeout = setTimeout(() => $('message').textContent = '', 3200);
}
function rgb(hex) {
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
}

function render() {
  pending = null;
  if (!mask) {
    const step = Math.max(1, +$('size').value / (draft ? 3 : 1));
    work.width = Math.ceil(source.width / step);
    work.height = Math.ceil(source.height / step);
    ctx.drawImage(source, 0, 0, work.width, work.height);
    const { data } = ctx.getImageData(0, 0, work.width, work.height);
    const gray = new Uint8ClampedArray(data.length / 4);
    for (let i = 0, j = 0; i < gray.length; i++, j += 4) {
      gray[i] = 0.2126 * data[j] + 0.7152 * data[j + 1] + 0.0722 * data[j + 2];
    }
    mask = Inkscreen.dither(gray, work.width, {
      method: document.querySelector('input[name=method]:checked').value,
      contrast: +$('contrast').value, brightness: +$('brightness').value
    });
  }
  const image = ctx.createImageData(work.width, work.height);
  const a = rgb($('ink').value), b = rgb($('paper').value);
  for (let i = 0, j = 0; i < mask.length; i++, j += 4) {
    const color = mask[i] ? a : b;
    image.data[j] = color[0];
    image.data[j + 1] = color[1];
    image.data[j + 2] = color[2];
    image.data[j + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  out.imageSmoothingEnabled = false;
  out.drawImage(work, 0, 0, view.width, view.height);
}

function showOriginal(value) {
  $('compare').setAttribute('aria-pressed', value);
  source.hidden = !value;
  $('wipe').hidden = !value;
  $('frame').tabIndex = value || !model ? -1 : 0;
  $('frame').classList.toggle('rotatable', model && !value);
  $('frame').setAttribute('aria-label', value ? 'Compare source and print' : model ?
    'Drag to rotate. Arrow keys turn ten degrees. Home resets the view.' : 'Imported image');
  $('hint').textContent = value ? 'Original ↔ Print' : model ? 'Drag to rotate' : 'Drop or paste an image';
}
function update(recompute = true) {
  showOriginal(false);
  if (recompute) mask = null;
  for (const range of ranges) {
    range.previousElementSibling.value = range.value + (range.id === 'size' ? ' px' : '');
  }
  for (const key of ['ink', 'paper']) $(key).nextElementSibling.value = $(key).value.toUpperCase();
  [...$('presets').children].forEach((btn, i) => {
    btn.setAttribute('aria-pressed', $('ink').value === palette[i][1] && $('paper').value === palette[i][2]);
  });
  if (!pending) pending = requestAnimationFrame(render);
}

function useSource(title) {
  name = title;
  view.width = source.width;
  view.height = source.height;
  if (!draft) $('dims').textContent = source.width + ' × ' + source.height + ' px';
  update();
}
const frame = $('frame');
let yaw = 0, tilt = 0, model = true, draft = false, drag = null, turnId;
function pose(quick = false) {
  draft = quick;
  sculpture(source, $('demo').value, yaw, tilt, quick);
  useSource($('demo').value);
  if (quick) {
    // Paint in this frame so subsequent pointer events cannot starve the preview.
    cancelAnimationFrame(pending);
    render();
  }
}
function endTurn() {
  cancelAnimationFrame(turnId);
  turnId = null;
  drag = null;
  frame.classList.remove('turning');
  if (draft) pose();
}
function example() {
  ++request;
  draft = false;
  endTurn();
  model = true;
  yaw = tilt = 0;
  pose();
}
frame.onpointerdown = e => {
  if (!model || !source.hidden || e.button !== 0 || drag) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw, tilt };
  frame.setPointerCapture(e.pointerId);
  frame.classList.add('turning');
};
frame.onpointermove = e => {
  if (!drag || drag.id !== e.pointerId) return;
  const scale = Math.PI / Math.min(frame.clientWidth, frame.clientHeight);
  yaw = drag.yaw + (e.clientX - drag.x) * scale;
  tilt = drag.tilt - (e.clientY - drag.y) * scale;
  if (!turnId) turnId = requestAnimationFrame(() => { turnId = null; pose(true); });
};
frame.onlostpointercapture = e => {
  if (drag?.id !== e.pointerId) return;
  draft = true;
  endTurn();
};
frame.onkeydown = e => {
  if (!model || !source.hidden || drag) return;
  const step = Math.PI / 18;
  switch (e.key) {
    case 'ArrowLeft': yaw -= step; break;
    case 'ArrowRight': yaw += step; break;
    case 'ArrowUp': tilt += step; break;
    case 'ArrowDown': tilt -= step; break;
    case 'Home': yaw = tilt = 0; break;
    default: return;
  }
  e.preventDefault();
  pose();
};
$('split').oninput = () => {
  const part = $('split').value + '%';
  frame.style.setProperty('--split', part);
  $('split').setAttribute('aria-valuetext', part + ' original');
};
$('split').oninput();

async function load(file) {
  if (!file) return;
  if (!/^image\/(png|jpeg|webp|gif|avif)$/.test(file.type)) {
    notify('Choose a PNG, JPEG, WebP, GIF or AVIF file.');
    return;
  }
  const ticket = ++request;
  try {
    const image = await createImageBitmap(file);
    if (request !== ticket) { image.close(); return; }
    const ratio = Math.min(1, 4096 / Math.max(image.width, image.height),
      Math.sqrt(12000000 / (image.width * image.height)));
    draft = false;
    endTurn();
    model = false;
    source.width = Math.max(1, Math.floor(image.width * ratio));
    source.height = Math.max(1, Math.floor(image.height * ratio));
    const s = source.getContext('2d');
    s.fillStyle = '#000';
    s.fillRect(0, 0, source.width, source.height);
    s.drawImage(image, 0, 0, source.width, source.height);
    image.close();
    $('custom').textContent = file.name;
    $('demo').selectedIndex = 3;
    $('size').value = Math.max(1, Math.round(Math.max(source.width, source.height) / 420));
    useSource(file.name.replace(/\.[^.]+$/, ''));
    if (ratio < 1) notify('Resized to ' + $('dims').textContent);
  } catch {
    if (request === ticket) notify('Could not read that image.');
  }
}

for (const [title, ink, paper] of palette) {
  const button = document.createElement('button');
  button.style.background = 'linear-gradient(125deg,' + ink + ' 50%,' + paper + ' 50%)';
  button.title = title;
  button.setAttribute('aria-label', title + ' palette');
  button.onclick = () => {
    $('ink').value = ink;
    $('paper').value = paper;
    update(false);
  };
  $('presets').append(button);
}
for (const radio of methods) {
  const canvas = radio.nextElementSibling;
  canvas.width = 44;
  canvas.height = 26;
  const sample = Uint8Array.from({ length: 44 * 26 }, (_, i) => (i % 44) * 5.9);
  const dots = Inkscreen.dither(sample, 44, { method: radio.value });
  const tile = canvas.getContext('2d');
  dots.forEach((v, i) => {
    tile.fillStyle = v ? '#e5e6e1' : '#30312f';
    tile.fillRect(i % 44, Math.floor(i / 44), 1, 1);
  });
  radio.onchange = () => update();
}
for (const input of ranges) input.oninput = () => update();
$('ink').oninput = $('paper').oninput = () => update(false);
$('swap').onclick = () => {
  [$('ink').value, $('paper').value] = [$('paper').value, $('ink').value];
  update(false);
};
$('compare').onclick = () => {
  endTurn();
  showOriginal(source.hidden);
};
$('reset').onclick = () => {
  for (const range of ranges) range.value = range.defaultValue;
  methods[0].checked = true;
  $('ink').value = $('ink').defaultValue;
  $('paper').value = $('paper').defaultValue;
  if (model) example();
  else update();
};
$('save').onclick = () => {
  endTurn();
  if (pending) { cancelAnimationFrame(pending); render(); }
  const filename = name + '-inkscreen.png';
  view.toBlob(blob => {
    if (!blob) return notify('Export failed.');
    const anchor = document.createElement('a');
    anchor.download = filename;
    anchor.href = URL.createObjectURL(blob);
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(anchor.href), 30000);
  });
};

$('demo').onchange = example;
$('open').onclick = () => $('file').click();
$('file').onchange = event => {
  load(event.target.files[0]);
  event.target.value = '';
};
document.ondragover = event => {
  event.preventDefault();
  $('stage').classList.add('dragging');
};
document.ondragleave = () => $('stage').classList.remove('dragging');
document.ondrop = event => {
  event.preventDefault();
  $('stage').classList.remove('dragging');
  load(event.dataTransfer.files[0]);
};
document.onpaste = event => load(event.clipboardData.files[0]);
example();
