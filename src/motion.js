import {uiFragment} from './ui-fragment.js';
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
export const motionEnabled = () => !reduced.matches && document.documentElement.dataset.input === 'pointer';
export const motionMs = (token, fallback = 0) => motionEnabled()
  ? parseFloat(getComputedStyle(document.documentElement).getPropertyValue(token)) || fallback : 0;

export function setupMotion() {
  const root = document.documentElement;
  root.dataset.input = 'keyboard';
  document.addEventListener('pointerdown', () => { root.dataset.input = 'pointer'; }, true);
  document.addEventListener('keydown', () => { root.dataset.input = 'keyboard'; }, true);
  const cleanup = new WeakMap();
  document.addEventListener('beforetoggle', event => {
    const element = event.target;
    if (!element.matches('.t-dropdown, .t-modal')) return;
    clearTimeout(cleanup.get(element));
    element.classList.remove('is-closing');
    const open = event.newState === 'open';
    element.classList.toggle('is-open', open);
    if (!open && motionEnabled()) {
      element.classList.add('is-closing');
      const token = element.classList.contains('t-modal') ? '--modal-close-dur' : '--dropdown-close-dur';
      cleanup.set(element, setTimeout(() => element.classList.remove('is-closing'), motionMs(token)));
    }
  }, true);
}

export function showToast(toast) {
  toast.classList.add('t-toast', 'is-open');
  toast.hidden = false;
}
export function hideToast(toast) {
  toast.classList.remove('is-open');
  toast.hidden = true;
}

// Two stable slots cover any icon pair, including monitor / sun / moon.
export function swapIcon(button, svg, key) {
  let slot = button.querySelector(':scope > .t-icon-swap');
  if (!slot) {
    slot = document.createElement('span');
    slot.className = 't-icon-swap';
    slot.setAttribute('aria-hidden', 'true');
    slot.dataset.state = 'a';
    slot.dataset.iconName = key;
    slot.replaceChildren(uiFragment(`<span class="t-icon" data-icon="a">${svg}</span><span class="t-icon" data-icon="b"></span>`));
    const previous = button.querySelector(':scope > svg');
    if (previous) previous.replaceWith(slot); else button.prepend(slot);
  } else if (slot.dataset.iconName !== key) {
    const next = slot.dataset.state === 'a' ? 'b' : 'a';
    slot.querySelector(`[data-icon="${next}"]`).replaceChildren(uiFragment(svg));
    slot.dataset.iconName = key;
    slot.dataset.state = next;
  }
}
