import type {ReactNode} from 'react';
import {Card} from './ui/card';
export function ProductEditorPanel({title,children}:{title:string;closeHref:string;children:ReactNode}){
 return <div className="ob-product-editor-shell"><header><h2 className="text-lg font-bold">{title}</h2></header><Card className="catalog-product-editor">{children}</Card></div>;
}
// Preserve the catalog import while all modules migrate to the same toolbar.
export { PageToolbar as CatalogPageHeader } from './page-toolbar';
