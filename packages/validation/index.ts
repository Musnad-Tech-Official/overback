import {z} from 'zod';
export const idSchema=z.string().regex(/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i);
export const currencySchema=z.enum(['YER','SAR','USD']);
export const wholeYER=z.string().regex(/^[1-9]\d{0,11}$/);
export const homePriceReductionSchema=z.strictObject({variant_id:idSchema,previous_yer:wholeYER,current_yer:wholeYER}).refine(v=>Number(v.previous_yer)>Number(v.current_yer));
export const deliveryFeeSchema=z.string().regex(/^\d{1,12}$/);
export const exchangeRateSchema=z.string().regex(/^\d{1,15}(\.\d{1,8})?$/).refine(v=>/[1-9]/.test(v));
const decimal=z.string().regex(/^\d+(\.\d{1,2})?$/);
export const categorySchema=z.object({id:idSchema,name_ar:z.string(),sort_order:z.number().int(),image_url:z.string().nullable().optional()});
export const regionSchema=z.object({id:idSchema,name_ar:z.string()});
export const currencyOptionSchema=z.object({code:currencySchema,name_ar:z.string()});
export const offerSchema=z.object({variant_id:idSchema,product_id:idSchema,category_id:idSchema,category_name:z.string(),product_name:z.string(),variant_name:z.string(),brand_name:z.string().max(100).nullable().optional(),description:z.string(),image_url:z.string().nullable(),region_id:idSchema,currency_code:currencySchema,price_yer:decimal,display_price:decimal,rate_id:idSchema.nullable(),in_stock:z.boolean()});
export const addressKindSchema=z.enum(['home','work','other']);
export const addressInputSchema=z.object({address_kind:addressKindSchema.optional(),area_id:idSchema,recipient:z.string().trim().min(1).max(100),phone:z.string().trim().regex(/^\+?[0-9]{7,15}$/),details:z.string().trim().min(5).max(500)});
export const quoteSchema=z.strictObject({region_id:idSchema,address_id:idSchema,currency:currencySchema,rate_id:idSchema.nullable(),yer_per_unit:exchangeRateSchema,lines:z.array(z.strictObject({variant_id:idSchema,quantity:z.number().int().min(1).max(99),unit_yer:decimal,unit_display:decimal})).min(1).max(30),products_yer:decimal,delivery_yer:decimal,total_yer:decimal,products_display:decimal,delivery_display:decimal,total_display:decimal,reserved:z.literal(false)});
export const checkoutHoldSchema=z.object({hold_id:idSchema,expires_at:z.string().refine(v=>Number.isFinite(Date.parse(v))),quote:quoteSchema,active:z.boolean(),coupon:z.strictObject({code:z.string().regex(/^[A-Z0-9][A-Z0-9_-]{2,31}$/),base_quote:quoteSchema}).nullable().optional()});
export const cartLineSchema=z.object({variantId:idSchema,quantity:z.number().int().min(1).max(99)});

export const deliveryAreaSchema=z.object({id:idSchema,name_ar:z.string(),region_id:idSchema});
export const customerAddressSchema=z.object({address_kind:addressKindSchema.optional(),id:idSchema,area_id:idSchema,recipient:z.string(),phone:z.string().optional(),details:z.string()});
export const checkoutLinesSchema=cartLineSchema.array().min(1).max(30).refine(lines=>new Set(lines.map(l=>l.variantId)).size===lines.length);

export const emailSchema=z.string().trim().max(254).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
export const otpSchema=z.string().trim().regex(/^[0-9]{6,8}$/);
export const passwordSchema=z.string().refine(v=>{
 const chars=Array.from(v);if(chars.length<12||chars.length>72)return false;
 let bytes=0;for(const char of chars){const cp=char.codePointAt(0)!;if(cp>=0xd800&&cp<=0xdfff)return false;bytes+=cp<=0x7f?1:cp<=0x7ff?2:cp<=0xffff?3:4;}
 return bytes<=72;
});
export const displayNameSchema=z.string().trim().refine(v=>v.length>0&&Array.from(v).length<=100&&!/[\u0000-\u001f\u007f-\u009f]/.test(v));
export const managedStaffRoles=['admin','accountant','inventory','sales','support','content','courier'] as const;
export const managedRoleSchema=z.enum(managedStaffRoles);
export const staffRoleSchema=z.enum(['owner',...managedStaffRoles]);
export const staffChangeSchema=z.object({email:emailSchema,role:managedRoleSchema,active:z.boolean()});
export const staffDirectorySchema=z.object({
 members:z.array(z.object({user_id:z.string(),email:z.string().nullable(),role:staffRoleSchema,active:z.boolean(),created_at:z.string()})),
 audit:z.array(z.object({id:z.string(),actor_id:z.string(),target_id:z.string(),previous_role:staffRoleSchema.nullable(),previous_active:z.boolean().nullable(),new_role:staffRoleSchema,new_active:z.boolean(),created_at:z.string()}))
});
export const staffChangedSchema=z.object({changed:z.boolean()});
const flag=z.enum(['true','false']).transform(s=>s==='true');
const optionalId=z.union([idSchema,z.literal('')]).transform(s=>s||null);
export const supplierFormSchema=z.object({id:optionalId,name_ar:z.string().min(1).max(160),phone:z.string().max(40).transform(s=>s||null),notes:z.string().max(2000),active:flag});
const receiptQuantity=z.string().regex(/^[1-9]\d{0,6}$/).refine(v=>Number(v)<=1000000);
const receiptCost=z.string().regex(/^\d{1,12}(\.\d{1,4})?$/).refine(v=>/[1-9]/.test(v));
const expiry=z.string().refine(v=>{if(!v)return true;if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T00:00:00Z');return !Number.isNaN(d.valueOf())&&d.toISOString().slice(0,10)===v;}).transform(v=>v||null);
export const receiptFormSchema=z.object({request_id:idSchema,supplier_id:idSchema,supplier_reference:z.string().min(1).max(120),
 lines:z.array(z.object({variant_id:idSchema,lot_code:z.string().min(1).max(100),quantity:receiptQuantity,unit_cost_yer:receiptCost,expires_on:expiry})).min(1).max(50).refine(lines=>new Set(lines.map(l=>l.variant_id+'\u0000'+l.lot_code)).size===lines.length)
});
const countQty=z.string().regex(/^\d{1,10}$/).refine(v=>Number(v)<=1000000000);
export const inventoryCountSchema=z.object({request_id:idSchema,lot_id:idSchema,operation:z.enum(['stocktake','damage']),expected_quantity:countQty,counted_quantity:countQty,reason:z.string().min(1).max(500)}).refine(v=>v.operation!=='damage'||Number(v.counted_quantity)<Number(v.expected_quantity));

export const codOrderStatusSchema=z.enum(['pending_confirmation','confirmed','preparing','ready_for_dispatch','out_for_delivery','delivery_failed','delivered','returned_to_warehouse','cancelled']);
export const orderActionSchema=z.enum(['confirm','cancel']);
export const codOrderSummarySchema=z.object({id:idSchema,status:codOrderStatusSchema,payment_method:z.enum(['cash_on_delivery','manual_transfer']),currency_code:currencySchema,total_yer:decimal,total_display:decimal,created_at:z.string()});
export const recentOrderSummarySchema=z.object({id:idSchema,status:codOrderStatusSchema,created_at:z.string(),order_number:z.number().int().positive().optional()});

export const orderAddressSchema=z.object({address_id:idSchema,recipient:z.string(),phone:z.string(),details:z.string(),area_id:idSchema,area_name:z.string(),region_id:idSchema,region_name:z.string()});
export const orderViewSchema=z.object({id:idSchema,order_number:z.number().int().positive().optional(),customer_id:idSchema.nullable(),source:z.enum(['online','phone','whatsapp']).optional(),status:codOrderStatusSchema,payment_method:z.enum(['cash_on_delivery','manual_transfer']),currency_code:currencySchema,quote:quoteSchema,address_snapshot:orderAddressSchema,created_at:z.string(),customer_order_lines:z.array(z.object({variant_id:idSchema,product_name:z.string(),variant_name:z.string(),sku:z.string(),quantity:z.number().int().min(1).max(99),historical_image_path:z.string().regex(/^products\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg|png)$/).nullable().optional()}))}).refine(o=>o.currency_code===o.quote.currency&&o.address_snapshot.address_id===o.quote.address_id&&o.address_snapshot.region_id===o.quote.region_id);

export const catalogImageUrlSchema=z.string().max(2048).refine(v=>{try{const u=new URL(v);return u.protocol==='https:'&&v.startsWith('https://')&&!u.username&&!u.password&&!/\s/.test(v)}catch{return false}});
export const productGallerySchema=z.array(catalogImageUrlSchema).max(8).refine(v=>new Set(v).size===v.length);
export const productSpecsSchema=z.array(z.string().trim().min(3).max(300).regex(/^[^:\r\n]+:\s*\S[^\r\n]*$/)).max(30);
export const productContentSchema=z.object({id:idSchema,gallery_urls:productGallerySchema,specifications:productSpecsSchema});
export const deliveryAreaFeeSchema=z.object({id:idSchema,name_ar:z.string(),fee_yer:decimal});

export const homeBannerSchema=z.object({id:idSchema,title:z.string().trim().min(1).max(100),subtitle:z.string().max(240),image_url:catalogImageUrlSchema,desktop_image_url:catalogImageUrlSchema.nullable(),cta:z.string().max(40),target_kind:z.enum(['none','product','category','catalog']),product_id:idSchema.nullable(),category_id:idSchema.nullable(),region_id:idSchema.nullable(),sort_order:z.number().int().min(0).max(100000),active:z.boolean(),starts_at:z.string().nullable(),ends_at:z.string().nullable()}).refine(b=>(b.target_kind==='product'?!!b.product_id&&!b.category_id:b.target_kind==='category'?!!b.category_id&&!b.product_id:!b.product_id&&!b.category_id)&&(b.target_kind==='none'?!b.cta:!!b.cta.trim())&&(!b.starts_at||Number.isFinite(Date.parse(b.starts_at)))&&(!b.ends_at||Number.isFinite(Date.parse(b.ends_at)))&&(!b.starts_at||!b.ends_at||Date.parse(b.ends_at)>Date.parse(b.starts_at)));

export const paymentLogoPathSchema=z.string().regex(/^payment-logos\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg|png)$/);
export const paymentDestinationInputSchema=z.object({kind:z.enum(['bank','wallet']),provider:z.string().trim().min(1).max(100),beneficiary:z.string().trim().min(1).max(120),account_number:z.string().trim().regex(/^[A-Za-z0-9+._-]{3,100}$/),currency_code:currencySchema,region_id:idSchema.nullable(),instructions:z.string().trim().max(500),active:z.boolean(),logo_path:paymentLogoPathSchema.nullable().optional()});
export const paymentDestinationSchema=paymentDestinationInputSchema.extend({id:idSchema});
export const transferStatusSchema=z.enum(['awaiting_proof','submitted','verified','rejected']);
export const transferViewSchema=z.object({order_id:idSchema,destination_id:idSchema,destination_snapshot:paymentDestinationInputSchema.pick({kind:true,provider:true,beneficiary:true,account_number:true,instructions:true,currency_code:true,logo_path:true}),currency_code:currencySchema,expected_amount:decimal,status:transferStatusSchema,proof_due_at:z.string(),receipt_path:z.string().nullable(),customer_reference:z.string().nullable(),verified_reference:z.string().nullable(),verified_amount:decimal.nullable(),review_note:z.string().nullable()});
export const transferReviewSchema=z.discriminatedUnion('action',[z.object({action:z.literal('verify'),order_id:idSchema,reference:z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9._/-]{0,119}$/),amount:decimal,note:z.string().trim().min(3).max(500)}),z.object({action:z.literal('reject'),order_id:idSchema,note:z.string().trim().min(3).max(500)})]);

