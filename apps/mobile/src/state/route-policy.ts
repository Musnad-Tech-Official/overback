/** Client-side routing is not an authorization boundary. Server/RLS checks remain required. */
export function routePolicy(hydrated:boolean,completed:boolean,authReady:boolean,hasSession:boolean,slidesCompleted=completed){
 return {
  onboarding:!hydrated||(!completed&&!slidesCompleted),
  welcome:!hydrated||(!completed&&slidesCompleted),
  shop:!hydrated||completed,
  guest:!authReady||!hasSession,
  account:!authReady||hasSession
 };
}

/** The always-registered index route explicitly enters onboarding on first launch. */
export function shouldShowOnboarding(hydrated:boolean,completed:boolean,slidesCompleted=completed){return hydrated&&!completed&&!slidesCompleted;}
