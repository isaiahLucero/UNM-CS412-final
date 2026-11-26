export const shaderSettings = {};

const hexToRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

export function initShadingUI() {
  const panel = document.getElementById('shading');

  panel.querySelectorAll('input[data-key]').forEach(input => {
    const key = input.dataset.key;
    const idx = input.dataset.i;            // undefined for single values
    const out = input.parentElement.querySelector('output');

    const read = () => {
      const v = input.type === 'color' ? hexToRgb(input.value) : parseFloat(input.value);
      if (idx !== undefined) {
        shaderSettings[key] ??= [0, 0, 0];
        shaderSettings[key][+idx] = v;
      } else {
        shaderSettings[key] = v;
      }
      if (out) out.textContent = (+input.value).toFixed(3);
    };

    input.addEventListener('input', read);
    input.addEventListener('change', () => input.blur());   // give keys back to the sub
    read();                                                  // load the HTML default
  });

  // open / close
  document.getElementById('shadingBtn').addEventListener('click', () => panel.hidden = !panel.hidden);
  window.addEventListener('keydown', e => { if (e.key === 'Escape') panel.hidden = true; });

  // keep the camera controls from reacting to the panel
  for (const ev of ['pointerdown', 'wheel', 'dblclick'])
    panel.addEventListener(ev, e => e.stopPropagation());
}