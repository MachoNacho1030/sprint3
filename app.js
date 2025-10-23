// =========================================================
// GreenScreen • FSU Edition — App Logic (FIXED)
// =========================================================
const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];
const MAX_MULTI = 4;

const state = {
config: null,
stepOrder: [
 'screen-welcome',
 'screen-backgrounds',
 'screen-people',
 'screen-prints',
 'screen-payment',
 'screen-review',
 'screen-final'
],
current: 'screen-welcome',
// Backgrounds
backgroundsSelected: [],
bgIndex: 0,
multipleMode: false,
// Your Info
people: 1,
name: '',
delivery: { prints: 0, list: [], mode: null, emails: 0 },
// Prints (per-background)
printsByBg: {}, // { [bgId]: qty }
// Payment / totals
payment: null,
totals: { amount: 0 },
// Identities
customerNumber: null,
photoNumber: null,
// Selfie captured inside "Your Info"
selfieImage: null
};

const stepNames = [
'Welcome',
'Backgrounds',
'Your Info',
'Prints',
'Payment',
'Review',
'Final'
];

// ---------- Boot ----------
window.addEventListener('DOMContentLoaded', loadConfig);

async function loadConfig() {
const res = await fetch('config.json');
state.config = await res.json();
setupScreens();
buildProgressMarks();
buildProgressLegend();
// tap anywhere to start on Welcome
wireWelcomeTap();
$('#event-name').textContent = state.config?.event?.name || '';
go('screen-welcome');
}

// ---------- Navigation & Progress ----------
function go(id) {
$$('.screen').forEach(s => s.classList.remove('active'));
$('#' + id)?.classList.add('active');
state.current = id;
renderCrumbs();

// Debug logging to track state
console.log(`Navigating to ${id}`, {
  prints: state.delivery.prints,
  printsByBg: state.printsByBg,
  total: state.totals.amount,
  backgrounds: state.backgroundsSelected.length
});

if (id === 'screen-payment') {
  // Ensure we have the latest totals
  syncPrintsMapWithBackgrounds();
  calcTotal();
  // Double-check the total display after a brief delay
  setTimeout(() => {
    updatePaymentTotal();
  }, 100);
}

if (id === 'screen-prints') {
  syncPrintsMapWithBackgrounds();
  renderPrintsScreen();
  calcTotal();
}

if (id === 'screen-review') renderReview();
}

// New function to specifically update payment screen total
function updatePaymentTotal() {
  const price = Number(state.config?.pricing?.price_per_print || 0);
  const totalQty = Object.values(state.printsByBg).reduce((a, n) => a + (n || 0), 0);
  const amount = totalQty * price;
  
  // Look for total element in payment screen specifically
  const paymentScreen = $('#screen-payment');
  if (!paymentScreen) return;
  
  let totalEl = paymentScreen.querySelector('#order-total');
  if (!totalEl) {
    // Try the global selector
    totalEl = $('#order-total');
  }
  
  if (totalEl) {
    totalEl.textContent = `$${amount.toFixed(2)}`;
    totalEl.style.fontSize = '44px';
    totalEl.style.fontWeight = '900';
    totalEl.style.textAlign = 'right';
    totalEl.style.color = 'var(--gold-bright)';
    totalEl.style.textShadow = '0 2px 12px rgba(206,184,136,.4)';
  }
  
  console.log('Updated payment total:', amount);
}

function renderCrumbs() {
const idx = state.stepOrder.indexOf(state.current);
const total = state.stepOrder.length;
const denom = Math.max(1, total - 1);
$('#crumbs').textContent = `Step ${idx + 1} of ${total}`;
$('#progress-fill').style.width = `${(idx / denom) * 100}%`;
$('#progress-label').textContent = stepNames[idx] || '';
updateProgressMarks(idx);
updateProgressLegend(idx);
}

function buildProgressMarks() {
const wrap = $('#progress-marks');
wrap.innerHTML = '';
const total = state.stepOrder.length;
const denom = Math.max(1, total - 1);
for (let i = 0; i < total; i++) {
 const m = document.createElement('button');
 m.type = 'button';
 m.className = 'mark';
 m.style.left = `${(i / denom) * 100}%`;
 m.setAttribute('aria-label', `Go to ${stepNames[i]} (step ${i + 1} of ${total})`);
 m.dataset.stepIndex = i;
 m.addEventListener('click', () => go(state.stepOrder[i]));
 wrap.appendChild(m);
}
updateProgressMarks(0);
}

