import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const localPwUrl = new URL('../_tools/playwright/node_modules/playwright/index.mjs', import.meta.url);
const pwSpecifier = process.env.PLAYWRIGHT_PATH
  ? pathToFileURL(process.env.PLAYWRIGHT_PATH).href
  : fs.existsSync(fileURLToPath(localPwUrl))
    ? localPwUrl.href
    : 'playwright';

const pw = await import(pwSpecifier);
export const { chromium, firefox, webkit, devices, request } = pw;
export default pw;
