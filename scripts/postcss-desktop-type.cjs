// One desktop readability scale for Tailwind utilities AND route-local CSS.
// Scale absolute type lengths, not em/% (which already follow their parent).
// Geometry, spacing, weights and font choices are deliberately left alone.
module.exports = () => ({
  postcssPlugin: 'qm-desktop-type',
  OnceExit(root) {
    root.walkDecls(/^(font-size|line-height)$/, (decl) => {
      if (decl.value.includes('var(--qm-desktop-type-scale')) return;
      decl.value = decl.value.replace(
        /(?<![\w.-])(\d*\.?\d+)(px|rem|pt|pc|in|cm|mm|vw|vh|vmin|vmax)\b/g,
        (_, number, unit) => `calc(${number}${unit} * var(--qm-desktop-type-scale, 1))`,
      );
    });
  },
});
module.exports.postcss = true;
