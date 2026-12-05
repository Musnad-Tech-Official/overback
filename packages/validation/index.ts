import {z} from 'zod';
export const idSchema=z.string().regex(/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i);
export const currencySchema=z.enum(['YER','SAR','USD']);
export const wholeYER=z.string().regex(/^[1-9]\d{0,11}$/);
export const deliveryFeeSchema=z.string().regex(/^\d{1,12}$/);
export const exchangeRateSchema=z.string().regex(/^\d{1,15}(\.\d{1,8})?$/).refine(v=>/[1-9]/.test(v));
const decimal=z.string().regex(/^\d+(\.\d{1,2})?$/);
export const categorySchema=z.object({id:idSchema,name_ar:z.string(),sort_order:z.number().int()});
export const regionSchema=z.object({id:idSchema,name_ar:z.string()});
export const currencyOptionSchema=z.object({code:currencySchema,name_ar:z.string()});
export const offerSchema=z.object({variant_id:idSchema,product_id:idSchema,category_id:idSchema,category_name:z.string(),product_name:z.string(),variant_name:z.string(),description:z.string(),image_url:z.string().nullable(),region_id:idSchema,currency_code:currencySchema,price_yer:decimal,display_price:decimal,rate_id:idSchema.nullable(),in_stock:z.boolean()});
export const addressInputSchema=z.object({area_id:idSchema,recipient:z.string().trim().min(1).max(100),phone:z.string().trim().regex(/^\+?[0-9]{7,15}$/),details:z.string().trim().min(5).max(500)});
export const quoteSchema=z.object({region_id:idSchema,address_id:idSchema,currency:currencySchema,products_display:decimal,delivery_display:decimal,total_display:decimal,reserved:z.literal(false)});
export const cartLineSchema=z.object({variantId:idSchema,quantity:z.number().int().min(1).max(99)});

export const deliveryAreaSchema=z.object({id:idSchema,name_ar:z.string(),region_id:idSchema});
export const customerAddressSchema=z.object({id:idSchema,area_id:idSchema,recipient:z.string(),details:z.string()});
export const checkoutLinesSchema=cartLineSchema.array().min(1).max(30).refine(lines=>new Set(lines.map(l=>l.variantId)).size===lines.length);
