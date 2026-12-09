import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {View,Pressable,FlatList} from 'react-native';
import {useInfiniteQuery,useQuery,useQueryClient} from '@tanstack/react-query';
import type {SupabaseClient} from '@supabase/supabase-js';
import {loadCartOffers} from '@overback/api';
import type {Offer,Currency} from '@overback/types';
import {formatCatalogPrice} from '../lib/catalog';
import {previewOf,readSavedPreviews,rememberSavedPreviews,loadPublicSavedPreviews} from '../lib/saved-product-preview';
import {useAuthStore} from '../state/app-state';
import {verifySavedOptions,shoppingContext} from '../lib/shopping-stock';
import {useShopping} from './shopping-provider';
import {ShoppingStatusPanel} from './shopping-status-panel';
import {StoreLayout,Surface} from './store-layout';
import {ProductCard,EmptyState} from './storefront';
import {Button,Notice} from './ui';
import {Chip,Skeleton} from './design-primitives';
import {BottomSheet,ConfirmDialog,useToast} from './overlays';
import {ChoiceCard} from './commerce-primitives';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
type Props={client:SupabaseClient|null;region:string|null;currency:Currency;header:ReactNode;overlays:ReactNode;chooseRegion:()=>void;chooseCurrency:()=>void;onOpen:(offer:Offer)=>void;continueShopping:()=>void};
export function FavoritesView({client,region,currency,header,overlays,chooseRegion,chooseCurrency,onOpen,continueShopping}:Props){
 const shopping=useShopping(),ids=shopping.data.favorites,{colors}=useTheme(),toast=useToast(),qc=useQueryClient();
 const [filter,setFilter]=useState<'all'|'available'|'unavailable'>('all'),[sort,setSort]=useState<'saved'|'low'|'high'>('saved'),[selecting,setSelecting]=useState(false),[selected,setSelected]=useState<string[]>([]),[menu,setMenu]=useState(false),[confirm,setConfirm]=useState<string[]|null>(null),[removed,setRemoved]=useState<string[]>([]),[busy,setBusy]=useState(false);
 const lock=useRef(false),list=useRef<FlatList<ReactNode[]>>(null);
 const actor=useAuthStore(s=>s.session?.user.id??'guest');
 const cached=useQuery({queryKey:['saved-preview',actor],queryFn:()=>readSavedPreviews(actor),staleTime:0,networkMode:'always'});
 const q=useInfiniteQuery({queryKey:['catalog','favorite-options',actor,region,currency,ids],enabled:!!client&&ids.length>0,initialPageParam:0,queryFn:async({pageParam,signal})=>{const pageIds=ids.slice(pageParam,pageParam+12);const offers=region?await loadCartOffers(client!,region,currency,pageIds,signal):[];const missing=pageIds.filter(id=>!offers.some(o=>o.variant_id===id));const fallback=await loadPublicSavedPreviews(client!,missing,signal).catch(e=>{if(signal.aborted)throw e;return []});const previews=[...offers.map(previewOf),...fallback];void rememberSavedPreviews(actor,previews).then(()=>qc.invalidateQueries({queryKey:['saved-preview',actor]}));return {ids:pageIds,offers,previews,next:pageParam+12<ids.length?pageParam+12:undefined}},getNextPageParam:last=>last.next,staleTime:0});
 const pages=q.data?.pages??[],offers=pages.flatMap(p=>p.offers),loadedIds=pages.flatMap(p=>p.ids),previewMap=new Map([...(cached.data??[]),...pages.flatMap(p=>p.previews)].map(p=>[p.id,p]));
 const complete=ids.length===0||q.isSuccess&&!q.hasNextPage&&!q.isFetchingNextPage;
 const fetchMore=()=>{if(q.hasNextPage&&!q.isFetching&&!q.isFetchNextPageError)void q.fetchNextPage({cancelRefetch:false})};
 useEffect(()=>{if(sort!=='saved'||filter!=='all')fetchMore()},[sort,filter,q.hasNextPage,q.isFetching,q.isFetchNextPageError]);
 const rows=useMemo(()=>{const byId=new Map(offers.map(o=>[o.variant_id,o]));let items=ids.filter(id=>loadedIds.includes(id)||!client||(!q.data&&(q.isError||q.fetchStatus==='paused'))).map(id=>({id,offer:byId.get(id)}));
 if(filter!=='all')items=items.filter(r=>filter==='available'?r.offer?.in_stock===true:!!region&&loadedIds.includes(r.id)&&r.offer?.in_stock!==true);
 if(sort!=='saved')items.sort((a,b)=>!a.offer?b.offer?1:0:!b.offer?-1:(sort==='low'?1:-1)*(Number(a.offer.display_price)-Number(b.offer.display_price)));
 return items},[ids,q.data,q.isError,q.fetchStatus,client,region,filter,sort]);
 const unavailable=region&&complete?ids.filter(id=>!offers.some(o=>o.variant_id===id)).length:0;
 const chosen=selected.filter(id=>ids.includes(id)),disabled=busy||!shopping.canWrite;
 const run=async(fn:()=>Promise<void>)=>{if(disabled||lock.current)return;lock.current=true;setBusy(true);try{await fn()}catch{toast({message:'تعذر تأكيد العملية. راجع الاتصال والمزامنة.',tone:'warning',placement:'top'})}finally{lock.current=false;setBusy(false)}};
 const remove=(target:string[])=>run(async()=>{await shopping.removeFavorites(target);setRemoved(target);setSelected(old=>old.filter(id=>!target.includes(id)));setConfirm(null)});
 const add=(target:string[])=>run(async()=>{if(!region||!client){chooseRegion();return}const current=shoppingContext(region,currency);
 const fresh=await qc.fetchQuery({queryKey:['catalog','verify-favorite-options',region,currency,[...target].sort()],queryFn:({signal})=>verifySavedOptions(client,region,currency,target,signal),staleTime:0,networkMode:'always'});
 if(!current())throw Error('shopping context changed');
 const verified=target.map(id=>{const offer=fresh.offers.find(o=>o.variant_id===id);const shown=offers.find(o=>o.variant_id===id);return {id,limit:offer?.in_stock===true&&shown?.display_price===offer.display_price?fresh.limits[id]??0:0}});
 const result=await shopping.addSavedOptions(verified);
 toast({message:result.added?'أضيف '+result.added+' إلى السلة'+(result.skipped?'، تعذر إضافة '+result.skipped+' بسبب السعر أو التوفر أو الحد الأقصى':''):'لم تُضف المنتجات. تحقق من السعر والتوفر.',tone:result.skipped?'warning':'success',placement:'top'});
 await q.refetch();setSelected([]);setSelecting(false)});
 const toggle=(id:string)=>setSelected(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);
 const controls=<View className="gap-2"><ShoppingStatusPanel allowGuestImport/>{ids.length>0&&<><View className="flex-row-reverse items-center justify-between gap-2"><AppText style={{color:colors.text,fontWeight:'700'}}>{ids.length+' عناصر محفوظة'}</AppText><Button icon={selecting?'close':'check'} label={selecting?'إلغاء التحديد':'تحديد'} size="compact" variant="ghost" onPress={()=>{setSelecting(v=>!v);setSelected([])}}/><Button icon="menu" label="إجراءات" size="compact" variant="ghost" onPress={()=>setMenu(true)}/></View><View className="flex-row-reverse flex-wrap gap-1">{([['all','الكل'],['available','المتوفرة'],['unavailable','غير المتوفرة']] as const).map(([id,title])=><Chip key={id} label={title} selected={filter===id} onPress={()=>{setFilter(id);list.current?.scrollToOffset({offset:0,animated:false})}}/>)}</View></>}
 {removed.length>0&&<Surface><AppText style={{color:colors.text,textAlign:'right'}}>تمت إزالة العناصر المحددة</AppText><Button label="تراجع" variant="ghost" disabled={disabled} onPress={()=>void run(async()=>{await shopping.restoreFavorites(removed);setRemoved([])})}/><Button label="إخفاء" variant="ghost" onPress={()=>setRemoved([])}/></Surface>}
 {!region&&ids.length>0&&<Notice>اختر المنطقة لتحديث أسعار الخيارات المحفوظة.</Notice>}{!region&&ids.length>0&&<Button label="اختيار المنطقة" onPress={chooseRegion}/>}
 {unavailable>0&&<Surface><Notice>{unavailable+' عناصر محفوظة غير متاحة في المنطقة أو العملة الحالية. لم تُحذف من المفضلة.'}</Notice><Button label="تغيير المنطقة" variant="ghost" onPress={chooseRegion}/></Surface>}
 {q.fetchStatus==='paused'&&<Notice>الاتصال غير متاح. تُعرض المعلومات المحفوظة دون تأكيد الأسعار والتوفر.</Notice>}{q.isError&&<><Notice>تعذر تحديث المفضلة. لن تحذف العناصر المحفوظة.</Notice><Button label="إعادة المحاولة" onPress={()=>void (q.isFetchNextPageError?q.fetchNextPage():q.refetch())}/></>}{!complete&&(sort!=='saved'||filter!=='all')&&<Notice>جارٍ تحميل بقية العناصر لتطبيق الترتيب والتصفية على المفضلة كاملة.</Notice>}
 {q.isFetching&&!q.data&&ids.length>0&&!!region&&<Skeleton style={{height:90}}/>}
 {selecting&&<Surface><AppText style={{color:colors.text,textAlign:'right'}}>{chosen.length+' محدد'}</AppText><View className="flex-row-reverse gap-2"><Button label="تحديد المعروض" variant="ghost" size="compact" onPress={()=>setSelected([...new Set([...chosen,...rows.map(r=>r.id)])])}/><Button label="مسح التحديد" variant="ghost" size="compact" onPress={()=>setSelected([])}/></View><Button label="إضافة المحدد للسلة" disabled={disabled||!chosen.length||!region||!q.isSuccess||q.isFetching||q.fetchStatus==='paused'} busy={busy} onPress={()=>void add(chosen)}/><Button label="حذف المحدد" variant="outline" disabled={disabled||!chosen.length} onPress={()=>setConfirm(chosen)}/></Surface>}
 </View>;
 const cards=(q.data||!client||!region||q.isError||q.fetchStatus==='paused'?rows:[]).map(({id,offer})=><View key={id} className="grow gap-1">{selecting&&<Pressable accessibilityRole="checkbox" accessibilityLabel={'تحديد '+(offer?.product_name??previewMap.get(id)?.name??'الخيار المحفوظ')} accessibilityState={{checked:chosen.includes(id)}} onPress={()=>toggle(id)} className="min-h-11 rounded-xl items-center justify-center" style={{backgroundColor:chosen.includes(id)?colors.infoSurface:colors.surface}}><AppText style={{color:colors.link}}>{chosen.includes(id)?'✓ محدد':'تحديد'}</AppText></Pressable>}{offer?<ProductCard name={offer.product_name} subtitle={offer.variant_name} priceLabel={formatCatalogPrice(offer.display_price,currency)} image={offer.image_url?{uri:offer.image_url}:undefined} available={offer.in_stock===true} favorite favoriteDisabled={disabled||selecting} onFavorite={()=>void remove([id])} onOpen={()=>selecting?toggle(id):onOpen(offer)} onAdd={()=>void add([id])} addDisabled={disabled||selecting||!q.isSuccess||q.isFetching||q.fetchStatus==='paused'} addBusy={busy&&chosen.includes(id)} compact optionCount={1} offerLabel={offer.in_stock===true?undefined:'نفد المخزون'}/>:<ProductCard name={previewMap.get(id)?.name??'خيار محفوظ'} subtitle={previewMap.get(id)?.variant??''} image={previewMap.get(id)?.image?{uri:previewMap.get(id)!.image!}:undefined} priceLabel="—" available={false} favorite favoriteDisabled={disabled||selecting} onFavorite={()=>void remove([id])} onOpen={()=>selecting?toggle(id):undefined} addDisabled compact optionCount={1} offerLabel={region&&loadedIds.includes(id)?'غير متاح في المنطقة':'التوفر غير مؤكد'}/>}</View>);
 return <StoreLayout header={header} tabbed virtualRef={list} virtualItems={cards} onNearEnd={fetchMore} virtualFooter={q.isFetchingNextPage?<Skeleton style={{height:60}}/>:q.hasNextPage&&!q.isFetchNextPageError?<Button label="تحميل المزيد" variant="ghost" onPress={fetchMore}/>:undefined} onRefresh={()=>{void Promise.all([ids.length?q.refetch():Promise.resolve(),shopping.refresh()]).catch(()=>toast({message:'تعذر تحديث المفضلة.',tone:'warning'}))}} refreshing={q.isFetching}>{controls}{!ids.length&&shopping.status==='ready'?<EmptyState title="مفضلتك فارغة" description="احفظ المنتجات التي تعجبك لتجدها بسهولة." icon="heart" action={{label:'تصفح المنتجات',onPress:continueShopping}}/>:complete&&q.isSuccess&&!rows.length?<EmptyState title="لا توجد عناصر مطابقة" description="جرّب عرض جميع العناصر." action={{label:'عرض الكل',onPress:()=>setFilter('all')}}/>:null}
 <BottomSheet open={menu} title="إجراءات المفضلة" onClose={()=>setMenu(false)}>{([['saved','الأحدث حفظاً'],['low','الأقل سعراً'],['high','الأعلى سعراً']] as const).map(([id,label])=><ChoiceCard key={id} title={label} selected={sort===id} onPress={()=>{setSort(id);setMenu(false);list.current?.scrollToOffset({offset:0,animated:false})}}/>)}<Button icon="pin" label="تغيير المنطقة" variant="ghost" onPress={()=>{setMenu(false);chooseRegion()}}/><Button icon="wallet" label="تغيير العملة" variant="ghost" onPress={()=>{setMenu(false);chooseCurrency()}}/><Button label="مسح المفضلة" variant="danger" disabled={disabled||!ids.length} onPress={()=>{setMenu(false);setConfirm([...ids])}}/></BottomSheet>
 <ConfirmDialog open={confirm!==null} title="إزالة العناصر" message="ستزال العناصر المحددة من المفضلة فقط." confirmLabel="إزالة" danger busy={busy} onClose={()=>setConfirm(null)} onConfirm={()=>{if(confirm)void remove(confirm)}}/>{overlays}
 </StoreLayout>;
}