function updateProgressMarks(i) {
$$('.progress-marks .mark').forEach((m, idx) => {
 m.classList.toggle('current', idx === i);
 m.classList.toggle('done', idx < i);
});
}

function buildProgressLegend() {
const legend = $('#progress-legend');
legend.innerHTML = '';
const total = stepNames.length;
const denom = Math.max(1, total - 1);
stepNames.forEach((name, i) => {
 const el = document.createElement('div');
 el.className = 'label';
 el.textContent = name;
 el.style.left = `${(i / denom) * 100}%`;
 legend.appendChild(el);
});
}

function updateProgressLegend(i) {
const labels = $$('#progress-legend .label');
labels.forEach((el, idx) => {
 el.classList.toggle('current', idx === i);
 el.classList.toggle('done', idx < i);
});
}

// ---------- Screens Setup ----------
function setupScreens() {
// Build backgrounds grid
const strip = $('#bg-strip');
if (strip) {
 strip.innerHTML = '';
 state.config.backgrounds.choices.forEach(bg => {
 const el = document.createElement('div');
 el.className = 'bg-item';
 el.dataset.id = bg.id;
 el.innerHTML = `
 <span class="badge">✓</span>
 <img src="${bg.image}" loading="lazy" alt="${bg.title}" />
 <div class="title">${bg.title}</div>
 `;
 el.addEventListener('click', () => toggleBackground(bg, el));
 strip.appendChild(el);
 });
}

// Multi-toggle
const multiBtn = $('#btn-multi-toggle');
const multiHint = $('#bg-mode-hint');
if (multiBtn) {
 multiBtn.textContent = 'Multiple backgrounds: OFF';
 multiBtn.setAttribute('aria-pressed', 'false');
 multiBtn.classList.add('multi-off');
 multiBtn.classList.remove('multi-on');
 multiBtn.addEventListener('click', () => {
 state.multipleMode = !state.multipleMode;
 multiBtn.textContent = state.multipleMode
 ? 'Multiple backgrounds: ON'
 : 'Multiple backgrounds: OFF';
 multiBtn.setAttribute('aria-pressed', String(state.multipleMode));
 multiBtn.classList.toggle('multi-on', state.multipleMode);
 multiBtn.classList.toggle('multi-off', !state.multipleMode);
 if (multiHint) {
 multiHint.textContent = state.multipleMode
 ? 'Tap up to 4 backgrounds. Use "Use Photo(s)" when ready.'
 : 'Single-tap a background to preview, then press "Use Photo(s)".';
 }
 });
}

// Preview controls
$('#bg-prev')?.addEventListener('click', () => movePreview(-1));
$('#bg-next')?.addEventListener('click', () => movePreview(1));
$('#btn-clear')?.addEventListener('click', clearSelection);
$('#btn-bg-next')?.addEventListener('click', () => go('screen-people'));

// Other screens
setupOtherScreens();

// Initial preview paint
updatePreview();
}

// ---------- Backgrounds helpers ----------
function isSelected(id) {
return state.backgroundsSelected.some(b => String(b.id) === String(id));
}

function addBackground(bg) {
if (!isSelected(bg.id)) {
 state.backgroundsSelected.push(bg);
 state.bgIndex = state.backgroundsSelected.length - 1;
 const el = $(`.bg-item[data-id="${CSS.escape(String(bg.id))}"]`);
 if (el) el.classList.add('selected');
 enableUseIfAny();
 updatePreview();
 if (state.current === 'screen-prints') {
 syncPrintsMapWithBackgrounds();
 renderPrintsScreen();
 calcTotal();
 }
}
}

function removeBackground(id) {
const idx = state.backgroundsSelected.findIndex(b => String(b.id) === String(id));
if (idx > -1) {
 state.backgroundsSelected.splice(idx, 1);
 const el = $(`.bg-item[data-id="${CSS.escape(String(id))}"]`);
 if (el) el.classList.remove('selected');
 enableUseIfAny();
 updatePreview();
 if (state.current === 'screen-prints') {
 syncPrintsMapWithBackgrounds();
 renderPrintsScreen();
 calcTotal();
 }
}
}

function toggleBackground(bg, el) {
if (state.multipleMode) {
 if (isSelected(bg.id)) {
 removeBackground(bg.id);
 return;
 }
 if (state.backgroundsSelected.length >= MAX_MULTI) {
 el.classList.add('shake');
 setTimeout(() => el.classList.remove('shake'), 300);
 return;
 }
 addBackground(bg);
} else {
 state.backgroundsSelected = [bg];
 state.bgIndex = 0;
 $$('.bg-item').forEach(x => x.classList.remove('selected'));
 el.classList.add('selected');
 enableUseIfAny();
 updatePreview();
 if (state.current === 'screen-prints') {
 syncPrintsMapWithBackgrounds();
 renderPrintsScreen();
 calcTotal();
 }
}
}

