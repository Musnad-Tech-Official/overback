import {Brand} from './desk'
import styles from './desk.module.css'
export default function Loading(){
 return <div className={styles.entry} data-workspace="loading"><div role="status" className="grid gap-3 text-center"><Brand/>جارٍ التحميل…</div></div>
}
