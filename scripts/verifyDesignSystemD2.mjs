import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

async function main() {
  const outDir = path.resolve('design-previews/design-system');
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const report = [];

  for (const vp of [
    { k: '390x844', w: 390, h: 844, mob: true },
    { k: '1440x900', w: 1440, h: 900, mob: false },
  ]) {
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, isMobile: vp.mob });
    const page = await ctx.newPage();
    for (const theme of ['dark', 'light']) {
      const externalFonts = [];
      const onReq = (req) => {
        if (/fonts\.googleapis|fonts\.gstatic/i.test(req.url())) externalFonts.push(req.url());
      };
      page.on('request', onReq);
      await page.goto(`http://localhost:5174/dev/design-system?theme=${theme}`, { waitUntil: 'networkidle' });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(outDir, `${vp.k}-${theme}-top.png`), fullPage: false });

      await page.locator('h2:has-text("3. Shared PressureMeter")').scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(outDir, `${vp.k}-${theme}-pressure.png`), fullPage: false });

      await page.locator('h2:has-text("6. Proposed Microcopy Changes")').scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(outDir, `${vp.k}-${theme}-microcopy.png`), fullPage: false });

      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(outDir, `${vp.k}-${theme}-full.png`), fullPage: true });
      page.off('request', onReq);

      const qa = await page.evaluate((targetW) => {
        const vw = Math.min(window.innerWidth, targetW);
        const overflowPx = Math.max(0, Math.round(document.documentElement.scrollWidth - targetW));
        const innerW = window.innerWidth;
        let smallTargets = 0;
        const smallList = [];
        let sub12 = 0;
        const sub12List = [];
        const isVis = (el) => {
          const s = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0;
        };
        for (const el of document.querySelectorAll('a,button,input,select,textarea,[role=tab],[role=radio]')) {
          if (!isVis(el)) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 43.5 || r.height < 43.5) {
            smallTargets += 1;
            smallList.push(`${(el.innerText || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 28)} ${Math.round(r.width)}x${Math.round(r.height)}`);
          }
        }
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let n;
        const seen = new Set();
        while ((n = walker.nextNode())) {
          const t = (n.nodeValue || '').trim();
          if (!t) continue;
          const el = n.parentElement;
          if (!el || seen.has(el) || !isVis(el)) continue;
          seen.add(el);
          const fs = parseFloat(getComputedStyle(el).fontSize) || 16;
          if (fs < 11.9) {
            sub12 += 1;
            sub12List.push(`${t.slice(0, 25)} ${fs}px`);
          }
        }
        const navWrap = document.querySelector('.rz-desktop-nav');
        const desktopNavClipped = navWrap && isVis(navWrap) ? navWrap.scrollWidth > navWrap.clientWidth + 2 : false;
        const bottomBtns = [...document.querySelectorAll('[data-testid="ds-mobile-bottom-nav"] button')]
          .filter(isVis)
          .map((b) => ({ text: b.innerText.trim(), w: Math.round(b.getBoundingClientRect().width), right: Math.round(b.getBoundingClientRect().right) }));
        return { overflowPx, innerW, smallTargets, smallList, sub12, sub12List, desktopNavClipped, bottomBtns };
      }, vp.w);
      report.push({ viewport: vp.k, theme, externalFonts: externalFonts.length, ...qa });
    }
    await ctx.close();
  }
  await browser.close();
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
