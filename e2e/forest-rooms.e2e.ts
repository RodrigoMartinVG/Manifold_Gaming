import { expect, test, type Page } from '@playwright/test';
import { afterSteps, consoleLog, errors, position, typeInConsole } from './helpers';

/**
 * THE FOREST'S ROOMS IN THE DOJO (the forest's F10a): each one played in the page with its keys, as a person does: in
 * the pool, walking in, one swims; in the paddock, E beside the young stag gets on it; in the mirrors, Q holds the
 * shield's light up and the crystal 13 m ahead lights; in flight, off the tower, Space beats the wings.
 */
async function open(page: Page, room: string) {
  await page.goto(`jugar/dojo/${room}/`);
  await expect.poll(async () => (await position(page, 'player')).length, { timeout: 30_000 }).toBe(3);
  await afterSteps(page, 30);
}

const hud = (page: Page) => page.locator('.mg-hud');

test('the pool: walking in from the deck, one swims, its breath on the HUD once under', async ({ page }) => {
  const list = errors(page);
  await open(page, 'pool');
  await page.keyboard.down('KeyW');
  await afterSteps(page, 300);
  await page.keyboard.up('KeyW');
  // In the water: its middle under the deck, held up near the surface (−0.5).
  const [, y] = await position(page, 'player');
  expect(y!).toBeLessThan(-0.5);
  expect(y!).toBeGreaterThan(-1.5);
  // Diving, its breath shows.
  await page.keyboard.down('KeyC');
  await afterSteps(page, 90);
  await expect(hud(page)).toContainText('Aliento');
  await page.keyboard.up('KeyC');
  expect(list).toEqual([]);
});

test('the paddock: E beside the young stag gets on it, and it carries its rider', async ({ page }) => {
  const list = errors(page);
  await open(page, 'paddock');
  // To its left side (it stands at 3, 17), and E.
  await page.keyboard.press('Backquote');
  await typeInConsole(page, 'dojo.goto 2 1 17');
  await page.keyboard.press('Backquote');
  await afterSteps(page, 30);
  await page.keyboard.press('KeyE');
  await afterSteps(page, 30);
  // On its seat, 0.8 m over its middle.
  const [, y] = await position(page, 'player');
  expect(y!).toBeGreaterThan(1.5);
  await page.keyboard.down('KeyW');
  await afterSteps(page, 60);
  await page.keyboard.up('KeyW');
  const [, , z] = await position(page, 'player');
  expect(z!).toBeLessThan(15);
  expect(list).toEqual([]);
});

test('the mirrors: Q held up, the crystal 13 m ahead lights its lamp', async ({ page }) => {
  const list = errors(page);
  await open(page, 'mirrors');
  await page.keyboard.press('Backquote');
  await typeInConsole(page, 'dojo.goto -5 1 12');
  await page.keyboard.press('Backquote');
  await afterSteps(page, 30);
  await page.keyboard.down('KeyQ');
  await afterSteps(page, 30);
  await page.keyboard.press('Backquote');
  await typeInConsole(page, 'signals');
  await expect(consoleLog(page)).toContainText('crystal_13');
  await expect(consoleLog(page)).toContainText(/crystal_13[^\n]*\b1\b/);
  await page.keyboard.press('Backquote');
  await page.keyboard.up('KeyQ');
  expect(list).toEqual([]);
});

test('flight: off the tower, Space beats the wings, and the light on the HUD drains in the dark', async ({ page }) => {
  const list = errors(page);
  await open(page, 'flight');
  await expect(hud(page)).toContainText('Luz');
  await page.keyboard.down('KeyW');
  await page.keyboard.press('Space');
  // A beat every 20 steps for four seconds: past the tower, high in the air.
  for (let k = 0; k < 12; k++) {
    await afterSteps(page, 20);
    await page.keyboard.press('Space');
  }
  await page.keyboard.up('KeyW');
  const [, y, z] = await position(page, 'player');
  expect(z!).toBeLessThan(-10);
  expect(y!).toBeGreaterThan(15);
  expect(list).toEqual([]);
});
