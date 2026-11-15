import {test,expect} from '@playwright/test';
test('organization abbreviations find funding and show honest provenance',async({page})=>{
 await page.goto('/financements');await page.getByPlaceholder('Rechercher un financement...').fill('CNCI');
 await expect(page.locator('.funding-row')).toHaveCount(1);await page.getByRole('button',{name:'Voir la source',exact:true}).click();
 await expect(page.getByRole('dialog')).toContainText('aucune preuve vérifiée');
});
test('festival selection and geographic markers respond',async({page})=>{
 await page.goto('/festivals');await page.getByRole('button',{name:'Ajouter FIDMarseille à la sélection'}).click();
 await expect(page.locator('.festival-strategy')).toContainText('FIDMarseille');
 await page.goto('/carte');await page.getByRole('button',{name:'Sélectionner Korba',exact:true}).click();
 await expect(page.locator('.location-inspector')).toContainText('Korba');
 await expect(page.locator('.location-inspector')).toContainText('36.5786');
});
test('invalid saved state falls back without crashing',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('cinecopilot.demo.v1','{broken'));
 await page.goto('/projets');await expect(page.getByLabel('Titre du projet')).toHaveValue('Les voix du Sud');
});
