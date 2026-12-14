import type {ReactNode} from 'react';
import {Card} from './ui/card';
export function ProductEditorPanel({title,children}:{title:string;closeHref:string;children:ReactNode}){
 return <div className="ob-product-editor-shell"><header><h2 className="text-lg font-bold">{title}</h2></header><Card className="catalog-product-editor">{children}</Card></div>;
}
export function CatalogPageHeader({title,description,children}:{title:string;description:string;children?:ReactNode}){
 return <header className="ob-page-toolbar"><div className="ob-page-toolbar-title"><h2 className="font-bold">{title}</h2><p className="text-muted-foreground">{description}</p></div>{children&&<div className="ob-page-toolbar-actions">{children}</div>}</header>;
}
