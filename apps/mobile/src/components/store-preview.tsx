import {useState} from 'react';
import {View} from 'react-native';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {StoreLayout,StoreHeader,HeroBanner,SectionHeading,Surface,ProductGrid,IconAction} from './store-layout';
import {BottomNavigation,SearchField,ProductCard,EmptyState,type StoreTab} from './storefront';
import {Chip,ThemePicker} from './design-primitives';
import {Button,Notice} from './ui';
import {useToast,BottomSheet} from './overlays';
export function StorePreview({onExit}:{onExit:()=>void}){
 const {colors}=useTheme(),toast=useToast();
 const [tab,setTab]=useState<StoreTab>('home'),[search,setSearch]=useState(''),[chip,setChip]=useState('الكل'),[favorites,setFavorites]=useState<number[]>([]),[count,setCount]=useState(0),[sheet,setSheet]=useState(false);
 const sample=[0,1,2,3];
 const cards=(ids:number[])=>ids.map(id=><ProductCard key={id} name={'عنصر معاينة '+(id+1)} priceLabel="— ر.ي" favorite={favorites.includes(id)} available onOpen={()=>setSheet(true)} onFavorite={()=>setFavorites(v=>v.includes(id)?v.filter(x=>x!==id):[...v,id])} onAdd={()=>{setCount(v=>Math.min(v+1,99));toast({message:'إضافة تجريبية فقط',tone:'success'});}}/>);
 return <StoreLayout footer={<BottomNavigation active={tab} onChange={setTab} cartCount={count}/>}>
 <StoreHeader onAccount={()=>setTab('account')} extra={<IconAction icon="close" label="الخروج من المعاينة" onPress={onExit}/>}/>
 <Notice>معاينة التصميم فقط — لا توجد طلبات أو أسعار أو بيانات عملاء حقيقية.</Notice>
 {tab==='home'?<>
 <SearchField value={search} onChange={setSearch} onSubmit={()=>setTab('categories')}/>
 <HeroBanner kicker="معاينة البنر" title="كل ما تحتاجه، في مكان واحد" subtitle="مكان مخصص للمحتوى التسويقي الديناميكي." action={<Button label="استكشف الأقسام" variant="accent" onPress={()=>setTab('categories')}/>}/>
 <SectionHeading title="أقسام التسوق" action={{label:'عرض الكل',onPress:()=>setTab('categories')}}/>
 <View style={{flexDirection:'row-reverse',flexWrap:'wrap',gap:8}}>{['الكل','الهواتف','الإلكترونيات','المنزل'].map(label=><Chip key={label} label={label} selected={label===chip} onPress={()=>{setChip(label);setTab('categories');}}/>)}</View>
 <SectionHeading title="بطاقات المنتجات"/><ProductGrid>{cards(sample)}</ProductGrid>
 </>:tab==='categories'?<><SectionHeading title="الأقسام"/><SearchField value={search} onChange={setSearch} onSubmit={()=>toast({message:'البحث تجريبي فقط'})}/><View style={{flexDirection:'row-reverse',flexWrap:'wrap',gap:8}}>{['الكل','الهواتف','الإلكترونيات','المنزل'].map(label=><Chip key={label} label={label} selected={label===chip} onPress={()=>setChip(label)}/>)}</View><ProductGrid>{cards(sample)}</ProductGrid></>:tab==='favorites'?<><SectionHeading title="المفضلة"/>{favorites.length?<ProductGrid>{cards(favorites)}</ProductGrid>:<Surface><EmptyState title="المفضلة فارغة" description="أضف بطاقة معاينة إلى المفضلة." icon="heart" action={{label:'العودة للرئيسية',onPress:()=>setTab('home')}}/></Surface>}</>:tab==='cart'?<><SectionHeading title="السلة"/><Surface><AppText style={{color:colors.text,textAlign:'right'}}>عدد الإضافات التجريبية: {count}</AppText><Button label="تفريغ المعاينة" variant="secondary" onPress={()=>setCount(0)}/><Button label="إتمام الطلب غير متاح في المعاينة" disabled/></Surface></>:<><SectionHeading title="حسابي"/><Surface><ThemePicker/><Button label="العودة للرئيسية" variant="secondary" onPress={()=>setTab('home')}/></Surface></>}
 <BottomSheet open={sheet} title="تفاصيل عنصر معاينة" onClose={()=>setSheet(false)}><Notice>بيانات المنتج الفعلية ستأتي من الكتالوج.</Notice><Button label="إغلاق" onPress={()=>setSheet(false)}/></BottomSheet>
 </StoreLayout>;
}
