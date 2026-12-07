import {useQuery} from '@tanstack/react-query';
import {loadCheckoutReadiness} from '@overback/api';
import {getAuthClient} from './auth-client';
import {checkoutTestEnabled} from './checkout-config';
import {checkoutGate} from './checkout-presentation';
export function useCheckoutReadiness(userId:string|undefined){
 const query=useQuery({queryKey:['checkout','readiness',userId],enabled:checkoutTestEnabled&&!!userId,queryFn:({signal})=>loadCheckoutReadiness(getAuthClient(),signal),staleTime:0,retry:1,gcTime:0});
 const state=query.isError?'failed':query.isPending||query.isFetching?'pending':query.data===true?'ready':'blocked';
 return {...checkoutGate(checkoutTestEnabled,state),state,refetch:query.refetch};
}