export const courierOptionSchema=z.object({user_id:idSchema,label:z.string().min(1)});
export const preparationActionSchema=z.enum(['prepare','ready','assign']);
export const deliveryAssignmentSchema=z.object({order_id:idSchema,courier_id:idSchema,assigned_at:z.string()});

export const dispatchStatusSchema=z.enum(['ready_for_dispatch','out_for_delivery','delivery_failed','returned_to_warehouse']);
export const dispatchQueueRowSchema=z.object({order_id:idSchema,status:dispatchStatusSchema,area_name:z.string(),created_at:z.string(),courier_id:idSchema.nullable(),courier_label:z.string().nullable(),courier_available:z.boolean(),lines:z.array(z.object({variant_id:idSchema,product_name:z.string(),variant_name:z.string(),sku:z.string(),quantity:z.number().int().min(1).max(99)}))});
export const dispatchActionSchema=z.discriminatedUnion('action',[z.object({action:z.literal('dispatch'),order_id:idSchema}),z.object({action:z.literal('return'),order_id:idSchema,reason:z.string().trim().min(3).max(500)})]);

export const courierQueueRowSchema=z.object({order_id:idSchema,status:z.enum(['out_for_delivery','delivery_failed','delivered','returned_to_warehouse']),area_name:z.string(),recipient:z.string().nullable(),phone:z.string().nullable(),details:z.string().nullable(),payment_method:z.enum(['cash_on_delivery','manual_transfer']),currency_code:currencySchema,due_at_delivery:decimal,collected_amount:decimal.nullable(),settled_at:z.string().nullable(),outcome_note:z.string().nullable(),issued_at:z.string()});
export const deliveryOutcomeSchema=z.enum(['delivered','delivery_failed']);
export const deliveryInputSchema=z.object({order_id:idSchema,outcome:deliveryOutcomeSchema,amount:z.string().trim().regex(/^[0-9]{1,24}(\.[0-9]{1,2})?$/),note:z.string().trim().min(3).max(500)});
export const collectionQueueRowSchema=z.object({order_id:idSchema,courier_id:idSchema,courier_label:z.string(),currency_code:currencySchema,amount:decimal,amount_yer:z.string().regex(/^\d{1,20}(\.\d{1,6})?$/),collected_at:z.string(),received_amount:decimal.nullable(),received_at:z.string().nullable(),note:z.string().nullable(),receiving_account_label:z.string().nullable().optional()});
export const settlementInputSchema=z.object({order_id:idSchema,amount:z.string().trim().regex(/^[0-9]{1,24}(\.[0-9]{1,2})?$/),note:z.string().trim().min(3).max(500)});

 
// Monetary amounts stay decimal strings at the API boundary; never use floating point.
const ledgerDecimal=z.string().regex(/^\d{1,32}(\.\d{1,6})?$/);
const ledgerSignedDecimal=z.string().regex(/^-?\d{1,32}(\.\d{1,6})?$/);
export function ledgerMicros(value:string):bigint {
 const checked=ledgerSignedDecimal.parse(value),negative=checked.startsWith('-');
 const [whole,fraction='']=checked.replace(/^-/,'').split('.');
 const result=BigInt(whole!)*BigInt(1000000)+BigInt(fraction.padEnd(6,'0'));
 return negative?-result:result;
}
export function ledgerDecimalString(value:bigint):string {
 const abs=value<BigInt(0)?-value:value;
 const whole=(abs/BigInt(1000000)).toString();
 const fraction=(abs%BigInt(1000000)).toString().padStart(6,'0').replace(/0+$/,'');
 return (value<BigInt(0)?'-':'')+whole+(fraction?'.'+fraction:'');
}
export function ledgerDisplay(value:bigint):string {
 const [whole,fraction]=ledgerDecimalString(value).split('.');
 return whole!.replace(/\B(?=(\d{3})+(?!\d))/g,',')+(fraction?'.'+fraction:'');
}
export const ledgerAccountSchema=z.strictObject({code:z.string().regex(/^\d{4}$/),name_ar:z.string().min(1),class:z.enum(['asset','liability','equity','revenue','expense']),debit_yer:ledgerDecimal,credit_yer:ledgerDecimal,balance_yer:ledgerSignedDecimal}).refine(a=>ledgerMicros(a.debit_yer)-ledgerMicros(a.credit_yer)===ledgerMicros(a.balance_yer));
export const trialBalanceSchema=z.strictObject({currency:z.literal('YER'),journal_count:z.string().regex(/^\d{1,20}$/),accounts:ledgerAccountSchema.array().min(1).max(10000)}).refine(v=>new Set(v.accounts.map(a=>a.code)).size===v.accounts.length);

