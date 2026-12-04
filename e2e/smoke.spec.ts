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

test('opens shared links, explains errors, loads examples and shares the circuit', async ({ page, context }, testInfo) => {
  const panel = page.locator('.panel')

  // A link to a circuit with a wire straight across V1.
  await page.goto('./#v1~V1,V,0,2,0,9;R1,R,4,2,1,100~W1,0,0,4,0;W2,0,4,4,4;W3,0,0,0,4')
  await expect(panel).toContainText('V1 is shorted')
  await expect(panel).toContainText('The parts involved are shown in red.')
  await expect(page.locator('[data-id="V1"]')).toHaveClass(/faulty/)

  // The examples menu loads the Wheatstone bridge, and the address bar follows the circuit.
  await page.getByRole('button', { name: 'Examples' }).click()
  await page.getByRole('menuitem', { name: 'Wheatstone bridge' }).click()
  await expect(panel).toContainText('Nodal analysis')
  await expect.poll(() => page.evaluate(() => location.hash)).toContain('R5,R,10,6,0,500')

  // An empty canvas explains how to start.
  await page.getByRole('button', { name: 'Examples' }).click()
  await page.getByRole('menuitem', { name: 'Empty canvas' }).click()
  await expect(page.locator('.empty-hint')).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(panel).toContainText('Nodal analysis')

  // Share copies a link that opens the same circuit (desktop; phones use the share sheet).
  if (testInfo.project.name === 'desktop') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.getByRole('button', { name: 'Share a link to this circuit' }).click()
    await page.getByRole('menuitem', { name: 'Share this circuit' }).click()
    await expect(page.locator('.toast')).toContainText('Link copied')
    const link = await page.evaluate(() => navigator.clipboard.readText())
    expect(link).toContain('/ohmwork/#v1~')
    const other = await context.newPage()
    await other.goto(link)
    await expect(other.locator('.panel')).toContainText('Nodal analysis')
    await expect(other.locator('[data-label="R5"]')).toContainText('1.18 mA')
  }

  // A link that can't be read falls back to test circuit 1, and says so.
  await page.goto('about:blank')
  await page.goto('./#v1~this-is-not-a-circuit')
  await expect(page.locator('.toast')).toContainText("doesn't hold a circuit")
  await expect(panel).toContainText('Series–parallel reduction')
})

test('practice mode checks answers, explains mistakes, and opens from an exercise link', async ({ page, context }, testInfo) => {
  await page.goto('./')
  const panel = page.locator('.panel')
  await expect(panel).toContainText('Series–parallel reduction')

  // Your turn: the answers leave the diagram, and the first question's parts are highlighted.
  await page.getByRole('button', { name: 'Your turn' }).click()
  const r3 = page.locator('[data-label="R3"]')
  await expect(r3).toHaveText('R3 10 Ω')
  await expect(page.locator('g.part.lit')).toHaveCount(3)
  await expect(panel).toContainText('0 of 9 steps')

  // A classic mistake gets a specific explanation.
  const answer = page.locator('.practice-step input')
  await answer.fill('45')
  await answer.press('Enter')
  await expect(page.locator('.practice-feedback')).toContainText('as if they were in series')

  // The right answer, rounded, unlocks the next step.
  await answer.fill('4.62')
  await answer.press('Enter')
  await expect(panel).toContainText('1 of 9 steps')
  await expect(page.locator('.practice-step .step-title')).toHaveText('R1, Rp and R2 are in series')

  // "Show me" reveals a step and marks it as shown.
  await page.getByRole('button', { name: 'Show me' }).click()
  await expect(page.locator('.step-status.shown')).toHaveCount(1)

  // Back to the worked steps: the values return to the diagram.
  await page.getByRole('button', { name: 'Worked steps' }).click()
  await expect(r3).toContainText('471 mA')

  // A teacher shares it as an exercise; the link opens with the working hidden.
  if (testInfo.project.name === 'desktop') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.getByRole('button', { name: 'Share a link to this circuit' }).click()
    await page.getByRole('menuitem', { name: 'Share as an exercise (working hidden)' }).click()
    const link = await page.evaluate(() => navigator.clipboard.readText())
    expect(link).toMatch(/#v1~.*&practice$/)
    const student = await context.newPage()
    await student.goto(link)
    await expect(student.getByRole('button', { name: 'Your turn' })).toHaveAttribute('aria-pressed', 'true')
    await expect(student.locator('.practice-step')).toBeVisible()
    await expect(student.locator('[data-label="R3"]')).toHaveText('R3 10 Ω')
  }
})
