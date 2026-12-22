const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ENTITIES[char]);

const TRAVEL_MS = 1600;

const TRUCK = `
  <svg viewBox="0 0 44 28" width="40" height="26" aria-hidden="true">
    <rect class="truck-cargo" x="1" y="3" width="25" height="18" rx="3"/>
    <path class="truck-cab" d="M27 8h8.2a3 3 0 0 1 2.4 1.2l4.2 5.6a3 3 0 0 1 .6 1.8V19a2 2 0 0 1-2 2H27z"/>
    <path class="truck-window" d="M30 11h4.6l3.4 4.6h-8z"/>
    <path class="truck-moon" d="M16.5 7.5a5 5 0 1 0 0 9 4.2 4.2 0 0 1 0-9z"/>
    <g class="truck-wheel"><circle cx="10" cy="22" r="4.5"/><path d="M10 19.5v5"/></g>
    <g class="truck-wheel"><circle cx="34" cy="22" r="4.5"/><path d="M34 19.5v5"/></g>
  </svg>`;

const ratio = (index, count) => (count > 1 ? index / (count - 1) : 0);

const stepClass = (position, index) => (position < index ? 'is-done' : position === index ? 'is-done is-current' : '');

// `from` avtomobilin hazırda dayandığı addımdır; playTrackers onu hədəfə sürür.
export function trackerTemplate({ steps, index }, from) {
  const start = Math.min(from, steps.length - 1);
  return `
    <div class="tracker ${start === steps.length - 1 ? 'is-delivered' : ''}" data-from="${start}" data-to="${index}"
      style="--steps:${steps.length}; --progress:${ratio(start, steps.length)}">
      <div class="tracker-line" aria-hidden="true">
        <span class="tracker-fill"></span>
        <span class="tracker-truck">${TRUCK}</span>
      </div>
      <ol class="tracker-steps" aria-label="Sifarişin izlənməsi">
        ${steps.map((step, position) => `
          <li class="${stepClass(position, start)}" ${position === index ? 'aria-current="step"' : ''}>
            <span class="tracker-dot"></span>
            <span class="tracker-label">${esc(step.label)}</span>
          </li>`).join('')}
      </ol>
    </div>`;
}

function drive(tracker) {
  const from = Number(tracker.dataset.from);
  const to = Number(tracker.dataset.to);
  const items = tracker.querySelectorAll('li');
  const distance = Math.abs(to - from);
  if (!distance) return;

  items.forEach((item, position) => {
    // Nöqtələr avtomobil onlara çatdıqca yanır.
    const passed = Math.min(Math.abs(position - from), distance);
    item.style.setProperty('--delay', `${Math.round(passed / distance * TRAVEL_MS)}ms`);
    item.className = stepClass(position, to);
  });
  tracker.classList.remove('is-delivered');
  tracker.classList.toggle('is-reversing', to < from);
  tracker.classList.add('is-moving');
  tracker.style.setProperty('--progress', ratio(to, items.length));
  tracker.dataset.from = to;
  setTimeout(() => {
    tracker.classList.remove('is-moving', 'is-reversing');
    tracker.classList.toggle('is-delivered', to === items.length - 1);
  }, TRAVEL_MS);
}

export function playTrackers(root, delay = 0) {
  setTimeout(() => {
    // Başlanğıc mövqe çəkilsin deyə iki kadr gözlənilir, əks halda keçid animasiyası işləmir.
    requestAnimationFrame(() => requestAnimationFrame(() => root.querySelectorAll('.tracker').forEach(drive)));
  }, delay);
}