function clearSelection() {
state.backgroundsSelected = [];
state.bgIndex = 0;
$$('.bg-item').forEach(e => e.classList.remove('selected'));
enableUseIfAny();
updatePreview();
if (state.current === 'screen-prints') {
 syncPrintsMapWithBackgrounds();
 renderPrintsScreen();
 calcTotal();
}
}

function enableUseIfAny() {
const btn = $('#btn-bg-next');
if (btn) btn.disabled = state.backgroundsSelected.length === 0;
}

function movePreview(dir) {
if (!state.backgroundsSelected.length) return;
state.bgIndex = (state.bgIndex + dir + state.backgroundsSelected.length) %
state.backgroundsSelected.length;
updatePreview();
}

function updatePreview() {
const count = state.backgroundsSelected.length;
const selCount = $('#bg-sel-count');
if (selCount) selCount.textContent = `${count} selected`;

if (count === 0) {
 $('#bg-live-preview')?.removeAttribute('src');
 $('#bg-live-title') && ($('#bg-live-title').textContent = 'Nothing selected yet');
 $('#bg-live-sub') && ($('#bg-live-sub').textContent = 'Tap tiles on the right to add them');
 return;
}

const cur = state.backgroundsSelected[state.bgIndex];
$('#bg-live-preview') && ($('#bg-live-preview').src = cur.image);
$('#bg-live-title') && ($('#bg-live-title').textContent = cur.title);
$('#bg-live-sub') && ($('#bg-live-sub').textContent = `Showing ${state.bgIndex + 1} of ${count}`);
$('#bg-preview-img') && ($('#bg-preview-img').src = cur.image);
}

// ---------- Other screens ----------
function setupOtherScreens() {
// On-screen keyboard
wireOSK();

// Name input (Your Info)
const nameEl = $('#name-input');
if (nameEl) {
 nameEl.addEventListener('click', () => {
 openOSK({
 title: 'Enter your name',
 initial: state.name || '',
 mode: 'letters',
 onCommit: v => {
 state.name = v;
 nameEl.value = v;
 }
 });
 });
}

// Emails (Your Info) — up to 3
['email-0','email-1','email-2'].forEach((id, idx) => {
 const el = $('#' + id);
 if (!el) return;
 el.addEventListener('click', () => {
 openOSK({
 title: `Enter email ${idx + 1}`,
 initial: state.delivery.list[idx] || '',
 mode: 'email',
 onCommit: v => {
 state.delivery.list[idx] = v;
 el.value = v;
 }
 });
 });
});

// People stepper (Your Info)
const pplVal = $('#people-value');
const pplWrap = $('#screen-people .stepper');
if (pplWrap && pplVal) {
 pplWrap.addEventListener('click', e => {
 const btn = e.target.closest('button.step');
 if (!btn) return;
 const theStep = Number(btn.dataset.step);
 const max = state.config.limits?.max_people ?? 12;
 state.people = Math.min(max, Math.max(1, state.people + theStep));
 pplVal.textContent = state.people;
 });
}

// Selfie capture (Your Info)
setupSelfie();

// Payment
const pwrap = $('#payment-cards');
if (pwrap) {
 pwrap.innerHTML = '';
 (state.config.payments?.allowed || []).forEach(p => {
 const c = document.createElement('div');
 c.className = 'cardbtn';
 c.textContent = String(p).toUpperCase();
 c.addEventListener('click', () => {
 $$('.cardbtn', pwrap).forEach(x => x.classList.remove('selected'));
 c.classList.add('selected');
 state.payment = p;
 const nextBtn = $('#btn-payment-next');
 if (nextBtn) nextBtn.disabled = false;
 calcTotal();
 });
 pwrap.appendChild(c);
 });
 if (state.config.pricing?.mode === 'free') {
 pwrap.innerHTML = '<div class="cardbtn selected">FREE</div>';
 state.payment = 'free';
 const nextBtn = $('#btn-payment-next');
 if (nextBtn) nextBtn.disabled = false;
 $('#order-total') && ($('#order-total').textContent = '$0.00');
 }
}

// Nav buttons
$$('[data-next]').forEach(b => b.addEventListener('click', () => {
 const next = b.dataset.next;
 if (!next) return;
 go(next);
}));
$$('[data-prev]').forEach(b => b.addEventListener('click', () => {
 const idx = state.stepOrder.indexOf(state.current);
 if (idx > 0) go(state.stepOrder[idx - 1]);
}));

// Confirm
$('#btn-confirm')?.addEventListener('click', () => {
 state.customerNumber = `C${Date.now().toString().slice(-6)}`;
 state.photoNumber = Math.floor(1000 + Math.random() * 9000);
 go('screen-final');
});

// Print / Restart
$('#btn-print')?.addEventListener('click', () => { buildReceipt(); window.print(); });
$('#btn-new')?.addEventListener('click', () => window.location.reload());
}

