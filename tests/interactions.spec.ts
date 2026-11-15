import {test,expect} from '@playwright/test';
test('les sigles d’organismes trouvent les financements et affichent une provenance honnête',async({page})=>{
 await page.goto('/financements');await page.getByPlaceholder('Rechercher un financement...').fill('CNCI');
 await expect(page.locator('.funding-row')).toHaveCount(1);await page.getByRole('button',{name:'Voir la source',exact:true}).click();
 await expect(page.getByRole('dialog')).toContainText('aucune preuve vérifiée');
});
test('la sélection de festivals et les repères géographiques répondent',async({page})=>{
 await page.goto('/festivals');await page.getByRole('button',{name:'Ajouter FIDMarseille à la sélection'}).click();
 await expect(page.locator('.festival-strategy')).toContainText('FIDMarseille');
 await page.goto('/carte');await page.getByRole('button',{name:'Sélectionner Korba',exact:true}).click();
 await expect(page.locator('.location-inspector')).toContainText('Korba');
 await expect(page.locator('.location-inspector')).toContainText('36.5786');
});
test('un état enregistré invalide est remplacé sans plantage',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('cinecopilot.demo.v1','{broken'));
 await page.goto('/projets');await expect(page.getByLabel('Titre du projet')).toHaveValue('Les voix du Sud');
});
