export type Choice={id:string;name_ar:string}
export type Product=Choice & {category_id:string;description:string;active:boolean;image_url:string|null;brand_name:string|null;gallery_urls:string[];specifications:string[]}
export type Variant=Choice & {sku:string;barcode:string|null;active:boolean;image_url:string|null;color_ar:string|null;size_ar:string|null;capacity_ar:string|null;material_ar:string|null}
export type Price={variant_id:string;region_id:string;price_yer:number;active:boolean}
export type EditorData={product:Product|null;variants:Variant[];regions:Choice[];categories:Choice[];suppliers:Choice[];prices:Price[];token:string;listing:boolean;canPublish:boolean}
