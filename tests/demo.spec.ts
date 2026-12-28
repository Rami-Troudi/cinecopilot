import { test, expect } from '@playwright/test';
test('the overview works without a backend and opens the application', async ({ page }) => {
  await page.goto('/espace');
  await expect(page.getByRole('heading', { name: 'Voices of the South', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', {name:'Action plan'})).toBeVisible();
  await page.getByRole('button', { name: 'Prepare my application' }).click();
  await expect(page.getByRole('dialog')).toContainText("Statement of intent");
});
test('favourites and an edited project survive a reload', async ({page}) => {
  await page.goto('/financements');
  await page.getByRole('button', {name:'Add CNCI to favourites'}).click();
  await page.reload();
  await expect(page.getByRole('button', {name:'Remove CNCI from favourites'})).toBeVisible();
  await page.goto('/projets');
  await page.getByLabel('Project title').fill('Mon documentaire');
  await page.getByRole('button', {name:'Save the project'}).click();
  await page.reload();
  await expect(page.getByLabel('Project title')).toHaveValue('Mon documentaire');
});
test('the action plan reflects the saved document list', async ({page}) => {
  await page.goto('/copilote');
  await expect(page.locator('.project-actions')).toContainText('Detailed budget');
  await page.goto('/projets');
  await page.getByRole('button', {name:'Application file'}).click();
  await page.getByLabel('Status: Detailed budget').selectOption('Ready');
  await page.goto('/copilote');
  await expect(page.locator('.project-actions')).not.toContainText('Detailed budget');
  await expect(page.locator('.project-actions')).toContainText('Statement of intent');
});
test('mobile navigation and layout', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto('/espace');
  await page.getByRole('button', {name:'Open the menu'}).click();
  await page.getByRole('link', {name:'Festivals & distribution',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Festivals & distribution',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});
