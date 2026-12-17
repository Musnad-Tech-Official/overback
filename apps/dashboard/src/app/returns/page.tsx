import {PagePagination} from '../../components/page-pagination';
import {PageToolbar} from '../../components/page-toolbar';
import {Checkbox} from '../../components/ui/checkbox';
import {Suspense} from 'react';
import {ModuleLoading} from '../../components/module-loading';
import {WorkspaceNavigation,type WorkspaceLink} from '../../components/workspace-navigation';
import {EmptyState} from '../../components/ui/empty-state';
import {Badge} from '../../components/ui/badge';
import {Search,Plus} from 'lucide-react';
import {loadReturnPolicies} from '../../lib/return-policy-admin';
import {ReturnPolicyForm} from './policy-form';
import {OperationDialog} from '../../components/operation-dialog';
import {RemoveRecord} from '../../components/remove-record';
import {deleteReturnPolicy} from './actions';
import {randomUUID} from 'node:crypto';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../components/admin-shell';
import Link from '../../components/ui/pending-link';
import {Button} from '../../components/ui/button';
import {Card,CardHeader,CardTitle,CardDescription} from '../../components/ui/card';
import {ResponsiveRecords} from '../../components/responsive-records';
import {Input} from '../../components/ui/input';
import {Select} from '../../components/ui/select';
import {ReturnReason,ReturnQuantity} from '../../components/ui/return-fields';
import {Notice} from '../../components/ui/notice';
import {RecordPicker} from '../../components/ui/record-picker';
import {serverAuth,hasAuthConfig} from '../../lib/server-auth';
import {resolveStaffAccess} from '../../lib/staff-access';
import {loadOrders,loadCustomerReturns,loadPartialReturnDetails,loadExchanges} from '@overback/api';
import {idSchema} from '@overback/validation';
import {requestReturn,requestPartial,completeExchange} from './actions';
import {returnFailureMessage} from '../../lib/return-feedback';
export const dynamic='force-dynamic';
import {ReturnRegister} from './return-register';
type ReturnParams={focus?:string;page?:string;result?:string;order?:string;kind?:string;q?:string;new?:string;mode?:string;view?:string;search?:string;choose?:string;candidatePage?:string;policyPage?:string;policySearch?:string;policyKind?:string;policyNew?:string};
export default async function ReturnsPage({searchParams}:{searchParams:Promise<ReturnParams>}){
 if(!hasAuthConfig()||process.env.OVERBACK_RETURNS_ENABLED!=='true')redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);if(access.kind!=='allowed'||!['owner','admin','sales','inventory','accountant'].includes(access.role))redirect('/');
 const p=await searchParams;
 const policy=['owner','admin'].includes(access.role);
 const manage=policy||access.role==='sales';
 const stock=policy||access.role==='inventory';
 const finance=policy||access.role==='accountant';
 const selected=idSchema.safeParse(p.order);
 const creating=manage&&(p.new==='1'||selected.success);
 const policyView=policy&&p.view==='policy'&&!creating;
 const exchangeEnabled=manage&&process.env.OVERBACK_EXCHANGES_ENABLED==='true';
 const exchangeView=exchangeEnabled&&p.view==='exchange'&&!creating;
 const view={manage,stock,finance,selected,creating,policyView,exchangeView};
 const navItems:WorkspaceLink[]=[{key:"list",label:"سجل المرتجعات",href:"/returns"},...(manage?[{key:"new",label:"مرتجع جديد",href:"/returns?new=1"}]:[]),...(exchangeEnabled?[{key:"exchange",label:"طلبات الاستبدال",href:"/returns?view=exchange"}]:[]),...(policy?[{key:"policy",label:"سياسات الإرجاع",href:"/returns?view=policy"}]:[])];
 return <AdminShell title={policyView?"سياسات الإرجاع":exchangeView?"طلبات الاستبدال":creating?"مرتجع جديد":"المرتجعات"} role={access.role} owner={access.role==='owner'} catalog={policy} inventory={stock} orders={manage} payments={finance} active={finance&&!manage?'payments':stock&&!manage?'inventory':'orders'}>
 <WorkspaceNavigation label="المرتجعات" active={creating?"new":policyView?"policy":exchangeView?"exchange":"list"} items={navItems}/><Suspense key={JSON.stringify(p)} fallback={<ModuleLoading/>}><ReturnsBody client={client} userId={access.userId} p={p} view={view}/></Suspense></AdminShell>;
}

