import { expect, test } from '@playwright/test';
import { errors } from './helpers';

/**
 * THE PROLOGUE (the forest's F3e): the bridge, as the shell plays it. It is played to its end by
 * games/prologue/src/references/prologue.test.ts; here, the shell round it: its title, its look at dusk, its
 * lines, the light and the stags drawn, and its end, reached at once by a link that puts the knight at the spring.
 */
const atSpring = 'recipe=wait+1;set+knight+transform.position+-1+13+-158';

test('the prologue: its title at dusk, its lines, the valley drawn within the floor’s budget, and its end at the spring', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const list = errors(page);
  const game = page.locator('#game');
  await page.goto(`jugar/prologo/#${atSpring}`);
  await expect(game).toHaveAttribute('data-dialog', 'El puente', { timeout: 30_000 });
  await expect(game).toHaveAttribute('data-sky', '17.9');
  await page.getByRole('button', { name: 'Créditos' }).click();
  await expect(page.locator('.mg-panel')).toContainText('knight.glb: lo hace un guion de este proyecto, art/knight.py');
  await page.getByRole('button', { name: 'Volver' }).click();
  await page.getByRole('button', { name: 'Jugar', exact: true }).click();
  await expect(game).toHaveAttribute('data-dialog', 'Una voz');
  await page.getByRole('button', { name: 'Seguir' }).click();
  await page.getByRole('button', { name: 'Seguir' }).click();
  await expect(game).toHaveAttribute('data-level', 'bridge');
  // The valley drawn within the floor's budget: its ground, its trees, its cover, the stags, the light.
  await expect.poll(async () => Number(await game.getAttribute('data-draws')), { timeout: 30_000 }).toBeGreaterThan(10);
  expect(Number(await game.getAttribute('data-draws'))).toBeLessThan(300);
  expect(Number(await game.getAttribute('data-triangles'))).toBeLessThan(250_000);
  // At the spring at once (the link): done, and the guardian's lines.
  await expect(game).toHaveAttribute('data-dialog', 'El puente: listo', { timeout: 60_000 });
  expect(list).toEqual([]);
});
