import {test,expect} from '@playwright/test';
test('global searches update on the search page',async({page})=>{
 await page.goto('/espace');await page.getByLabel('Global search').fill('Tunis');await page.getByLabel('Global search').press('Enter');
 await expect(page.getByPlaceholder('Search your workspace...')).toHaveValue('Tunis');
 await page.getByLabel('Global search').fill('CNCI');await page.getByLabel('Global search').press('Enter');
 await expect(page.getByPlaceholder('Search your workspace...')).toHaveValue('CNCI');
});
test('the document list survives a change of project',async({page})=>{
 await page.goto('/projets');await page.getByRole('button',{name:'Application file'}).click();
 await page.getByLabel('Status: Detailed budget').selectOption('Ready');await page.getByRole('button',{name:'Close',exact:true}).click();
 await page.getByLabel('Active project',{exact:true}).selectOption('rivages');await page.getByLabel('Active project',{exact:true}).selectOption('sud');
 await page.getByRole('button',{name:'Application file'}).click();await expect(page.getByLabel('Status: Detailed budget')).toHaveValue('Ready');
 await expect(page.getByRole('dialog',{name:'Prepare my application'})).toBeVisible();
});
test('the mobile menu closes with Escape and returns the focus',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/espace');
 await page.getByRole('button',{name:'Open the menu'}).click();await page.keyboard.press('Escape');
 await expect(page.getByRole('button',{name:'Open the menu'})).toBeFocused();
 await expect(page.getByRole('link',{name:'My project',exact:true})).not.toBeVisible();
});
