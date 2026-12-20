import {usePickupPoint,PickupReview} from './store-pickup';
import {operationId} from '../lib/operation-id';
import {readOwnProfile} from '../lib/customer-profile';
import {AddressForm,useAddressDraftDirty} from './address-form';
import {addressKindsEnabled,addressKindLabels,type AddressKind} from './address-kind-picker';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {checkoutTestEnabled} from '../lib/checkout-config';
import {useCheckoutReadiness} from '../lib/use-checkout-readiness';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {checkoutKeys,loadAddresses,createCheckoutAddress,replaceCustomerAddress,setDefaultAddress,addressPreferenceKeys,loadDefaultAddress,requestCheckoutQuote,requestCheckoutCouponPreview,requestLiveCouponQuote,requestAutomaticCouponQuote,reserveLiveCoupon,reserveCheckout,loadActiveCheckout,orderKeys} from '@overback/api';
import {addressInputSchema,couponPreviewCodeSchema} from '@overback/validation';
import {View,Switch} from 'react-native';
import {Icon} from './icons';
import {CheckoutSteps,ChoiceCard,AmountRow} from './commerce-primitives';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {Skeleton} from './design-primitives';
import {checkoutAvailability} from '../lib/checkout-presentation';
import {getAuthClient} from '../lib/auth-client';
import {useAuthStore} from '../state/app-state';
import {formatCatalogPrice} from '../lib/catalog';
import type {CartLine} from '../lib/cart';
import type {Currency} from '../state/catalog-state';
import {StoreLayout,SectionHeading,StickyActionBar} from './store-layout';
import {Field,Button,Notice} from './ui';
import {BottomSheet,ConfirmDialog} from './overlays';
import {liveCouponEnabled} from '../lib/checkout-config';
const automaticEnabled=liveCouponEnabled&&process.env.EXPO_PUBLIC_OVERBACK_AUTOMATIC_COUPONS_ENABLED==='true';
const couponPreviewEnabled=liveCouponEnabled||process.env.EXPO_PUBLIC_OVERBACK_COUPON_PREVIEW_ENABLED==='true';
const minorAmount=(value:string,factor:number)=>factor===1?value:value.padStart(3,'0').slice(0,-2)+'.'+value.padStart(3,'0').slice(-2);
export function CheckoutQuote({regionId,currency,lines,header,leading}:{regionId:string;currency:Currency;lines:CartLine[];header:ReactNode;leading:ReactNode}){
 const user=useAuthStore(s=>s.session?.user.id),queryClient=useQueryClient(),{colors}=useTheme();
 const readiness=useCheckoutReadiness(user);
 const lock=useRef(false);
 const assertUser=()=>{if(!user||useAuthStore.getState().session?.user.id!==user)throw Error('session changed');};
 const [areaId,setAreaId]=useState(''),[addressId,setAddressId]=useState('');
 const [addressSaved,setAddressSaved]=useState(false),[editing,setEditing]=useState<string|null>(null),[makeDefault,setMakeDefault]=useState(false),[defaultFailed,setDefaultFailed]=useState(false);
 const defaultEnabled=process.env.EXPO_PUBLIC_OVERBACK_ADDRESS_DEFAULT_ENABLED==='true';
 const editEnabled=process.env.EXPO_PUBLIC_OVERBACK_ADDRESS_EDIT_ENABLED==='true';
 const [recipient,setRecipient]=useState(''),[phone,setPhone]=useState(''),[details,setDetails]=useState(''),[adding,setAdding]=useState(false),[discard,setDiscard]=useState(false);
 const addressesQuery=useQuery({queryKey:checkoutKeys.addresses(user,regionId),enabled:!!user,staleTime:0,gcTime:0,queryFn:async({signal})=>{assertUser();const result=await loadAddresses(getAuthClient(),user!,regionId,signal,addressKindsEnabled);assertUser();return result}});
 const areas=addressesQuery.data?.areas??[],addresses=addressesQuery.data?.addresses??[];
 const [coupon,setCoupon]=useState(''),[couponOpen,setCouponOpen]=useState(false);
 const eligibleAddresses=addresses.filter(a=>areas.some(x=>x.id===a.area_id));
 const preferred=useQuery({queryKey:addressPreferenceKeys.own(user??'',regionId),enabled:!!user&&process.env.EXPO_PUBLIC_OVERBACK_ADDRESS_DEFAULT_ENABLED==='true',queryFn:async({signal})=>{assertUser();const result=await loadDefaultAddress(getAuthClient(),user!,regionId,signal);assertUser();return result},gcTime:0,staleTime:0});
 const defaultAddress=eligibleAddresses.find(a=>a.id===preferred.data)?.id;
 const soleAddress=defaultAddress??(eligibleAddresses.length===1?eligibleAddresses[0]?.id:undefined);
 useEffect(()=>{if(!adding&&!addressSaved&&!addressesQuery.isFetching&&(!addressId||!eligibleAddresses.some(a=>a.id===addressId))){if(soleAddress)setAddressId(soleAddress);else if(addressId)setAddressId('')}},[soleAddress,addressId,adding,addressSaved,addressesQuery.isFetching]);

 const code=couponPreviewEnabled?coupon.trim().toUpperCase():'';
 const validCode=!code||couponPreviewCodeSchema.safeParse(code).success;
 const key=JSON.stringify([user,regionId,currency,addressId,lines,code,automaticEnabled&&!code?readiness.enabled:null]);
 const [kind,setKind]=useState<AddressKind>('other');
 const input=addressInputSchema.safeParse({...(addressKindsEnabled?{address_kind:kind}:{}),area_id:areaId,recipient,phone,details});
 const profile=useQuery({queryKey:['customer-profile',user],enabled:!!user,queryFn:async({signal})=>{assertUser();const name=await readOwnProfile(getAuthClient(),user!,signal);assertUser();return name},gcTime:0,staleTime:0});
 const saveMutation=useMutation({mutationFn:async()=>{assertUser();if(!input.success||!areas.some(a=>a.id===areaId))throw Error('address invalid');const id=editing?await replaceCustomerAddress(getAuthClient(),editing,input.data):await createCheckoutAddress(getAuthClient(),input.data);assertUser();return id},onSuccess:async(id)=>{assertUser();setAddressSaved(true);setAddressId(id);setEditing(null);setAdding(false);setDiscard(false);setRecipient('');setPhone('');setDetails('');setAreaId('');await queryClient.invalidateQueries({queryKey:checkoutKeys.addresses(user,regionId)});if(makeDefault&&defaultEnabled&&user){try{await setDefaultAddress(getAuthClient(),user,regionId,id);await queryClient.invalidateQueries({queryKey:addressPreferenceKeys.own(user,regionId)})}catch{setDefaultFailed(true)}}},onSettled:()=>{lock.current=false},gcTime:0});
 useEffect(()=>{
  if(addressSaved&&!saveMutation.isPending&&addressesQuery.isSuccess&&!addressesQuery.isFetching&&!eligibleAddresses.some(a=>a.id===addressId)){
   setAddressSaved(false);setAddressId('');
  }
 },[addressSaved,saveMutation.isPending,addressesQuery.isSuccess,addressesQuery.isFetching,addressesQuery.data,addressId]);
 const quoteMutation=useMutation({mutationFn:async()=>{assertUser();if(code&&liveCouponEnabled){const r=await requestLiveCouponQuote(getAuthClient(),user!,addressId,regionId,currency,lines,code);assertUser();return {key,value:r.base_quote,preview:r.preview,live:r,selectedCode:code,automatic:false};}if(code){const r=await requestCheckoutCouponPreview(getAuthClient(),addressId,regionId,currency,lines,code);assertUser();return {key,value:r.base_quote,preview:r.preview,live:null,selectedCode:code,automatic:false};}if(automaticEnabled&&readiness.enabled){const auto=await requestAutomaticCouponQuote(getAuthClient(),user!,addressId,regionId,currency,lines);assertUser();if(auto)return {key,value:auto.quote.base_quote,preview:auto.quote.preview,live:auto.quote,selectedCode:auto.code,automatic:true};}const value=await requestCheckoutQuote(getAuthClient(),addressId,regionId,currency,lines);assertUser();return {key,value,preview:null,live:null,selectedCode:'',automatic:false}},onSettled:()=>{lock.current=false},gcTime:0});
 const hold=useQuery({queryKey:orderKeys.hold(user??''),enabled:!!user&&checkoutTestEnabled,queryFn:({signal})=>loadActiveCheckout(getAuthClient(),signal,liveCouponEnabled?user:undefined),refetchOnMount:false,staleTime:0,gcTime:0});
 const attempt=useRef<{key:string;id:string}|null>(null);
 const reservation=useMutation({mutationFn:async()=>{assertUser();if((code&&!liveCouponEnabled)||!readiness.enabled||!current||hold.isFetching||hold.isError||hold.data!==null)throw Error('checkout not available');const chosen=quoteMutation.data?.selectedCode??'',live=quoteMutation.data?.live,reservationKey=JSON.stringify([key,chosen,live??current]);if(attempt.current?.key!==reservationKey){const id=operationId();attempt.current={key:reservationKey,id};}if(chosen){if(!live)throw Error('coupon quote missing');return reserveLiveCoupon(getAuthClient(),user!,attempt.current.id,addressId,currency,lines,chosen,live)}return reserveCheckout(getAuthClient(),attempt.current.id,addressId,currency,lines,current);},onSettled:async()=>{if(user)await queryClient.invalidateQueries({queryKey:orderKeys.hold(user)});await queryClient.invalidateQueries({queryKey:['catalog']});lock.current=false;},gcTime:0});
 const [pickup,setPickup]=useState(false),point=usePickupPoint(user,regionId,currency);
 const busy=saveMutation.isPending||quoteMutation.isPending||reservation.isPending;
 const dirty=useAddressDraftDirty(adding,{area:areaId,kind,recipient,phone,details},makeDefault);
 const dismissForm=()=>{setDiscard(false);setAdding(false);setEditing(null)};
 const closeForm=()=>{if(busy)return;if(dirty)setDiscard(true);else dismissForm()};
 const reservationCode=typeof reservation.error==='object'&&reservation.error!==null&&'message' in reservation.error?reservation.error.message:null;
 const changedCoupon=reservation.isError&&['coupon_quote_changed','coupon_unavailable'].includes(String(reservationCode));
 const error=reservation.isError?(changedCoupon?'تغير الخصم أو لم يعد الكوبون متاحاً. أعد حساب الإجمالي ووافق على السعر الجديد قبل الحجز.':'تعذر تأكيد الحجز. حدّث الحالة قبل إعادة المحاولة.'):saveMutation.isError?'تعذر حفظ العنوان. تحقق من الاسم والهاتف والتفاصيل.':quoteMutation.isError?(code?'تعذر حساب المعاينة. تحقق من الكوبون والعنوان وتوفر المنتجات.':'تعذر تأكيد السعر أو الكميات أو التوصيل. حدّث السلة وتحقق من العنوان.'):addressesQuery.isError?'تعذر تحميل العناوين ومناطق التوصيل.':'';
 const validAddress=addresses.some(a=>a.id===addressId&&areas.some(x=>x.id===a.area_id));
 const current=validAddress&&!addressesQuery.isError&&!addressesQuery.isFetching&&quoteMutation.isSuccess&&quoteMutation.data?.key===key?quoteMutation.data.value:null;
 const preview=current?quoteMutation.data?.preview:null;
 const availability=checkoutAvailability(readiness.enabled&&(!code||liveCouponEnabled&&!!quoteMutation.data?.live),!!current);
 const run=(fn:()=>void)=>{if(lock.current)return;lock.current=true;fn()};
 const autoKey=useRef('');
 const waitingAutomatic=automaticEnabled&&checkoutTestEnabled&&!code&&readiness.state==='pending';
 useEffect(()=>{if(pickup||waitingAutomatic||!validAddress||!validCode||adding||busy||addressesQuery.isFetching||addressesQuery.isError||hold.data||code||autoKey.current===key)return;autoKey.current=key;run(()=>quoteMutation.mutate())},[pickup,key,validAddress,validCode,adding,busy,addressesQuery.isFetching,addressesQuery.isError,hold.data,code,waitingAutomatic]);
 if(hold.data)return null; // ActiveCheckout owns the payment step; never present a second checkout form.
 const footer=(!code||liveCouponEnabled)&&availability.showReserve?<StickyActionBar><AmountRow label="الإجمالي" value={formatCatalogPrice(preview&&liveCouponEnabled?minorAmount(preview.net_total_display_minor,preview.minor_factor):current!.total_display,currency)} total/><Button label="متابعة إلى الدفع" busy={busy} disabled={hold.isFetching||hold.fetchStatus==='paused'||hold.isError||hold.data!==null||adding||changedCoupon} onPress={()=>run(()=>reservation.mutate())}/></StickyActionBar>:undefined;
 if(pickup&&user&&currency==='YER')return <StoreLayout header={header}>{leading}<PickupReview user={user} region={regionId} lines={lines} onBack={()=>setPickup(false)}/></StoreLayout>;
 return <StoreLayout header={header} footer={footer}>{leading}{currency==='YER'&&point.data&&!adding&&<Button label="استلام من المتجر" variant="outline" disabled={busy||!!hold.data} onPress={()=>setPickup(true)}/>}<View className="gap-3">{readiness.enabled&&<CheckoutSteps phase={1}/>}<View className="rounded-2xl gap-3 p-4" style={{backgroundColor:colors.surface}}><View className="flex-row-reverse items-center gap-2"><Icon name="pin" size={22} color={colors.link}/><SectionHeading title={readiness.enabled?'عنوان التوصيل':'حساب السعر والتوصيل'}/></View>
 {!!error&&<Notice tone="warning">{error}</Notice>}{changedCoupon&&<Button label="إعادة حساب السعر والخصم" variant="outline" disabled={busy||!validAddress||hold.isFetching||hold.isError||hold.data!==null} onPress={()=>run(()=>{reservation.reset();quoteMutation.mutate()})}/>}
 {addressSaved&&validAddress&&!addressesQuery.isError&&!addressesQuery.isFetching&&<Notice tone="success">تم حفظ العنوان واختياره للتوصيل.</Notice>}{defaultFailed&&<Notice tone="warning">تم حفظ العنوان، لكن تعذر تعيينه افتراضياً. يمكنك تحديث التفضيل من عناوينك.</Notice>}
 {addressesQuery.isPending?<><Skeleton style={{height:66}}/><Skeleton style={{height:66}}/></>:addressesQuery.isError?<Button label="تحديث مناطق التوصيل" variant="secondary" disabled={busy} onPress={()=>void addressesQuery.refetch()}/>:<>
 {!areas.length?<Notice>لا توجد مناطق توصيل مفعّلة لهذه المنطقة حالياً.</Notice>:<>
 {!eligibleAddresses.length&&!adding&&<Notice>أضف عنوان توصيل في المنطقة الحالية للمتابعة.</Notice>}
 <View accessibilityRole="radiogroup" className="gap-2">{eligibleAddresses.map(a=><ChoiceCard key={a.id} title={addressKindsEnabled?addressKindLabels[a.address_kind??'other']+' · '+a.recipient:a.recipient} description={(areas.find(x=>x.id===a.area_id)?.name_ar??'')+' — '+a.details+(a.phone?' · '+a.phone:'')+(a.id===defaultAddress?' · افتراضي':'')} disabled={busy||adding} selected={addressId===a.id} onPress={()=>{if(a.id!==addressId){setAddressId(a.id);setAddressSaved(false);quoteMutation.reset()}setAdding(false)}}/>)}</View>
 {editEnabled&&addressId&&<Button icon="pencil" label="تعديل العنوان المختار" size="small" variant="ghost" disabled={busy} onPress={()=>{const a=eligibleAddresses.find(v=>v.id===addressId);if(!a)return;setEditing(a.id);setKind(a.address_kind??'other');setRecipient(a.recipient);setPhone(a.phone??'');setDetails(a.details);setAreaId(a.area_id);setMakeDefault(false);setDiscard(false);setAdding(true);saveMutation.reset()}}/>}<Button icon="plus" size="compact" label="إضافة عنوان" variant="outline" disabled={busy} onPress={()=>{setAddressSaved(false);setEditing(null);setKind('other');setMakeDefault(false);setDefaultFailed(false);const account=useAuthStore.getState().session?.user;const name=profile.data??account?.user_metadata?.full_name??account?.user_metadata?.name;setRecipient(typeof name==='string'?name.slice(0,100):'');setPhone(typeof account?.phone==='string'?account.phone.slice(0,16):'');setDetails('');setAreaId(areas.length===1?areas[0]!.id:'');setDiscard(false);setAdding(true);saveMutation.reset()}}/>
 <BottomSheet open={adding&&!discard} title={editing?'تعديل العنوان':'إضافة عنوان'} dismissible={!busy} onClose={closeForm}>{saveMutation.isError&&<Notice tone="warning">تعذر حفظ العنوان. تحقق من البيانات والاتصال.</Notice>}<AddressForm key={editing??'new'} value={{area:areaId,kind,recipient,phone,details}} areas={areas} busy={busy} onChange={p=>{if(p.area!==undefined)setAreaId(p.area);if(p.kind!==undefined)setKind(p.kind);if(p.recipient!==undefined)setRecipient(p.recipient);if(p.phone!==undefined)setPhone(p.phone);if(p.details!==undefined)setDetails(p.details)}}/>
 {defaultEnabled&&<View className="flex-row-reverse items-center justify-between gap-2 py-1"><AppText className="text-sm flex-1 text-right" style={{color:colors.text}}>تعيين كعنوان افتراضي</AppText><Switch accessibilityLabel="تعيين كعنوان افتراضي" value={makeDefault} disabled={busy} onValueChange={setMakeDefault}/></View>}<Button icon="check" label="حفظ العنوان" busy={busy} disabled={!input.success||!areas.some(a=>a.id===areaId)} onPress={()=>run(()=>{quoteMutation.reset();saveMutation.mutate()})}/><Button label="إلغاء التغييرات" variant="ghost" size="compact" disabled={busy} onPress={closeForm}/></BottomSheet><ConfirmDialog open={adding&&discard} title="تجاهل التغييرات؟" message="هل تريد تجاهل التغييرات غير المحفوظة؟" confirmLabel="تجاهل التغييرات" cancelLabel="متابعة التعديل" danger busy={busy} onClose={()=>setDiscard(false)} onConfirm={dismissForm}/>
 {couponPreviewEnabled&&!couponOpen&&!coupon&&<Button label={liveCouponEnabled?"لدي كوبون خصم":"لدي رمز كوبون تجريبي"} variant="ghost" disabled={busy} onPress={()=>setCouponOpen(true)}/>} {couponPreviewEnabled&&(couponOpen||!!coupon)&&<View style={{gap:8}}><Field label={liveCouponEnabled?"رمز الكوبون (اختياري)":"رمز كوبون تجريبي (اختياري)"} value={coupon} autoCapitalize="characters" autoCorrect={false} maxLength={32} editable={!busy} onChangeText={v=>{setCoupon(v);quoteMutation.reset()}}/><AppText style={{color:colors.muted,fontSize:12,textAlign:'right'}}>{liveCouponEnabled?'يُحتسب الخصم المعتمد عند حجز الطلب.':'للمعاينة فقط. لا يُطبق الخصم على الطلب الفعلي.'}</AppText>{!!coupon&&<Button label={liveCouponEnabled?"إزالة الكوبون":"إزالة الكوبون التجريبي"} variant="secondary" disabled={busy} onPress={()=>{setCoupon('');setCouponOpen(false);autoKey.current='';quoteMutation.reset()}}/>}</View>}
 {(!current||!!code)&&<Button label={quoteMutation.isPending?"جارٍ حساب الإجمالي…":code?"تطبيق الكوبون وتحديث الإجمالي":current?"تحديث الإجمالي":"حساب الإجمالي والتوصيل"} variant={current?'ghost':'primary'} busy={busy} disabled={waitingAutomatic||!validAddress||!validCode||addressesQuery.isFetching||adding} onPress={()=>run(()=>{saveMutation.reset();quoteMutation.mutate()})}/>}
 {current&&<View className="rounded-xl p-3 gap-3" style={{backgroundColor:colors.background}}><SectionHeading title="مراجعة المبلغ"/><AmountRow label="المنتجات" value={formatCatalogPrice(current.products_display,currency)}/><AmountRow label="التوصيل" value={formatCatalogPrice(current.delivery_display,currency)}/><AmountRow label={preview&&liveCouponEnabled?'قبل الخصم':'الإجمالي'} value={formatCatalogPrice(current.total_display,currency)} total={!preview||!liveCouponEnabled}/>{preview&&<>{quoteMutation.data?.automatic&&<Notice tone="success">تم اختيار أفضل كوبون مؤهل تلقائياً لهذه السلة. يمكنك إدخال كوبون آخر بدلاً منه وإعادة حساب الإجمالي.</Notice>}<AmountRow label={liveCouponEnabled?"خصم المنتجات":"خصم المنتجات التجريبي"} value={formatCatalogPrice(minorAmount(preview.products_discount_display_minor,preview.minor_factor),currency)}/><AmountRow label={liveCouponEnabled?"خصم التوصيل":"خصم التوصيل التجريبي"} value={formatCatalogPrice(minorAmount(preview.delivery_discount_display_minor,preview.minor_factor),currency)}/><AmountRow label={liveCouponEnabled?"الإجمالي بعد الخصم":"الإجمالي الافتراضي بعد الخصم"} value={formatCatalogPrice(minorAmount(preview.net_total_display_minor,preview.minor_factor),currency)} total/></>}<AppText style={{color:colors.muted,fontSize:12,textAlign:'right'}}>سيتم تأكيد السعر والتوفر قبل إرسال الطلب.</AppText></View>}
 </>}
 </>}
 </View>
 {checkoutTestEnabled&&hold.isError&&<Button label="إعادة التحقق من الحجز" variant="secondary" disabled={busy} onPress={()=>void hold.refetch()}/>}
 {(readiness.message??availability.message)&&<Notice>{readiness.message??availability.message}</Notice>}{checkoutTestEnabled&&readiness.state==='failed'&&<Button label="إعادة التحقق من توفر الشراء" variant="secondary" onPress={()=>void readiness.refetch()}/>}
 </View></StoreLayout>;
}
