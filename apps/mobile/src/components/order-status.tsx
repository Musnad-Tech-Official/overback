import {orderStatusLabels} from '@overback/api';
import {StatusBadge} from './design-primitives';
export type OrderStatus=keyof typeof orderStatusLabels;
export function OrderStatusBadge({status}:{status:OrderStatus}){
 return <StatusBadge label={orderStatusLabels[status]} tone={status==='delivered'?'success':status==='cancelled'||status==='delivery_failed'?'danger':status==='pending_confirmation'||status==='returned_to_warehouse'?'warning':'info'}/>;
}
export function orderDate(value:string){return new Date(value).toLocaleDateString('ar-YE',{timeZone:'Asia/Aden',day:'numeric',month:'short',year:'numeric'});}