// ---------- Welcome: tap anywhere to start ----------
function wireWelcomeTap() {
const sec = $('#screen-welcome');
if (!sec) return;
sec.style.cursor = 'pointer';

const start = () => {
 if (document.querySelector('dialog[open]')) return;
 go('screen-backgrounds');
};
sec.addEventListener('pointerdown', start, { capture: true });
sec.addEventListener('click', start, { capture: true });
}

// ---------- Selfie (embedded in Your Info) ----------
function setupSelfie() {
const video = $('#selfie-video');
const canvas = $('#selfie-canvas');
const btnStart = $('#btn-start-selfie');
const btnCapture = $('#btn-capture-selfie');
const btnRetake = $('#btn-retake-selfie');
let stream = null;

btnStart?.addEventListener('click', async () => {
 try {
 stream = await navigator.mediaDevices.getUserMedia({ video: true });
 if (!video) return;
 video.srcObject = stream;
 video.classList.remove('hidden');
 btnCapture?.classList.remove('hidden');
 btnStart.classList.add('hidden');
 } catch {
 alert('Camera access denied or unavailable.');
 }
});

btnCapture?.addEventListener('click', () => {
 if (!video || !canvas) return;
 const ctx = canvas.getContext('2d');
 canvas.width = video.videoWidth || 640;
 canvas.height = video.videoHeight || 480;
 ctx.drawImage(video, 0, 0);
 state.selfieImage = canvas.toDataURL('image/png');
 canvas.classList.remove('hidden');
 video.classList.add('hidden');
 btnCapture.classList.add('hidden');
 btnRetake?.classList.remove('hidden');
 if (stream) stream.getTracks().forEach(t => t.stop());
});

btnRetake?.addEventListener('click', () => {
 if (!canvas || !btnStart) return;
 canvas.classList.add('hidden');
 btnRetake.classList.add('hidden');
 btnStart.classList.remove('hidden');
 delete state.selfieImage;
});
}

// ---------- PRINTS: per-background grid ----------
function syncPrintsMapWithBackgrounds() {
const ids = new Set(state.backgroundsSelected.map(b => String(b.id)));
// add missing with 0
state.backgroundsSelected.forEach(b => {
 const key = String(b.id);
 if (!(key in state.printsByBg)) state.printsByBg[key] = 0;
});
// remove entries that no longer exist
Object.keys(state.printsByBg).forEach(key => {
 if (!ids.has(key)) delete state.printsByBg[key];
});
// Keep delivery.prints as the sum
state.delivery.prints = Object.values(state.printsByBg).reduce((a, n) => a + (n || 0), 0);
}

