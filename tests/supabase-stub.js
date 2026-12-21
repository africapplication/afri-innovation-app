// Faux Supabase pour les tests navigateur (remplace client/assets/vendor/supabase.js dans un bundle de test).
export const createClient=()=>{const c=new Proxy(function(){},{get:(t,k)=>k==='then'?r=>r({data:[],error:null}):c,apply:()=>c});
return {auth:{onAuthStateChange(){},getSession:async()=>({data:{session:null}})},from:()=>c,rpc:()=>c,storage:{from:()=>({getPublicUrl:p=>({data:{publicUrl:p}})})}}}
