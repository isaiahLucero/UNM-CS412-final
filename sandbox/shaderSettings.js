export const SCHEMA = [
  { group: 'Sunlight', items: [
    { key: 'sigmaSun', label: 'Absorption', type: 'vec3', min: 0, max: 0.4, step: 0.005, value: [0.15, 0.05, 0.02] },
    { key: 'ambient',  label: 'Ambient',    type: 'range', min: 0, max: 1, step: 0.01, value: 0.0 },
  ]},
  { group: 'Haze (color shift)', items: [
    { key: 'sigmaView', label: 'Haze', type: 'vec3', min: 0, max: 0.2, step: 0.002, value: [0.05, 0.035, 0.025] },
  ]},
  { group: 'Fog (obscuring)', items: [
    { key: 'fogDensity', label: 'Density',      type: 'range', min: 0, max: 0.15, step: 0.001, value: 0.04 },
    { key: 'surfaceFog', label: 'Surface scale', type: 'range', min: 0, max: 1, step: 0.01, value: 0.3 },
    { key: 'deepFog',    label: 'Deep scale',    type: 'range', min: 0, max: 2, step: 0.01, value: 1.0 },
  ]},
  { group: 'Water color', items: [
    { key: 'shallowWater',   label: 'Shallow', type: 'color', value: [0.10, 0.45, 0.65] },
    { key: 'deepWater',      label: 'Deep',    type: 'color', value: [0.00, 0.03, 0.12] },
    { key: 'colorDepthRate', label: 'Depth rate', type: 'range', min: 0.005, max: 0.2, step: 0.001, value: 0.03 },
  ]},
];

const STORE = 'shadingSettings';
export const defaults = {};
export const settings = {};
for (const g of SCHEMA) for (const it of g.items) {
  defaults[it.key] = structuredClone(it.value);
  settings[it.key] = structuredClone(it.value);
}
try { Object.assign(settings, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch {}

export function save() {
  try { localStorage.setItem(STORE, JSON.stringify(settings)); } catch {}
}