export const financeKindSchema=z.enum(['cash','bank','wallet','supplier']);
export const financeSubaccountInputSchema=z.strictObject({id:idSchema,kind:financeKindSchema,label:z.string().trim().min(1).max(160),identity_key:z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/),currency_code:currencySchema,supplier_id:idSchema.nullable()}).refine(v=>(v.kind==='supplier')===(v.supplier_id!==null));
export const financeSubaccountSchema=z.strictObject({id:idSchema,kind:financeKindSchema,label:z.string(),identity_key:z.string(),currency_code:currencySchema,supplier_id:idSchema.nullable(),control_code:z.enum(['1100','1110','2100']),created_at:z.string()}).refine(v=>(v.kind==='supplier')===(v.supplier_id!==null)&&v.control_code===(v.kind==='cash'?'1100':v.kind==='supplier'?'2100':'1110'));
const financeCount=z.string().regex(/^\d{1,20}$/);
export const openingPreviewSchema=z.strictObject({currency:z.literal('YER'),inventory_value_yer:z.string().regex(/^\d{1,32}(\.\d{1,6})?$/),inventory_rows:financeCount,purchase_receipt_count:financeCount,journal_count:financeCount,subaccount_count:financeCount,opening_posted:z.boolean()});
export const financeSupplierSchema=z.strictObject({id:idSchema,name_ar:z.string().min(1)});


const openingMoney=z.string().regex(/^\d{1,20}(\.\d{1,6})?$/);
const openingSigned=z.string().regex(/^-?\d{1,20}(\.\d{1,6})?$/);
const openingAmount=z.string().regex(/^\d{1,18}(\.\d{1,2})?$/).refine(v=>/[1-9]/.test(v));
export const openingPrepareSchema=z.strictObject({id:idSchema,evidence:z.string().trim().min(3).max(500),expected_stock:openingMoney,equity:openingSigned,accounts:z.array(z.strictObject({subaccount_id:idSchema,amount:openingAmount,rate_id:idSchema.nullable()})).max(150)}).refine(v=>new Set(v.accounts.map(a=>a.subaccount_id)).size===v.accounts.length);
export const openingDecisionSchema=z.strictObject({id:idSchema,decision:z.enum(['approved','rejected']),note:z.string().trim().min(3).max(500)});
export const openingRevokeSchema=z.strictObject({id:idSchema,note:z.string().trim().min(3).max(500)});
const openingSnapshotSchema=z.strictObject({subaccount_id:idSchema,label:z.string().min(1),control_code:z.enum(['1100','1110','2100']),currency_code:currencySchema,amount:openingAmount,rate_id:idSchema.nullable(),yer_per_unit:z.string().regex(/^\d{1,16}(\.\d{1,8})?$/),amount_yer:openingMoney});
export const openingProposalSchema=z.strictObject({id:idSchema,business_date:z.string(),evidence_reference:z.string(),inventory_snapshot:z.strictObject({value_yer:openingMoney,fingerprint:z.string().regex(/^[a-f0-9]{32}$/)}),funding_equity_yer:openingSigned,subaccount_snapshot:openingSnapshotSchema.array().max(150),prepared_at:z.string(),status:z.enum(['draft','approved','rejected','revoked','posted']),journal_id:idSchema.nullable(),posted_at:z.string().nullable(),decision_note:z.string().nullable(),revocation_note:z.string().nullable(),revoked_at:z.string().nullable()});

export const openingRateOptionSchema=z.strictObject({id:idSchema,currency_code:z.enum(['SAR','USD']),region_name:z.string(),yer_per_unit:z.string().regex(/^\d{1,16}(\.\d{1,8})?$/).refine(v=>/[1-9]/.test(v)),effective_at:z.string()});

export const financeAccountStateSchema=z.enum(['pending','active','closed']);
export const financeAccountDetailSchema=financeSubaccountSchema.safeExtend({state:financeAccountStateSchema,original_balance:ledgerSignedDecimal,balance_yer:ledgerSignedDecimal,opening_posted:z.boolean()});
export const financeDestinationLinkSchema=z.strictObject({id:idSchema,kind:z.enum(['bank','wallet']),provider:z.string(),account_suffix:z.string().max(4),currency_code:currencySchema,region_name:z.string().nullable(),active:z.boolean(),subaccount_id:idSchema.nullable(),account_label:z.string().nullable(),account_state:financeAccountStateSchema.nullable()}).refine(v=>(v.subaccount_id===null)===(v.account_label===null)&&(v.subaccount_id===null)===(v.account_state===null));
export const financeLinkInputSchema=z.strictObject({destination_id:idSchema,subaccount_id:idSchema});

export const accountedSettlementInputSchema=settlementInputSchema.extend({subaccount_id:idSchema}).strict();
export const settlementCashOptionsSchema=z.strictObject({enabled:z.boolean(),accounts:z.array(z.strictObject({id:idSchema,label:z.string().min(1),currency_code:currencySchema})).max(151)});

export const openingPostSchema=openingRevokeSchema;
export const financeAccountTransitionSchema=z.strictObject({request_id:idSchema,subaccount_id:idSchema,state:z.enum(['active','closed']),note:z.string().trim().min(3).max(500)});

