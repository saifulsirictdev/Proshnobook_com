module.exports = {
  plugins: {
    tailwindcss: {},
    [require.resolve('./scripts/postcss-desktop-type.cjs')]: {},
    autoprefixer: {},
  },
};
