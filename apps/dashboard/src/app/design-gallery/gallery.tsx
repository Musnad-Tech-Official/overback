import Link from 'next/link';
import {Brand} from '../../components/brand';
import {ThemeSwitch} from '../../components/theme-switch';
import {Button} from '../../components/ui/button';
import {Card} from '../../components/ui/card';
import {Notice} from '../../components/ui/notice';
/** QA entry only; live administration always enforces server-side authorization. */
export function Gallery(){
 return <div className="mx-auto grid max-w-xl gap-4 p-4 sm:p-8"><header className="flex flex-wrap items-center justify-between gap-4"><Brand/><ThemeSwitch/></header><h1 className="text-3xl font-bold">معرض المكونات</h1><Card className="grid gap-4"><Notice>اختبر لوحة الإدارة الفعلية باستخدام سجلات قاعدة البيانات، لا مؤشرات أو طلبات مصطنعة داخل الكود.</Notice><Button asChild><Link href="/">فتح لوحة الإدارة</Link></Button><Button asChild variant="outline"><Link href="/catalog">إدارة الكتالوج والتسعير</Link></Button></Card></div>;
}
