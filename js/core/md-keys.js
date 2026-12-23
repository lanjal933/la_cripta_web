// Atajos de markdown en cualquier cuadro de texto: Ctrl+B negrita, Ctrl+I cursiva, Ctrl+K enlace.
// Usa insertText para que Ctrl+Z del navegador siga funcionando.
(function () {
  const WRAP = { b: ['**', '**', 'negrita'], i: ['*', '*', 'cursiva'], k: ['[', '](https://)', 'enlace'] };
  document.addEventListener('keydown', (e) => {
    const box = e.target;
    const wrap = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && WRAP[e.key.toLowerCase()];
    if (!wrap || box.tagName !== 'TEXTAREA' || box.readOnly || box.disabled) return;
    e.preventDefault();
    const [open, close, hint] = wrap;
    const start = box.selectionStart;
    const picked = box.value.slice(start, box.selectionEnd) || hint;
    if (!document.execCommand('insertText', false, open + picked + close)) {
      box.setRangeText(open + picked + close, start, box.selectionEnd, 'end');
      box.dispatchEvent(new Event('input', { bubbles: true }));
    }
    box.setSelectionRange(start + open.length, start + open.length + picked.length);
  });
})();
