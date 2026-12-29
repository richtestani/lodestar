// The build prerenders pages with regular Chrome, so npm install doesn't
// need Puppeteer's second browser. Skipping it makes installs quicker.
module.exports = {
  'chrome-headless-shell': { skipDownload: true },
}
