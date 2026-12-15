import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
test('retired in-app fixture catalog and simulated dashboard are absent',()=>{
 for(const path of ["apps/mobile/src/components/store-preview.tsx","apps/mobile/src/components/store-preview-data.ts","apps/mobile/src/components/preview-product-art.tsx","apps/dashboard/src/app/design-gallery/dashboard-preview.tsx"])assert.equal(existsSync(path),false,path);
 const home=readFileSync('apps/mobile/app/(shop)/index.tsx','utf8');
 assert.match(home,/CatalogStore/);
 for(const path of ['apps/mobile/app/design-gallery.tsx','apps/dashboard/src/app/design-gallery/gallery.tsx'])assert.doesNotMatch(readFileSync(path,'utf8'),/StorePreview|DashboardPreview|store-preview-data/);
});
