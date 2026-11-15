import { test, expect } from '@playwright/test';
test('la vue d’ensemble fonctionne sans backend et ouvre la candidature', async ({ page }) => {
  await page.goto('/espace');
  await expect(page.getByRole('heading', { name: 'Les voix du Sud', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', {name:'Plan d’action'})).toBeVisible();
  await page.getByRole('button', { name: 'Préparer ma candidature' }).click();
  await expect(page.getByRole('dialog')).toContainText("Note d’intention");
});
test('favoris et projet modifié survivent au rechargement', async ({page}) => {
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
test('le plan d’action reflète la liste de pièces enregistrée', async ({page}) => {
  await page.goto('/copilote');
  await expect(page.locator('.project-actions')).toContainText('Budget détaillé');
  await page.goto('/projets');
  await page.getByRole('button', {name:'Dossier de candidature'}).click();
  await page.getByLabel('État : Budget détaillé').selectOption('Présent');
  await page.goto('/copilote');
  await expect(page.locator('.project-actions')).not.toContainText('Budget détaillé');
  await expect(page.locator('.project-actions')).toContainText('Note d’intention');
});
test('navigation et mise en page mobiles', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto('/espace');
  await page.getByRole('button', {name:'Ouvrir le menu'}).click();
  await page.getByRole('link', {name:'Festivals & diffusion',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Festivals & diffusion',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});
