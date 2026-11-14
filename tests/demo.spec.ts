import { test, expect } from '@playwright/test';
test('dashboard works without backend and candidacy opens', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Votre prochain plan commence ici.' })).toBeVisible();
  await expect(page.getByText('Mode démonstration').first()).toBeVisible();
  await page.getByRole('button', { name: 'Préparer ma candidature' }).click();
  await expect(page.getByRole('dialog')).toContainText("Note d’intention");
});
test('favorite and edited project survive reload', async ({page}) => {
  await page.goto('/financements');
  await page.getByRole('button', {name:'Ajouter CNCI aux favoris'}).click();
  await page.reload();
  await expect(page.getByRole('button', {name:'Retirer CNCI des favoris'})).toBeVisible();
  await page.goto('/projets');
  await page.getByLabel('Titre du projet').fill('Mon documentaire');
  await page.getByRole('button', {name:'Enregistrer le projet'}).click();
  await page.reload();
  await expect(page.getByLabel('Titre du projet')).toHaveValue('Mon documentaire');
});
test('simulated copilot answers and persists messages', async ({page}) => {
  await page.goto('/copilote');
  await page.getByPlaceholder('Poser une question sur votre projet...').fill('Quels documents manquent ?');
  await page.getByPlaceholder('Poser une question sur votre projet...').press('Enter');
  await expect(page.locator('.chat-message').last()).toContainText('budget détaillé');
  await page.reload();
  await expect(page.locator('.chat-message').last()).toContainText('budget détaillé');
});
test('mobile navigation and layout', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  await page.getByRole('button', {name:'Ouvrir le menu'}).click();
  await page.getByRole('link', {name:'Festivals & diffusion',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Festivals & diffusion',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});
