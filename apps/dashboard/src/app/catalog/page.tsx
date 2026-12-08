import Form from 'next/form';
import {Suspense} from 'react';
import {ModuleLoading} from '../../components/module-loading';
import Link from '../../components/ui/pending-link';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../components/admin-shell';
import {Button} from '../../components/ui/button';
import {Input} from '../../components/ui/input';
import {Select} from '../../components/ui/select';
import {Card} from '../../components/ui/card';
import {RouteDialog} from '../../components/route-dialog';
import {CatalogFilter} from '../../components/catalog-filter';
import {RecordActions} from '../../components/record-actions';
import {StatusToast} from '../../components/ui/status-toast';
import {SubmitButton} from '../../components/ui/submit-button';
import {MediaField} from '../../components/media-field';
import {Notice} from '../../components/ui/notice';
import {Table} from '../../components/ui/table';
import {Badge} from '../../components/ui/badge';
import {hasAuthConfig,serverAuth} from '../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../lib/staff-access';
import {canManageCatalog,sections,sectionOf,sectionLabels,tables,validId,type Section} from '../../lib/catalog-admin';
import {saveCatalog} from './actions';
export const dynamic='force-dynamic';
type Row=Record<string,unknown>;
const s=(r:Row|undefined,key:string)=>String(r?.[key]??'');
const optionText=(r:Row)=>s(r,'name_ar')+(r.sku?' · '+s(r,'sku'):'');
const isRecord=(v:unknown):v is Row=>typeof v==='object'&&v!==null&&!Array.isArray(v);
const messages:Record<string,string>={saved:'تم الحفظ بنجاح.',invalid:'تحقق من القيم والحقول المطلوبة.',failed:'تعذر الحفظ. تحقق من الصلاحيات وعدم تكرار المعرف أو الرمز.'};
const rowKey=(row:Row,section:Section)=>section==='currencies'?s(row,'code'):section==='rates'?s(row,'region_id')+':'+s(row,'currency_code'):section==='prices'?s(row,'variant_id')+':'+s(row,'region_id'):s(row,'id');
const rowLabel=(row:Row,section:Section,regions:Row[],variants:Row[])=>{
 if(section==='rates')return (regions.find(r=>r.id===row.region_id)?.name_ar??'—')+' / '+s(row,'currency_code');
 if(section==='prices')return (variants.find(r=>r.id===row.variant_id)?.name_ar??'—')+' / '+(regions.find(r=>r.id===row.region_id)?.name_ar??'—');
 return s(row,'name_ar');
};
export default async function CatalogPage({searchParams}:{searchParams:Promise<{section?:string;edit?:string;status?:string;page?:string;new?:string;q?:string;active?:string;category?:string;sort?:string;product?:string}>}){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageCatalog(access.role))redirect('/');
 return <AdminShell title="الكتالوج والتسعير" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog inventory orders active="catalog" activeSection={sectionOf((await searchParams).section)}><Suspense key={JSON.stringify(await searchParams)} fallback={<ModuleLoading/>}><ModuleBody client={client} searchParams={searchParams}/></Suspense></AdminShell>;
}
async function ModuleBody({client,searchParams}:{client:Awaited<ReturnType<typeof serverAuth>>;searchParams:Parameters<typeof CatalogPage>[0]['searchParams']}){
 const params=await searchParams,section=sectionOf(params.section),edit=typeof params.edit==='string'?params.edit:'',page=Math.max(0,Math.min(10000,/^\d{1,5}$/.test(params.page??'')?Number(params.page):0));
 const create=params.new==='1',term=typeof params.q==='string'?params.q.trim().slice(0,100):'';
 const stateFilter=params.active==='true'||params.active==='false'?params.active:'',categoryFilter=section==='products'&&validId(params.category??'')?params.category!:'',sortName=params.sort==='name',productFilter=section==='variants'&&validId(params.product??'')?params.product!:'',filterCount=Number(!!stateFilter)+Number(!!categoryFilter)+Number(sortName)+Number(!!productFilter);
 const orderKey=sortName&&['products','categories','variants','regions','delivery'].includes(section)?'name_ar':section==='currencies'?'code':section==='rates'?'region_id':section==='prices'?'variant_id':'id';
 let listing=client.from(tables[section]).select('*').order(orderKey);
 if(term&&['products','categories','variants','regions','delivery'].includes(section))listing=listing.ilike('name_ar','%'+term.replace(/[%_\\]/g,'')+'%');
 if(stateFilter&&section!=='rates')listing=listing.eq(section==='currencies'?'enabled':'active',stateFilter==='true');
 if(categoryFilter)listing=listing.eq('category_id',categoryFilter);
 if(productFilter)listing=listing.eq('product_id',productFilter);
 if(sortName&&orderKey==='name_ar')listing=listing.order('id');
 if(section==='rates')listing=listing.order('currency_code');
 if(section==='prices')listing=listing.order('region_id');
 const needsRegion=section==='rates'||section==='prices'||section==='delivery',needsCategory=section==='products',needsProduct=section==='variants',needsVariant=section==='prices';
 const empty={data:[],error:null};
 const [list,regions,categories,products,variants]=await Promise.all([
  listing.range(page*50,page*50+50),
  needsRegion?client.from('pricing_regions').select('id,name_ar,active').order('name_ar').limit(1000):Promise.resolve(empty),
  needsCategory?client.from('catalog_categories').select('id,name_ar,active').order('name_ar').limit(1000):Promise.resolve(empty),
  needsProduct?client.from('catalog_products').select('id,name_ar,active').order('name_ar').limit(1000):Promise.resolve(empty),
  needsVariant?client.from('catalog_variants').select('id,name_ar,sku,active').order('sku').limit(1000):Promise.resolve(empty),
 ]);
 const failed=[list,regions,categories,products,variants].some(r=>!!r.error);
 const rows=(list.data??[]).filter(isRecord).slice(0,50),rs=(regions.data??[]).filter(isRecord),cs=(categories.data??[]).filter(isRecord),ps=(products.data??[]).filter(isRecord),vs=(variants.data??[]).filter(isRecord);
 let existing=rows.find(r=>rowKey(r,section)===edit);
 if(edit&&!existing&&!failed){
  let q=client.from(tables[section]).select('*');const [first,second]=edit.split(':');
  if(section==='currencies'&&['YER','SAR','USD'].includes(edit))q=q.eq('code',edit);
  else if(section==='rates'&&validId(first??'')&&['SAR','USD'].includes(second??''))q=q.eq('region_id',first).eq('currency_code',second);
  else if(section==='prices'&&validId(first??'')&&validId(second??''))q=q.eq('variant_id',first).eq('region_id',second);
  else if(!['currencies','rates','prices'].includes(section)&&validId(edit))q=q.eq('id',edit);
  else q=q.limit(0);
  const {data}=await q.maybeSingle();if(isRecord(data))existing=data;
 }
 const editing=!!existing,canForm=!failed&&(create||editing)&&(!edit||editing)&&(section!=='currencies'||editing);
 const listHref='/catalog?section='+section,searchable=['products','categories','variants','regions','delivery'].includes(section),pageHref=(n:number)=>listHref+'&page='+n+(term?'&q='+encodeURIComponent(term):'')+(stateFilter?'&active='+stateFilter:'')+(categoryFilter?'&category='+categoryFilter:'')+(sortName?'&sort=name':'')+(productFilter?'&product='+productFilter:'');
 const field=(key:string,label:string,maxLength:number,props:{type?:string;required?:boolean;placeholder?:string;dir?:'ltr'|'rtl';defaultValue?:string}={})=><label key={key}>{label}<Input name={key} maxLength={maxLength} required={props.required!==false} type={props.type??'text'} dir={props.dir} placeholder={props.placeholder} defaultValue={s(existing,key)||props.defaultValue||''}/></label>;
 const choice=(key:string,label:string,options:Row[],immutable=false)=><label key={key}>{label}{immutable&&editing?<><Input readOnly value={optionText(options.find(r=>r.id===existing?.[key])??{})||s(existing,key)}/><input type="hidden" name={key} value={s(existing,key)}/></>:<Select name={key} defaultValue={s(existing,key)} required><option value="" disabled>اختر…</option>{options.map(r=><option key={s(r,'id')} value={s(r,'id')}>{optionText(r)}{r.active===false?' (غير نشط)':''}</option>)}</Select>}</label>;
 const currencyChoice=section==='currencies'||(section==='rates'&&editing)?<><input type="hidden" name="currency_code" value={s(existing,section==='currencies'?'code':'currency_code')}/><label>العملة<Input readOnly value={s(existing,section==='currencies'?'code':'currency_code')}/></label></>:<label>العملة<Select name="currency_code" required><option value="SAR">SAR — ريال سعودي</option><option value="USD">USD — دولار أمريكي</option></Select></label>;

 return <>
 <nav aria-label="أقسام إدارة الكتالوج" className="module-tabs">{sections.map(n=><Button key={n} asChild variant={n===section?'default':'outline'}><Link href={'/catalog?section='+n} aria-current={n===section?'page':undefined}>{sectionLabels[n]}</Link></Button>)}</nav>
 {(section==='products'||section==='variants')&&<Button asChild variant="outline"><Link href="/catalog/transfer">استيراد وتصدير الكتالوج</Link></Button>}
 {section==='prices'&&process.env.OVERBACK_BULK_PRICES_ENABLED==='true'&&<Button asChild variant="outline"><Link href="/catalog/bulk-prices">تعديل أسعار منطقة بالجملة</Link></Button>}
 {typeof params.status==='string'&&Object.hasOwn(messages,params.status)&&<><StatusToast message={messages[params.status]!} error={params.status!=='saved'}/>{params.status!=='saved'&&<Notice error>{messages[params.status]}</Notice>}</>}
 {failed?<Notice error>تعذر تحميل الكتالوج. تحقق من تفعيل ترحيل قاعدة البيانات والاتصال.</Notice>:<>
 {edit&&!existing&&<Notice error>السجل المطلوب غير متاح. <Link href={'/catalog?section='+section}>العودة للقائمة</Link></Notice>}
 {canForm&&<RouteDialog key={section+edit} title={(editing?'تعديل':'إضافة')+' · '+sectionLabels[section]} closeHref={pageHref(page)}>
 <form action={saveCatalog} key={section+edit} className="grid gap-4 sm:grid-cols-2">
 <input type="hidden" name="section" value={section}/><input type="hidden" name="edit" value={String(editing)}/>{existing?.id!=null&&<input type="hidden" name="id" value={s(existing,'id')}/>}
 {section==='regions'&&<>{!editing&&field('code','رمز المنطقة (إنجليزي)',40,{dir:'ltr',placeholder:'taiz'})}{field('name_ar','اسم منطقة التسعير',100)}</>}
 {section==='currencies'&&currencyChoice}
 {section==='rates'&&<>{choice('region_id','منطقة التسعير',rs,true)}{currencyChoice}{field('yer_per_unit','ريال يمني مقابل وحدة أجنبية واحدة',24,{dir:'ltr',placeholder:'0.00'})}</>}
 {section==='categories'&&<>{field('name_ar','اسم التصنيف',100)}{field('sort_order','ترتيب العرض',6,{dir:'ltr',defaultValue:'0'})}<MediaField name="image_url" label="صورة التصنيف" folder="categories" initial={s(existing,'image_url')}/>{process.env.OVERBACK_COMPARISON_ENABLED==='true'&&<label className="sm:col-span-2">مقارنة المنتجات<Select name="comparison_enabled" defaultValue={existing?.comparison_enabled===true?'true':'false'}><option value="false">غير مفعّلة</option><option value="true">مفعّلة لهذا التصنيف</option></Select><span className="text-xs text-[var(--muted)]">فعّلها فقط إذا كانت للمنتجات مواصفات مفيدة للمقارنة، مثل الأجهزة والإلكترونيات.</span></label>}</>}
 {section==='products'&&<><div className="sm:col-span-2 border-b border-[var(--border)] pb-2"><h3 className="font-bold">المعلومات الأساسية</h3><p className="text-sm">اسم المنتج والتصنيف ووصفه.</p></div>{choice('category_id','التصنيف',cs)}{field('name_ar','اسم المنتج',180)}<label className="sm:col-span-2">الوصف<textarea name="description" maxLength={4000} defaultValue={s(existing,'description')} className="min-h-24 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3"/></label><div className="sm:col-span-2 border-t border-[var(--border)] pt-4"><h3 className="font-bold">وسائط المنتج</h3><p className="text-sm">الصورة الرئيسية ومعرض الصور.</p></div><MediaField name="image_url" label="الصورة الرئيسية" folder="products" initial={s(existing,'image_url')}/><MediaField name="gallery_urls" label="معرض الصور (حتى 8)" folder="products" multiple initial={Array.isArray(existing?.gallery_urls)?existing.gallery_urls.join('\n'):''}/><div className="sm:col-span-2 border-t border-[var(--border)] pt-4"><h3 className="font-bold">المواصفات الفنية</h3></div><label className="sm:col-span-2">المواصفات (اسم: قيمة، كل مواصفة في سطر)<textarea name="specifications" maxLength={9030} defaultValue={Array.isArray(existing?.specifications)?existing.specifications.join('\n'):''} className="min-h-24 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3"/></label></>}
 {section==='variants'&&<>{choice('product_id','المنتج',ps,true)}{field('name_ar','اسم المتغير / المواصفات',120)}{field('sku','SKU — رمز المخزون',64,{dir:'ltr'})}{field('barcode','الباركود (اختياري)',64,{required:false,dir:'ltr'})}{process.env.OVERBACK_VARIANT_ATTRIBUTES_ENABLED==='true'&&<>{field('color_ar','اللون',80,{required:false})}{field('size_ar','المقاس',80,{required:false})}{field('capacity_ar','السعة',80,{required:false})}{field('material_ar','الخامة',80,{required:false})}</>}</>}
 {section==='delivery'&&<>{choice('region_id','منطقة التسعير',rs,true)}{field('name_ar','اسم منطقة التوصيل',100)}{field('fee_yer','رسوم التوصيل بالريال اليمني',12,{dir:'ltr'})}</>}
 {section==='prices'&&<>{choice('variant_id','متغير المنتج',vs,true)}{choice('region_id','منطقة التسعير',rs,true)}{field('price_yer','سعر البيع بالريال اليمني',12,{dir:'ltr'})}</>}
 {section!=='rates'&&<label>الحالة<Select name="active" defaultValue={String(section==='currencies'?existing?.enabled===true:existing?.active===true)}><option value="false" disabled={section==='currencies'&&existing?.code==='YER'}>غير نشط</option><option value="true">نشط</option></Select></label>}
 <div className="sm:col-span-2 sticky bottom-0 z-10 flex flex-wrap justify-end gap-2 bg-[var(--surface)] border-t border-[var(--border)] py-3"><Button asChild variant="outline"><Link href={pageHref(page)}>إلغاء</Link></Button><SubmitButton>حفظ التغييرات</SubmitButton></div></form></RouteDialog>}
 {<Card className="grid gap-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold">{sectionLabels[section]}</h2><p className="text-sm text-[var(--muted)]">إدارة السجلات وتعديلها · {rows.length} سجل في الصفحة</p></div>{section!=='currencies'&&<Button asChild><Link href={pageHref(page)+'&new=1'}>+ إضافة جديد</Link></Button>}</div>{(searchable||section!=='rates')&&<div className="flex flex-wrap items-center gap-2">{searchable&&<Form action="/catalog" prefetch={false} className="flex min-w-0 flex-1 items-center gap-2"><input type="hidden" name="section" value={section}/><input type="hidden" name="active" value={stateFilter}/><input type="hidden" name="category" value={categoryFilter}/><input type="hidden" name="product" value={productFilter}/><input type="hidden" name="sort" value={sortName?'name':'default'}/><Input name="q" aria-label="بحث في السجلات" placeholder="بحث بالاسم…" defaultValue={term} className="min-w-0"/><Button type="submit" variant="ghost">بحث</Button></Form>}<CatalogFilter count={filterCount}><Form action="/catalog" prefetch={false} className="grid gap-3"><input type="hidden" name="section" value={section}/><input type="hidden" name="q" value={term}/>{section!=='rates'&&<label>الحالة<Select name="active" defaultValue={stateFilter}><option value="">كل الحالات</option><option value="true">نشط</option><option value="false">غير نشط</option></Select></label>}{section==='products'&&<label>التصنيف<Select name="category" defaultValue={categoryFilter}><option value="">كل التصنيفات</option>{cs.map(x=><option key={s(x,'id')} value={s(x,'id')}>{s(x,'name_ar')}</option>)}</Select></label>}{section==='variants'&&<label>المنتج<Select name="product" defaultValue={productFilter}><option value="">كل المنتجات</option>{ps.map(x=><option key={s(x,'id')} value={s(x,'id')}>{s(x,'name_ar')}</option>)}</Select></label>}{searchable&&<label>الترتيب<Select name="sort" defaultValue={sortName?'name':'default'}><option value="default">الافتراضي</option><option value="name">الاسم</option></Select></label>}<Button type="submit">تطبيق الفلاتر</Button><Button asChild variant="outline"><Link href={listHref}>مسح البحث والفلاتر</Link></Button></Form></CatalogFilter>{(term||filterCount>0)&&<Button asChild variant="ghost"><Link href={listHref}>مسح</Link></Button>}</div>}{section==='prices'&&<p>الأسعار للعرض فقط حتى ربط المخزون وإتمام الطلب. لا تستخدم أسعار منطقة أخرى تلقائياً.</p>}{section==='rates'&&<p>تحديث الصرف يسجل قيمة تاريخية جديدة دون تعديل السجل القديم.</p>}
 <div className="admin-record-list">{rows.map(r=>{const active=section==='currencies'?r.enabled:r.active;const detail=section==='rates'?s(r,'yer_per_unit')+' ر.ي':section==='prices'?s(r,'price_yer')+' ر.ي':section==='delivery'?s(r,'fee_yer')+' ر.ي':section==='variants'?s(r,'sku'):section==='products'?s(cs.find(c=>c.id===r.category_id),'name_ar'):section==='categories'?'الترتيب: '+s(r,'sort_order'):s(r,'code');return <div key={rowKey(r,section)} className="admin-record">{(section==='products'||section==='categories')&&<div className="admin-record-media">{s(r,'image_url').startsWith('https://')?<img src={s(r,'image_url')} alt="" loading="lazy" referrerPolicy="no-referrer"/>:<span aria-hidden="true">—</span>}</div>}<div className="admin-record-info"><strong>{rowLabel(r,section,rs,vs)}</strong>{detail&&<small>{detail}</small>}<Badge tone={active?'success':'neutral'}>{section==='rates'?'مسجل':active?'نشط':'غير نشط'}</Badge></div>{section==='variants'&&<Button asChild variant="outline" className="shrink-0"><Link href={'/catalog/labels?variant='+encodeURIComponent(s(r,'id'))}>ملصق</Link></Button>}{section==='products'?<RecordActions label={rowLabel(r,section,rs,vs)} editHref={pageHref(page)+'&edit='+encodeURIComponent(rowKey(r,section))} variantsHref={'/catalog?section=variants&product='+encodeURIComponent(s(r,'id'))}/>:<Button asChild variant="ghost" className="shrink-0 px-2"><Link href={pageHref(page)+'&edit='+encodeURIComponent(rowKey(r,section))} aria-label={'تعديل '+rowLabel(r,section,rs,vs)}>تعديل</Link></Button>}</div>})}</div>
 <div className="admin-desktop-table"><Table label={sectionLabels[section]}><thead><tr><th>الاسم / المرجع</th><th>{section==='products'?'التصنيف':section==='variants'?'SKU':section==='prices'?'السعر':section==='delivery'?'رسوم التوصيل':'التفاصيل'}</th><th>الحالة</th><th>الإجراء</th></tr></thead><tbody>{rows.map(r=><tr key={rowKey(r,section)}><td><div className="flex items-center gap-3">{(section==='products'||section==='categories')&&<div className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg)]">{s(r,'image_url').startsWith('https://')?<img src={s(r,'image_url')} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-contain"/>:<span aria-hidden="true">—</span>}</div>}<span className="font-bold">{rowLabel(r,section,rs,vs)}</span></div></td><td>{section==='rates'?s(r,'yer_per_unit')+' ر.ي':section==='prices'?s(r,'price_yer')+' ر.ي':section==='delivery'?s(r,'fee_yer')+' ر.ي':section==='variants'?s(r,'sku'):section==='regions'||section==='currencies'?s(r,'code'):section==='categories'?s(r,'sort_order'):section==='products'?s(cs.find(c=>c.id===r.category_id),'name_ar')||'—':'—'}</td><td>{section==='rates'?<Badge tone="neutral">مسجل</Badge>:<Badge tone={(section==='currencies'?r.enabled:r.active)?'success':'neutral'}>{(section==='currencies'?r.enabled:r.active)?'نشط':'غير نشط'}</Badge>}</td><td><div className="flex gap-1"><Button asChild variant="outline"><Link href={pageHref(page)+'&edit='+encodeURIComponent(rowKey(r,section))}>تعديل</Link></Button>{section==='products'&&<Button asChild variant="ghost"><Link href={'/catalog?section=variants&product='+encodeURIComponent(s(r,'id'))}>المتغيرات</Link></Button>}{section==='variants'&&<Button asChild variant="outline"><Link href={'/catalog/labels?variant='+encodeURIComponent(s(r,'id'))}>ملصق</Link></Button>}</div></td></tr>)}</tbody></Table></div>
 {!rows.length&&<div className="admin-list-empty"><strong>{term||filterCount?'لا توجد نتائج مطابقة':'لا توجد سجلات حتى الآن'}</strong><p>{term||filterCount?'جرّب تغيير البحث أو الفلاتر.':'يمكنك إضافة سجل من زر الإضافة بالأعلى.'}</p>{(term||filterCount>0)&&<Button asChild variant="outline"><Link href={listHref}>مسح البحث والفلاتر</Link></Button>}</div>}<div className="admin-list-pagination"><span className="text-sm text-[var(--muted)]">الصفحة {page+1} · {rows.length} سجل</span><div className="flex gap-2">{page>0&&<Button asChild variant="outline"><Link href={pageHref(page-1)}>السابق</Link></Button>}{(list.data?.length??0)>50&&<Button asChild variant="outline"><Link href={pageHref(page+1)}>التالي</Link></Button>}</div></div></Card>}
 </>}
 </>;
}
