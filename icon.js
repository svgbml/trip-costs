// node icon.js    (needs Playwright) Draws the icons for the home screen of a phone.
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch(), page = await browser.newPage();
  for (const size of [180, 512]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<body style="margin:0"><svg viewBox="0 0 100 100" style="display:block"><rect width="100" height="100" fill="#fff"/><g fill="none" stroke-width="9">
      <path d="M26 0V100" stroke="#0b5cad"/><path d="M50 0V100" stroke="#d0202e"/><path d="M74 0V56Q74 72 90 72H100" stroke="#0a7a46"/></g>
      <path d="M26 36H74" stroke="#151b3d" stroke-width="7"/><g fill="#fff" stroke="#151b3d" stroke-width="4.5"><circle cx="26" cy="36" r="9"/><circle cx="50" cy="36" r="9"/><circle cx="74" cy="36" r="9"/></g><circle cx="50" cy="72" r="9" fill="#d0202e"/></svg>`);
    await page.screenshot({ path: `${__dirname}/icon-${size}.png` });
  }
  await browser.close();
})();
