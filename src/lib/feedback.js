// Non-blocking notifications (toasts) and an accessible confirmation dialog.
import { h } from './dom.js';
import { icon } from './icons.js';

let region;
function toastRegion() {
  if (!region || !region.isConnected) {
    region = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'false' });
    document.body.append(region);
  }
  return region;
}

/** Show a short message. kind: 'success' | 'info' | 'error'. */
export function toast(message, kind = 'success', { timeout = 3200 } = {}) {
  const t = h(
    'div',
    { class: `toast toast-${kind}` },
    icon(kind === 'error' ? 'alert' : kind === 'info' ? 'info' : 'check'),
    h('span', {}, message),
    h('button', { type: 'button', class: 'toast-close', 'aria-label': 'Dismiss notification', onclick: () => t.remove() }, icon('close', { size: 16 })),
  );
  toastRegion().append(t);
  setTimeout(() => {
    t.classList.add('is-leaving');
    setTimeout(() => t.remove(), 250);
  }, timeout);
  return t;
}

/** Promise-based confirmation dialog built on <dialog> (focus trapping and Esc handled by the browser). */
export function confirmDialog({ title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = false }) {
  return new Promise((resolve) => {
    const titleId = `dlg-${Math.random().toString(36).slice(2)}`;
    const dlg = h(
      'dialog',
      { class: 'dialog', 'aria-labelledby': titleId },
      h('form', { method: 'dialog' },
        h('h2', { id: titleId, class: 'dialog-title' }, title),
        h('p', { class: 'dialog-body' }, message),
        h('div', { class: 'dialog-actions' },
          h('button', { type: 'submit', value: 'cancel', class: 'btn btn-secondary', autofocus: true }, cancelLabel),
          h('button', { type: 'submit', value: 'ok', class: `btn ${danger ? 'btn-danger-solid' : ''}` }, confirmLabel),
        ),
      ),
    );
    dlg.addEventListener('close', () => {
      resolve(dlg.returnValue === 'ok');
      dlg.remove();
    });
    document.body.append(dlg);
    dlg.showModal();
  });
}
