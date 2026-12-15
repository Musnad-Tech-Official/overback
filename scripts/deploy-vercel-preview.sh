#!/usr/bin/env bash
set -euo pipefail
umask 077
# Change this single reviewed switch only after the exact catalog release migration is installed and verified.
readonly CATALOG_RELEASE_ENABLED=true
# Write only fixed, non-secret progress labels; never copy Vercel environment or raw logs.
mark(){ if [[ -n "${OVERBACK_DEPLOY_STAGE_FILE:-}" ]]; then printf '%s\n' "$1" > "$OVERBACK_DEPLOY_STAGE_FILE"; fi; }
mark 'Deployment identity check'
test "$(git rev-parse HEAD)" = "$EXPECTED_SHA"
test "$(git branch --show-current)" = "feat/03-auth-rbac" || test "${CIRCLE_BRANCH:-}" = "feat/03-auth-rbac"
: "${VERCEL_TOKEN:?Configure protected deployment context}"
: "${OVERBACK_WEB_PROJECT_ID:?Set exact web project ID}"
: "${OVERBACK_DASHBOARD_PROJECT_ID:?Set exact dashboard project ID}"
test "$OVERBACK_WEB_PROJECT_ID" != "$OVERBACK_DASHBOARD_PROJECT_ID"
node --input-type=module <<'NODE'
const org=process.env.VERCEL_ORG_ID;
const headers={Authorization:"Bearer "+process.env.VERCEL_TOKEN};
async function get(path) {
  const r=await fetch("https://api.vercel.com"+path,{headers,redirect:"error",signal:AbortSignal.timeout(20000)});
  if(!r.ok) throw new Error("Vercel target check: HTTP "+r.status);
  return r.json();
}
const team=await get("/v2/teams/"+encodeURIComponent(org));
if(team.id!==org)throw new Error("Unexpected Vercel team");
// Approved scope: protected prototype previews only; never production or commercial operation.
for(const [id,name,root] of [[process.env.OVERBACK_WEB_PROJECT_ID,"overback-web","apps/mobile"],[process.env.OVERBACK_DASHBOARD_PROJECT_ID,"overback-dashboard","apps/dashboard"]]){
  if(!/^prj_[A-Za-z0-9]+$/.test(id))throw new Error("Invalid project ID");
  const p=await get("/v9/projects/"+encodeURIComponent(id)+"?teamId="+encodeURIComponent(org));
  if(p.id!==id||p.accountId!==org||p.name!==name||p.rootDirectory!==root||p.nodeVersion!=="24.x")throw new Error("Unexpected project identity, runtime or root: "+name);
  // The user approved public prototype URLs. Application authentication/RLS remain mandatory.
}
console.log("Verified team and both prototype preview targets");
NODE
mark 'Install pinned Vercel CLI'
tools_dir="$(mktemp -d)"
source_dir="$(mktemp -d)"
trap 'rm -rf "$tools_dir" "$source_dir"' EXIT
env -u VERCEL_TOKEN npm install --global --prefix "$tools_dir" --no-audit --no-fund pnpm@12.26.0 vercel@65.12.0
export PATH="$tools_dir/bin:$PATH"
mkdir -p /tmp/overback-vercel-urls
deploy_one(){
  local id="$1" name="$2" work="$source_dir/$2" url
  mkdir -p "$work"
  git archive "$EXPECTED_SHA" | tar -x -C "$work"
  (
    cd "$work"
    export VERCEL_PROJECT_ID="$id"
    mkdir -p .vercel
    node -e 'require("node:fs").writeFileSync(".vercel/project.json",JSON.stringify({orgId:process.env.VERCEL_ORG_ID,projectId:process.env.VERCEL_PROJECT_ID}))'
    mark "Pull preview environment $name"
    echo "Pulling preview environment: $name"
    if ! vercel pull --yes --environment=preview >"$work/.vercel/pull.log" 2>&1; then echo "Vercel pull failed: $name (private logs not published)"; exit 1; fi
    rm -f "$work/.vercel/pull.log"
    mark "Verify feature flags $name"
    if [[ "$name" == "overback-dashboard" ]]; then
      # Verify only the non-secret flag; never print the pulled environment.
      env -u OVERBACK_PAYMENT_LOGOS_ENABLED -u VERCEL_TOKEN node --env-file=.vercel/.env.preview.local -e 'if(process.env.OVERBACK_PAYMENT_LOGOS_ENABLED!=="true"){console.error("Payment logo preview flag missing or disabled");process.exit(1)}console.log("Verified payment logo preview flag")'
    fi
    if [[ "$name" == "overback-web" ]]; then
      env -u EXPO_PUBLIC_CHECKOUT_TEST_ENABLED -u VERCEL_TOKEN node --env-file=.vercel/.env.preview.local -e 'if(process.env.EXPO_PUBLIC_CHECKOUT_TEST_ENABLED!=="true"){console.error("Checkout readiness preview flag missing or disabled");process.exit(1)}console.log("Verified checkout readiness preview flag; server accounting gate unchanged")'
    fi
    if [[ "$name" == "overback-web" ]]; then
      mark "Verify backend contracts $name"
      env -u VERCEL_TOKEN node --env-file=.vercel/.env.preview.local --input-type=module <<'NODE'
const url=process.env.EXPO_PUBLIC_SUPABASE_URL,key=process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if(!url||!key?.startsWith('sb_publishable_'))throw Error('Missing public preview Supabase configuration');
const uid='00000000-0000-4000-8000-000000000000';
const contracts=[
 ['overback_shopping_state',{p_user:uid}],
 ['overback_save_shopping_state',{p_user:uid,p_expected:null,p_operation:uid,p_cart:[],p_favorites:[]}],
 ['overback_replace_customer_address',{p_address:uid,p_area:uid,p_recipient:'QA',p_phone:'777000000',p_details:'QA probe'}],
 ['overback_customer_default_address',{p_user:uid,p_region:uid}],
 ['overback_set_customer_default_address',{p_user:uid,p_region:uid,p_address:uid}],
 ['overback_hide_notification',{p_user:uid,p_key:'order:0'}],
 ['overback_read_all_notifications',{p_user:uid}],
 ['overback_my_review_options_v2',{p_user:uid,p_order:uid}],
 ['overback_change_own_review',{p_user:uid,p_review:uid,p_expected:uid,p_operation:uid,p_action:'withdraw',p_rating:null,p_body:null}],
 ['overback_review_moderation_page_v2',{p_status:'pending',p_page:0}],
 ['overback_moderate_product_review_v2',{p_review:uid,p_revision:uid,p_decision:'approved',p_note:'QA probe'}],
 ['overback_own_archived_support_page',{p_user:uid,p_page:0}],
 ['overback_archive_own_support_ticket',{p_user:uid,p_ticket:uid,p_archive:true}],
 ['overback_receipt_draft',{p_user:uid,p_order:uid}],
 ['overback_reserve_receipt_replacement',{p_user:uid,p_order:uid,p_expected:uid+'/receipt',p_operation:uid}],
 ['overback_submit_transfer_receipt',{p_user:uid,p_order:uid,p_reference:'QA',p_path:uid+'/receipt'}],
 ['overback_account_deletion',{p_action:'state',p_expected_actor:uid,p_request:null,p_page:0}],
 ['overback_own_account_sessions',{p_actor:uid,p_page:0}],
 ['overback_automatic_coupon_quote',{p_user:uid,p_address:uid,p_currency:'YER',p_lines:[]}],
 ['overback_live_coupon_quote',{p_user:uid,p_address:uid,p_currency:'YER',p_lines:[],p_code:'QAPROBE'}],
 ['overback_reserve_live_coupon',{p_user:uid,p_request:uid,p_address:uid,p_currency:'YER',p_lines:[],p_base:{},p_code:'QAPROBE',p_preview:{}}],
 ['overback_active_checkout_v2',{p_user:uid}],
 ['overback_place_live_coupon_order',{p_user:uid,p_hold:uid,p_destination:null,p_expected_net:{}}],
 ['overback_customer_referral',{p_actor:uid,p_action:'state',p_code:null}],
 ['overback_exchange_rows',{p_actor:uid,p_order:null,p_page:0,p_staff:false}],
 ['overback_request_exchange',{p_actor:uid,p_order:uid,p_reason:'QA',p_desired:'QA'}]
];
for(const [fn,body] of contracts){
 if(process.env.OVERBACK_DEPLOY_STAGE_FILE){const {writeFileSync}=await import('node:fs');writeFileSync(process.env.OVERBACK_DEPLOY_STAGE_FILE,'Verify contract '+fn+'\n');}
 const response=await fetch(new URL('/rest/v1/rpc/'+fn,url),{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 const result=await response.json().catch(()=>null);
 if(![401,403].includes(response.status)||result?.code!=='42501')throw Error('Preview backend contract missing or anonymous access not denied: '+fn);
}
for(const table of ['store_information_pages','home_product_sections','catalog_categories?select=comparison_enabled']){
 const path='/rest/v1/'+table+(table.includes('?')?'&':'?')+'limit=0';
 const response=await fetch(new URL(path,url),{headers:{apikey:key},signal:AbortSignal.timeout(15000)});
 if(!response.ok||!Array.isArray(await response.json()))throw Error('Preview public read contract missing: '+table);
}
console.log('Verified required preview backend contracts reject anonymous callers and public reads are available');
NODE
      export EXPO_PUBLIC_OVERBACK_ADDRESS_EDIT_ENABLED=true EXPO_PUBLIC_OVERBACK_ADDRESS_DEFAULT_ENABLED=true EXPO_PUBLIC_OVERBACK_NOTIFICATION_CONTROLS_ENABLED=true EXPO_PUBLIC_OVERBACK_REVIEW_CONTROLS_ENABLED=true EXPO_PUBLIC_OVERBACK_SUPPORT_ARCHIVE_ENABLED=true EXPO_PUBLIC_OVERBACK_RECEIPT_REPLACEMENTS_ENABLED=true
      export EXPO_PUBLIC_OVERBACK_ACCOUNT_DELETION_REQUESTS_ENABLED=true EXPO_PUBLIC_OVERBACK_SESSION_LIST_ENABLED=true EXPO_PUBLIC_OVERBACK_LIVE_COUPONS_ENABLED=true EXPO_PUBLIC_OVERBACK_AUTOMATIC_COUPONS_ENABLED=true EXPO_PUBLIC_OVERBACK_REFERRALS_ENABLED=true EXPO_PUBLIC_OVERBACK_EXCHANGES_ENABLED=true EXPO_PUBLIC_OVERBACK_STORE_INFORMATION_ENABLED=true EXPO_PUBLIC_OVERBACK_HOME_SECTIONS_ENABLED=true
      # No SMS, native push or erasure execution activation; no campaign approval or money mutation.
    fi
    if [[ "$name" == "overback-dashboard" ]]; then
      mark "Verify qualified dashboard backend contracts"
      env -u VERCEL_TOKEN node --env-file=.vercel/.env.preview.local --input-type=module <<'NODE'
const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if(!url||!key?.startsWith('sb_publishable_'))throw Error('Missing dashboard preview Supabase configuration');
const uid='00000000-0000-4000-8000-000000000000';
for(const [fn,body] of [
 ['overback_delete_unused_payment_destination',{p_destination:uid}],
 ['overback_delete_inactive_banner',{p_id:uid,p_expected_title:'contract probe'}],
 ['overback_delete_unused_product_draft',{p_id:uid,p_expected_active:false,p_expected_archive:null}],
 ['overback_delete_unused_supplier',{p_id:uid,p_expected_name:'contract probe'}],
 ['overback_return_policy_rows',{p_kind:'all',p_search:'',p_page:0}],
 ['overback_save_return_policy_guarded',{p_kind:'category',p_target:uid,p_allowed:false,p_days:0,p_delivery:false,p_expected:null}],
 ['overback_delete_return_policy',{p_id:uid,p_expected:'2026-12-14T00:00:00Z'}],
 ['overback_inventory_availability',{p_ids:[uid]}],
 ['overback_restore_promotion_draft',{p_campaign:uid,p_expected:{}}],
 ['overback_support_ticket_page',{p_staff:true,p_state:null,p_page:0}],
 ['overback_account_erasure_preflight',{p_actor:uid,p_request:uid}],
 ['overback_account_deletion',{p_action:'list',p_expected_actor:uid,p_request:null,p_page:0}],
 ['overback_coupon_live_ids',{p_ids:[]}],
 ['overback_set_coupon_live',{p_campaign:uid,p_enabled:false,p_expected:{}}],
 ['overback_set_coupon_preview',{p_campaign:uid,p_enabled:false,p_expected:{}}],
 ['overback_referral_summary',{}],
 ['overback_link_exchange',{p_return:uid,p_replacement:uid}],
 ['overback_manage_store_information',{p_actor:uid,p_action:'list',p_slug:null,p_draft:null,p_public:null,p_title:null,p_body:null}],
 ['overback_manage_home_product_sections',{p_actor:uid,p_action:'list',p_slot:null,p_expected:null,p_data:null}]
]){
 const response=await fetch(new URL('/rest/v1/rpc/'+fn,url),{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 const result=await response.json().catch(()=>null);
 if(![401,403].includes(response.status)||result?.code!=='42501')throw Error('Dashboard backend contract missing or anonymous access not denied: '+fn);
}
console.log('Verified dashboard RPC existence and anonymous denial');
NODE
      export OVERBACK_WORKSPACE_CONTRACTS_ENABLED=true OVERBACK_REVIEW_CONTROLS_ENABLED=true OVERBACK_PAYMENT_DESTINATION_DELETE_ENABLED=true OVERBACK_SPECIALIST_ROLES_ENABLED=true OVERBACK_PROMOTION_RESTORE_ENABLED=true
      export OVERBACK_ACCOUNT_DELETION_REQUESTS_ENABLED=true OVERBACK_ERASURE_PREFLIGHT_ENABLED=true OVERBACK_PROMOTIONS_DRAFTS_ENABLED=true OVERBACK_COUPON_PREVIEW_ENABLED=true OVERBACK_LIVE_COUPONS_ENABLED=true OVERBACK_AUTOMATIC_COUPONS_ENABLED=true OVERBACK_GROUP_COUPONS_ENABLED=true OVERBACK_REFERRALS_ENABLED=true OVERBACK_EXCHANGES_ENABLED=true OVERBACK_STORE_INFORMATION_ENABLED=true OVERBACK_HOME_SECTIONS_ENABLED=true OVERBACK_COMPARISON_ENABLED=true
    fi
    # Activate both applications as one reviewed release only after their exact backend passes the read-only gate.
    if [[ "$CATALOG_RELEASE_ENABLED" == true ]]; then
      mark "Verify catalog release contracts $name"
      env -u VERCEL_TOKEN node --env-file=.vercel/.env.preview.local scripts/verify-catalog-preview.mjs "$name"
      if [[ "$name" == "overback-web" ]]; then
        export EXPO_PUBLIC_OVERBACK_CUSTOM_OPTIONS_ENABLED=true EXPO_PUBLIC_OVERBACK_VARIANT_ATTRIBUTES_ENABLED=true EXPO_PUBLIC_OVERBACK_VARIANT_PRESENTATION_ENABLED=true EXPO_PUBLIC_OVERBACK_PRODUCT_INFORMATION_ENABLED=true EXPO_PUBLIC_OVERBACK_HOME_SIGNALS_ENABLED=true EXPO_PUBLIC_OVERBACK_HOME_SECTIONS_V2_ENABLED=true EXPO_PUBLIC_OVERBACK_SEARCH_V2_ENABLED=true EXPO_PUBLIC_OVERBACK_BROWSE_V3_ENABLED=true
      else
        export OVERBACK_PRODUCT_LIFECYCLE_ENABLED=true OVERBACK_PRODUCT_SUMMARY_ENABLED=true OVERBACK_PRODUCT_PRICE_MATRIX_ENABLED=true OVERBACK_PRODUCT_OPTION_BUILDER_ENABLED=true OVERBACK_OPTION_LIFECYCLE_ENABLED=true OVERBACK_CUSTOM_OPTIONS_ENABLED=true OVERBACK_CATEGORY_MANAGEMENT_ENABLED=true OVERBACK_SEARCH_V2_ENABLED=true OVERBACK_VARIANT_ATTRIBUTES_ENABLED=true OVERBACK_VARIANT_PRESENTATION_ENABLED=true OVERBACK_HOME_SECTIONS_V2_ENABLED=true OVERBACK_CATALOG_IMPORT_ENABLED=true OVERBACK_CATALOG_TRANSFER_ENABLED=true OVERBACK_BULK_PRICES_ENABLED=true
      fi
    fi
    # Preview configuration must be supplied in Vercel, not as secret-bearing build context.
    mark "Build $name"
    echo "Building: $name"
    # The approved preview builds expose the isolated, non-data design gallery for QA only.
    env -u VERCEL_TOKEN EXPO_PUBLIC_DESIGN_GALLERY_ENABLED=true NEXT_PUBLIC_OVERBACK_DESIGN_GALLERY_ENABLED=true vercel build
    mark "Deploy $name"
    echo "Deploying prebuilt preview: $name"
    # Build exports are not guaranteed to be available to Next.js server functions.
    # Only reviewed non-secret catalog flags may be explicitly passed to this preview.
    runtime_catalog_args=()
    if [[ "$name" == "overback-dashboard" ]]; then
      for flag in OVERBACK_WORKSPACE_CONTRACTS_ENABLED OVERBACK_REVIEW_CONTROLS_ENABLED OVERBACK_PAYMENT_DESTINATION_DELETE_ENABLED OVERBACK_SPECIALIST_ROLES_ENABLED OVERBACK_PROMOTION_RESTORE_ENABLED OVERBACK_ACCOUNT_DELETION_REQUESTS_ENABLED OVERBACK_ERASURE_PREFLIGHT_ENABLED OVERBACK_PROMOTIONS_DRAFTS_ENABLED OVERBACK_COUPON_PREVIEW_ENABLED OVERBACK_LIVE_COUPONS_ENABLED OVERBACK_AUTOMATIC_COUPONS_ENABLED OVERBACK_GROUP_COUPONS_ENABLED OVERBACK_REFERRALS_ENABLED OVERBACK_EXCHANGES_ENABLED OVERBACK_STORE_INFORMATION_ENABLED OVERBACK_HOME_SECTIONS_ENABLED OVERBACK_COMPARISON_ENABLED; do
        [[ "${!flag}" == true ]]
        runtime_catalog_args+=(--env "$flag=true")
      done
    fi
    if [[ "$name" == "overback-dashboard" && "$CATALOG_RELEASE_ENABLED" == true ]]; then
      for flag in OVERBACK_PRODUCT_LIFECYCLE_ENABLED OVERBACK_PRODUCT_SUMMARY_ENABLED OVERBACK_PRODUCT_PRICE_MATRIX_ENABLED OVERBACK_PRODUCT_OPTION_BUILDER_ENABLED OVERBACK_OPTION_LIFECYCLE_ENABLED OVERBACK_CUSTOM_OPTIONS_ENABLED OVERBACK_CATEGORY_MANAGEMENT_ENABLED OVERBACK_SEARCH_V2_ENABLED OVERBACK_VARIANT_ATTRIBUTES_ENABLED OVERBACK_VARIANT_PRESENTATION_ENABLED OVERBACK_HOME_SECTIONS_V2_ENABLED OVERBACK_CATALOG_IMPORT_ENABLED OVERBACK_CATALOG_TRANSFER_ENABLED OVERBACK_BULK_PRICES_ENABLED; do
        [[ "${!flag}" == true ]]
        runtime_catalog_args+=(--env "$flag=true")
      done
    fi
    url="$(vercel deploy --prebuilt --environment=preview --meta overbackCommit="$EXPECTED_SHA" "${runtime_catalog_args[@]}" --yes)"
    DEPLOYMENT_URL="$url" node -e 'const u=new URL(process.env.DEPLOYMENT_URL);if(u.protocol!=="https:"||u.origin!==process.env.DEPLOYMENT_URL||!u.hostname.endsWith(".vercel.app"))process.exit(1)'
    mark "Verify deployment identity $name"
    DEPLOYMENT_URL="$url" node --input-type=module <<'NODE'
const host=new URL(process.env.DEPLOYMENT_URL).hostname;
const org=process.env.VERCEL_ORG_ID;
const r=await fetch("https://api.vercel.com/v13/deployments/"+encodeURIComponent(host)+"?teamId="+encodeURIComponent(org),{headers:{Authorization:"Bearer "+process.env.VERCEL_TOKEN},redirect:"error",signal:AbortSignal.timeout(20000)});
if(!r.ok)throw Error("Deployment verification HTTP "+r.status);
const d=await r.json();
if((d.projectId??d.project?.id)!==process.env.VERCEL_PROJECT_ID||d.url!==host||!["READY"].includes(d.readyState??d.state))throw Error("Unexpected deployment identity or state");
if(d.target!=null&&d.target!=="preview")throw Error("Unexpected deployment environment; stop and inspect");
if(d.meta?.overbackCommit!==process.env.EXPECTED_SHA)throw Error("Deployment revision metadata mismatch");
console.log("Verified preview environment, identity and commit metadata");
NODE
    printf '%s\n' "$url" > "/tmp/overback-vercel-urls/$name.txt"
    printf '%s: %s\n' "$name" "$url"
  )
}
deploy_one "$OVERBACK_WEB_PROJECT_ID" overback-web
deploy_one "$OVERBACK_DASHBOARD_PROJECT_ID" overback-dashboard

# Keep public prototype URLs stable while retaining the preview environment.
# Only move aliases after BOTH builds have passed exact SHA and readiness checks.
# Refuse a late approval of an obsolete branch revision.
mark "Verify branch and stable alias targets"
test "$(git ls-remote origin refs/heads/feat/03-auth-rbac | cut -f1)" = "$EXPECTED_SHA"
node --input-type=module <<'NODE'
import {readFileSync,writeFileSync} from 'node:fs';
const team=process.env.VERCEL_ORG_ID;
const headers={Authorization:"Bearer "+process.env.VERCEL_TOKEN,"Content-Type":"application/json"};
async function api(path,method="GET",body,allowMissing=false){
 const res=await fetch("https://api.vercel.com"+path+(path.includes("?")?"&":"?")+"teamId="+encodeURIComponent(team),{method,headers,redirect:"error",signal:AbortSignal.timeout(30000),...(body?{body:JSON.stringify(body)}:{})});
 if(allowMissing&&res.status===404)return null;
 if(!res.ok)throw Error("Vercel stable alias "+method+" failed: HTTP "+res.status);
 return res.json();
}
const pairs=[
 {name:"overback-web",project:process.env.OVERBACK_WEB_PROJECT_ID,alias:"overback-web.vercel.app"},
 {name:"overback-dashboard",project:process.env.OVERBACK_DASHBOARD_PROJECT_ID,alias:"overback-dashboard.vercel.app"}
];
for(const p of pairs){
 const url=readFileSync("/tmp/overback-vercel-urls/"+p.name+".txt","utf8").trim(),host=new URL(url).hostname;
 const d=await api("/v13/deployments/"+encodeURIComponent(host));
 if((d.projectId??d.project?.id)!==p.project||d.url!==host||(d.readyState??d.state)!=="READY"||d.meta?.overbackCommit!==process.env.EXPECTED_SHA||(d.target!=null&&d.target!=="preview"))throw Error("Unverified alias target "+p.name);
 p.deployment=d.id;
 const previous=await api("/v4/aliases/"+encodeURIComponent(p.alias),"GET",undefined,true);
 if(previous&&previous.projectId!==p.project)throw Error("Alias belongs to another project: "+p.alias);
}
for(const p of pairs){
 await api("/v2/deployments/"+encodeURIComponent(p.deployment)+"/aliases","POST",{alias:p.alias});
 const actual=await api("/v4/aliases/"+encodeURIComponent(p.alias));
 if(actual.projectId!==p.project||actual.deploymentId!==p.deployment)throw Error("Alias mapping verification failed: "+p.alias);
 writeFileSync("/tmp/overback-vercel-urls/"+p.name+"-stable.txt","https://"+p.alias+"\n");
 console.log("Verified stable URL: https://"+p.alias);
}
NODE

mark "Verified both stable preview aliases"