function renderPrintsScreen() {
const containerId = 'prints-grid';
let grid = $('#' + containerId);
// If your HTML doesn't have a prints grid, create it once
if (!grid) {
 const host = $('#screen-prints');
 if (!host) return;
 grid = document.createElement('div');
 grid.id = containerId;
 grid.className = 'prints-grid';
 const navRow = host.querySelector('.row');
 host.insertBefore(grid, navRow || host.lastChild);
}

// Build cards
const price = Number(state.config?.pricing?.price_per_print || 0);
grid.innerHTML = '';
if (!state.backgroundsSelected.length) {
 grid.innerHTML = `<div class="card center" style="padding:24px;">No backgrounds selected yet.</div>`;
 $('#prints-value') && ($('#prints-value').textContent = String(state.delivery.prints || 0));
 $('#order-total') && ($('#order-total').textContent = `$${(price * (state.delivery.prints || 0)).toFixed(2)}`);
 return;
}

state.backgroundsSelected.forEach(bg => {
 const key = String(bg.id);
 const qty = state.printsByBg[key] || 0;
 const itemTotal = qty * price;
 const card = document.createElement('div');
 card.className = 'card';
 card.style.display = 'grid';
 card.style.gridTemplateColumns = '160px 1fr';
 card.style.gap = '12px';
 card.style.alignItems = 'center';

 card.innerHTML = `
 <div>
 <img src="${bg.image}" alt="${bg.title}"
style="width:100%;max-width:160px;border-radius:10px;border:2px solid rgba(206,184,136,.25)" />
 </div>
 <div>
 <div style="font-weight:900;margin-bottom:6px;">${bg.title}</div>
 <div class="stepper" data-bg="${key}" style="justify-content:flex-start;gap:14px;margin:6px 0;">
 <button class="step" data-step="-1">–</button>
 <div class="value" data-role="qty">${qty}</div>
 <button class="step" data-step="1">+</button>
 </div>
 <div style="display:flex;gap:10px;align-items:center;">
 <div class="muted">Item subtotal: <strong>$${itemTotal.toFixed(2)}</strong></div>
 <button class="ghost xl" data-clear="${key}" style="min-width:110px;min-height:44px;font-size:15px;">Clear</button>
 </div>
 </div>
 `;
 grid.appendChild(card);
});

// Delegate clicks (one-time per render)
grid.addEventListener('click', onPrintsGridClick, { once: true });

// Reflect overall count and total
$('#prints-value') && ($('#prints-value').textContent = String(state.delivery.prints || 0));
$('#price-per-print') && ($('#price-per-print').textContent = price.toFixed(2));
calcTotal();
}

function onPrintsGridClick(e) {
const stepBtn = e.target.closest('button.step');
const clearBtn = e.target.closest('button[data-clear]');
const price = Number(state.config?.pricing?.price_per_print || 0);

if (stepBtn) {
 const stepper = stepBtn.closest('.stepper');
 if (!stepper) return;
 const bgKey = String(stepper.dataset.bg);
 const step = Number(stepBtn.dataset.step);
 const current = Number(state.printsByBg[bgKey] || 0);
 const max = state.config.delivery?.max_prints ?? 10;
 const next = Math.min(max, Math.max(0, current + step));
 state.printsByBg[bgKey] = next;

 // Update delivery.prints sum + UI
 state.delivery.prints = Object.values(state.printsByBg).reduce((a, n) => a + (n || 0), 0);

 // Update this card only
 stepper.querySelector('[data-role="qty"]').textContent = String(next);
 const card = stepper.closest('.card');
 const itemSubtotalEl = card.querySelector('.muted strong');
 if (itemSubtotalEl) itemSubtotalEl.textContent = `$${(next * price).toFixed(2)}`;

 // Reflect legacy display & totals
 $('#prints-value') && ($('#prints-value').textContent = String(state.delivery.prints || 0));
 calcTotal();

 // Rebind once-per-render handler
 const grid = $('#prints-grid');
 grid && grid.addEventListener('click', onPrintsGridClick, { once: true });
 return;
}

if (clearBtn) {
 const key = String(clearBtn.dataset.clear);
 state.printsByBg[key] = 0;
 state.delivery.prints = Object.values(state.printsByBg).reduce((a, n) => a + (n || 0), 0);
 renderPrintsScreen();
 calcTotal();
 return;
}
}

// ---------- Pricing / Review / Receipt ----------
function calcTotal() {
const price = Number(state.config?.pricing?.price_per_print || 0);
const totalQty = Object.values(state.printsByBg).reduce((a, n) => a + (n || 0), 0);
state.delivery.prints = totalQty;
state.totals.amount = totalQty * price;

console.log('calcTotal:', { price, totalQty, amount: state.totals.amount });

// Update all locations where total might appear
const totalEls = document.querySelectorAll('#order-total');
totalEls.forEach(el => {
  el.textContent = `$${state.totals.amount.toFixed(2)}`;
});

// Also update the prints screen total if it exists
const printsTotal = $('#screen-prints #order-total');
if (printsTotal) {
  printsTotal.textContent = `$${state.totals.amount.toFixed(2)}`;
}
}

