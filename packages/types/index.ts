export type Currency='YER'|'SAR'|'USD';
export type Category={id:string;name_ar:string;sort_order:number};
export type Region={id:string;name_ar:string};
export type CurrencyOption={code:Currency;name_ar:string};
export type Offer={variant_id:string;product_id:string;category_id:string;category_name:string;product_name:string;variant_name:string;brand_name?:string|null;variant_count?:number;previous_yer?:string|null;review_average?:string|null;review_count?:string|null;description:string;image_url:string|null;region_id:string;currency_code:Currency;price_yer:string;display_price:string;rate_id:string|null;in_stock:boolean};
export type CartLine={variantId:string;quantity:number};