export const accountingReadinessSchema=z.strictObject({enabled:z.boolean(),ready:z.boolean(),opening_proposal_id:idSchema.nullable(),blockers:z.array(z.string().min(1).max(120)).max(32)}).refine(v=>!v.ready||(!v.enabled&&v.opening_proposal_id!==null&&v.blockers.length===0));
export const accountingEnableSchema=z.strictObject({proposal_id:idSchema});

 
// POS amounts remain exact decimal strings, including the frozen server quote.
const posAmountSchema=z.string().regex(/^\d{1,24}(\.\d{1,2})?$/);
const posPositiveAmountSchema=posAmountSchema.refine(v=>/[1-9]/.test(v));
const posTimestampSchema=z.string().refine(v=>Number.isFinite(Date.parse(v)));
const posLineSchema=z.strictObject({variant_id:idSchema,quantity:z.number().int().min(1).max(99)});
export const posLinesSchema=posLineSchema.array().min(1).max(30).refine(v=>new Set(v.map(l=>l.variant_id.toLowerCase())).size===v.length);
export const posQuoteInputSchema=z.strictObject({region_id:idSchema,currency:currencySchema,lines:posLinesSchema});
const posReceiptLineSchema=posLineSchema.extend({product_name:z.string(),variant_name:z.string(),unit_display:posPositiveAmountSchema}).strict();
const posQuoteLineSchema=posReceiptLineSchema.extend({unit_yer:posPositiveAmountSchema}).strict();
function posTotalsMatch(lines:{quantity:number;unit_display:string}[],amount:string){try{return lines.reduce((n,l)=>n+BigInt(l.quantity)*ledgerMicros(l.unit_display),BigInt(0))===ledgerMicros(amount)}catch{return false}}
function posLineKey(lines:{variant_id:string;quantity:number}[]){return lines.map(l=>l.variant_id.toLowerCase()+':'+l.quantity).sort().join('|')}
export const posQuoteSchema=z.strictObject({region_id:idSchema,currency:currencySchema,rate_id:idSchema.nullable(),yer_per_unit:exchangeRateSchema,lines:posQuoteLineSchema.array().min(1).max(30),total_display:posPositiveAmountSchema,total_yer:ledgerDecimal.refine(v=>/[1-9]/.test(v))}).refine(v=>(v.currency==='YER')===(v.rate_id===null)&&new Set(v.lines.map(l=>l.variant_id.toLowerCase())).size===v.lines.length&&posTotalsMatch(v.lines,v.total_display));
export const posSaleInputSchema=z.strictObject({id:idSchema,region_id:idSchema,currency:currencySchema,lines:posLinesSchema,quote:posQuoteSchema,cash_account_id:idSchema,amount:posPositiveAmountSchema}).refine(v=>{try{return v.region_id.toLowerCase()===v.quote.region_id.toLowerCase()&&v.currency===v.quote.currency&&posLineKey(v.lines)===posLineKey(v.quote.lines)&&ledgerMicros(v.amount)===ledgerMicros(v.quote.total_display)}catch{return false}});
export const posCashOptionsSchema=settlementCashOptionsSchema;
export const posReceiptSchema=z.strictObject({id:idSchema,created_at:posTimestampSchema,region_id:idSchema,currency:currencySchema,amount:posPositiveAmountSchema,payment_method:z.literal('cash'),lines:posReceiptLineSchema.array().min(1).max(30)}).refine(v=>new Set(v.lines.map(l=>l.variant_id.toLowerCase())).size===v.lines.length&&posTotalsMatch(v.lines,v.amount));
export const posReceiptRowSchema=z.strictObject({id:idSchema,created_at:posTimestampSchema,region_id:idSchema,currency:currencySchema,amount:posPositiveAmountSchema,line_count:z.number().int().min(1).max(30)});
export const posPageSchema=z.number().int().min(0).max(10000);

export const posSearchInputSchema=z.strictObject({region_id:idSchema,currency:currencySchema,mode:z.enum(['name','barcode']),search:z.string().trim().min(1).max(64)}).refine(v=>v.mode==='name'||/^[0-9A-Za-z_-]{1,64}$/.test(v.search));
export const posSearchRowSchema=z.strictObject({variant_id:idSchema,product_name:z.string(),variant_name:z.string(),display_price:posPositiveAmountSchema,in_stock:z.boolean()});

export const manualOrderQuoteInputSchema=z.strictObject({id:idSchema,area_id:idSchema,currency:currencySchema,lines:posLinesSchema});
export const manualOrderInputSchema=manualOrderQuoteInputSchema.extend({source:z.enum(['phone','whatsapp']),recipient:z.string().trim().min(1).max(100),phone:z.string().trim().regex(/^\+?[0-9]{7,15}$/),details:z.string().trim().min(5).max(500),destination_id:idSchema.nullable().optional(),quote:quoteSchema}).strict().refine(v=>v.id===v.quote.address_id&&v.currency===v.quote.currency&&posLineKey(v.lines)===posLineKey(v.quote.lines));

export const customerReturnStatusSchema=z.enum(['requested','approved','rejected','received','refunded']);
export const customerReturnRowSchema=z.strictObject({id:idSchema,order_id:idSchema,reason:z.string(),currency_code:currencySchema,refund_amount:z.string().regex(/^[0-9]+(\.[0-9]{1,2})?$/),created_at:z.string(),status:customerReturnStatusSchema,restock:z.boolean().nullable(),refund_account_id:idSchema.nullable()});
export const returnPolicyInputSchema=z.strictObject({kind:z.enum(['product','category']),target:idSchema,allowed:z.boolean(),days:z.number().int().min(0).max(90),refund_delivery:z.boolean()}).refine(v=>!v.allowed||v.days>0);

export const ownReturnSummarySchema=z.strictObject({order_id:idSchema,return_id:idSchema.nullable(),currency_code:currencySchema,refund_amount:z.string().regex(/^[0-9]+(\.[0-9]{1,2})?$/).nullable(),status:customerReturnStatusSchema.nullable(),eligible:z.boolean(),review_note:z.string().nullable()}).refine(v=>v.eligible?(!v.return_id&&!v.status&&!!v.refund_amount):v.return_id?!!v.status&&!!v.refund_amount:!v.status&&!v.refund_amount);

// The subledger returns numeric(26,6) as text. Accept zero padding only.
// Keep the two-decimal payment contract for real fractions and all write paths.
const prepaidRefundAmountSchema = ledgerDecimal
  .transform(value => value.replace(/(\.\d{2})0{1,4}$/, '$1'))
  .pipe(posPositiveAmountSchema);

export const failedPrepaidRefundRowSchema=z.strictObject({order_id:idSchema,currency_code:currencySchema,amount:prepaidRefundAmountSchema,account_id:idSchema,account_label:z.string(),created_at:z.string(),status:z.enum(['pending','refunded']),reference:z.string().nullable()});

export const ownFailedRefundSchema=z.strictObject({order_id:idSchema,currency_code:currencySchema,amount:prepaidRefundAmountSchema,status:z.enum(['pending','refunded'])});

export const partialRestockLinesSchema=z.strictObject({lot_id:idSchema,quantity:z.number().int().min(1).max(99)}).array().max(100).refine(v=>new Set(v.map(l=>l.lot_id.toLowerCase())).size===v.length);
export const partialReturnDetailSchema=z.strictObject({id:idSchema,lines:z.strictObject({variant_id:idSchema,quantity:z.number().int().min(1).max(99),product_name:z.string(),variant_name:z.string()}).array().min(1).max(30),lots:z.strictObject({lot_id:idSchema,variant_id:idSchema,lot_code:z.string(),quantity:z.number().int().min(1).max(99),expired:z.boolean()}).array().max(100)});

export const posReturnStatusSchema=z.strictObject({sale_id:idSchema,return_id:idSchema.nullable(),status:z.enum(['none','received','refunded']),amount:posPositiveAmountSchema,currency:currencySchema,restock:z.boolean().nullable(),cash_label:z.string().nullable()}).refine(v=>v.status==='none'?v.return_id===null&&v.restock===null:!!v.return_id&&v.restock!==null);

export const ownPartialOptionSchema=z.strictObject({variant_id:idSchema,quantity:z.number().int().min(1).max(99),product_name:z.string(),variant_name:z.string(),unit_display:posPositiveAmountSchema});

export const posReturnLotSchema=z.strictObject({lot_id:idSchema,variant_id:idSchema,lot_code:z.string(),quantity:z.number().int().min(1).max(99),expired:z.boolean()});

export const promotionCampaignSchema=z.strictObject({
 title:z.string().trim().min(1).max(100),code:z.string().regex(/^[A-Z0-9][A-Z0-9_-]{2,31}$/).nullable(),
 kind:z.enum(['percentage','fixed_yer','free_delivery']),amount:z.number().int().min(0).max(999999999999),
 minimum_yer:z.number().int().min(0).max(999999999999),region_id:idSchema.nullable(),
 starts_at:z.string().refine(v=>Number.isFinite(Date.parse(v))),ends_at:z.string().refine(v=>Number.isFinite(Date.parse(v))),
 max_uses:z.number().int().min(1).max(1000000).nullable(),max_per_customer:z.number().int().min(1).max(1000).nullable(),
}).refine(v=>Date.parse(v.ends_at)>Date.parse(v.starts_at)&&
 (v.kind==='percentage'?v.amount>=1&&v.amount<=100:v.kind==='fixed_yer'?v.amount>=1:v.amount===0)&&
 (v.max_uses===null||v.max_per_customer===null||v.max_per_customer<=v.max_uses));

