import { expect, test } from '@playwright/test'

test('opens on test circuit 1, explains it, highlights a step, and re-solves after an edit', async ({ page }) => {
  await page.goto('./')

  // Test circuit 1 is loaded, solved and explained by series-parallel reduction.
  await expect(page.getByRole('heading', { name: 'Ohmwork' })).toBeVisible()
  const panel = page.locator('.panel')
  await expect(panel).toContainText('Series–parallel reduction')
  await expect(panel).toContainText('19.6 Ω')
  const r3 = page.locator('[data-label="R3"]')
  await expect(r3).toContainText('10 Ω')
  await expect(r3).toContainText('471 mA')

  // The steps are numbered and typeset with KaTeX.
  const steps = page.locator('.step')
  await expect(steps).toHaveCount(9)
  await expect(steps.first()).toContainText('R3, R4 and R5 are in parallel')
  await expect(steps.first().locator('.katex').first()).toBeVisible()

  // Current is animated: dots run along every branch, and R3's label shows its current's direction.
  const dots = page.locator('.flow-dots .dots')
  await expect(dots).toHaveCount(14)
  await expect(r3.locator('.label-current')).toHaveText('471 mA ↓')
  const offset = () => dots.first().evaluate((el) => (el as SVGElement).style.strokeDashoffset)
  const before = await offset()
  await expect.poll(offset).not.toBe(before)
  await page.getByRole('button', { name: 'Pause the current animation' }).click()
  const paused = await offset()
  await page.waitForTimeout(200)
  expect(await offset()).toBe(paused)
  await page.getByRole('button', { name: 'Play the current animation' }).click()

  // Tapping a step highlights its parts and fades the rest; tapping again clears it.
  await steps.first().click()
  await expect(page.locator('g.part.lit')).toHaveCount(3)
  await expect(page.locator('[data-id="R3"]')).toHaveClass(/lit/)
  await expect(page.locator('[data-id="R1"]')).toHaveClass(/dim/)
  await steps.first().click()
  await expect(page.locator('g.part.lit')).toHaveCount(0)

  // Tap R3 and change it to 20 Ω: everything re-solves.
  await page.locator('[data-id="R3"]').click()
  const value = page.getByRole('textbox')
  await expect(value).toBeFocused()
  await value.fill('20')
  await value.press('Enter')
  await expect(r3).toContainText('20 Ω')
  await expect(r3).toContainText('286 mA')

  // Undo puts it back.
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(r3).toContainText('471 mA')

  // A resistor dropped on its own is reported as not connected.
  await page.getByRole('button', { name: 'Resistor' }).click()
  const canvas = page.locator('svg.canvas')
  const box = await canvas.boundingBox()
  if (!box) throw new Error('No canvas')
  await canvas.click({ position: { x: box.width * 0.5, y: box.height * 0.9 } })
  await expect(panel).toContainText('R6 is not connected to the rest of the circuit')
})
