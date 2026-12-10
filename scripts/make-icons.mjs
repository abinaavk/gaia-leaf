// Renders the PWA icons from the leaf logo. Run: node scripts/make-icons.mjs
import {chromium} from '@playwright/test';
import {mkdirSync} from 'node:fs';

const leaf = (scale, bg) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="100%" height="100%">
  ${bg}
  <g transform="translate(24 24) scale(${scale}) translate(-24 -24)">
    <path d="M35 11C17 10 9 21 17 31c10 8 21-1 18-20Z" fill="#d9f0cf"/>
    <path d="M13 36 29 20M22 27l-1-8M25 24l8 1" fill="none" stroke="#2e7d4f" stroke-width="2.4" stroke-linecap="round"/>
  </g>
</svg>`;
const rounded = '<rect width="48" height="48" rx="11" fill="#2e7d4f"/>';
const full = '<rect width="48" height="48" fill="#2e7d4f"/>';
const jobs = [
  ['public/icons/icon-192.png', 192, leaf(1.15, rounded)],
  ['public/icons/icon-512.png', 512, leaf(1.15, rounded)],
  ['public/icons/maskable-512.png', 512, leaf(0.85, full)],
];
mkdirSync('public/icons', {recursive: true});
const browser = await chromium.launch();
for (const [file, size, svg] of jobs) {
  const page = await browser.newPage({viewport: {width: size, height: size}});
  await page.setContent(`<body style="margin:0;background:transparent;width:${size}px;height:${size}px">${svg}</body>`);
  await page.screenshot({path: file, omitBackground: true});
  await page.close();
}
await browser.close();
console.log('icons written');