export const courierWorkspaceSummarySchema=z.strictObject({tasks:z.string().regex(/^\d{1,20}$/),delivered:z.string().regex(/^\d{1,20}$/),custody:z.array(z.strictObject({currency:currencySchema,amount:z.string().regex(/^\d{1,40}(\.\d{1,2})?$/)})).max(3)}).refine(v=>new Set(v.custody.map(c=>c.currency)).size===v.custody.length);

export const reviewStatusSchema=z.enum(['pending','approved','rejected']);
export const reviewSubmissionSchema=z.strictObject({order:idSchema,product:idSchema,rating:z.number().int().min(1).max(5),body:z.string().trim().min(3).max(1000)});
export const publishedReviewSchema=z.strictObject({rating:z.number().int().min(1).max(5),body:z.string().max(1000),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/)});
export const moderationReviewSchema=z.strictObject({id:idSchema,product_name:z.string(),rating:z.number().int().min(1).max(5),body:z.string().max(1000),status:reviewStatusSchema,created_at:z.string()});
export const reviewDecisionSchema=z.strictObject({id:idSchema,decision:z.enum(['approved','rejected']),note:z.string().trim().min(3).max(500)});

export const ownReviewOptionSchema=z.strictObject({product_id:idSchema,product_name:z.string(),status:reviewStatusSchema.nullable(),rating:z.number().int().min(1).max(5).nullable()}).refine(v=>(v.status===null)===(v.rating===null));
export const productReviewSummarySchema=z.strictObject({count:z.string().regex(/^\d{1,20}$/),average:z.string().regex(/^[1-5](\.[0-9])?$/).nullable()}).refine(v=>v.count==='0'?v.average===null:v.average!==null&&Number(v.average)<=5);

export const bulkPriceRowSchema=z.strictObject({variant_id:idSchema,expected:wholeYER,price:wholeYER});
export const bulkPriceInputSchema=z.strictObject({region:idSchema,rows:bulkPriceRowSchema.array().min(1).max(50)}).refine(v=>new Set(v.rows.map(r=>r.variant_id.toLowerCase())).size===v.rows.length);

export const staffApplicationSchema=z.strictObject({name:z.string().trim().min(2).max(100),phone:z.string().regex(/^\+?[0-9]{7,15}$/)});
export const staffApplicationStateSchema=z.strictObject({state:z.enum(['none','pending','approved','rejected','disabled','active'])});
export const staffApplicationRowSchema=z.strictObject({user_id:idSchema,full_name:z.string(),phone:z.string(),email:z.string(),created_at:z.string(),status:z.literal('pending')});
export const staffApplicationDecisionSchema=z.strictObject({target:idSchema,decision:z.enum(['approve','reject']),role:managedRoleSchema,note:z.string().trim().min(3).max(500)});

export const catalogImportVariantSchema=z.strictObject({name_ar:z.string().trim().min(1).max(120),sku:z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/),barcode:z.string().regex(/^[0-9A-Za-z_-]{1,64}$/).nullable(),color_ar:z.string().trim().min(1).max(80).nullable().optional(),size_ar:z.string().trim().min(1).max(80).nullable().optional(),capacity_ar:z.string().trim().min(1).max(80).nullable().optional(),material_ar:z.string().trim().min(1).max(80).nullable().optional()});
export const catalogImportSchema=z.strictObject({category_id:idSchema,name_ar:z.string().trim().min(1).max(180),description:z.string().max(4000),variants:catalogImportVariantSchema.array().min(1).max(20)}).array().min(1).max(30).refine(rows=>{const vs=rows.flatMap(r=>r.variants),codes=vs.flatMap(v=>v.barcode===null?[]:[v.barcode]);return vs.length<=100&&new Set(vs.map(v=>v.sku)).size===vs.length&&new Set(codes).size===codes.length});

export const variantAttributeFields=['color_ar','size_ar','capacity_ar','material_ar'] as const;
export const variantAttributeLabels={color_ar:'اللون',size_ar:'المقاس',capacity_ar:'السعة',material_ar:'الخامة'} as const;
const variantAttributeValue=z.string().trim().min(1).max(80).nullable();
export const variantAttributeInputSchema=z.strictObject({color_ar:variantAttributeValue,size_ar:variantAttributeValue,capacity_ar:variantAttributeValue,material_ar:variantAttributeValue});
export const variantAttributeRowSchema=variantAttributeInputSchema.extend({id:idSchema});

const attributeChoiceValues=z.string().min(1).max(80).array().max(50);
export const catalogAttributeChoicesSchema=z.strictObject({color:attributeChoiceValues,size:attributeChoiceValues,capacity:attributeChoiceValues,material:attributeChoiceValues,truncated:z.boolean()});

export const accountDeletionStateSchema=z.strictObject({state:z.enum(['none','staff','requested','reviewing','cancelled']),id:idSchema.nullable(),requested_at:z.string().nullable()}).refine(x=>['none','staff'].includes(x.state)?x.id===null&&x.requested_at===null:x.id!==null&&x.requested_at!==null);
export const accountDeletionQueueRowSchema=z.strictObject({id:idSchema,user_id:idSchema,state:z.enum(['requested','reviewing']),requested_at:z.string(),email:z.string().nullable(),has_orders:z.boolean(),has_holds:z.boolean(),staff_account:z.boolean()});

export const inventoryMonitorModes=['low','expiry','expired','settings'] as const;
export const inventoryMonitorModeSchema=z.enum(inventoryMonitorModes);
const monitorQuantity=z.string().regex(/^(0|[1-9][0-9]{0,9})$/).refine(x=>Number(x)<=1000000000);
export const reorderSettingSchema=z.strictObject({variant:idSchema,threshold:monitorQuantity.nullable(),expected:monitorQuantity.nullable()});
export const inventoryMonitorStockSchema=z.strictObject({variant_id:idSchema,sku:z.string(),name_ar:z.string(),product_name:z.string(),physical_quantity:monitorQuantity,reorder_quantity:monitorQuantity.nullable()});
export const inventoryMonitorLotSchema=z.strictObject({lot_id:idSchema,variant_id:idSchema,sku:z.string(),name_ar:z.string(),product_name:z.string(),lot_code:z.string(),expires_on:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),physical_quantity:monitorQuantity});

const receiptExactMoney=z.string().regex(/^\d{1,26}(\.\d{1,6})?$/);
export const inventoryReceiptDetailSchema=z.strictObject({id:idSchema,supplier_name:z.string(),supplier_reference:z.string(),received_at:z.string(),total_yer:receiptExactMoney,lot_count:z.string().regex(/^\d+$/),lots:z.strictObject({id:idSchema,sku:z.string(),name_ar:z.string(),product_name:z.string(),lot_code:z.string(),expires_on:z.string().nullable(),received_quantity:monitorQuantity,current_quantity:monitorQuantity,unit_cost_yer:receiptExactMoney,received_cost_yer:receiptExactMoney}).array().max(31)});

const reconcileQuantity=z.string().regex(/^(0|[1-9][0-9]{0,29})$/);
const reconcileSigned=z.string().regex(/^-?(0|[1-9][0-9]{0,29})$/);
export const inventoryReconciliationRowSchema=z.strictObject({variant_id:idSchema,sku:z.string(),name_ar:z.string(),product_name:z.string(),balance_quantity:reconcileQuantity,lot_quantity:reconcileQuantity,movement_quantity:reconcileSigned,lot_difference:reconcileSigned,movement_difference:reconcileSigned}).refine(r=>BigInt(r.balance_quantity)-BigInt(r.lot_quantity)===BigInt(r.lot_difference)&&BigInt(r.balance_quantity)-BigInt(r.movement_quantity)===BigInt(r.movement_difference));

