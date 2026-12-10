// Note colors. Actual values live in CSS variables (--note-<key>) with light and dark variants.
export const COLORS = [
  ['default', 'Default'], ['red', 'Red'], ['orange', 'Orange'], ['yellow', 'Sand'],
  ['green', 'Green'], ['teal', 'Teal'], ['blue', 'Blue'], ['darkblue', 'Dark blue'],
  ['purple', 'Purple'], ['pink', 'Pink'], ['brown', 'Brown'], ['grey', 'Grey'],
];
export const colorName = (key) => (COLORS.find(([k]) => k === key) || COLORS[0])[1];
