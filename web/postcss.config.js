export default {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
    cssnano: {
      preset: ['default', {
        discardComments: { removeAll: true },
        normalizeWhitespace: true,
        minifySelectors: true,
        minifyFontValues: true,
        minifyParams: true,
        convertValues: true,
        reduceIdents: true,
        zindex: false,
      }]
    },
  },
}
