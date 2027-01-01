// Is somebody using the keyboard? <html data-keys> says so, from the first key to the next click or tap. A dialog gives
// its main button the focus when it opens, and browsers would draw a ring there for people who only ever tap
// (styles/_controls.scss).
const root = document.documentElement;
addEventListener('keydown', event => {
  if (!['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) root.dataset.keys = '';
}, true);
addEventListener('pointerdown', () => { delete root.dataset.keys; }, true);
