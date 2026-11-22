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
  // (The range is practice: its own button on the title.)
  await page.getByRole('button', { name: 'Práctica: El polígono' }).click();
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
  await page.addInitScript(() => localStorage.setItem('mg-forge-hint-seen', '1'));
  await page.addInitScript(fakeLock);
  // In the hall, beside the lanes (nothing between it and the far wall, 26 m ahead).
  await page.goto('jugar/forja/#recipe=wait+1;set+delver+transform.position+4.5+1+-20');
  await page.getByRole('button', { name: 'Práctica: El polígono' }).click({ timeout: 30_000 });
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

/** Headless Chromium refuses a real pointer lock: this stands in for it (the canvas holds the mouse once clicked). */
function fakeLock() {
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
}

/**
 * (The forge's S4b) THE HIT STOP: the hammer's blow on a target of the range, a heavy hit, holds the picture a moment
 * (the page's `hitStop`; the steps go on): the page counts it.
 */
test('the forge: the hammer’s blow on a target holds the picture a moment', async ({ page }) => {
  test.setTimeout(120_000);
  const list = errors(page);
  const game = page.locator('#game');
  await page.addInitScript(() => localStorage.setItem('mg-forge-hint-seen', '1'));
  await page.addInitScript(fakeLock);
  // In the hall, a step and a half from the first lane's target (3, -22), looking at it.
  await page.goto('jugar/forja/#recipe=wait+1;set+delver+transform.position+3+1+-20.7');
  await page.getByRole('button', { name: 'Práctica: El polígono' }).click({ timeout: 30_000 });
  await expect(game).toHaveAttribute('data-baked', 'yes', { timeout: 60_000 });
  const box = (await page.locator('#game canvas').first().boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await afterSteps(page, 20);
  await page.keyboard.down('KeyX');
  await afterSteps(page, 4);
  await page.keyboard.up('KeyX');
  await expect.poll(async () => Number(await game.getAttribute('data-hit-stops')), { timeout: 20_000 }).toBeGreaterThanOrEqual(1);
  expect(list).toEqual([]);
});

/**
 * (The forge's S4b) LA BOCA, ITS PAGE: reached from the title (Play begins there: the range is practice), its light worked out apart (the
 * world waiting for it: before, its clock ran through the seconds the light took), its
 * monsters drawn (the bestiary's piece at work), what its first frame draws within the floor's budget (the sentries far
 * off in their far look: before it, 349 draws and 72 thousand triangles).
 */
test('the forge: La boca from the title, its light worked out, its first frame within the floor’s budget', async ({ page }) => {
  test.setTimeout(120_000);
  const list = errors(page);
  const game = page.locator('#game');
  await page.addInitScript(() => localStorage.setItem('mg-forge-hint-seen', '1'));
  await page.goto('jugar/forja/');
  // (Play begins at La boca: the range is practice.)
  await page.getByRole('button', { name: 'Jugar', exact: true }).click({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Seguir' }).click();
  await page.getByRole('button', { name: 'Seguir' }).click();
  await expect(game).toHaveAttribute('data-level', 'pithead');
  // Its steps held while its light is worked out (its clock and its monsters wait for it), given back once it is.
  await expect(game).toHaveAttribute('data-preparing', 'yes');
  await expect(page.locator('.mg-preparing')).toHaveText('Preparando el nivel…');
  await expect(game).toHaveAttribute('data-baked', 'yes', { timeout: 60_000 });
  await expect(game).toHaveAttribute('data-preparing', 'no');
  const clock = (await page.locator('.mg-hud').innerText()).match(/(\d+):(\d+),(\d)/)!;
  expect(Number(clock[1]) * 60 + Number(clock[2])).toBeLessThan(2);
  await expect(game).toHaveAttribute('data-aiming', /\d/, { timeout: 30_000 });
  await expect.poll(async () => Number(await game.getAttribute('data-draws')), { timeout: 30_000 }).toBeGreaterThan(10);
  const [draws, triangles, most, mostTriangles] = await Promise.all(
    ['data-draws', 'data-triangles', 'data-budget-draws', 'data-budget-triangles'].map(async (a) =>
      Number(await game.getAttribute(a)),
    ),
  );
  expect(draws).toBeLessThanOrEqual(most!);
  expect(triangles).toBeLessThanOrEqual(mostTriangles!);
  expect(list).toEqual([]);
});

/**
 * (The forge's S5b) LOS TALLERES, ITS PAGE: reached from the title once La boca is behind, the world waiting while its
 * light is worked out, its first frame (the bay, the office lit behind its glass) within the floor's budget, its machinery
 * and its machines drawn (the bestiary's piece and the machinery's at work, nothing failing).
 */
test('the forge: Los talleres from the title, its light worked out, its first frame within the floor’s budget', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const list = errors(page);
  const game = page.locator('#game');
  await page.addInitScript(() => {
    localStorage.setItem('mg-forge-hint-seen', '1');
    localStorage.setItem('manifold.forge.progress', JSON.stringify({ version: 1, started: true, reached: 2, best: {} }));
  });
  await page.goto('jugar/forja/');
  await page.getByRole('button', { name: /^Seguir: Los talleres/ }).click({ timeout: 30_000 });
  await expect(game).toHaveAttribute('data-level', 'workshops');
  await expect(game).toHaveAttribute('data-baked', 'yes', { timeout: 60_000 });
  await expect(game).toHaveAttribute('data-preparing', 'no');
  await expect(game).toHaveAttribute('data-aiming', /\d/, { timeout: 30_000 });
  await expect.poll(async () => Number(await game.getAttribute('data-draws')), { timeout: 30_000 }).toBeGreaterThan(10);
  const [draws, triangles, most, mostTriangles] = await Promise.all(
    ['data-draws', 'data-triangles', 'data-budget-draws', 'data-budget-triangles'].map(async (a) =>
      Number(await game.getAttribute(a)),
    ),
  );
  expect(draws).toBeLessThanOrEqual(most!);
  expect(triangles).toBeLessThanOrEqual(mostTriangles!);
  expect(list).toEqual([]);
});

/**
 * (After the author's first try: "cuando entro a la forja no hay mucho que pueda hacer… el botón que abre la puerta no se
 * ve") WHAT A NEWCOMER GETS: Play goes, after the forewoman's lines, to La boca (its monsters); the range is practice, on
 * its own button; and at the range's way out its button is seen, and the key to press is said.
 */
test('the forge: Play begins at La boca; the range is practice, and its button says its key', async ({ page }) => {
  test.setTimeout(120_000);
  const list = errors(page);
  const game = page.locator('#game');
  await page.addInitScript(() => localStorage.setItem('mg-forge-hint-seen', '1'));
  await page.goto('jugar/forja/');
  await expect(page.getByRole('button', { name: 'Práctica: El polígono' })).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Jugar', exact: true }).click();
  await page.getByRole('button', { name: 'Seguir' }).click();
  await page.getByRole('button', { name: 'Seguir' }).click();
  await expect(game).toHaveAttribute('data-level', 'pithead');
  // The range, its delver put by its way out's button: the word with the key.
  await page.goto('jugar/forja/#recipe=wait+1;set+delver+transform.position+2.6+1+-44.9');
  await page.getByRole('button', { name: 'Práctica: El polígono' }).click({ timeout: 30_000 });
  await expect(game).toHaveAttribute('data-level', 'range');
  await expect(game).toHaveAttribute('data-baked', 'yes', { timeout: 60_000 });
  await expect(game).toHaveAttribute('data-use', 'near', { timeout: 20_000 });
  await expect(page.locator('.mg-use')).toHaveText('E: usar');
  expect(list).toEqual([]);
});

/**
 * (The forge's S6) LA CISTERNA, ITS PAGE: reached from the title once Los talleres are behind, its light worked out
 * apart, its first frame within the floor's budget; its water drawn, and under it the screen tinted (the delver put under
 * the surface, by the hall's south-west corner); the suit taken on the gallery: its tint on the screen's edges while it
 * lasts (`data-powers`), its seconds on the HUD.
 */
test('the forge: La cisterna from the title, its first frame within budget, under its water, the suit taken', async ({
  page,
}) => {
  test.setTimeout(150_000);
  const list = errors(page);
  const game = page.locator('#game');
  await page.addInitScript(() => {
    localStorage.setItem('mg-forge-hint-seen', '1');
    localStorage.setItem('manifold.forge.progress', JSON.stringify({ version: 1, started: true, reached: 3, best: {} }));
  });
  await page.goto('jugar/forja/');
  await page.getByRole('button', { name: /^Seguir: La cisterna/ }).click({ timeout: 30_000 });
  await expect(game).toHaveAttribute('data-level', 'cistern');
  await expect(game).toHaveAttribute('data-baked', 'yes', { timeout: 60_000 });
  await expect(game).toHaveAttribute('data-preparing', 'no');
  await expect.poll(async () => Number(await game.getAttribute('data-draws')), { timeout: 30_000 }).toBeGreaterThan(10);
  const [draws, triangles, most, mostTriangles] = await Promise.all(
    ['data-draws', 'data-triangles', 'data-budget-draws', 'data-budget-triangles'].map(async (a) =>
      Number(await game.getAttribute(a)),
    ),
  );
  expect(draws).toBeLessThanOrEqual(most!);
  expect(triangles).toBeLessThanOrEqual(mostTriangles!);
  await expect(game).toHaveAttribute('data-under', 'no');
  // Under the water by the hall's south-west corner: the screen tinted.
  await page.goto('jugar/forja/#recipe=wait+1;set+delver+transform.position+-18+1.2+26');
  await page.getByRole('button', { name: /^Seguir: La cisterna/ }).click({ timeout: 30_000 });
  await expect(game).toHaveAttribute('data-baked', 'yes', { timeout: 60_000 });
  await expect(game).toHaveAttribute('data-under', 'yes', { timeout: 20_000 });
  await expect(page.locator('.mg-under')).toBeVisible();
  // On the suit, at the gallery's west end: its tint, its seconds.
  await page.goto('jugar/forja/#recipe=wait+1;set+delver+transform.position+-14+6.9+33');
  await page.getByRole('button', { name: /^Seguir: La cisterna/ }).click({ timeout: 30_000 });
  await expect(game).toHaveAttribute('data-baked', 'yes', { timeout: 60_000 });
  await expect(game).toHaveAttribute('data-powers', 'suit', { timeout: 20_000 });
  await expect(page.locator('.mg-power')).toBeVisible();
  await expect(page.locator('#game')).toContainText('Traje');
  expect(list).toEqual([]);
});