export const purchasePlanStatusSchema=z.enum(['draft','approved','cancelled']);
export const purchasePlanInputSchema=z.strictObject({id:idSchema,supplier:idSchema,note:z.string().trim().max(500),lines:z.strictObject({variant_id:idSchema,quantity:z.string().regex(/^[1-9][0-9]{0,6}$/).refine(v=>Number(v)<=1000000),unit_cost_yer:z.string().regex(/^[0-9]{1,12}(\.[0-9]{1,4})?$/).refine(v=>Number(v)>0)}).array().min(1).max(50)}).refine(v=>new Set(v.lines.map(l=>l.variant_id.toLowerCase())).size===v.lines.length);
export const purchasePlanRowSchema=z.strictObject({id:idSchema,supplier_name:z.string(),status:purchasePlanStatusSchema,note:z.string(),total_yer:receiptExactMoney,created_at:z.string(),closed_at:z.string().nullable(),closure_note:z.string().nullable(),receipt_count:z.string().regex(/^\d+$/),lines:z.strictObject({variant_id:idSchema,sku:z.string(),name_ar:z.string(),quantity:monitorQuantity,unit_cost_yer:receiptExactMoney,effective_unit_cost_yer:receiptExactMoney,cost_revision:idSchema.nullable(),cost_revision_note:z.string().nullable(),received_quantity:monitorQuantity}).refine(l=>Number(l.received_quantity)<=Number(l.quantity)).array().min(1).max(50)});

export const purchasePlanReceiveSchema=z.strictObject({plan:idSchema,request:idSchema,reference:z.string().trim().min(1).max(120),lines:z.strictObject({variant_id:idSchema,lot_code:z.string().trim().min(1).max(100),quantity:receiptQuantity,expires_on:expiry,cost_revision:idSchema.nullable().optional()}).array().min(1).max(50)}).refine(v=>new Set(v.lines.map(l=>l.variant_id.toLowerCase()+'\u0000'+l.lot_code)).size===v.lines.length);

export const purchaseCostRevisionSchema=z.strictObject({id:idSchema,plan:idSchema,variant:idSchema,expected:idSchema.nullable(),cost:receiptCost,note:z.string().trim().min(3).max(500)});

export const supplierReturnInputSchema=z.strictObject({id:idSchema,receipt:idSchema,lot:idSchema,quantity:receiptQuantity,expected:monitorQuantity,reference:z.string().trim().min(1).max(120),reason:z.string().trim().min(3).max(500)});
export const supplierReturnPageSchema=z.strictObject({enabled:z.boolean(),rows:z.strictObject({id:idSchema,lot_id:idSchema,lot_code:z.string(),quantity:monitorQuantity,credit_reference:z.string(),reason:z.string(),credit_yer:receiptExactMoney,stock_cost_yer:receiptExactMoney,created_at:z.string()}).array().max(21)});

const supplierPaymentMoney=z.string().regex(/^[0-9]{1,20}(\.[0-9]{1,2})?$/).refine(v=>/[1-9]/.test(v));
export const supplierSettlementInputSchema=z.strictObject({id:idSchema,supplier:idSchema,funding:idSchema,amount:supplierPaymentMoney,reference:z.string().trim().min(1).max(120),note:z.string().trim().min(3).max(500)}).refine(v=>v.supplier!==v.funding);
export const supplierFinanceOptionSchema=z.strictObject({id:idSchema,label:z.string(),kind:financeKindSchema,currency_code:z.literal('YER'),state:financeAccountStateSchema,balance_yer:ledgerSignedDecimal});
export const supplierStatementSchema=z.strictObject({id:idSchema,label:z.string(),state:financeAccountStateSchema,balance_yer:ledgerSignedDecimal,enabled:z.boolean(),rows:z.strictObject({journal_id:idSchema,line_no:z.number().int().positive(),source_type:z.string(),source_id:idSchema,description:z.string(),business_date:z.string(),created_at:z.string(),debit_yer:receiptExactMoney,credit_yer:receiptExactMoney,reference:z.string().nullable()}).array().max(51)});

export const purchasePlanHistorySchema=z.strictObject({
 id:idSchema,supplier_name:z.string(),status:purchasePlanStatusSchema,note:z.string(),created_at:z.string(),created_by:idSchema,
 decided_at:z.string().nullable(),decided_by:idSchema.nullable(),decision_note:z.string().nullable(),closed_at:z.string().nullable(),closed_by:idSchema.nullable(),closure_note:z.string().nullable(),
 original_total_yer:receiptExactMoney,received_total_yer:receiptExactMoney,
 receipts:z.strictObject({request_id:idSchema,receipt_id:idSchema,supplier_reference:z.string(),received_at:z.string(),linked_at:z.string(),total_yer:receiptExactMoney,actor_id:idSchema,received_quantity:z.string().regex(/^\d+$/)}).array().max(21),
 revisions:z.strictObject({id:idSchema,version:z.number().int().positive(),variant_id:idSchema,sku:z.string(),name_ar:z.string(),prior_revision:idSchema.nullable(),old_cost:receiptExactMoney,new_cost:receiptExactMoney,note:z.string(),actor_id:idSchema,created_at:z.string()}).array().max(21)
});

export const couponPreviewCodeSchema=z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{2,31}$/);
const couponInteger=z.string().regex(/^\d{1,18}(?:\.0{1,12})?$/).transform(v=>v.split('.')[0]!);
function previewMinor(value:string,factor:number):bigint{
 const [whole,fraction='']=value.split('.');
 const hundred=BigInt(whole!)*BigInt(100)+BigInt(fraction.padEnd(2,'0')||'0');
 if(factor===1&&hundred%BigInt(100)!==BigInt(0))throw Error('invalid YER minor units');
 return factor===1?hundred/BigInt(100):hundred;
}
export const checkoutCouponPreviewSchema=z.strictObject({
 base_quote:quoteSchema,preview:z.strictObject({simulation_only:z.literal(true),campaign_id:idSchema,campaign_kind:z.enum(['percentage','fixed_yer','free_delivery']),campaign_amount:couponInteger,currency:currencySchema,minor_factor:z.union([z.literal(1),z.literal(100)]),
 products_discount_yer:couponInteger,delivery_discount_yer:couponInteger,products_discount_display_minor:couponInteger,delivery_discount_display_minor:couponInteger,net_total_yer:couponInteger,net_total_display_minor:couponInteger,
 line_discounts:z.strictObject({variant_id:idSchema,discount_yer:couponInteger,discount_display_minor:couponInteger}).array().min(1).max(30)})
}).refine(v=>v.preview.currency===v.base_quote.currency&&v.preview.minor_factor===(v.base_quote.currency==='YER'?1:100)&&v.preview.line_discounts.length===v.base_quote.lines.length&&new Set(v.preview.line_discounts.map(l=>l.variant_id)).size===v.base_quote.lines.length&&v.base_quote.lines.every(l=>v.preview.line_discounts.some(d=>d.variant_id===l.variant_id))).refine(v=>{
 try{
  const p=v.preview,q=v.base_quote,f=p.minor_factor;
  const product=previewMinor(q.products_display,f),delivery=previewMinor(q.delivery_display,f);
  const py=previewMinor(q.products_yer,1),dy=previewMinor(q.delivery_yer,1);
  const pd=BigInt(p.products_discount_display_minor),dd=BigInt(p.delivery_discount_display_minor),pdy=BigInt(p.products_discount_yer),ddy=BigInt(p.delivery_discount_yer);
  if(pd>product||dd>delivery||pdy>py||ddy>dy||product+delivery!==previewMinor(q.total_display,f)||py+dy!==previewMinor(q.total_yer,1))return false;
  if(product+delivery-pd-dd!==BigInt(p.net_total_display_minor)||py+dy-pdy-ddy!==BigInt(p.net_total_yer))return false;
  let sumY=BigInt(0),sumD=BigInt(0);
  for(const l of q.lines){
   const d=p.line_discounts.find(x=>x.variant_id===l.variant_id);
   if(!d)return false;
   const y=BigInt(d.discount_yer),m=BigInt(d.discount_display_minor);
   if(y>previewMinor(l.unit_yer,1)*BigInt(l.quantity)||m>previewMinor(l.unit_display,f)*BigInt(l.quantity))return false;
   sumY+=y;sumD+=m;
  }
  return sumY===pdy&&sumD===pd;
 }catch{return false;}
});

