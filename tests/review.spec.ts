import {test,expect} from '@playwright/test';
test('les recherches globales se mettent à jour sur la page de recherche',async({page})=>{
 await page.goto('/espace');await page.getByLabel('Recherche globale').fill('Tunis');await page.getByLabel('Recherche globale').press('Enter');
 await expect(page.getByPlaceholder('Rechercher dans votre espace...')).toHaveValue('Tunis');
 await page.getByLabel('Recherche globale').fill('CNCI');await page.getByLabel('Recherche globale').press('Enter');
 await expect(page.getByPlaceholder('Rechercher dans votre espace...')).toHaveValue('CNCI');
});
test('la liste de pièces survit au changement de projet',async({page})=>{
 await page.goto('/projets');await page.getByRole('button',{name:'Dossier de candidature'}).click();
 await page.getByLabel('État : Budget détaillé').selectOption('Présent');await page.getByRole('button',{name:'Fermer',exact:true}).click();
 await page.getByLabel('Projet actif',{exact:true}).selectOption('rivages');await page.getByLabel('Projet actif',{exact:true}).selectOption('sud');
 await page.getByRole('button',{name:'Dossier de candidature'}).click();await expect(page.getByLabel('État : Budget détaillé')).toHaveValue('Présent');
 await expect(page.getByRole('dialog',{name:'Préparer ma candidature'})).toBeVisible();
});
test('le menu mobile se ferme avec Échap et rend le focus',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/espace');
 await page.getByRole('button',{name:'Ouvrir le menu'}).click();await page.keyboard.press('Escape');
 await expect(page.getByRole('button',{name:'Ouvrir le menu'})).toBeFocused();
 await expect(page.getByRole('link',{name:'Mon projet',exact:true})).not.toBeVisible();
});
