// Mirrors the webpack `?raw` rule in next.config.ts: the file's text becomes the default export.
module.exports = {
  process(sourceText) {
    return { code: `module.exports = ${JSON.stringify(sourceText)}` }
  },
}