export const supportStateSchema=z.enum(['open','closed']);
export const supportBodySchema=z.string().trim().min(3).max(2000);
export const supportOpenSchema=z.strictObject({id:idSchema,subject:z.string().trim().min(3).max(120),body:supportBodySchema,orderId:idSchema.nullable()});
export const supportReplySchema=z.strictObject({ticket:idSchema,id:idSchema,body:supportBodySchema});
export const supportTicketSchema=z.strictObject({id:idSchema,order_id:idSchema.nullable(),subject:z.string(),state:supportStateSchema,created_at:z.string(),updated_at:z.string()});
export const supportThreadSchema=supportTicketSchema.extend({messages:z.strictObject({id:idSchema,sender:z.enum(['customer','staff']),body:z.string(),created_at:z.string()}).array().max(100)});

export const draftFinanceSetupSchema=z.strictObject({cash_created:z.number().int().min(0).max(10),suppliers_created:z.number().int().min(0).max(150)});

export const notificationKeySchema=z.string().regex(/^(order:[0-9]{1,19}|support:[0-9a-f-]{36}|payment:[0-9]{1,19})$/);
export const notificationInboxRowSchema=z.strictObject({event_key:notificationKeySchema,kind:z.enum(['order','support','payment']),target_id:idSchema,status:z.string().min(1).max(50),created_at:z.string(),is_read:z.boolean()});
export const reportDateSchema=z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const orderOperationsReportSchema=z.strictObject({from:reportDateSchema,to:reportDateSchema,rows:z.strictObject({currency_code:currencySchema,status:codOrderStatusSchema,payment_method:z.enum(['cash_on_delivery','manual_transfer']),order_count:z.string().regex(/^\d+$/),gross_order_value:z.string().regex(/^\d+(?:\.\d{1,2})?$/)}).array().max(54)}).refine(({rows})=>
  new Set(rows.map(r=>[r.currency_code,r.status,r.payment_method].join(':'))).size===rows.length,
  'duplicate report group');
export const storeOverviewSchema = z.strictObject({
  report: orderOperationsReportSchema,
  trend: z.array(z.strictObject({
    day: reportDateSchema,
    currency_code: currencySchema,
    delivered_gross: z.string().regex(/^\d+(?:\.\d{1,2})?$/)
  })).max(21)
});

export const periodFinanceReportSchema=z.strictObject({from:reportDateSchema,to:reportDateSchema,currency:z.literal('YER'),journal_count:z.string().regex(/^\d{1,20}$/),balanced:z.boolean(),accounts:ledgerAccountSchema.array().min(1).max(10000)}).refine(v=>new Set(v.accounts.map(a=>a.code)).size===v.accounts.length&&v.balanced===(v.accounts.reduce((s,a)=>s+ledgerMicros(a.balance_yer),BigInt(0))===BigInt(0)));

const shoppingIdSchema=idSchema.transform(v=>v.toLowerCase());
export const shoppingCartSchema=z.array(z.strictObject({variantId:shoppingIdSchema,quantity:z.number().int().min(1).max(99)})).max(30).refine(rows=>new Set(rows.map(r=>r.variantId)).size===rows.length);
export const shoppingFavoritesSchema=z.array(shoppingIdSchema).max(100).refine(rows=>new Set(rows).size===rows.length);
export const shoppingStateSchema=z.strictObject({revision:shoppingIdSchema.nullable(),cart:shoppingCartSchema,favorites:shoppingFavoritesSchema});
export const shoppingWriteSchema=z.strictObject({expected:shoppingIdSchema.nullable(),operation:shoppingIdSchema,cart:shoppingCartSchema,favorites:shoppingFavoritesSchema}).refine(v=>v.expected!==v.operation);
export const shoppingWriteResultSchema=z.strictObject({status:z.enum(['applied','conflict']),state:shoppingStateSchema});

const shoppingDataSchema=z.strictObject({cart:shoppingCartSchema,favorites:shoppingFavoritesSchema});
export const shoppingOutboxSchema=z.strictObject({userId:shoppingIdSchema,base:shoppingStateSchema,write:shoppingWriteSchema,guestImport:z.strictObject({snapshot:shoppingDataSchema,remaining:shoppingDataSchema}).optional()}).refine(v=>v.base.revision===v.write.expected);

export const ownReviewOptionV2Schema=z.strictObject({product_id:idSchema,product_name:z.string(),status:reviewStatusSchema.nullable(),rating:z.number().int().min(1).max(5).nullable(),review_id:idSchema.nullable(),body:z.string().max(1000).nullable(),revision:idSchema.nullable(),withdrawn:z.boolean()}).refine(v=>v.review_id!==null?v.status!==null&&v.rating!==null&&v.body!==null&&v.revision!==null&&(!v.withdrawn||v.status==='rejected'):v.status===null&&v.rating===null&&v.body===null&&v.revision===null&&!v.withdrawn);

export const moderationReviewV2Schema=moderationReviewSchema.extend({revision:idSchema});
export const reviewDecisionV2Schema=reviewDecisionSchema.extend({revision:idSchema});
const reviewChangeBase=z.object({userId:idSchema,reviewId:idSchema,expected:idSchema,operation:idSchema});
export const ownReviewChangeSchema=z.discriminatedUnion('action',[reviewChangeBase.extend({action:z.literal('edit'),rating:z.number().int().min(1).max(5),body:z.string().trim().min(3).max(1000)}).strict(),reviewChangeBase.extend({action:z.literal('withdraw')}).strict()]).refine(v=>v.expected!==v.operation);

export function isOrderReceiptPath(orderId:string,path:unknown):path is string{return typeof path==='string'&&(path===orderId+'/receipt'||[1,2,3].some(n=>path===orderId+'/receipt-v'+n));}
export const receiptDraftSchema=z.strictObject({path:z.string().nullable(),remaining:z.number().int().min(0).max(3),status:transferStatusSchema});

export const accountPhoneSchema=z.string().trim().regex(/^\+[1-9][0-9]{7,14}$/);

export const liveCouponQuoteSchema=z.strictObject({base_quote:quoteSchema,preview:z.unknown(),net_quote:quoteSchema}).superRefine((v,ctx)=>{
 const parsed=checkoutCouponPreviewSchema.safeParse({base_quote:v.base_quote,preview:v.preview});const b=v.base_quote,n=v.net_quote;
 if(!parsed.success){ctx.addIssue({code:'custom',message:'Invalid coupon preview'});return}
 try{const p=parsed.data.preview,f=p.minor_factor;
 if(n.address_id!==b.address_id||n.region_id!==b.region_id||n.currency!==b.currency||n.rate_id!==b.rate_id||n.yer_per_unit!==b.yer_per_unit||n.lines.length!==b.lines.length||new Set(n.lines.map(l=>l.variant_id)).size!==n.lines.length||n.lines.some(l=>!b.lines.some(x=>x.variant_id===l.variant_id&&x.quantity===l.quantity))||previewMinor(n.total_display,f)!==BigInt(p.net_total_display_minor)||previewMinor(n.total_yer,1)!==BigInt(p.net_total_yer))throw Error('net mismatch');
 }catch{ctx.addIssue({code:'custom',message:'Invalid net quote'})}
}).transform(v=>({...v,preview:checkoutCouponPreviewSchema.parse({base_quote:v.base_quote,preview:v.preview}).preview}));

