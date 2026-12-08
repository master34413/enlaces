const routes = require('../.tmp/layout-shift/routes.json');
const base = '#org/' + routes.org;
const space = '/' + base + '/space/personal';
const wait = (page) => page.waitForTimeout(800);
async function box(page, selector) { return page.locator(selector).first().boundingBox(); }
async function sample(page, name, selector, action) {
  await page.locator(selector).first().evaluate(async element => {
    const dialog = element.closest('dialog');
    if (dialog) await Promise.all(dialog.getAnimations().map(animation => animation.finished.catch(() => {})));
  });
  const before = await box(page, selector);
  await action(); await wait(page);
  const after = await box(page, selector);
  return { name, selector, before, after };
}
module.exports = {
  baseURL: 'http://127.0.0.1:4179', storageState: '.tmp/layout-shift/storage.json',
  network: 'slow4g', settle: 1400,
  routes: ['/', '/' + base + '/all', space, '/' + base + '/collection/' + routes.collection, '/' + base + '/tags', '/' + base + '/tag/design', '/' + base + '/untagged', '/' + base + '/import'],
  flows: {
    'validation-centered': { route: space, steps: async page => {
      if (page.viewportSize().width < 680) await page.locator('.topbar [data-action=toggle-nav]').click();
      await page.locator('[data-action=create-space]').click();
      const samples = [await sample(page, 'empty-name-error', '#dialog [type=submit]', () => page.locator('#dialog [type=submit]').click())];
      await page.locator('#dialog [data-action=close-dialog]').first().click();
      return samples;
    } },
    'navigation-and-side-form': { route: space, steps: async page => {
      const samples=[];
      if (page.viewportSize().width < 680) {
        samples.push(await sample(page, 'nav-open-background', 'h1', () => page.locator('.topbar [data-action=toggle-nav]').click()));
        await page.locator('.rail [data-action=toggle-nav]').click(); await wait(page);
      }
      await page.locator('[data-action=add-link]').first().click();
      samples.push(await sample(page, 'invalid-url-side-form', '#dialog [type=submit]', async () => {
        await page.locator('#dialog [name=url]').fill('invalid-url'); await page.locator('#dialog [type=submit]').click();
      }));
      await page.locator('#dialog [data-action=close-dialog]').first().click();
      return samples;
    } },
    'quick-capture-and-menu': { route: space, steps: async page => {
      const samples=[];
      await page.locator('[data-action=quick-open]').first().click();
      await page.locator('#quick-url').fill('invalid-url');
      samples.push(await sample(page, 'invalid-quick-url', '.quick-capture .quick-capture-actions', () => page.locator('.quick-capture [type=submit]').click()));
      await page.locator('[data-action=quick-cancel]').click();
      await page.locator('[data-action=collection-menu]').first().click(); await wait(page);
      await page.locator('[data-action=collection-menu]').first().click(); await wait(page);
      return samples;
    } },
  },
};
