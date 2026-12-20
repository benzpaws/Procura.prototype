import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from './config.js';
export const configured=/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(SUPABASE_URL)&&!SUPABASE_URL.includes('YOUR_')&&!!SUPABASE_PUBLISHABLE_KEY&&!SUPABASE_PUBLISHABLE_KEY.includes('YOUR_');
export let client;
export async function connect(){
 if(!configured)throw Error('Configure your Supabase project in config.js before publishing this version.');
 const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm');
 if(SUPABASE_PUBLISHABLE_KEY.startsWith('sb_secret_'))throw Error('Use a publishable key, not a secret key.');
 if(SUPABASE_PUBLISHABLE_KEY.startsWith('ey')){try{const claims=JSON.parse(atob(SUPABASE_PUBLISHABLE_KEY.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));if(claims.role!=='anon')throw Error('Use an anon key, never a privileged key.')}catch(e){throw Error('Invalid public anon key. Use your project publishable key.');}}
 client=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
 return client;
}
export async function checked(p){const {data,error}=await p;if(error)throw Error(error.message||'Request failed');return data}
export const rpc=(name,args={})=>checked(client.rpc('procura_'+name,args));
export async function loadWorkspace(admin){
 const [profile,settings,rows,suppliers,customers,mail]=await Promise.all([
  rpc('profile',{p:{}}),checked(client.from('procura_settings').select('config').single()),
  checked(client.from('procura_requests').select('id,data').order('created_at',{ascending:false})),
  admin?checked(client.from('procura_suppliers').select('id,data')):[],
  admin?checked(client.from('procura_profiles').select('*').order('created_at',{ascending:false})):[],
  admin?rpc('mail_status'):[]
 ]);
 return {profile:{...profile,type:profile.kind},plan:profile.plan,requests:rows.map(x=>x.data),suppliers:suppliers.map(x=>({...x.data,id:x.id})),settings:settings.config,customers,mail};
}
