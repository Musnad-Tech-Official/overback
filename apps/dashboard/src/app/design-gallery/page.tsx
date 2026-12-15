import {notFound} from 'next/navigation';
import {Gallery} from './gallery';
export const dynamic='force-dynamic';
export default function DesignGallery(){
 if(process.env.NODE_ENV!=='development'&&process.env.OVERBACK_DESIGN_GALLERY_ENABLED!=='true'&&process.env.NEXT_PUBLIC_OVERBACK_DESIGN_GALLERY_ENABLED!=='true')notFound();
 return <Gallery/>;
}
