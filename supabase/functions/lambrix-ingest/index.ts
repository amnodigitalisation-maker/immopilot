import { createClient } from "npm:@supabase/supabase-js@2.86.0";

const headers = {
  "Access-Control-Allow-Origin": "https://immopilot.amno-digitalisation.workers.dev",
  "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
  "Content-Type": "application/json",
};
const allowedStatuses = new Set(["À vérifier","Active","Introuvable","Retirée","Vendue"]);
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers});
function urlFrom(value:unknown){
  if(typeof value!=="string")return null;
  try{const u=new URL(value.trim());if(!["http:","https:"].includes(u.protocol)||!u.hostname.includes(".")||u.pathname==="/"||/appartement-liste-renovation|\/(?:recherche|search|resultats)(?:\/|$)/i.test(u.pathname))return null;
    for(const k of [...u.searchParams.keys()])if(/^utm_|^(fbclid|gclid)$/i.test(k))u.searchParams.delete(k);
    u.hash="";return u.toString();
  }catch{return null}
}
function normalize(p:Record<string,unknown>){
 const out:Record<string,unknown>={};
 for(const k of ["title","city","description","address","property_type","source_name","dpe"])if(typeof p[k]==="string"&&(p[k] as string).trim())out[k]=(p[k] as string).trim();
 for(const k of ["area","rent_monthly","works_budget","expenses_annual","rooms"])if(p[k]!==null&&p[k]!==undefined&&p[k]!==""&&Number.isFinite(Number(p[k]))&&Number(p[k])>=0)out[k]=Number(p[k]);
 if(Array.isArray(p.images)&&p.images.length)out.images=p.images.filter((v)=>typeof v==="string"&&/^https:\/\//.test(v)).slice(0,8);
 return out;
}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply({error:"POST requis"},405);
 const bearer=req.headers.get("authorization")||"";
 if(!bearer.toLowerCase().startsWith("bearer "))return reply({error:"Authentification requise"},401);
 const supabaseUrl=Deno.env.get("SUPABASE_URL")||"";
 const anonKey=Deno.env.get("SUPABASE_ANON_KEY")||"";
 if(!supabaseUrl||!anonKey)return reply({error:"Configuration Supabase manquante"},503);
 const token=bearer.slice(7).trim();
 const db=createClient(supabaseUrl,anonKey,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error:authError}=await db.auth.getUser(token);
 if(authError||!user)return reply({error:"Session invalide"},401);
 let body:unknown;
 try{body=await req.json()}catch{return reply({error:"JSON invalide"},400)}
 const payload=(body&&typeof body==="object"&&!Array.isArray(body))?body as Record<string,unknown>:{};
 const listings=Array.isArray(body)?body:Array.isArray(payload.properties)?payload.properties:null;
 if(!listings||listings.length>300)return reply({error:"1 à 300 annonces attendues dans properties"},400);
 const counters={created:0,updated:0,unchanged:0,priceChanges:0,rejected:0,failed:0};
 const details:Record<string,unknown>[]=[];
 const run=await db.from("listing_ingestion_runs").insert({owner_id:user.id,source:typeof payload.source==="string"?payload.source.slice(0,90):"veille",total:listings.length}).select("id").single();
 if(run.error)return reply({error:"Création du journal impossible",details:run.error.message},500);
 const now=new Date().toISOString(),seen=new Set<string>();
 for(const record of listings){
  const p=record&&typeof record==="object"&&!Array.isArray(record)?record as Record<string,unknown>:null;
  const sourceUrl=urlFrom(p?.source_url);
  const price=Number(p?.price);
  if(!p||!sourceUrl||seen.has(sourceUrl)||typeof p.title!=="string"||!p.title.trim()||typeof p.city!=="string"||!p.city.trim()||!Number.isFinite(price)||price<=0){counters.rejected++;details.push({url:sourceUrl||null,error:"Données minimales ou URL individuelle manquantes"});continue}
  seen.add(sourceUrl);
  const incoming=normalize(p);
  const existing=await db.from("properties").select("*").eq("owner_id",user.id).eq("source_url",sourceUrl).maybeSingle();
  if(existing.error){counters.failed++;details.push({url:sourceUrl,error:existing.error.message});continue}
  if(existing.data){
   const old=existing.data;
   if(old.notes?.trim())delete incoming.description;
   const update:Record<string,unknown>={};
   for(const [k,v] of Object.entries(incoming))if(JSON.stringify(old[k])!==JSON.stringify(v))update[k]=v;
   const priceChanged=Number(old.price)!==price;
   if(priceChanged){update.price=price;update.last_price_change_at=now}
   if(typeof p.last_checked_at==="string"&&allowedStatuses.has(String(p.listing_status))){update.listing_status=p.listing_status;update.last_checked_at=p.last_checked_at}
   if(!Object.keys(update).length){counters.unchanged++;continue}
   update.updated_at=now;
   const saved=await db.from("properties").update(update).eq("id",old.id).eq("owner_id",user.id).select("id").single();
   if(saved.error){counters.failed++;details.push({url:sourceUrl,error:saved.error.message});continue}
   if(priceChanged){
    const hist=await db.from("price_history").insert({property_id:old.id,owner_id:user.id,price});
    if(hist.error){counters.failed++;details.push({url:sourceUrl,error:"Prix modifié, historique incomplet: "+hist.error.message})}else counters.priceChanges++;
   }
   counters.updated++;
  }else{
   const created=await db.from("properties").insert({...incoming,owner_id:user.id,source_url:sourceUrl,price,strategy:["Locatif","Achat-revente","Patrimonial"].includes(String(p.strategy))?p.strategy:"Locatif",stage:"Découverte",listing_status:"À vérifier",updated_at:now}).select("id").single();
   if(created.error){counters.failed++;details.push({url:sourceUrl,error:created.error.message});continue}
   const hist=await db.from("price_history").insert({property_id:created.data.id,owner_id:user.id,price});
   if(hist.error){counters.failed++;details.push({url:sourceUrl,error:"Annonce créée, historique incomplet: "+hist.error.message})}
   counters.created++;
  }
 }
 const status=counters.failed?"partial":"completed";
 const done=await db.from("listing_ingestion_runs").update({status,finished_at:new Date().toISOString(),created_count:counters.created,updated_count:counters.updated,unchanged_count:counters.unchanged,price_changes:counters.priceChanges,rejected_count:counters.rejected,failed_count:counters.failed,details:details.slice(0,50)}).eq("id",run.data.id).eq("owner_id",user.id);
 return reply({run_id:run.data.id,status,...counters,log_saved:!done.error,details:details.slice(0,20)},counters.failed?207:200);
});