/** Client-side routing is not an authorization boundary. Server/RLS checks remain required. */
export function routePolicy(hydrated:boolean,completed:boolean,authReady:boolean,hasSession:boolean){
 return {
  onboarding:!hydrated||!completed,
  shop:!hydrated||completed,
  guest:!authReady||!hasSession,
  account:!authReady||hasSession
 };
}