function renderReview() {
  const r = $('#review'); 
  if (!r) return;

  const titles = state.backgroundsSelected.map(b => b.title);
  const bgSummary = titles.length ? titles.join(', ') : '(none)';

  const price = Number(state.config?.pricing?.price_per_print || 0);
  const items = state.backgroundsSelected
    .map(b => {
      const qty = state.printsByBg[String(b.id)] || 0;
      if (!qty) return null;
      return `${b.title} × ${qty} = $${(qty * price).toFixed(2)}`;
    })
    .filter(Boolean);

  const selfieBlock = state.selfieImage
    ? `
      <div class="review-selfie-col">
        <div class="review-section-title">Your Selfie</div>
        <img src="${state.selfieImage}" alt="Your selfie" class="review-selfie-img" />
      </div>
    `
    : `
      <div class="review-selfie-col">
        <div class="review-section-title">Your Selfie</div>
        <div class="muted">(none)</div>
      </div>
    `;

  r.innerHTML = `
    <div class="review-grid">
      <div>
        <div class="review-section-title">Backgrounds</div>
        <div>${bgSummary}</div>

        <div class="review-section-title">People</div>
        <div>${state.people}</div>

        <div class="review-section-title">Prints Breakdown</div>
        <div>${items.length ? items.join('<br>') : '(none)'}</div>
      </div>

      <div>
        <div class="review-section-title">Name</div>
        <div>${state.name || '(none)'}</div>

        <div class="review-section-title">Prints (Total)</div>
        <div>${state.delivery.prints || 0}</div>

        <div class="review-section-title">Payment</div>
        <div>${(state.payment || '').toUpperCase()}</div>

        <div class="review-section-title">Total</div>
        <div>$${(state.totals.amount || 0).toFixed(2)}</div>
      </div>

      ${selfieBlock}
    </div>
  `;
}

function buildReceipt() {
const now = new Date();
const date = now.toLocaleDateString('en-US');
const time = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
$('#r-event') && ($('#r-event').textContent = state.config.event.name);
$('#r-name') && ($('#r-name').textContent = state.name || '(none)');
$('#r-custnum') && ($('#r-custnum').textContent = state.customerNumber || '');
$('#r-date') && ($('#r-date').textContent = date);
$('#r-time') && ($('#r-time').textContent = time);
$('#r-people') && ($('#r-people').textContent = state.people);
$('#r-bgs') && ($('#r-bgs').textContent = state.backgroundsSelected.map(b => b.title).join(', '));
$('#r-prints') && ($('#r-prints').textContent = state.delivery.prints || 0);
$('#r-payment') && ($('#r-payment').textContent = (state.payment || '').toUpperCase());
$('#r-hotline') && ($('#r-hotline').textContent = state.config.support.hotline);

// Operator copy
$('#o-name') && ($('#o-name').textContent = state.name || '(none)');
$('#o-photonum') && ($('#o-photonum').textContent = state.photoNumber);
$('#o-date') && ($('#o-date').textContent = date);
$('#o-time') && ($('#o-time').textContent = time);
$('#o-people') && ($('#o-people').textContent = state.people);
$('#o-bg') && ($('#o-bg').textContent = state.backgroundsSelected.map(b => b.id).join(', '));
$('#o-prints') && ($('#o-prints').textContent = state.delivery.prints || 0);
$('#o-delivery') && ($('#o-delivery').textContent = state.delivery.list.filter(e => e).join(', ') || 'Prints only');
}

// ---------- On-screen keyboard ----------
function wireOSK() {}

function openOSK({ title = 'Enter Text', initial = '', mode = 'letters', onCommit }) {
const dlg = $('#osk');
const disp = $('#osk-display');
const keysWrap = $('#osk-keys');
if (!dlg || !disp || !keysWrap) return;

$('#osk-title').textContent = title;
disp.textContent = initial || '';
const LETTERS = 'QWERTYUIOPASDFGHJKLZXCVBNM'.split('');
const EMAIL = '1234567890qwertyuiopasdfghjklzxcvbnm@._-+'.split('');
keysWrap.innerHTML = '';
keysWrap.className = 'osk-keys';
const keys = (mode === 'letters') ? LETTERS : EMAIL;

keys.forEach(ch => {
 const b = document.createElement('button');
 b.type = 'button';
 b.className = 'secondary';
 b.textContent = ch;
 b.addEventListener('click', () => { disp.textContent += ch; });
 keysWrap.appendChild(b);
});

function handler(e) {
 const act = e.target?.dataset?.act;
 if (!act) return;
 if (act === 'backspace') disp.textContent = disp.textContent.slice(0, -1);
 else if (act === 'clear') disp.textContent = '';
 else if (act === 'space') disp.textContent += ' ';
 else if (act === 'ok') {
 const val = disp.textContent.trim();
 try { onCommit && onCommit(val); }
 finally {
 dlg.close();
 dlg.removeEventListener('click', handler);
 }
 }
}

dlg.addEventListener('click', handler);
dlg.showModal();
}