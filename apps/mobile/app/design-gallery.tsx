import {OnboardingFlow} from '../src/components/onboarding-flow';
import {StorePreview} from '../src/components/store-preview';
import {useState} from 'react';
import {View} from 'react-native';
import {Redirect,useRouter} from 'expo-router';
import {useTheme} from '../src/theme/theme-provider';
import {AppText} from '../src/theme/typography';
import {Brand} from '../src/components/brand';
import {Screen,Card,Heading,Field,Button,Notice} from '../src/components/ui';
import {ThemePicker,Chip,QuantityStepper,StatusBadge,Skeleton} from '../src/components/design-primitives';
import {BottomNavigation,SearchField,ProductCard,EmptyState,type StoreTab} from '../src/components/storefront';
import {BottomSheet,ConfirmDialog,useToast} from '../src/components/overlays';
import {Icon,type IconName} from '../src/components/icons';

function Gallery(){
 const {colors}=useTheme(),router=useRouter(),toast=useToast();
 const [search,setSearch]=useState(''),[password,setPassword]=useState(''),[qty,setQty]=useState(1),[favorite,setFavorite]=useState(false),[tab,setTab]=useState<StoreTab>('home'),[sheet,setSheet]=useState(false),[confirm,setConfirm]=useState(false),[chip,setChip]=useState('الكل');
 const [storePreview,setStorePreview]=useState(false),[introPreview,setIntroPreview]=useState(false);
 const icons:IconName[]=['home','categories','heart','cart','account','search','bell','pin','package','truck','tag','settings'];
 if(introPreview)return <OnboardingFlow preview onComplete={()=>setIntroPreview(false)}/>;
 if(storePreview)return <StorePreview onExit={()=>setStorePreview(false)}/>;
 return <Screen><Card><Brand/><Heading>معرض المكونات</Heading><Notice>بيانات وتصرفات تجريبية للمعاينة فقط، دون اتصال بالمتجر أو إنشاء طلب.</Notice><ThemePicker/><Button label="معاينة المقدمة" variant="secondary" onPress={()=>setIntroPreview(true)}/><Button label="معاينة تصميم المتجر" onPress={()=>setStorePreview(true)}/><Button label="العودة" variant="secondary" onPress={()=>router.replace('/')}/></Card>
 <Card><Heading>الأزرار والحقول</Heading><Button label="أساسي" onPress={()=>toast({message:'تجربة إشعار النجاح',tone:'success'})}/><Button label="مميز" variant="accent" onPress={()=>setSheet(true)}/><Button label="ثانوي" variant="secondary" onPress={()=>setConfirm(true)}/><Button label="خطر" variant="danger" onPress={()=>toast({message:'تجربة رسالة الخطأ',tone:'danger'})}/><Button label="غير متاح" disabled onPress={()=>{}}/><Field label="كلمة المرور التجريبية" value={password} onChangeText={setPassword} secureTextEntry/><SearchField value={search} onChange={setSearch} onSubmit={()=>toast({message:search?'تمت معاينة البحث':'أدخل عبارة البحث'})}/></Card>
 <Card><Heading>التسوق</Heading><View style={{flexDirection:'row-reverse',flexWrap:'wrap',gap:8}}>{['الكل','الأقسام','العروض'].map(label=><Chip key={label} label={label} selected={chip===label} onPress={()=>setChip(label)}/>)}</View><QuantityStepper value={qty} max={9} onChange={setQty}/><ProductCard name="بطاقة منتج — معاينة فقط" priceLabel="— ر.ي" favorite={favorite} available={true} onOpen={()=>setSheet(true)} onFavorite={()=>setFavorite(v=>!v)} onAdd={()=>toast({message:'تجربة المكون فقط، لم يُنشأ طلب'})}/><BottomNavigation active={tab} onChange={setTab} cartCount={qty}/></Card>
 <Card><Heading>الحالات والأيقونات</Heading><View style={{flexDirection:'row-reverse',flexWrap:'wrap',gap:8}}>{(['success','warning','danger','info','neutral'] as const).map((tone,i)=><StatusBadge key={tone} tone={tone} label={['ناجح','تنبيه','خطأ','معلومة','محايد'][i]!}/>)}</View><Skeleton/><Skeleton style={{width:'60%'}}/><EmptyState title="لا توجد عناصر" description="معاينة حالة فارغة" icon="package"/><View style={{flexDirection:'row-reverse',flexWrap:'wrap',gap:16}}>{icons.map(name=><Icon key={name} name={name}/>)}</View></Card>
 <BottomSheet open={sheet} title="معاينة النافذة السفلية" onClose={()=>setSheet(false)}><AppText style={{color:colors.text,textAlign:'right'}}>محتوى تجريبي قابل للتمرير.</AppText><Button label="إغلاق" onPress={()=>setSheet(false)}/></BottomSheet><ConfirmDialog open={confirm} title="تأكيد تجريبي" message="لا يغيّر هذا الإجراء أي بيانات." onClose={()=>setConfirm(false)} onConfirm={()=>{setConfirm(false);toast({message:'تم التأكيد',tone:'success'});}}/>
 </Screen>;
}
export default function DesignGallery(){if(!__DEV__&&process.env.EXPO_PUBLIC_DESIGN_GALLERY_ENABLED!=='true')return <Redirect href="/"/>;return <Gallery/>;}