export const referralCodeSchema=z.string().trim().toUpperCase().regex(/^(?:[A-F0-9]{8}|[A-F0-9]{32})$/);
const referralCountSchema=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const customerReferralSchema=z.strictObject({code:referralCodeSchema.nullable(),referred:z.boolean(),can_claim:z.boolean(),invited_count:referralCountSchema,delivered_count:referralCountSchema}).refine(v=>v.delivered_count<=v.invited_count&&!(v.referred&&v.can_claim));
export const referralSummarySchema=z.strictObject({codes:referralCountSchema,claims:referralCountSchema,delivered_customers:referralCountSchema}).refine(v=>v.delivered_customers<=v.claims);

export const exchangeTextSchema=z.string().trim().min(3).max(500);
export const exchangeRowSchema=z.strictObject({return_id:idSchema,order_id:idSchema,desired:exchangeTextSchema,created_at:z.string(),replacement_order_id:idSchema.nullable(),status:z.enum(['requested','approved','rejected','received','awaiting_replacement','completed'])}).refine(x=>(x.status==='completed')===(x.replacement_order_id!==null));

export const storePageSlugSchema=z.enum(['about','privacy','terms','returns','delivery']);
export const storePageTitleSchema=z.string().trim().min(1).max(100);
export const storePageBodySchema=z.string().trim().min(1).max(12000);
export const publishedStorePageSchema=z.strictObject({slug:storePageSlugSchema,revision_id:idSchema,title:storePageTitleSchema,body:storePageBodySchema,published_at:z.string()});
export const draftStorePageSchema=z.strictObject({slug:storePageSlugSchema,draft_revision:idSchema,title:storePageTitleSchema,body:storePageBodySchema,updated_at:z.string(),published_revision:idSchema.nullable(),published_at:z.string().nullable()});

export const homeProductSectionInputSchema=z.strictObject({title:z.string().trim().min(1).max(100),category_id:idSchema.nullable(),region_id:idSchema.nullable(),in_stock_only:z.boolean(),active:z.boolean(),starts_at:z.string().refine(v=>Number.isFinite(Date.parse(v))).nullable(),ends_at:z.string().refine(v=>Number.isFinite(Date.parse(v))).nullable(),source_kind:z.enum(['category','manual','new','bestsellers','discounts']).optional(),layout:z.enum(['grid','rail']).optional(),item_limit:z.number().int().min(1).max(6).optional(),subtitle:z.string().trim().max(140).nullable().optional(),product_ids:idSchema.array().max(12).optional()});
export const homeProductSectionSchema=homeProductSectionInputSchema.extend({id:idSchema,slot:z.number().int().min(1).max(8),revision:idSchema});

const sessionTimestampSchema=z.string().refine(v=>Number.isFinite(Date.parse(v))).nullable();
export const accountSessionSchema=z.strictObject({id:idSchema,current:z.boolean(),created_at:sessionTimestampSchema,updated_at:sessionTimestampSchema,platform:z.enum(['android','ios','windows','mac','linux','unknown'])});

export const accountErasurePreflightSchema=z.strictObject({request_id:idSchema,review_only:z.literal(true),orders:z.boolean(),holds:z.boolean(),coupon_history:z.boolean(),exchange_history:z.boolean(),reviews:z.boolean(),support:z.boolean(),staff_history:z.boolean(),profile:z.boolean(),addresses:z.boolean(),shopping:z.boolean(),notifications:z.boolean(),referrals:z.boolean(),sessions:z.boolean()});

export const publicProductInformationSchema=z.strictObject({return_policy:z.strictObject({allowed:z.boolean(),days:z.number().int().min(0).max(90),refund_delivery:z.boolean()}).nullable(),ratings:z.array(z.strictObject({rating:z.number().int().min(1).max(5),count:z.string().regex(/^\d{1,20}$/)})).length(5)}).refine(v=>new Set(v.ratings.map(r=>r.rating)).size===5&&(!v.return_policy?.allowed||v.return_policy.days>0));

export const variantPresentationSchema=z.strictObject({id:idSchema,image_url:catalogImageUrlSchema.nullable(),color_hex:z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable(),max_quantity:z.number().int().min(0).max(99)});

export const browseCatalogResultSchema=z.object({total:z.number().int().nonnegative(),rows:offerSchema.extend({variant_count:z.number().int().positive(),previous_yer:decimal.nullable(),review_average:decimal.nullable(),review_count:z.string().regex(/^\d+$/).nullable()}).array().max(24),facets:catalogAttributeChoicesSchema.extend({brand:z.string().min(1).max(100).array().max(50),min_price:decimal.nullable(),max_price:decimal.nullable()}),available_sorts:z.object({popular:z.boolean(),rating:z.boolean(),discount:z.boolean()})});

export const storePublicPreferencesSchema=z.strictObject({revision:idSchema,page_order:z.array(storePageSlugSchema).length(5).refine(v=>new Set(v).size===5),contact_email:z.string().max(254).email().nullable(),contact_phone:z.string().regex(/^\+[1-9][0-9]{6,14}$/).nullable()});

export const supportConversationSummarySchema=z.strictObject({ticket_id:idSchema,last_message:z.string().refine(v=>Array.from(v).length<=160).nullable(),last_sender:z.enum(['staff','customer']).nullable(),last_at:z.string().nullable(),unread_count:z.number().int().min(0).max(100)});

export const customVariantAttributeRowSchema=z.strictObject({id:idSchema,custom_attributes:z.array(z.strictObject({name:z.string().trim().min(1).max(40),value:z.string().trim().min(1).max(80)})).min(1).max(4).nullable()});

const customImportPair=z.strictObject({name:z.string().trim().min(1).max(40).refine(s=>!/[\x00-\x1f\x7f]/.test(s)),value:z.string().trim().min(1).max(80).refine(s=>!/[\x00-\x1f\x7f]/.test(s))});
const customImportVariant=z.strictObject({name_ar:z.string().trim().min(1).max(120),sku:catalogImportVariantSchema.shape.sku,barcode:catalogImportVariantSchema.shape.barcode,custom_attributes:customImportPair.array().min(1).max(4)});
const customImportProduct=z.strictObject({category_id:idSchema,name_ar:z.string().trim().min(1).max(180),description:z.string().max(4000),variants:customImportVariant.array().min(1).max(50)}).refine(p=>{
 const axes=p.variants[0]!.custom_attributes.map(a=>a.name);
 if(new Set(axes.map(a=>a.toLowerCase())).size!==axes.length)return false;
 return p.variants.every(v=>JSON.stringify(v.custom_attributes.map(a=>a.name))===JSON.stringify(axes)&&v.name_ar===v.custom_attributes.map(a=>a.name+': '+a.value).join(' / '))&&new Set(p.variants.map(v=>JSON.stringify(v.custom_attributes.map(a=>[a.name.toLowerCase(),a.value.toLowerCase()])))).size===p.variants.length;
});
export const catalogImportV2Schema=z.union([catalogImportSchema.element,customImportProduct]).array().min(1).max(30).refine(rows=>{
 const vs=rows.flatMap(r=>r.variants as (z.infer<typeof catalogImportVariantSchema>|z.infer<typeof customImportVariant>)[]),codes=vs.flatMap(v=>v.barcode===null?[]:[v.barcode]);
 return vs.length<=100&&new Set(vs.map(v=>v.sku)).size===vs.length&&new Set(codes).size===codes.length;
});
