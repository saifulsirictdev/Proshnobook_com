// One desktop readability scale for Tailwind utilities AND route-local CSS.
// Scale absolute type lengths, not em/% (which already follow their parent).
// Geometry, spacing, weights and font choices are deliberately left alone.
module.exports = () => ({
  postcssPlugin: 'qm-desktop-type',
  OnceExit(root) {
    root.walkDecls(/^(font-size|line-height)$/, (decl) => {
      if (decl.value.includes('var(--qm-desktop-min-type')) return;
      const original = decl.value;
      if (!decl.value.includes('var(--qm-desktop-type-scale')) {
        decl.value = decl.value.replace(
          /(?<![\w.-])(\d*\.?\d+)(px|rem|pt|pc|in|cm|mm|vw|vh|vmin|vmax)\b/g,
          (_, number, unit) => `calc(${number}${unit} * var(--qm-desktop-type-scale, 1))`,
        );
      }
      // A desktop-only floor also rescues 10–12px captions. Documents reset
      // both custom properties, so paper/measurement/print metrics never grow.
      // Do not rewrite inherited, relative em/% or keyword font-size values.
      if (decl.prop === 'font-size' && (decl.value !== original || decl.value.includes('var(--qm-desktop-type-scale'))) {
        decl.value = `max(var(--qm-desktop-min-type, 0px), ${decl.value})`;
      }
    });
  },
});
module.exports.postcss = true;
