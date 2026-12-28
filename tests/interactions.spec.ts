import {test,expect} from '@playwright/test';
test('organisation acronyms find funding and show an honest origin',async({page})=>{
 await page.goto('/financements');await page.getByPlaceholder('Search for funding...').fill('CNCI');
 await expect(page.locator('.funding-row')).toHaveCount(1);await page.getByRole('button',{name:'View the source',exact:true}).click();
 await expect(page.getByRole('dialog')).toContainText('no verified evidence');
});
test('the festival selection and the map markers respond',async({page})=>{
 await page.goto('/festivals');await page.getByRole('button',{name:'Add FIDMarseille to the selection'}).click();
 await expect(page.locator('.festival-strategy')).toContainText('FIDMarseille');
 await page.goto('/carte');await page.getByRole('button',{name:'Select Korba',exact:true}).click();
 await expect(page.locator('.location-inspector')).toContainText('Korba');
 await expect(page.locator('.location-inspector')).toContainText('36.5786');
});
test('an invalid saved state is replaced without a crash',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('cinecopilot.demo.v1','{broken'));
 await page.goto('/projets');await expect(page.getByLabel('Project title')).toHaveValue('Voices of the South');
});
