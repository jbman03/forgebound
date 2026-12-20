// Small HTML overlay for text entry (works with phone keyboards). Resolves to the value or null.
export function domPrompt({ title, value = '', placeholder = '', multiline = false, okText = 'OK', cancelText = 'Cancel', note = '', readonly = false, input: showInput = true, danger = false }) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;inset:0;background:rgba(5,6,10,.82);display:flex;align-items:center;justify-content:center;z-index:20;font:16px system-ui,sans-serif;color:#f1e6c8';
    const box = document.createElement('div');
    box.style.cssText = 'background:#10131c;border:2px solid #d8b45a;border-radius:8px;padding:16px;width:min(420px,88vw);display:flex;flex-direction:column;gap:10px';
    const h = document.createElement('div'); h.textContent = title; h.style.cssText = 'font-weight:600;font-size:17px';
    const input = document.createElement(multiline ? 'textarea' : 'input');
    input.value = value; input.placeholder = placeholder; input.readOnly = readonly;
    input.style.cssText = `font:16px monospace;padding:8px;border-radius:4px;border:1px solid #6a6a70;background:#1a1d29;color:#f1e6c8;${multiline ? 'height:110px;word-break:break-all' : ''}`;
    if (!multiline) { input.maxLength = 16; input.autocomplete = 'off'; }
    const msg = document.createElement('div'); msg.textContent = note; msg.style.cssText = 'font-size:13px;color:#d8a0a0;min-height:16px';
    const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:10px;justify-content:flex-end';
    const btn = (t, primary) => { const b = document.createElement('button'); b.textContent = t;
      b.style.cssText = `font:15px system-ui;padding:10px 16px;border-radius:6px;border:1px solid #d8b45a;min-height:44px;background:${primary ? '#d8b45a' : '#2a2f45'};color:${primary ? '#10131c' : '#f1e6c8'}`; return b; };
    const done = (v) => { wrap.remove(); resolve(v); };
    // pointerup works for touch and mouse even when the game canvas cancels synthetic clicks
    const onTap = (el, fn) => el.addEventListener('pointerup', (e) => { e.preventDefault(); e.stopPropagation(); fn(); });
    const ok = btn(okText, true); onTap(ok, () => done(input.value));
    if (cancelText) { const c = btn(cancelText, false); onTap(c, () => done(null)); row.append(c); }
    row.append(ok);
    input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && !multiline) done(input.value); });
    if (danger) { ok.style.background = '#c8503c'; ok.style.borderColor = '#c8503c'; ok.style.color = '#fff'; }
    for (const ev of ['pointerdown', 'pointermove', 'touchstart', 'touchend', 'mousedown', 'mouseup']) wrap.addEventListener(ev, (e) => e.stopPropagation());
    box.append(...(showInput ? [h, input, msg, row] : [h, msg, row])); wrap.append(box); document.body.append(wrap);
    wrap.setError = (t) => { msg.textContent = t; };
    setTimeout(() => { if (showInput) { input.focus(); if (readonly) input.select(); } else ok.focus(); }, 30);
  });
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

export const domConfirm = (title, okText = 'Yes', opts = {}) =>
  domPrompt({ title, okText, input: false, ...opts }).then((v) => v !== null);
