import { expect, test } from '@playwright/test';
import { heightAt } from '@manifold/core';
import { VALLEY } from '@manifold/forest';
import { afterSteps, errors, position } from './helpers';

/**
 * THE VALLEY ROOM (the forest's F2d): the forest's whole valley in the Dojo, its ground drawn in patches near the
 * camera, the character on it and the camera never under it.
 */
const attribute = (page: import('@playwright/test').Page, name: string) =>
  page.locator('#game').getAttribute(`data-${name}`).then(Number);

test('the valley room: the character stands at the entrance, what is drawn within the floor’s budget, the camera over the ground as it climbs', async ({
  page,
}) => {
  const list = errors(page);
  await page.goto('jugar/dojo/valley/');
  await expect.poll(async () => (await position(page, 'player')).length, { timeout: 30_000 }).toBe(3);
  await afterSteps(page, 60);
  // On the entrance's flat, 6 m up: its center 0.8 m over the ground, and its gap.
  const [x, y, z] = await position(page, 'player');
  expect(Math.abs(y! - (heightAt(VALLEY, x!, z!) + 0.82))).toBeLessThan(0.05);
  // The ground drawn near, not whole: the valley's surface alone was 500,000 triangles.
  expect(await attribute(page, 'triangles')).toBeLessThan(250_000);
  expect(await attribute(page, 'draws')).toBeLessThan(300);
  // North, up out of the entrance's pass and on: the camera always over the ground under it.
  await page.keyboard.down('KeyW');
  await page.keyboard.down('ShiftLeft');
  for (let k = 0; k < 8; k++) {
    await afterSteps(page, 30);
    const [cx, cy, cz] = await position(page, 'camera');
    expect(cy! - heightAt(VALLEY, cx!, cz!), `the camera at ${cx} ${cy} ${cz}`).toBeGreaterThan(0.2);
  }
  await page.keyboard.up('ShiftLeft');
  await page.keyboard.up('KeyW');
  // It went north (−Z), over the ground.
  const [, py, pz] = await position(page, 'player');
  expect(pz!).toBeLessThan(z! - 10);
  expect(py!).toBeGreaterThan(heightAt(VALLEY, (await position(page, 'player'))[0]!, pz!));
  expect(list).toEqual([]);
});

test('view.quality: the high tier from the console, its budget said on the page; back to the floor', async ({ page }) => {
  const list = errors(page);
  await page.goto('jugar/dojo/valley/#recipe=view.quality+high');
  await expect(page.locator('#game')).toHaveAttribute('data-quality', 'high', { timeout: 30_000 });
  await expect(page.locator('#game')).toHaveAttribute('data-budget-draws', '700');
  await afterSteps(page, 30);
  await page.goto('jugar/dojo/valley/#recipe=view.quality+floor');
  await expect(page.locator('#game')).toHaveAttribute('data-quality', 'floor', { timeout: 30_000 });
  await afterSteps(page, 30);
  expect(list).toEqual([]);
});