type ReturnsView={
 manage:boolean;stock:boolean;finance:boolean;
 selected:ReturnType<typeof idSchema.safeParse>;
 creating:boolean;policyView:boolean;exchangeView:boolean;
};

async function ReturnsBody({client,userId,p,view}:{
 client:Awaited<ReturnType<typeof serverAuth>>;
 userId:string;
 p:ReturnParams;
 view:ReturnsView;
}){
 const {manage,stock,finance,selected,creating,policyView,exchangeView}=view;
 const page=/^\d{1,5}$/.test(p.page??'')?Math.min(10000,Number(p.page)):0;
 const kind=p.kind==='product'?'product':'category';
 const term=typeof p.q==='string'?p.q.trim().slice(0,80):'';
 const partialEnabled=process.env.OVERBACK_PARTIAL_RETURNS_ENABLED==='true';
 const mode=partialEnabled&&p.mode==='partial'?'partial':'full';
 const exchanges=exchangeView?await loadExchanges(client,userId,null,page,true).catch(()=>null):null;
 const choose=idSchema.safeParse(p.choose),candidatePage=/^\d{1,4}$/.test(p.candidatePage??'')?Number(p.candidatePage):0;
 const selectedExchange=choose.success?exchanges?.rows.find(x=>x.return_id===choose.data&&x.status==='awaiting_replacement'):undefined;
 const original=selectedExchange?await loadOrders(client,{page:0,orderId:selectedExchange.order_id}).then(r=>r.rows.find(o=>o.id===selectedExchange.order_id)).catch(()=>undefined):undefined;
 const candidates=original?.customer_id?await loadOrders(client,{page:candidatePage,userId:original.customer_id,status:'delivered'}).catch(()=>null):null;
 const replacementOptions=(candidates?.rows??[]).filter(o=>o.id!==original?.id&&o.customer_id===original?.customer_id&&o.status==='delivered').map(o=>({value:o.id,label:o.address_snapshot.recipient+' · '+new Date(o.created_at).toLocaleDateString('ar-YE',{timeZone:'Asia/Aden'})+' · '+o.quote.total_display+' '+o.currency_code+' · '+o.id.slice(-8)}));
 const chooseHref=(id:string,n:number)=>'/returns?view=exchange&page='+page+'&choose='+id+'&candidatePage='+n;
 const exchangeLabels={requested:'بانتظار المراجعة',approved:'بانتظار الاستلام',rejected:'مرفوض',received:'بانتظار الاسترداد',awaiting_replacement:'تم الاسترداد — بانتظار البديل',completed:'مكتمل'};
 const search=typeof p.search==='string'?p.search.trim().slice(0,80):'';
 const policyAdmin=policyView&&process.env.OVERBACK_WORKSPACE_CONTRACTS_ENABLED==='true',policyNew=policyView&&(!policyAdmin||p.policyNew==='1'),policyKind=p.policyKind==='product'||p.policyKind==='category'?p.policyKind:'all',policySearch=typeof p.policySearch==='string'?p.policySearch.trim().slice(0,80):'',policyPage=/^\d{1,5}$/.test(p.policyPage??'')?Math.min(10000,Number(p.policyPage)):0;
 const policyHref=(n:number)=>'/returns?view=policy&policyKind='+policyKind+'&policySearch='+encodeURIComponent(policySearch)+'&policyPage='+n;
 const [data,targets,orderResults,policyRows]=await Promise.all([!creating&&!policyView&&!exchangeView?loadCustomerReturns(client,page,false).catch(()=>null):Promise.resolve(null),policyNew?Promise.resolve(client.from(kind==='product'?'catalog_products':'catalog_categories').select('id,name_ar').ilike('name_ar','%'+term.replace(/[\\%_]/g,'')+'%').order('name_ar').order('id').limit(101)).catch(()=>null):Promise.resolve(null),creating?loadOrders(client,{page:selected.success?0:page,status:'delivered',orderId:selected.success?selected.data:undefined,includeReference:process.env.OVERBACK_ORDER_DISPLAY_ENABLED==='true',staffSearch:selected.success?undefined:search||undefined}).catch(()=>null):Promise.resolve(null),policyAdmin&&!policyNew?loadReturnPolicies(client,policyKind,policySearch,policyPage).catch(()=>null):Promise.resolve(null)]);
 const options=(targets?.data??[]).slice(0,100);
 const partialDetails=partialEnabled&&data?await loadPartialReturnDetails(client,data.rows.map(r=>r.id)).catch(()=>null):[];
 const selectedOrder=selected.success?orderResults?.rows.find(o=>o.id===selected.data&&o.status==='delivered'):undefined;
 const selectedLines=selectedOrder?.customer_order_lines??[];
 const createHref=(pageNumber:number)=>'/returns?new=1&page='+pageNumber+(search?'&search='+encodeURIComponent(search):'');
 return <>
 {p.result&&<Notice error={p.result!=='saved'}>{p.result==='saved'?'تم تسجيل العملية.':p.result==='policy-stale'?'تغيرت السياسة أو توجد سياسة محفوظة بالفعل. حدّث القائمة وافتح سجلها للتعديل.':returnFailureMessage(p.result)}</Notice>}
 {creating&&<Card className="grid gap-3"><CardHeader><CardTitle>مرتجع جديد</CardTitle><CardDescription>اختر طلبًا مسلّمًا ثم حدد المنتجات وسبب الإرجاع.</CardDescription></CardHeader>{!selectedOrder?<><form method="get" className="grid gap-2"><input type="hidden" name="new" value="1"/><label>اختر طلباً مسلّماً<Input name="search" defaultValue={search} placeholder="اسم المستلم، الهاتف أو رقم الطلب" maxLength={80}/></label><Button type="submit" variant="outline"><Search aria-hidden="true"/>بحث</Button></form>{!orderResults?<Notice error>تعذر تحميل الطلبات. حاول مجدداً.</Notice>:!orderResults.rows.length?<EmptyState title="لا توجد طلبات مسلّمة مطابقة." description="جرّب البحث برقم الطلب أو اسم المستلم أو الهاتف."/>:orderResults.rows.map(o=><Link className="record-result" key={o.id} href={'/returns?new=1&order='+o.id}><span><strong>طلب {o.order_number?'OB-'+o.order_number:o.id.slice(0,8)}</strong><small>{o.address_snapshot.recipient} · {new Date(o.created_at).toLocaleDateString('ar-YE',{timeZone:'Asia/Aden'})}</small></span><strong>{o.quote.total_display} {o.currency_code}</strong></Link>)}<PagePagination page={page} previousHref={page>0?createHref(page-1):undefined} nextHref={orderResults?.more&&page<10000?createHref(page+1):undefined}/></>:<><div className="record-result"><span><strong>طلب {selectedOrder.order_number?'OB-'+selectedOrder.order_number:selectedOrder.id.slice(0,8)}</strong><small>{selectedOrder.address_snapshot.recipient} · تم التسليم</small></span><Button asChild variant="outline"><Link href="/returns?new=1">تغيير</Link></Button></div>{partialEnabled&&<nav className="ob-workspace-modes" aria-label="نوع الإرجاع">{(['full','partial'] as const).map(v=><Button asChild key={v} variant={mode===v?'default':'outline'}><Link href={'/returns?new=1&order='+selectedOrder.id+'&mode='+v} aria-current={mode===v?'page':undefined}>{v==='full'?'كامل الطلب':'جزء من الطلب'}</Link></Button>)}</nav>}<form action={mode==='partial'?requestPartial:requestReturn} key={selectedOrder.id+mode} className="grid gap-3"><input type="hidden" name="id" value={randomUUID()}/><input type="hidden" name="order" value={selectedOrder.id}/>{mode==='partial'?selectedLines.map(l=><ReturnQuantity key={l.variant_id} id={l.variant_id} label={l.product_name+' — '+l.variant_name} max={l.quantity}/>):<ResponsiveRecords label="المنتجات المراد إرجاعها" titleLabel="المنتج والخيار" columns={['الكمية']} rows={selectedLines.map(l=>({id:l.variant_id,title:l.product_name,subtitle:l.variant_name,fields:[{label:'الكمية',value:l.quantity}]}))}/>}<ReturnReason/><label className="operation-check"><Checkbox name="confirmed" value="yes" required/><span>{mode==='partial'?'أؤكد الكميات المحددة (رسوم التوصيل غير مستردة).':'أؤكد طلب إرجاع كامل المنتجات.'}</span></label><Button type="submit" pendingLabel="جارٍ التسجيل…">تسجيل طلب الإرجاع</Button></form></>}</Card>}
 {policyView&&<>
 {policyAdmin&&!policyNew?<><PageToolbar title="السياسات المحفوظة"><Button asChild size="sm"><Link href="/returns?view=policy&policyNew=1"><Plus aria-hidden="true"/>سياسة جديدة</Link></Button></PageToolbar><form method="get" className="ob-inventory-search"><input type="hidden" name="view" value="policy"/><label>البحث<Input name="policySearch" defaultValue={policySearch} maxLength={80} placeholder="اسم المنتج أو التصنيف"/></label><label>النوع<Select name="policyKind" defaultValue={policyKind}><option value="all">الكل</option><option value="product">منتج</option><option value="category">تصنيف</option></Select></label><Button type="submit" variant="outline"><Search aria-hidden="true"/>بحث</Button></form>
 {!policyRows?<Notice error>تعذر تحميل السياسات. أعد المحاولة قبل إجراء أي تعديل.</Notice>:!policyRows.rows.length?<EmptyState title="لا توجد سياسات مطابقة." description="يمكن إنشاء سياسة لمنتج أو تصنيف، أو تغيير البحث."/>:<div className="ob-compact-records">{policyRows.rows.map(r=><Card key={r.id} className="ob-compact-record"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">{r.target_name}</h2><Badge tone={r.allowed?'success':'neutral'}>{r.allowed?'مسموح':'غير مسموح'}</Badge></div><p>{r.kind==='product'?'منتج':'تصنيف'}{r.allowed?' · '+r.days+' أيام':''}</p>{r.allowed&&<p>{r.refund_delivery?'يشمل رسوم التوصيل':'لا يشمل رسوم التوصيل'}</p>}<div className="flex flex-wrap gap-2"><OperationDialog key={r.updated_at} label="تعديل السياسة"><ReturnPolicyForm kind={r.kind} current={r}/></OperationDialog><RemoveRecord label="إزالة السياسة" record={r.target_name} description="تزال السياسة المحددة؛ قد تصبح سياسة التصنيف المطبقة على المنتج أو يصبح الإرجاع غير مسموح عند عدم وجود سياسة. لا تتغير المرتجعات المسجلة." action={deleteReturnPolicy} fields={{id:r.id,expected:r.updated_at}}/></div></Card>)}</div>}
 <PagePagination page={policyPage} previousHref={policyPage>0?policyHref(policyPage-1):undefined} nextHref={policyRows?.more&&policyPage<10000?policyHref(policyPage+1):undefined}/></>:<Card className="grid gap-3"><PageToolbar title={policyAdmin?'سياسة جديدة':'ضبط سياسة الإرجاع'}>{policyAdmin&&<Button asChild size="sm" variant="outline"><Link href="/returns?view=policy">عودة للسياسات</Link></Button>}</PageToolbar><form method="get" className="ob-inventory-search"><input type="hidden" name="view" value="policy"/>{policyAdmin&&<input type="hidden" name="policyNew" value="1"/>}<label>نوع السياسة<Select name="kind" defaultValue={kind}><option value="category">تصنيف</option><option value="product">منتج</option></Select></label><label>البحث بالاسم<Input name="q" defaultValue={term} maxLength={80}/></label><Button type="submit" variant="outline"><Search aria-hidden="true"/>البحث</Button></form>{(!targets||targets.error)&&<Notice error>تعذر تحميل خيارات السياسة.</Notice>}{(targets?.data?.length??0)>100&&<Notice>توجد نتائج إضافية. ضيّق البحث للاختيار.</Notice>}<ReturnPolicyForm kind={kind} options={options} disabled={!targets||!!targets.error}/></Card>}
 </>}
 {exchangeView&&<>{!exchanges?<Notice error>تعذر تحميل طلبات الاستبدال.</Notice>:!exchanges.rows.length?<EmptyState title="لا توجد طلبات استبدال." description="ستظهر هنا طلبات الاستبدال عند تسجيلها."/>:exchanges.rows.map(x=><Card key={x.return_id} className="grid gap-3"><CardHeader><div className="flex flex-wrap justify-between gap-2"><CardTitle className="text-base">استبدال {x.return_id.slice(0,8)}</CardTitle><Badge tone={x.status==='completed'?'success':x.status==='rejected'?'danger':'neutral'}>{exchangeLabels[x.status]}</Badge></div><CardDescription>البديل المطلوب: {x.desired}</CardDescription></CardHeader><Button asChild variant="outline"><Link href={'/orders?order='+x.order_id}>الطلب الأصلي</Link></Button>{x.replacement_order_id&&<Button asChild variant="outline"><Link href={'/orders?order='+x.replacement_order_id}>الطلب البديل</Link></Button>}{x.status==='awaiting_replacement'&&<><Button asChild variant="outline"><Link href={selectedExchange?.return_id===x.return_id?'/returns?view=exchange&page='+page:chooseHref(x.return_id,0)}>{selectedExchange?.return_id===x.return_id?'إغلاق اختيار البديل':'اختيار الطلب البديل'}</Link></Button>{selectedExchange?.return_id===x.return_id&&<>{!original||!candidates?<Notice error>تعذر تحميل طلبات العميل المسلّمة.</Notice>:replacementOptions.length===0?<Notice>لا توجد طلبات بديلة في هذه الصفحة.</Notice>:<form action={completeExchange} className="grid gap-2"><input type="hidden" name="return" value={x.return_id}/><Notice>اربط طلباً بديلاً تم تسليمه فعلياً لنفس العميل. لا يتم إنشاء طلب أو تغيير رصيد من هنا.</Notice><RecordPicker key={x.return_id+":"+candidatePage} name="replacement" label="الطلبات المسلّمة لنفس العميل" options={replacementOptions}/><label><Checkbox name="confirmed" value="yes" required/> تأكيد مطابقة الطلب البديل</label><Button type="submit">ربط الطلب وإكمال الاستبدال</Button></form>}<PagePagination page={candidatePage} label="صفحات الطلبات البديلة" previousHref={candidatePage>0?chooseHref(x.return_id,candidatePage-1):undefined} nextHref={candidates?.more&&candidatePage<9999?chooseHref(x.return_id,candidatePage+1):undefined}/></>}</>}</Card>)}<PagePagination page={page} label="صفحات الاستبدال" previousHref={page>0?'/returns?view=exchange&page='+(page-1):undefined} nextHref={exchanges?.more&&page<10000?'/returns?view=exchange&page='+(page+1):undefined}/></>}
 {!creating&&!policyView&&!exchangeView&&<ReturnRegister focus={idSchema.safeParse(p.focus).data} {...{page,manage,stock,finance,partialEnabled,data,partialDetails}}/>}
 </>
}
