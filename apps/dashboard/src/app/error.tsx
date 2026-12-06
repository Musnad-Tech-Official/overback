'use client';
import {Button} from '../components/ui/button';
import {Card} from '../components/ui/card';
import Link from '../components/ui/pending-link';
export default function ErrorPage({reset}:{error:Error&{digest?:string};reset:()=>void}){return <main className="auth-page"><Card className="grid w-full max-w-md gap-4" role="alert"><h1 className="text-xl font-bold">تعذر تحميل الصفحة</h1><p>حدث خطأ أثناء الاتصال أو تحميل البيانات. تحقق من اتصالك ثم حاول مجدداً.</p><Button type="button" onClick={reset}>إعادة المحاولة</Button><Button asChild variant="outline"><Link href="/">العودة إلى الرئيسية</Link></Button></Card></main>}
