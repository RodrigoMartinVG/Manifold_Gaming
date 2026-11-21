import { expect, test } from '@playwright/test';
import { afterSteps, errors } from './helpers';

/**
 * THE FORGE (the forge's S3, decision 0038): its page on the games' shell, its range in first person: the title, the
 * opening's lines, the level with its light worked out apart, what a frame draws within the floor's budget, the HUD
 * naming the weapon in the hands and what it holds, and a slot's key raising another.
 */
test('the forge: its range in first person, its light worked out, the frame within budget, a weapon raised by its key', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const list = errors(page);
  const game = page.locator('#game');
  await page.addInitScript(() => localStorage.setItem('mg-forge-hint-seen', '1'));
  await page.goto('jugar/forja/');
  await expect(game).toHaveAttribute('data-dialog', 'La forja', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Jugar', exact: true }).click();
  await page.getByRole('button', { name: 'Seguir' }).click();
  await page.getByRole('button', { name: 'Seguir' }).click();
  await expect(game).toHaveAttribute('data-level', 'range');
  await expect(game).toHaveAttribute('data-baked', 'yes', { timeout: 60_000 });
  await expect.poll(async () => Number(await game.getAttribute('data-draws')), { timeout: 30_000 }).toBeGreaterThan(10);
  expect(Number(await game.getAttribute('data-draws'))).toBeLessThan(300);
  expect(Number(await game.getAttribute('data-triangles'))).toBeLessThan(50_000);
  const hud = page.locator('.mg-hud');
  await expect(hud).toContainText('martillo');
  await page.keyboard.press('Digit2');
  await expect(hud).toContainText('remachadora 12/36');
  expect(list).toEqual([]);
});

/**
 * (The forge's S3b) WHAT A SHOT LEAVES: rivets fired down the hall at its far wall leave their marks on it (the
 * architect's, by the face's surface) and throw their casings, which stay; the HUD counts the rivets spent.
 */
test('the forge: rivets fired at the hall’s far wall leave their marks and throw their casings', async ({ page }) => {
  test.setTimeout(120_000);
  const list = errors(page);
  const game = page.locator('#game');
  await page.addInitScript(() => {
    localStorage.setItem('mg-forge-hint-seen', '1');
    // Headless Chromium refuses a real pointer lock: this stands in for it (the canvas holds the mouse once clicked).
    let locked: Element | null = null;
    Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked, configurable: true });
    const lock = (to: Element) => {
      locked = to;
      document.dispatchEvent(new Event('pointerlockchange'));
      return Promise.resolve();
    };
    Element.prototype.requestPointerLock = function (this: Element) {
      return lock(this);
    };
  });
  // In the hall, beside the lanes (nothing between it and the far wall, 26 m ahead).
  await page.goto('jugar/forja/#recipe=wait+1;set+delver+transform.position+4.5+1+-20');
  await page.getByRole('button', { name: 'Jugar', exact: true }).click({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Seguir' }).click();
  await page.getByRole('button', { name: 'Seguir' }).click();
  await expect(game).toHaveAttribute('data-baked', 'yes', { timeout: 60_000 });
  const box = (await page.locator('#game canvas').first().boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.down('Digit2');
  await afterSteps(page, 20);
  await page.keyboard.up('Digit2');
  await afterSteps(page, 20);
  for (let k = 0; k < 3; k++) {
    await page.keyboard.down('KeyX');
    await afterSteps(page, 4);
    await page.keyboard.up('KeyX');
    await afterSteps(page, 16);
  }
  await expect(page.locator('.mg-hud')).toContainText('remachadora 9/36');
  await expect.poll(async () => Number(await game.getAttribute('data-marks'))).toBeGreaterThanOrEqual(3);
  await expect.poll(async () => Number(await game.getAttribute('data-casings'))).toBeGreaterThanOrEqual(3);
  expect(list).toEqual([]);
});
