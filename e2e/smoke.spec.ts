import { expect, test } from '@playwright/test'

test('opens on test circuit 1, solves it, and re-solves after an edit', async ({ page }) => {
  await page.goto('./')

  // Test circuit 1 is loaded and solved.
  await expect(page.getByRole('heading', { name: 'Ohmwork' })).toBeVisible()
  await expect(page.locator('.panel')).toContainText('Solved')
  await expect(page.locator('.panel')).toContainText('19.6 Ω')
  const r3 = page.locator('[data-label="R3"]')
  await expect(r3).toContainText('10 Ω')
  await expect(r3).toContainText('471 mA')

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
  await expect(page.locator('.panel')).toContainText('R6 is not connected to the rest of the circuit')
})
