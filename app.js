import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';
import { marketPage, attachMarketFilters } from './market.js';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.86.0';
const db=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const $=s=>document.querySelector(s), money=n=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR',maximumFractionDigits:0}).format(Number(n)||0), num=n=>Number(n)||0;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const stages=['Découverte','Présélection','Contact agence','Visite','Négociation','Offre','Compromis','Acquisition','Écarté'];
const tabs=[['catalog','⌕','Analyser les annonces'],['map','◎','Carte des biens'],['pipeline','▦','Sélection des biens'],['simulation','◫','Simulation locative'],['merchant','◇','Simulation achat-revente'],['portfolio','▤','Portefeuille SCI'],['market','◈','Marchés & réglementation'],['criteria','⚙','Critères de veille']];
let editingAsset=null;let session=null,items=[],view='catalog',filter={q:'',strategy:'Toutes',city:'Toutes',sort:'score',min:30000,max:150000,dpe:'Tous',stage:'Tous'},modal=null,editing=null,loading=false;let comparison=new Set();let catalogFiltersOpen=false;let dailySearchCriteria={extra_prompt:'',enabled:true,updated_at:null};
const finance={price:90000,works:9000,fees:8,deposit:30000,rate:3.5,years:25,rent:650,occupancy:95,charges:1450,insurance:0.25,amort:2200,tax:15};
const merchant={price:85000,fees:8,works:20000,holding:4000,sale:145000,saleFees:5,tax:25,months:9,targetMargin:20};
let settings={target:220000,monthly:6000};let priceHistory={},importReport=null,ingestionRuns=[],saleComparables={},workItems={},rentalScenarios={},riskReviews={},portfolioAssets=[],decisionLogs={},familyShares=[],bankDossiers={};const listingStatuses=['À vérifier','Active','Introuvable','Retirée','Vendue'];
function workspaceOwner(){return familyShares.find(x=>x.member_id===session?.user?.id)?.owner_id||session?.user?.id}
function canManage(p){return !!p&&p.owner_id===workspaceOwner()}
function notify(msg){document.querySelector('.toast')?.remove();const d=document.createElement('div');d.className='toast';d.textContent=msg;document.body.appendChild(d);setTimeout(()=>d.remove(),4000)}
function field(label,key,v,type='number',step='1'){return `<label class="field">${label}<input data-f="${key}" type="${type}" step="${step}" value="${esc(v??'')}"></label>`}
function pick(label,key,options,value){return `<label class="field">${label}<select data-f="${key}">${options.map(s=>`<option value="${esc(s)}" ${s===value?'selected':''}>${esc(s)}</option>`).join('')}</select></label>`}
function calcFinance(v){let total=num(v.price)*(1+num(v.fees)/100)+num(v.works),loan=Math.max(0,total-num(v.deposit)),r=num(v.rate)/1200,n=Math.max(1,num(v.years)*12),p=loan*(r? r/(1-(1+r)**-n):1/n),insurance=loan*num(v.insurance)/1200,capital=loan,interest=0;for(let i=0;i<Math.min(n,12);i++){const ii=capital*r;interest+=ii;capital-=p-ii}const receipts=num(v.rent)*12*Math.max(0,Math.min(num(v.occupancy),100))/100,taxbase=receipts-num(v.charges)-interest-insurance*12-num(v.amort),tax=Math.max(0,taxbase)*num(v.tax)/100,cf=receipts-num(v.charges)-(p+insurance)*12-tax;return {total,loan,p,insurance,receipts,interest,taxbase,tax,cf,capitalRepaid:loan-capital,gross:total?num(v.rent)*12/total*100:0}}
function merchantFrom(p){merchant.price=num(p.price);merchant.works=num(p.works_budget);view='merchant';modal=null;render()}
function financeFrom(p){finance.price=num(p.price);finance.works=num(p.works_budget);finance.rent=num(p.rent_monthly);finance.charges=num(p.expenses_annual)||1450;view='simulation';modal=null;render()}
function metric(label,value,hint=''){return `<div class="metric"><div class="label">${label}</div><div class="value">${value}</div><div class="hint">${hint}</div></div>`}
function grossYield(p){const total=num(p.price)*1.08+num(p.works_budget);return p.rent_monthly&&total?100*num(p.rent_monthly)*12/total:null}

const SCORE_ASSUMPTIONS={deposit:30000,rate:3.5,years:25,occupancy:95,annualChargesIfUnknown:1450,insurance:0.25,amort:2200,tax:15,fees:8};
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const hasValue=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v));
function evalFinance(p,price){
 if(!hasValue(p.rent_monthly)||num(p.rent_monthly)<=0)return null;
 return calcFinance({...SCORE_ASSUMPTIONS,price,works:num(p.works_budget),rent:num(p.rent_monthly),charges:hasValue(p.expenses_annual)&&num(p.expenses_annual)>0?num(p.expenses_annual):SCORE_ASSUMPTIONS.annualChargesIfUnknown});
}
function reliabilityScore(p){
 const direct=/^https?:\/\/.+/i.test(p.source_url||'')&&!/castorus/i.test(p.source_url||'');
 let parts=[
 ['Annonce individuelle renseignée',direct?20:0],
 ['Comparables de vente documentés',num(p.market_price_sqm)>0&&p.market_evidence?.trim()?20:0],
 ['Chiffrage des travaux justifié',hasValue(p.works_budget)&&p.works_evidence?.trim()?20:0],
 ['Revenus ou revente justifiés',(num(p.rent_monthly)>0&&p.rent_evidence?.trim())||(num(p.resale_estimate)>0&&p.resale_evidence?.trim())?20:0],
 ['DPE, charges et contraintes vérifiés',p.dpe&&num(p.expenses_annual)>0&&p.legal_evidence?.trim()?20:0]
 ];
 return {value:parts.reduce((a,x)=>a+x[1],0),parts};
}
function propertyScores(p){
 const price=num(p.price),area=num(p.area),cost=price*1.08+num(p.works_budget);
 const rel=reliabilityScore(p);
 const rental=evalFinance(p,price);
 let loc=null,locParts=[],targetLoc=null;
 if(rental&&price>0){
  const cash=30*clamp((rental.cf+3600)/6000);
  const gross=20*clamp((rental.gross-3)/6);
  const discount=price>0&&area>0&&num(p.market_price_sqm)>0?15*clamp((num(p.market_price_sqm)/(price/area)-1)/0.25):null;
  const demand=p.demand_evidence?.trim()?8:null;
  const value=cost>0&&num(p.resale_estimate)>0?10*clamp(((num(p.resale_estimate)-cost)/cost)/0.30):null;
  const risk=p.dpe?({'A':10,'B':10,'C':9,'D':7,'E':4,'F':0,'G':0}[String(p.dpe).toUpperCase()]??0):null;
  locParts=[['Cash-flow après crédit et IS (hypothétique)',cash,30],['Rentabilité brute / coût estimé',gross,20],['Décote locale documentée',discount,15],['Demande locative étudiée',demand,15],['Potentiel de valorisation étayé',value,10],['Risques énergétiques (DPE)',risk,10]];
  loc=Math.round(locParts.reduce((a,x)=>a+(x[1]||0),0));
  const cfAt=buy=>evalFinance(p,buy)?.cf??-1e9;
  if(cfAt(0)>=0){
   let lo=0,hi=Math.max(price*3,30000);
   for(let i=0;i<42;i++){const m=(lo+hi)/2;if(cfAt(m)>=0)lo=m;else hi=m}
   targetLoc=Math.round(lo/100)*100;
  }
 }
 let flip=null,flipParts=[],targetFlip=null;
 if(price>0&&num(p.resale_estimate)>0){
  const inputs={price,works:num(p.works_budget),fees:8,holding:5000,sale:num(p.resale_estimate),saleFees:5,tax:25,months:9,targetMargin:20};
  const r=calcMerchant(inputs),netPct=r.returnPct??-100;
  const margin=30*clamp(netPct/20);
  const discount=area>0&&num(p.market_price_sqm)>0?25*clamp((num(p.market_price_sqm)/(price/area)-1)/0.25):null;
  const potential=20*clamp((num(p.resale_estimate)-price*1.08-num(p.works_budget)-5000)/Math.max(price,1)/0.35);
  const liquidity=p.resale_evidence?.trim()?10:null;
  const risk=p.legal_evidence?.trim()?8:null;
  flipParts=[['Marge nette simplifiée',margin,30],['Décote constatée',discount,25],['Valorisation travaux et revente',potential,20],['Liquidité du marché (comparables)',liquidity,15],['Risques opérationnels documentés',risk,10]];
  flip=Math.round(flipParts.reduce((a,x)=>a+(x[1]||0),0));
  const saleNet=num(p.resale_estimate)*0.95;
  const costMax=saleNet/(1+0.20/0.75);
  const candidate=(costMax-num(p.works_budget)-5000)/1.08;
  targetFlip=Number.isFinite(candidate)&&candidate>0?Math.round(candidate/100)*100:null;
 }
 return {loc,flip,reliability:rel.value,relParts:rel.parts,locParts,flipParts,targetLoc,targetFlip,cashflow:rental?.cf??null};
}
function scoreSummary(p){
 const s=propertyScores(p);
 const badge=(name,value)=>'<span class="tag" style="font-size:11px">'+esc(name)+' : <b>'+(value==null?'À documenter':value+'/100')+'</b></span>';
 return '<div class="toolbar" style="gap:6px;flex-wrap:wrap;margin-top:8px">'+badge('Locatif',s.loc)+badge('Achat-revente',s.flip)+badge('Fiabilité',s.reliability)+'</div>';
}
function scoreDetail(p){
 const s=propertyScores(p),line=arr=>arr.map(x=>'<div class="result"><span>'+esc(x[0])+' (/'+x[2]+')</span><b>'+(x[1]===null?'Non documenté':Math.round(x[1])+' pts')+'</b></div>').join('');
 const reliab=s.relParts.map(x=>'<div class="result"><span>'+esc(x[0])+'</span><b>'+x[1]+'/20</b></div>').join('');
 const valid=s.reliability>=70?'Données suffisamment étayées pour une première décision, sous réserve de vérification.':'Fiabilité inférieure à 70/100 : aucun score financier ne doit être considéré comme validé.';
 const offer=(name,target)=>'<div class="result"><span>'+name+'</span><b>'+(target==null?'À documenter':money(target)+(target<num(p.price)?' · négociation '+money(num(p.price)-target):' · prix affiché compatible avec la cible'))+'</b></div>';
 const targets='<div class="results">'+offer('Offre maximale locative (cash-flow ≥ 0)',s.targetLoc)+offer('Offre maximale achat-revente (marge nette cible 20 %)',s.targetFlip)+'</div><p class="soft">Ces prix sont des plafonds sous hypothèses de simulation, non des estimations de valeur de marché. Un plafond supérieur au prix demandé ne démontre pas une décote.</p>';
 return '<div class="panel"><h3>Scoring d’investissement — règles transparentes</h3>'+scoreSummary(p)+'<p class="notice">'+valid+' Les notes sont des scores prudents avec zéro point attribué aux critères non documentés, pas des expertises ni des probabilités. Elles sont recalculées depuis les informations de la fiche.</p><h4>Locatif SCI à l’IS</h4>'+(s.loc===null?'<p>Non calculable : prix et loyer mensuel nécessaires.</p>':'<div class="results">'+line(s.locParts)+'</div>')+'<h4>Achat-revente</h4>'+(s.flip===null?'<p>Non calculable : renseigner un prix de revente envisageable et sa source.</p>':'<div class="results">'+line(s.flipParts)+'</div>')+'<h4>Fiabilité des données</h4><div class="results">'+reliab+'</div><h4>Prix d’acquisition cible</h4>'+targets+'<p class="footer-note">Hypothèses communes au classement locatif : apport 30 000 €, crédit 25 ans à 3,5 %, occupation 95 %, frais 8 %, assurance 0,25 %, IS simplifié 15 %, amortissement 2 200 €/an, charges de 1 450 €/an si absentes. Achat-revente : 8 % frais, 5 000 € portage, 5 % commercialisation, impôt théorique 25 %, hors régime de TVA immobilière. Les hypothèses ne constituent pas des devis ni des comparables vérifiés.</p></div>';
}

function listingInfo(p){
 const status=listingStatuses.includes(p.listing_status)?p.listing_status:'À vérifier';
 const hist=priceHistory[p.id]||[];
 const prices=hist.map(h=>num(h.price));
 const delta=prices.length>1?prices[prices.length-1]-prices[prices.length-2]:null;
 const trend=delta===null?'':delta<0?' ↓ '+money(Math.abs(delta)):delta>0?' ↑ '+money(delta):'';
 const checked=p.last_checked_at?' · vérifié le '+new Date(p.last_checked_at).toLocaleDateString('fr-FR'):' · disponibilité non reconfirmée';
 const color=delta<0?'#137353':delta>0?'#a65b29':'inherit';
 return '<div class="soft" style="font-size:12px;margin:6px 0">Annonce : <strong>'+esc(status)+'</strong>'+esc(checked)+' <span style="color:'+color+';font-weight:700">'+esc(trend)+'</span></div>';
}
function individualLink(value){
 if(typeof value!=='string')return null;
 try{const u=new URL(value.trim());if(!['https:','http:'].includes(u.protocol)||!u.hostname.includes('.'))return null;
 if(u.pathname==='/'||/appartement-liste-renovation|\/(?:recherche|search|resultats)(?:\/|$)/i.test(u.pathname))return null;
 [...u.searchParams.keys()].forEach(k=>{if(/^utm_|^(fbclid|gclid)$/i.test(k))u.searchParams.delete(k)});
 u.hash='';return u.toString();}catch{return null}
}

function comparableAnalysis(p){
 const d=(saleComparables[p.id]||[]).filter(c=>{
   const age=(Date.now()-new Date(c.sold_at).getTime())/86400000;
   const goodType=String(c.property_type||'Appartement').toLowerCase()===String(p.property_type||'Appartement').toLowerCase();
   return age>=0&&age<=1096&&goodType&&String(c.city).trim().toLowerCase()===String(p.city).trim().toLowerCase()&&num(c.area)>0&&num(p.area)>0&&num(c.area)>=num(p.area)*0.6&&num(c.area)<=num(p.area)*1.4&&num(c.sale_price)>0;
 });
 const vals=d.map(c=>num(c.sale_price)/num(c.area)).sort((a,b)=>a-b);
 if(vals.length<3)return {ready:false,matched:d,total:(saleComparables[p.id]||[]).length,reason:'Au moins trois ventes récentes, de la même commune et du même type, avec une surface de ±40 %, sont nécessaires.'};
 const median=vals.length%2?vals[(vals.length-1)/2]:(vals[vals.length/2-1]+vals[vals.length/2])/2;
 const low=vals[Math.floor((vals.length-1)*0.25)],high=vals[Math.ceil((vals.length-1)*0.75)];
 return {ready:true,matched:d,total:(saleComparables[p.id]||[]).length,median,low,high,estimate:median*num(p.area),min:low*num(p.area),max:high*num(p.area)};
}
function comparablePanel(p){
 const comp=saleComparables[p.id]||[],a=comparableAnalysis(p);
 const trs=comp.map(c=>'<div class="result"><span>'+esc(c.sold_at)+' · '+esc(c.city)+(c.district?' / '+esc(c.district):'')+' · '+esc(c.property_type)+' · '+esc(c.area)+' m² · '+esc(c.source_name)+'</span><b>'+money(c.sale_price)+' ('+money(num(c.sale_price)/num(c.area))+'/m²) <a href="'+esc(c.source_url)+'" target="_blank" rel="noopener noreferrer">Source ↗</a> <button type="button" class="btn tiny warn" data-action="removecomp" data-id="'+esc(c.id)+'">Retirer</button></b></div>').join('');
 const result=a.ready?'<div class="grid metrics">'+metric('Médiane des ventes retenues',money(a.median)+'/m²',a.matched.length+' comparables')+metric('Valorisation indicative',money(a.estimate),'Surface × médiane, avant ajustement état/travaux')+metric('Fourchette interquartile',money(a.min)+' – '+money(a.max),'Dispersion indicative, pas un intervalle de confiance')+'</div><p class="notice">Cette valorisation n’est pas automatiquement un prix de revente après rénovation. Contrôler emplacement précis, étage, copropriété, état, annexes et transactions multi-lots.</p><button class="btn" type="button" data-action="applycomp" data-id="'+esc(p.id)+'">Reporter la médiane dans « Prix marché / m² »</button>':'<div class="notice">'+esc(a.reason)+' Comparables actuellement admissibles : '+a.matched.length+'.</div>';
 return '<div class="panel"><h3>Comparables de ventes — V2.1</h3><p class="soft">Source : ventes DVF ou références documentées. Ces données sont renseignées manuellement : ne pas confondre une saisie et une vente vérifiée automatiquement.</p><div class="toolbar"><a class="btn" href="https://explore.data.gouv.fr/fr/immobilier" target="_blank" rel="noopener noreferrer">Consulter les ventes DVF officielles ↗</a></div>'+result+'<h4>Ventes comparables enregistrées ('+comp.length+')</h4><div class="results">'+(trs||'<p class="soft">Aucune vente de référence.</p>')+'</div><h4>Ajouter une vente de référence</h4><form id="comparableForm" data-property-id="'+esc(p.id)+'"><div class="fields"><label class="field">Date de vente<input name="sold_at" type="date" required max="'+new Date().toISOString().slice(0,10)+'"></label><label class="field">Commune<input name="city" type="text" required value="'+esc(p.city)+'"></label><label class="field">Quartier<input name="district" type="text"></label><label class="field">Type<select name="property_type"><option '+(p.property_type==='Maison'?'selected':'')+'>Maison</option><option '+(p.property_type!=='Maison'?'selected':'')+'>Appartement</option></select></label><label class="field">Surface (m²)<input name="area" type="number" step="0.01" min="1" required></label><label class="field">Prix de vente (€)<input name="sale_price" type="number" min="1" required></label><label class="field">Source (ex. DVF)<input name="source_name" type="text" required></label><label class="field">Lien direct de la source<input name="source_url" type="url" required placeholder="https://..."></label></div><label class="field">Description / limites de comparabilité<textarea name="description" rows="2"></textarea></label><button class="btn primary" type="submit">Enregistrer cette vente</button></form></div>';
}


const workCategories=['Électricité','Plomberie','Cuisine','Salle d’eau','Isolation / énergie','Menuiseries','Revêtements','Copropriété','Autres'];
const rentalTypes=['Nue','Meublée longue durée','Colocation','Courte durée','Étudiant + été'];
function worksAnalysis(p){
 const lines=workItems[p.id]||[],sum=lines.reduce((acc,x)=>acc+num(x.amount),0);
 return {lines,sum,provision:Math.round(sum*0.10),total:Math.round(sum*1.10)};
}
function worksPanel(p){
 const a=worksAnalysis(p);
 const lines=a.lines.map(x=>'<div class="result"><span>'+esc(x.category)+(x.description?' · '+esc(x.description):'')+(x.source?' · source : '+esc(x.source):'')+'</span><b>'+money(x.amount)+' <button type="button" class="btn tiny warn" data-action="remove-work" data-id="'+esc(x.id)+'">Retirer</button></b></div>').join('');
 return '<div class="panel"><h3>Budget travaux détaillé</h3><div class="grid metrics">'+metric('Postes chiffrés',money(a.sum),a.lines.length+' poste(s)')+metric('Provision imprévus 10 %',money(a.provision),'Hypothèse modifiable dans une évolution ultérieure')+metric('Budget détaillé + imprévus',a.lines.length?money(a.total):'À documenter','Budget distinct du montant déjà saisi dans la fiche')+'</div><div class="results">'+(lines||'<p class="soft">Aucun devis ou poste chiffré. Le budget travaux initial de la fiche reste inchangé.</p>')+'</div><form id="workForm" data-property-id="'+esc(p.id)+'"><div class="fields"><label class="field">Poste<select name="category">'+workCategories.map(x=>'<option>'+esc(x)+'</option>').join('')+'</select></label><label class="field">Montant TTC (€)<input name="amount" type="number" step="1" min="0" required></label><label class="field">Description<input name="description" placeholder="Détail des travaux"></label><label class="field">Devis / source<input name="source" placeholder="Entreprise, devis daté…"></label></div><button class="btn primary" type="submit">Ajouter le poste</button></form>'+(a.lines.length?'<div class="toolbar" style="margin-top:12px"><button class="btn" type="button" data-action="apply-works" data-id="'+esc(p.id)+'">Utiliser '+money(a.total)+' dans la fiche</button></div><p class="soft">Action volontaire : remplace le budget global de travaux seulement après confirmation.</p>':'')+'</div>';
}
function rentalComputed(p,r){
 const occupancy=r.occupancy_pct==null?null:clamp(num(r.occupancy_pct),0,100)/100;
 if(occupancy===null)return null;
 const potential=num(r.annual_revenue),effective=potential*occupancy,management=effective*num(r.management_fee_pct)/100,annualCosts=num(r.annual_operating_costs)+management;
 const work=workItems[p.id]?.length?worksAnalysis(p).total:num(p.works_budget);
 const base=calcFinance({...finance,price:num(p.price),works:work,rent:effective/12,occupancy:100,charges:annualCosts});
 return {effective,management,annualCosts,netOperating:effective-annualCosts,cf:base.cf,cfMonthly:base.cf/12,works:work,total:base.total};
}
function rentalPanel(p){
 const list=rentalScenarios[p.id]||[];
 const entries=list.map(r=>({r,result:rentalComputed(p,r)}));
 const table=entries.length?'<div style="overflow-x:auto"><table class="compare-table"><thead><tr><th>Stratégie</th><th>CA potentiel annuel</th><th>Occupation</th><th>CA encaissé</th><th>Charges + gestion</th><th>Résultat d’exploitation</th><th>Cash-flow mensuel indicatif SCI IS</th><th></th></tr></thead><tbody>'+entries.map(({r,result})=>'<tr><td>'+esc(r.scenario_type)+'</td><td>'+money(r.annual_revenue)+'</td><td>'+(r.occupancy_pct===null?'À renseigner':esc(r.occupancy_pct)+' %')+'</td><td>'+(result?money(result.effective):'—')+'</td><td>'+(result?money(result.annualCosts):'—')+'</td><td>'+(result?money(result.netOperating):'—')+'</td><td>'+(result?money(result.cfMonthly):'Non calculable')+'</td><td><button class="btn tiny warn" type="button" data-action="remove-rental" data-id="'+esc(r.id)+'">Retirer</button></td></tr>').join('')+'</tbody></table></div>':'<p class="soft">Aucun scénario chiffré. Aucun loyer ou rendement n’est présumé.</p>';
 return '<div class="panel"><h3>Comparer les stratégies locatives</h3><p class="notice">Saisis un chiffre d’affaires annuel potentiel à 100 % d’occupation, un taux d’occupation prévisionnel justifié, les coûts annuels hors gestion et les honoraires de gestion. En location courte durée, le chiffre d’affaires potentiel peut être estimé à partir du tarif × 365 nuits, puis ajusté par le taux d’occupation. La rentabilité SCI à l’IS est une simplification : fiscalité propre à la location, TVA, CFE, taxe de séjour et règles locales à vérifier.</p>'+table+'<form id="rentalScenarioForm" data-property-id="'+esc(p.id)+'"><div class="fields"><label class="field">Stratégie<select name="scenario_type">'+rentalTypes.map(x=>'<option>'+esc(x)+'</option>').join('')+'</select></label><label class="field">CA annuel potentiel, 100 % d’occupation (€)<input name="annual_revenue" type="number" min="0" step="1" required></label><label class="field">Occupation prévisionnelle (%)<input name="occupancy_pct" type="number" min="0" max="100" step="0.5" required></label><label class="field">Coûts fixes + exploitation annuels (€)<input name="annual_operating_costs" type="number" min="0" step="1" required></label><label class="field">Gestion (% du CA encaissé)<input name="management_fee_pct" type="number" min="0" max="100" step="0.5" value="0" required></label></div><label class="field">Hypothèses / sources<textarea name="assumptions" rows="2" placeholder="Justifier les tarifs, le taux de remplissage et les charges"></textarea></label><button class="btn primary" type="submit">Enregistrer le scénario</button></form><p class="footer-note">Comparaison première année avec financement standard 25 ans à 3,5 %, apport 30 000 €, frais d’acquisition 8 %, IS simplifié. Les charges doivent inclure copropriété, taxe foncière, assurances, entretien et coûts de mise en location pertinents. Pas de validation réglementaire Airbnb implicite.</p></div>';
}


const riskCategories=['Risques naturels et technologiques','Énergie / DPE','Urbanisme','Copropriété','Location courte durée'];
const riskAssessments=['À vérifier','Conforme selon justificatif','Vigilance','Risque identifié'];
function validCoords(p){return p.latitude!==null&&p.latitude!==undefined&&p.longitude!==null&&p.longitude!==undefined&&Number.isFinite(Number(p.latitude))&&Number.isFinite(Number(p.longitude))&&Math.abs(Number(p.latitude))<=90&&Math.abs(Number(p.longitude))<=180}
function riskPanel(p){
 const arr=riskReviews[p.id]||[],reviews=new Map(arr.map(r=>[r.category,r]));
 const unknown=riskCategories.filter(c=>!reviews.has(c)||reviews.get(c).assessment==='À vérifier').length;
 const rows=riskCategories.map(cat=>{
 const v=reviews.get(cat),status=v?.assessment||'À vérifier';
 return '<div class="result"><span><strong>'+esc(cat)+'</strong><br><span class="soft">'+esc(v?.finding||'Aucune vérification enregistrée')+'</span></span><b>'+esc(status)+(v?.source_url&&/^https?:\/\//i.test(v.source_url)?' · <a target="_blank" rel="noopener noreferrer" href="'+esc(v.source_url)+'">Justificatif ↗</a>':'')+'</b></div>';
 }).join('');
 const q=encodeURIComponent([p.address,p.city].filter(Boolean).join(', ')+', France');
 return '<div class="panel"><h3>Diagnostic immobilier et risques — V2.2b</h3><div class="notice">'+unknown+' catégorie(s) à vérifier sur 5. Aucun statut « conforme » ne vaut audit réglementaire : il faut une preuve datée et propre à cette adresse.</div><div class="toolbar"><a class="btn" target="_blank" rel="noopener noreferrer" href="https://errial.georisques.gouv.fr/">État des risques Géorisques ↗</a><a class="btn" target="_blank" rel="noopener noreferrer" href="https://observatoire-dpe-audit.ademe.fr/">Observatoire DPE ADEME ↗</a><a class="btn" target="_blank" rel="noopener noreferrer" href="https://www.geoportail-urbanisme.gouv.fr/">Géoportail urbanisme ↗</a><a class="btn" target="_blank" rel="noopener noreferrer" href="https://www.openstreetmap.org/search?query='+q+'">Rechercher l’adresse sur OSM ↗</a></div><div class="results">'+rows+'</div><h4>Documenter un risque</h4><form id="riskReviewForm" data-property-id="'+esc(p.id)+'"><div class="fields"><label class="field">Catégorie<select name="category">'+riskCategories.map(x=>'<option>'+esc(x)+'</option>').join('')+'</select></label><label class="field">Évaluation<select name="assessment">'+riskAssessments.map(x=>'<option>'+esc(x)+'</option>').join('')+'</select></label><label class="field">Lien justificatif<input name="source_url" type="url" placeholder="https://..."></label></div><label class="field">Constat et date du document<textarea name="finding" rows="2" required placeholder="DPE n°, arrêté, ERP, règlement de copropriété, mairie…"></textarea></label><button class="btn primary" type="submit">Enregistrer la vérification</button></form></div>';
}
function mapPage(){
 const places=items.filter(validCoords),missing=items.filter(p=>!validCoords(p));
 return '<div class="panel"><div class="section-title"><h2>Carte géographique des opportunités</h2><span class="tag">'+places.length+' géolocalisé(s) / '+items.length+'</span></div><div class="toolbar" style="margin-bottom:12px"><button class="btn primary" type="button" data-action="geocode" '+(geocodeRunning?'disabled':'')+'>'+(geocodeRunning?'Géolocalisation en cours…':'Géolocaliser les annonces automatiquement')+'</button><span class="soft">IGN Géoplateforme · géocodage par adresse ou quartier · contrôle de précision</span></div><p class="notice">Les fiches avec coordonnées vérifiées sont pointées précisément. Les autres peuvent apparaître sous forme de cercles de secteur communal approximatif, sans localisation exacte. Aucun centre-ville ne vaut une adresse vérifiée. Fond OpenStreetMap.</p><div id="lambrixMap" style="height:480px;max-width:100%;border-radius:12px;background:#dfece6;overflow:hidden" role="region" aria-label="Carte interactive des biens immobiliers"></div></div><div class="panel"><h3>Biens sans coordonnées vérifiées ('+missing.length+')</h3>'+(missing.length?'<div class="results">'+missing.map(p=>'<div class="result"><span>'+esc(p.city)+' · '+esc(p.title)+'</span><button class="btn tiny" data-action="edit" data-id="'+esc(p.id)+'">Compléter l’adresse et les coordonnées</button></div>').join('')+'</div>':'<p class="soft">Toutes les fiches sont géolocalisées.</p>')+'</div>';
}
let mapLibPromise=null,geocodeRunning=false,geocodeTried=false;
async function runGeocode(){
 if(geocodeRunning||!session?.access_token)return;
 geocodeRunning=true;render();
 try{
  const {data,error}=await db.functions.invoke('lambrix-geocode',{body:{limit:25}});
  if(error)throw Error(error.message||'Service de géocodage indisponible');
  if(data?.error)throw Error(data.error);
  await load();
  notify('IGN : '+num(data.located)+' géolocalisés, '+num(data.approximate)+' approximatifs, '+num(data.unmatched)+' non trouvés, '+num(data.failed)+' erreurs.');
 }catch(e){notify('Géolocalisation indisponible : '+(e.message||e))}
 finally{geocodeRunning=false;render()}
}

function prepareMap(){
 if(view!=='map'||!session)return;
 const target=document.getElementById('lambrixMap');if(!target)return;
 if(!mapLibPromise)mapLibPromise=import('https://esm.sh/leaflet@1.9.4').then(x=>x.default||x).catch(e=>{mapLibPromise=null;throw e});
 mapLibPromise.then(L=>{
  if(view!=='map'||target!==document.getElementById('lambrixMap'))return;
  const map=L.map(target).setView([46.6,-1.2],7);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© OpenStreetMap contributors',maxZoom:19}).addTo(map);
  const pts=[], cityCentres={
   'nantes':[47.2184,-1.5536],'reze':[47.1904,-1.5694],
   'angers':[47.4784,-0.5632],'la roche sur yon':[46.6715,-1.4268]
  };
  const clean=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[-’']/g,' ').replace(/\s+/g,' ').trim();
  const grouped=new Map();
  for(const p of items){
   if(validCoords(p)){
    const pos=[num(p.latitude),num(p.longitude)],precision=String(p.geo_precision||'Non certifiée');const marker=L.marker(pos,{opacity:precision==='Adresse vérifiée'?1:0.72}).addTo(map);
    const node=document.createElement('div');node.textContent=p.title+' — '+p.city+' — '+money(p.price)+' · '+precision;
    const btn=document.createElement('button');btn.className='btn tiny';btn.textContent='Ouvrir la fiche';btn.onclick=()=>{editing=items.find(x=>x.id===p.id);modal='detail';render()};
    node.appendChild(document.createElement('div'));node.appendChild(btn);marker.bindPopup(node);pts.push(pos);
   }else{
    const key=clean(p.city),centre=cityCentres[key];
    if(centre)(grouped.get(key)||grouped.set(key,[]).get(key)).push(p);
   }
  }
  for(const [city,list] of grouped){
   const centre=cityCentres[city],circle=L.circle(centre,{radius:1750,color:'#b97724',weight:2,fillOpacity:0.11}).addTo(map);
   const node=document.createElement('div');node.textContent=list.length+' bien(s) à '+list[0].city+' — secteur communal approximatif, aucune adresse géolocalisée.';
   const names=document.createElement('div');names.textContent=list.slice(0,5).map(p=>p.title+' ('+money(p.price)+')').join(' ; ');
   node.appendChild(names);circle.bindPopup(node);pts.push(centre);
  }
  if(pts.length>1)map.fitBounds(pts,{padding:[30,30],maxZoom:12});
  else if(pts.length===1)map.setView(pts[0],12);
  setTimeout(()=>{if(target.isConnected)map.invalidateSize()},150);
 }).catch(()=>{if(target.isConnected)target.textContent='Carte indisponible : vérifiez la connexion Internet ou le chargement de Leaflet.'});
}


function familyPanel(){
 const own=familyShares.filter(s=>s.owner_id===session.user.id),shared=familyShares.filter(s=>s.member_id===session.user.id);
 const members=own.map(s=>'<div class="result"><span>Compte autorisé : '+esc(s.member_id.slice(0,8))+'… · gestion collaborative des annonces, sélections et portefeuille</span><button class="btn tiny warn" data-action="revoke-family" data-id="'+esc(s.member_id)+'">Révoquer</button></div>').join('');
 const incoming=shared.map(s=>'<div class="result"><span>Espace immobilier collaboratif partagé avec ton compte</span><b>'+esc(s.owner_id.slice(0,8))+'…</b></div>').join('');
 return '<div class="panel"><h2>Partage familial sécurisé</h2><p class="notice">Les comptes autorisés partagent les mêmes fiches, sélections, simulations et portefeuille. Chacun peut modifier les données de cet espace familial. Le compte invité doit déjà exister et avoir confirmé son e-mail. Révocation possible à tout moment.</p><form id="familyInviteForm"><div class="fields"><label class="field">E-mail du compte à autoriser<input type="email" name="email" required placeholder="adresse du membre déjà inscrit"></label></div><button class="btn primary" type="submit">Autoriser ce compte</button></form><div class="results">'+(members||'<p class="soft">Aucun compte invité depuis cet espace.</p>')+incoming+'</div></div>';
}

let chatChannel=null,chatOpenProperty=null,chatMessages=[],chatBusy=false;
let projectedAcquisition=null;
function chatPanel(p){
 const entries=chatOpenProperty===p.id?chatMessages:[];
 const html=entries.map(m=>'<div class="chat-bubble '+(m.author_id===session.user.id?'mine':'')+'"><div class="soft" style="font-size:11px">'+(m.author_id===session.user.id?'Moi':'Membre '+esc(m.author_id.slice(0,8)))+' · '+esc(new Date(m.created_at).toLocaleString('fr-FR'))+'</div><div style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(m.body)+'</div></div>').join('');
 return '<div class="panel" id="chat-panel"><div class="section-title"><h3>Discussion sur ce bien</h3><span class="soft">Messages privés entre comptes autorisés</span></div><div id="chat-messages" class="chat-messages" aria-live="polite">'+(html||'<p class="soft">Pas encore de message. Utilise cette discussion pour confronter tes analyses et préparer une décision.</p>')+'</div><form id="chatForm" data-property-id="'+esc(p.id)+'"><div class="field"><label for="chat-body">Votre message</label><textarea id="chat-body" name="body" minlength="1" maxlength="2000" rows="2" required placeholder="Question sur le DPE, marge envisageable, retour de visite…"></textarea></div><div class="toolbar" style="justify-content:flex-end;margin-top:8px"><button class="btn" type="button" data-action="chat-refresh" data-id="'+esc(p.id)+'">Actualiser</button><button class="btn primary" type="submit" '+(chatBusy?'disabled':'')+'>Envoyer</button></div></form><p class="soft">Messages conservés sur ce bien ; aucun accès en dehors du propriétaire et des utilisateurs invités. Pas de suppression ni modification des messages envoyés.</p></div>';
}
async function refreshChat(id){
 if(!session||!id||modal!=='detail'||editing?.id!==id)return;
 const {data,error}=await db.from('property_chat_messages').select('id,property_id,author_id,body,created_at').eq('property_id',id).order('created_at',{ascending:false}).limit(150);
 if(error){notify('Chat indisponible : '+error.message);return}
 chatMessages=(data||[]).reverse();chatOpenProperty=id;
 const node=document.getElementById('chat-panel');
 const p=items.find(x=>x.id===id);
 if(node&&p){const replacement=document.createElement('div');replacement.innerHTML=chatPanel(p);node.replaceWith(replacement.firstElementChild);document.getElementById('chat-messages')?.scrollTo(0,999999)}
}
async function openPropertyChat(id){
 if(chatChannel){await db.removeChannel(chatChannel);chatChannel=null}
 chatOpenProperty=id;chatMessages=[];
 const p=items.find(x=>x.id===id);if(!p)return;
 await refreshChat(id);
 if(modal!=='detail'||editing?.id!==id)return;
 chatChannel=db.channel('lambrix-chat-'+id).on('postgres_changes',{event:'INSERT',schema:'public',table:'property_chat_messages',filter:'property_id=eq.'+id},()=>{void refreshChat(id)}).subscribe();
}
function clearChat(){
 if(chatChannel){const old=chatChannel;chatChannel=null;void db.removeChannel(old)}
 chatOpenProperty=null;chatMessages=[];
}
function financeProjection(assets,years=15,acquisition=null){
 const prepared=[...assets.map(a=>({...a,acquisitionYear:0}))];
 if(acquisition)prepared.push({...acquisition,acquisitionYear:1});
 const projections=[];let cumulative=0;
 const balances=prepared.map(a=>num(a.outstanding_principal));
 const months=prepared.map(a=>a.loan_remaining_months==null?null:Math.round(Number(a.loan_remaining_months)));
 for(let year=1;year<=years;year++){
  let rents=0,operating=0,interest=0,debtService=0,amort=0,missing=0;
  let principalRepaid=0;
  for(let i=0;i<prepared.length;i++){
   const a=prepared[i];if(a.acquisitionYear>year)continue;
   rents+=num(a.rental_income_monthly)*12*num(a.occupancy_percent)/100;
   operating+=num(a.nonrecoverable_expenses_annual)+num(a.annual_other_deductible_costs);
   amort+=num(a.annual_depreciation);
   let balance=balances[i],repayYear=0,yearInterest=0;
   if(balance>0&&(a.loan_rate_annual==null||months[i]===null||months[i]<=0||num(a.loan_monthly)<=balance*num(a.loan_rate_annual)/1200)){missing++;debtService+=num(a.loan_monthly)*12;continue}
   for(let m=0;m<12;m++){
    if(balance<=0||months[i]<=0)break;
    const monthlyInterest=balance*num(a.loan_rate_annual)/1200;
    const payment=Math.min(balance+monthlyInterest,num(a.loan_monthly));
    const principal=Math.max(0,payment-monthlyInterest);
    if(principal<=0&&balance>0){missing++;break}
    balance=Math.max(0,balance-principal);
    yearInterest+=monthlyInterest;repayYear+=payment;months[i]--;
   }
   balances[i]=balance;interest+=yearInterest;debtService+=repayYear;principalRepaid+=Math.max(0,repayYear-yearInterest);
  }
  const taxable=Math.max(0,rents-operating-interest-amort);
  const is=missing?null:taxable*0.25;
  const beforeTax=rents-operating-debtService;
  const cash=is===null?null:beforeTax-is;
  if(cash!==null)cumulative+=cash;
  projections.push({year,rents,operating,interest,debtService,amort,is,cash,beforeTax,cumulative:cash===null?null:cumulative,outstanding:balances.reduce((a,b)=>a+b,0),missing});
 }
 return projections;
}

function portfolioTotals(){
 const income=portfolioAssets.reduce((a,x)=>a+num(x.rental_income_monthly)*12*num(x.occupancy_percent)/100,0);
 const costs=portfolioAssets.reduce((a,x)=>a+num(x.nonrecoverable_expenses_annual)+12*num(x.loan_monthly),0);
 const net=portfolioAssets.reduce((a,x)=>a+(x.current_value==null?num(x.purchase_price)+num(x.acquisition_fees)+num(x.works_paid):num(x.current_value))-num(x.outstanding_principal),0);
 return {income,costs,cf:income-costs,net};
}
function portfolioPage(){
 const t=portfolioTotals(),projection=financeProjection(portfolioAssets),valid=projection.every(x=>x.is!==null);
 const rows=portfolioAssets.map(p=>'<div class="result"><span><strong>'+esc(p.asset_name)+'</strong> · '+esc(p.legal_entity)+'<br><span class="soft">Prix '+money(p.purchase_price)+' · capital restant dû '+money(p.outstanding_principal)+'</span></span><b>'+money(num(p.rental_income_monthly)*num(p.occupancy_percent)/100-num(p.loan_monthly)-num(p.nonrecoverable_expenses_annual)/12)+'/mois '+(canManage(p)?'<button class="btn tiny" data-action="edit-asset" data-id="'+esc(p.id)+'">Modifier</button>':'<span class="soft">Collaboratif</span>')+'</b></div>').join('');
 const tf=(x)=>x==null?'À documenter':money(x);
 const headers='<tr><th>Année</th><th>Loyers perçus</th><th>Charges</th><th>Annuité crédit</th><th>Intérêts</th><th>IS théorique</th><th>Cash-flow après IS</th><th>Capital restant dû</th></tr>';
 const yearRows=projection.filter(x=>[1,2,3,5,10,15].includes(x.year)).map(x=>'<tr><td>'+x.year+'</td><td>'+money(x.rents)+'</td><td>'+money(x.operating)+'</td><td>'+money(x.debtService)+'</td><td>'+tf(x.missing?null:x.interest)+'</td><td>'+tf(x.is)+'</td><td>'+tf(x.cash)+'</td><td>'+tf(x.missing?null:x.outstanding)+'</td></tr>').join('');
 const newAcq=projectedAcquisition;
 const compare=newAcq?financeProjection(portfolioAssets,15,newAcq):null;
 const diff=compare?'<div class="results">'+[1,3,5,10,15].map(y=>{const before=projection[y-1],after=compare[y-1];return '<div class="result"><span>Année '+y+' · cash-flow annuel après IS<br><span class="soft">Existant '+tf(before.cash)+' · avec acquisition '+tf(after.cash)+'</span></span><b>'+(before.cash===null||after.cash===null?'Calcul incomplet':money(after.cash-before.cash))+'</b></div>'}).join('')+'</div>':'<p class="soft">Renseigne une hypothèse d’acquisition pour comparer les effets sur la trésorerie.</p>';
 return '<div class="grid metrics">'+metric('Actifs détenus',portfolioAssets.length,'Les annonces en veille sont exclues')+metric('Revenus prévisionnels',money(t.income/12)+'/mois','Occupation incluse')+metric('Trésorerie avant IS',money(t.cf/12)+'/mois','Charges et mensualités déduites')+metric('Patrimoine net indicatif',money(t.net),'Valeurs déclarées, sinon coût historique')+'</div><div class="panel"><div class="section-title"><h2>Actifs détenus</h2><button class="btn primary" data-action="new-asset">+ Ajouter un actif</button></div><div class="results">'+(rows||'<p class="soft">Aucun actif détenu enregistré.</p>')+'</div></div><div class="panel"><h2>Projection financière SCI — 15 ans</h2><p class="notice">Calcul d’intérêts et capital restant dû à partir du solde initial, du taux et de la durée restante saisis. IS théorique calculé par prudence au taux normal de 25 %. Le taux réduit de 15 % jusqu’à 42 500 € dépend de conditions légales et n’est pas appliqué automatiquement. Les déficits reportables, la distinction des SCI, l’amortissement par composants, la CFE et les prélèvements sur dividendes ne sont pas modélisés. Le résultat n’est pas une déclaration fiscale ni une somme personnellement distribuable.</p><div style="overflow-x:auto"><table class="compare-table"><thead>'+headers+'</thead><tbody>'+yearRows+'</tbody></table></div>'+(valid?'<p class="soft">Calcul annuel disponible avec les hypothèses saisies ; ne remplace pas un échéancier bancaire.</p>':'<p class="notice">Au moins un crédit nécessite le taux, la durée restante et une mensualité couvrant les intérêts pour produire un IS et un cash-flow après IS.</p>')+'</div><div class="panel"><h2>Tester une acquisition supplémentaire</h2><p class="soft">Simulation temporaire, non ajoutée au patrimoine réel. Acquisition simulée au début de la première année. Chiffrages et loyers sont à renseigner : aucune rentabilité supposée.</p><form id="acquisitionProjectionForm"><div class="fields">'+[["Prix d’achat","purchase_price"],["Apport","deposit"],["Travaux","works"],["Frais d’acquisition","fees"],["Taux crédit annuel (%)","rate"],["Durée emprunt (années)","years"],["Loyer mensuel","rent"],["Occupation (%)","occupancy"],["Charges annuelles","annual_costs"],["Amortissement annuel estimé","annual_depreciation"]].map(([label,key])=>'<label class="field">'+esc(label)+'<input type="number" step="0.01" min="0" name="'+esc(key)+'" value="'+esc(newAcq?.input?.[key]??'')+'" required></label>').join('')+'</div><button class="btn primary" type="submit">Comparer au portefeuille</button></form>'+compare+'</div>'+familyPanel();
}
function portfolioAssetForm(p={}){
 const x=(name,value)=>'<label class="field">'+name+' (€)<input type="number" step="1" min="0" name="'+esc(value[0])+'" value="'+esc(value[1]??0)+'" required></label>';
 const fields=[['Prix achat',['purchase_price',p.purchase_price]],['Frais acquisition',['acquisition_fees',p.acquisition_fees]],['Travaux payés',['works_paid',p.works_paid]],['Capital restant dû',['outstanding_principal',p.outstanding_principal]],['Mensualité crédit',['loan_monthly',p.loan_monthly]],['Loyer mensuel',['rental_income_monthly',p.rental_income_monthly]],['Charges annuelles non récupérables',['nonrecoverable_expenses_annual',p.nonrecoverable_expenses_annual]],['Autres charges annuelles déductibles',['annual_other_deductible_costs',p.annual_other_deductible_costs]]].map(([label,tuple])=>x(label,tuple)).join('');
 const options='<option value="">Hors catalogue</option>'+items.filter(x=>canManage(x)).map(x=>'<option value="'+esc(x.id)+'" '+(x.id===p.property_id?'selected':'')+'>'+esc(x.title)+' · '+esc(x.city)+'</option>').join('');return '<div class="dialog-back"><div class="dialog"><div class="dialog-head"><h2>Actif SCI détenu</h2><button class="btn tiny" data-action="close">Fermer ✕</button></div><form id="assetForm" data-asset-id="'+esc(p.id||'')+'"><label class="field">Annonce liée (facultatif)<select name="property_id">'+options+'</select></label><div class="fields"><label class="field">Désignation<input name="asset_name" required value="'+esc(p.asset_name||'')+'"></label><label class="field">Structure détentrice<input name="legal_entity" required value="'+esc(p.legal_entity||'SCI à l IS')+'"></label><label class="field">Date acquisition<input type="date" name="acquired_on" value="'+esc(p.acquired_on||'')+'"></label><label class="field">Valeur actuelle estimée (€) — facultative<input type="number" min="0" name="current_value" value="'+esc(p.current_value??'')+'"></label>' +fields+'<label class="field">Taux du crédit annuel (%)<input type="number" step="0.01" min="0" max="30" name="loan_rate_annual" value="'+esc(p.loan_rate_annual??'')+'"></label><label class="field">Durée restante du crédit (mois)<input type="number" step="1" min="0" max="600" name="loan_remaining_months" value="'+esc(p.loan_remaining_months??'')+'"></label><label class="field">Amortissement comptable annuel (€)<input type="number" min="0" step="1" name="annual_depreciation" value="'+esc(p.annual_depreciation??'')+'"></label><label class="field">Occupation (%)<input type="number" min="0" max="100" step="0.5" name="occupancy_percent" required value="'+esc(p.occupancy_percent??95)+'"></label></div><label class="field">Notes<textarea name="notes">'+esc(p.notes||'')+'</textarea></label><div class="toolbar"><button class="btn primary" type="submit">Enregistrer</button>'+(p.id?'<button class="btn warn" type="button" data-action="delete-asset" data-id="'+esc(p.id)+'">Retirer du portefeuille</button>':'')+'</div></form></div></div>';
}
function decisionsPanel(p){
 const entries=decisionLogs[p.id]||[];
 return '<div class="panel"><h3>Historique des décisions</h3><div class="results">'+(entries.map(d=>'<div class="result"><span>'+esc(new Date(d.created_at).toLocaleDateString('fr-FR'))+' · '+esc(d.decision)+'</span><b>'+esc(d.comment)+'</b></div>').join('')||'<p class="soft">Aucune décision enregistrée.</p>')+'</div><form id="decisionForm" data-property-id="'+esc(p.id)+'"><div class="fields"><label class="field">Décision<select name="decision">'+['À étudier','Visiter','Négocier','Faire une offre','Écarter','À discuter'].map(d=>'<option>'+d+'</option>').join('')+'</select></label><label class="field">Motif<input name="comment" required></label></div><button class="btn primary" type="submit">Enregistrer la décision</button></form><p class="soft">Journal commun aux comptes autorisés.</p></div>';
}

const BANK_NUMERIC=['acquisition_price','acquisition_fees','renovation_budget','other_fees','equity_contribution','loan_amount','interest_rate_pct','loan_years','insurance_pct','monthly_rent','occupancy_pct','annual_expenses','annual_depreciation','stress_occupancy_pct','stress_expense_increase_pct'];
const bankAmount=(v)=>v===null||v===undefined||v===''?null:(Number.isFinite(Number(v))?Number(v):null);
const bankMoney=(v)=>v===null?'À renseigner':money(v);
function bankDraft(p){
 const saved=bankDossiers[p.id];
 if(saved)return saved;
 const works=worksAnalysis(p);
 return {property_id:p.id,project_name:p.title||null,acquisition_price:p.price??null,renovation_budget:works.lines.length?works.total:(num(p.works_budget)>0?num(p.works_budget):null),monthly_rent:num(p.rent_monthly)>0?num(p.rent_monthly):null,annual_expenses:num(p.expenses_annual)>0?num(p.expenses_annual):null,occupancy_pct:null,stress_occupancy_pct:null,stress_expense_increase_pct:null};
}
function bankCalc(d){
 const get=k=>bankAmount(d[k]);
 const costs=['acquisition_price','acquisition_fees','renovation_budget','other_fees'].map(get);
 const fullCosts=costs.every(x=>x!==null);
 const total=fullCosts?costs.reduce((a,b)=>a+b,0):null;
 const equity=get('equity_contribution'),loan=get('loan_amount');
 const balance=total!==null&&equity!==null&&loan!==null?total-equity-loan:null;
 const r=get('interest_rate_pct'),years=get('loan_years'),insurance=get('insurance_pct');
 const loanComplete=loan!==null&&r!==null&&years!==null&&years>0&&insurance!==null;
 const months=years===null?null:years*12;
 const rate=r===null?null:r/1200;
 const payment=loanComplete?(loan===0?0:rate===0?loan/months:loan*rate/(1-(1+rate)**(-months))):null;
 const ins=loanComplete?loan*insurance/1200:null;
 const annualDebt=payment!==null?(payment+ins)*12:null;
 const rent=get('monthly_rent'),occupation=get('occupancy_pct'),expenses=get('annual_expenses');
 const revenue=rent!==null&&occupation!==null?rent*12*occupation/100:null;
 const noi=revenue!==null&&expenses!==null?revenue-expenses:null;
 const dscr=noi!==null&&annualDebt!==null&&annualDebt>0?noi/annualDebt:null;
 const cashBefore=noi!==null&&annualDebt!==null?noi-annualDebt:null;
 const amort=get('annual_depreciation');
 let interestYear=null;
 if(loanComplete){
   let balanceLoan=loan,interest=0;
   for(let i=0;i<Math.min(12,months);i++){
    const monthlyInterest=balanceLoan*rate;
    const paid=Math.min(balanceLoan+monthlyInterest,payment);
    const repayment=Math.max(0,paid-monthlyInterest);
    interest+=monthlyInterest;balanceLoan=Math.max(0,balanceLoan-repayment);
   }
   interestYear=interest;
 }
 const taxable=noi!==null&&interestYear!==null&&amort!==null?noi-interestYear-amort:null;
 const tax=taxable!==null?Math.max(0,taxable)*0.25:null;
 const cashAfter=cashBefore!==null&&tax!==null?cashBefore-tax:null;
 const stressOcc=get('stress_occupancy_pct'),increase=get('stress_expense_increase_pct');
 const stressRevenue=rent!==null&&stressOcc!==null?rent*12*stressOcc/100:null;
 const stressNOI=stressRevenue!==null&&expenses!==null&&increase!==null?stressRevenue-expenses*(1+increase/100):null;
 const stressDscr=stressNOI!==null&&annualDebt!==null&&annualDebt>0?stressNOI/annualDebt:null;
 const stressCash=stressNOI!==null&&annualDebt!==null?stressNOI-annualDebt:null;
 const missing=[];
 const mandatory=[['borrower_entity','Structure emprunteuse'],['project_purpose','Objet de l’opération'],['acquisition_price','Prix d’acquisition'],['acquisition_fees','Frais d’acquisition'],['renovation_budget','Budget travaux'],['other_fees','Autres frais'],['equity_contribution','Apport'],['loan_amount','Emprunt demandé'],['interest_rate_pct','Taux du crédit'],['loan_years','Durée du prêt'],['insurance_pct','Assurance'],['monthly_rent','Loyer mensuel'],['occupancy_pct','Taux d’occupation'],['annual_expenses','Charges annuelles'],['annual_depreciation','Amortissement annuel'],['stress_occupancy_pct','Occupation stressée'],['stress_expense_increase_pct','Majoration des charges']];
 for(const [k,name] of mandatory)if(d[k]===null||d[k]===undefined||d[k]==='')missing.push(name);
 if(balance!==null&&Math.abs(balance)>1)missing.push('Plan de financement non équilibré (écart '+money(balance)+')');
 if(loan!==null&&loan>0&&annualDebt===0)missing.push('Service de la dette nul');
 return {total,balance,annualDebt,payment,ins,revenue,noi,dscr,cashBefore,taxable,tax,cashAfter,stressRevenue,stressNOI,stressDscr,stressCash,missing};
}
function bankFormField(label,key,value,number=false,step='1'){
 return '<label class="field">'+esc(label)+(number?'<input type="number" step="'+step+'" min="0" name="'+esc(key)+'" value="'+esc(value??'')+'" placeholder="À renseigner">':'<input type="text" name="'+esc(key)+'" value="'+esc(value??'')+'" placeholder="À renseigner">')+'</label>';
}
function bankForm(p){
 const d=bankDraft(p),c=bankCalc(d);
 const group=(title,fields)=>'<h3>'+esc(title)+'</h3><div class="fields">'+fields.map(([label,key,numeric,step])=>bankFormField(label,key,d[key],numeric,step)).join('')+'</div>';
 const names=(label,key)=>[label,key,true,'0.01'];
 const percent=(label,key)=>[label,key,true,'0.01'];
 const summary='<div class="grid metrics">'+metric('Coût total',bankMoney(c.total))+metric('Financement à équilibrer',c.balance===null?'À calculer':money(c.balance))+metric('Dette annuelle',bankMoney(c.annualDebt))+metric('DSCR prévisionnel',c.dscr===null?'À calculer':c.dscr.toFixed(2)+'x')+'</div>';
 return '<div class="dialog-back"><div class="dialog bank-dialog"><div class="dialog-head"><h2>Dossier bancaire — '+esc(p.title)+'</h2><button class="btn tiny" data-action="close">Fermer ✕</button></div><p class="notice">Brouillon privé : les valeurs présentes proviennent de la fiche du bien ou du dossier enregistré. Les données manquantes ne sont pas inventées. Enregistrer avant l’export PDF.</p>'+summary+'<form id="bankDossierForm" data-property-id="'+esc(p.id)+'">'+group('1. Emprunteur et objet',[['Nom du projet','project_name'],['Structure emprunteuse (SCI, associés)','borrower_entity'],['Objet du projet','project_purpose'],['Contact bancaire','bank_contact']])+ '<label class="field">Synthèse du projet<textarea name="project_summary" rows="3">'+esc(d.project_summary||'')+'</textarea></label>'+group('2. Plan de financement',[names('Prix acquisition (€)','acquisition_price'),names('Frais achat/notaire (€)','acquisition_fees'),names('Travaux (€)','renovation_budget'),names('Autres frais (€)','other_fees'),names('Apport (€)','equity_contribution'),names('Emprunt demandé (€)','loan_amount')])+group('3. Hypothèses bancaires',[percent('Taux nominal annuel (%)','interest_rate_pct'),names('Durée (années)','loan_years'),percent('Assurance annuelle sur capital initial (%)','insurance_pct')])+group('4. Exploitation et fiscalité',[names('Loyer potentiel mensuel (€)','monthly_rent'),percent('Taux d’occupation prévisionnel (%)','occupancy_pct'),names('Charges et frais annuels (€)','annual_expenses'),names('Amortissement annuel estimé (€)','annual_depreciation')])+group('5. Scénario prudent',[percent('Occupation prudente (%)','stress_occupancy_pct'),percent('Majoration des charges (%)','stress_expense_increase_pct')])+[['Points forts et justification','project_strengths'],['Risques et mesures de maîtrise','major_risks'],['Garanties ou sûretés envisagées','guarantees'],['Liste des justificatifs joints ou à fournir','documents']].map(([label,key])=>'<label class="field">'+esc(label)+'<textarea name="'+esc(key)+'" rows="3">'+esc(d[key]||'')+'</textarea></label>').join('')+'<div class="toolbar"><button class="btn primary" type="submit">Enregistrer le dossier</button><button class="btn" type="button" data-action="print-bank" data-id="'+esc(p.id)+'">Générer le PDF bancaire</button></div></form>'+(c.missing.length?'<div class="notice"><strong>Compléments nécessaires :</strong> '+esc(c.missing.join(' · '))+'</div>':'<div class="notice">Hypothèses principales renseignées. Vérifier les justificatifs et la conformité juridique et fiscale avant transmission.</div>')+'</div></div>';
}
function printBankDossier(p,d){
 const c=bankCalc(d),missing=c.missing;
 const text=v=>v===null||v===undefined||v===''?'Non documenté':String(v);
 const section=(title,body)=>'<section><h2>'+esc(title)+'</h2>'+body+'</section>';
 const line=(k,v)=>'<tr><th>'+esc(k)+'</th><td>'+esc(text(v))+'</td></tr>';
 const table=rows=>'<table>'+rows.map(([k,v])=>line(k,v)).join('')+'</table>';
 const m=bankMoney;
 const source=(url,label)=>{try{const u=new URL(url);return /^https?:$/.test(u.protocol)?'<a href="'+esc(u.toString())+'" target="_blank" rel="noopener noreferrer">'+esc(label)+'</a>':'Non fourni'}catch{return 'Non fourni'}};
 const date=new Date().toLocaleDateString('fr-FR');
 const summary=section('1. Synthèse de l’opération','<p>'+esc(text(d.project_summary))+'</p>'+table([['Projet',d.project_name||p.title],['Emprunteur',d.borrower_entity],['Objet',d.project_purpose],['Banque / contact',d.bank_contact],['Date de préparation',date]]));
 const property=section('2. Présentation du bien',table([['Désignation',p.title],['Adresse ou secteur',p.address||p.city],['Typologie',p.property_type],['Surface',p.area?p.area+' m²':null],['DPE',p.dpe],['Prix affiché',money(p.price)],['Loyer documenté',p.rent_monthly?money(p.rent_monthly)+'/mois':null],['Étape de sélection',p.stage]])+'<p>Annonce d’origine : '+source(p.source_url,'Consulter la source')+'</p><p>Ventes comparables : '+(saleComparables[p.id]||[]).length+' référence(s) saisie(s) ; l’analyse de comparabilité doit être vérifiée.</p>');
 const plan=section('3. Plan de financement',table([['Prix acquisition',m(bankAmount(d.acquisition_price))],['Frais acquisition',m(bankAmount(d.acquisition_fees))],['Travaux',m(bankAmount(d.renovation_budget))],['Autres frais',m(bankAmount(d.other_fees))],['COÛT TOTAL',m(c.total)],['Apport',m(bankAmount(d.equity_contribution))],['Emprunt sollicité',m(bankAmount(d.loan_amount))],['Écart de financement',m(c.balance)]])+'<p class="muted">L’écart de financement doit être nul avant toute présentation à une banque.</p>');
 const financing=section('4. Structure du crédit envisagé',table([['Taux nominal annuel',text(d.interest_rate_pct)+(d.interest_rate_pct==null?'':' %')],['Durée du prêt',text(d.loan_years)+(d.loan_years==null?'':' ans')],['Assurance annuelle indicative',text(d.insurance_pct)+(d.insurance_pct==null?'':' % du capital initial')],['Mensualité hors assurance',m(c.payment)],['Mensualité avec assurance',c.payment===null?m(null):m(c.payment+c.ins)],['Annuité avec assurance',m(c.annualDebt)]]));
 const finances=section('5. Prévisions SCI à l’IS — première année',table([['Loyers prévisionnels encaissés',m(c.revenue)],['Charges annuelles',m(bankAmount(d.annual_expenses))],['Résultat net d’exploitation (NOI)',m(c.noi)],['Service annuel de la dette',m(c.annualDebt)],['DSCR = NOI / annuité',c.dscr===null?'Non calculable':c.dscr.toFixed(2)+'x'],['Cash-flow avant IS',m(c.cashBefore)],['Amortissement comptable hypothétique',m(bankAmount(d.annual_depreciation))],['IS théorique normal à 25 %',m(c.tax)],['Cash-flow indicatif après IS',m(c.cashAfter)]])+'<p class="muted">Modèle simplifié : taux normal IS utilisé par prudence, sans reports déficitaires ni fiscalité de distribution. Assurance et mensualité supposées constantes. DSCR calculé avant IS et avant travaux de renouvellement non renseignés.</p>');
 const stress=section('6. Résistance du projet — scénario prudent',table([['Occupation normale',d.occupancy_pct==null?null:d.occupancy_pct+' %'],['Occupation prudente',d.stress_occupancy_pct==null?null:d.stress_occupancy_pct+' %'],['Hausse des charges',d.stress_expense_increase_pct==null?null:d.stress_expense_increase_pct+' %'],['Loyers encaissés prudents',m(c.stressRevenue)],['NOI prudent',m(c.stressNOI)],['DSCR prudent',c.stressDscr===null?'Non calculable':c.stressDscr.toFixed(2)+'x'],['Cash-flow prudent avant IS',m(c.stressCash)]]));
 const qualitative=section('7. Risques, garanties et points de vigilance','<h3>Atouts et justification</h3><p>'+esc(text(d.project_strengths))+'</p><h3>Risques identifiés et réponses</h3><p>'+esc(text(d.major_risks))+'</p><h3>Garanties proposées ou à discuter</h3><p>'+esc(text(d.guarantees))+'</p><h3>Contrôles réglementaires</h3><ul>'+((riskReviews[p.id]||[]).map(r=>'<li>'+esc(r.category)+' : '+esc(r.assessment)+' — '+esc(r.finding||'Sans détail')+'</li>').join('')||'<li>Diagnostics et autorisations à vérifier</li>')+'</ul>');
 const annexes=section('8. Annexes et pièces justificatives','<p>'+esc(text(d.documents))+'</p><p><strong>Pièces à compléter / vérifier :</strong> promesse ou annonce, DPE, diagnostics, devis, loyers comparables, taxe foncière, charges de copropriété, statuts SCI, justificatifs d’apport, éléments financiers des emprunteurs, échéanciers de crédits, garanties.</p><h3>Points non finalisés</h3>'+(missing.length?'<ul>'+missing.map(v=>'<li>'+esc(v)+'</li>').join('')+'</ul>':'<p>Aucun champ financier principal manquant selon le formulaire ; valider tout justificatif avant transmission.</p>'));
 const status=missing.length?'BROUILLON — NON PRÊT POUR TRANSMISSION':'DOSSIER À VALIDATION DOCUMENTAIRE';
 const css='@page{size:A4;margin:16mm 16mm 19mm}*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#193e41;font-size:10.5pt;line-height:1.55;margin:0}header{padding:35px 0 25px;border-bottom:4px solid #228a74;margin-bottom:25px}header h1{font-size:29pt;line-height:1.1;margin:12px 0}header .brand{color:#18886c;font-weight:700;letter-spacing:1px}h2{font-size:15pt;color:#146c60;border-bottom:1px solid #c0d8d1;padding-bottom:7px;margin:0 0 13px}h3{font-size:11pt;color:#255b57;margin-bottom:5px}section{margin:0 0 24px;break-inside:avoid-page}table{border-collapse:collapse;width:100%;margin-bottom:13px}th,td{border-bottom:1px solid #dae7e2;padding:8px 7px;text-align:left;vertical-align:top}th{width:53%;font-weight:600;background:#f3f8f6}.muted{color:#586c69;font-size:9pt}.status{border:1px solid #bd9971;color:#75582a;padding:7px 10px;display:inline-block;font-size:10pt}a{color:#146c60;overflow-wrap:anywhere}p{white-space:pre-wrap;overflow-wrap:anywhere}ul{padding-left:22px}li{margin:4px 0}.cover-note{margin-top:30px;font-size:11pt}@media print{header{break-after:avoid}a{text-decoration:none}section{break-inside:avoid-page}}';
 const html='<!doctype html><html lang="fr"><head><meta charset="UTF-8"><title>Lambrix Immo — Dossier bancaire — '+esc(p.title)+'</title><style>'+css+'</style></head><body><header><div class="brand">LAMBRIX IMMO · FINANCEMENT IMMOBILIER</div><h1>'+esc(text(d.project_name||p.title))+'</h1><p>'+esc(p.city)+' · '+date+'</p><div class="status">'+status+'</div><p class="cover-note">Dossier de présentation préparatoire à une demande de financement. Montants déclaratifs et hypothèses à valider avec les financeurs et les conseils de la SCI.</p></header>'+summary+property+plan+financing+finances+stress+qualitative+annexes+'<p class="muted">Généré par Lambrix Immo. Le document ne constitue pas un accord bancaire, un audit immobilier ni un conseil fiscal personnalisé.</p></body></html>';
 const win=window.open('','_blank');if(!win){notify('Autoriser les fenêtres contextuelles pour imprimer ce dossier');return}
 win.document.open();win.document.write(html);win.document.close();win.focus();win.print();
}

function printableReport(p){
 const comps=comparableAnalysis(p),works=worksAnalysis(p),score=propertyScores(p);
 const safe=v=>esc(v??'Non renseigné');
 const row=(k,v)=>'<tr><th>'+safe(k)+'</th><td>'+safe(v)+'</td></tr>';
 const details=[['Prix annoncé',money(p.price)],['Surface',p.area?p.area+' m²':'Non renseignée'],['DPE',p.dpe||'Inconnu'],['Travaux (fiche)',p.works_budget?money(p.works_budget):'Non chiffrés'],['Travaux détaillés + imprévus',works.lines.length?money(works.total):'Non chiffrés'],['Ventes comparables retenues',comps.matched.length],['Valeur médiane de marché',comps.ready?money(comps.estimate):'Non documentée'],['Revente estimée après travaux',p.resale_estimate?money(p.resale_estimate):'Non documentée'],['Score locatif',score.loc??'À documenter'],['Score achat/revente',score.flip??'À documenter'],['Fiabilité des données',score.reliability+'/100']];
 const listing=/^https?:\/\//.test(p.source_url||'')?'<p>Annonce : '+safe(p.source_url)+'</p>':'';
 const list=x=>x.map(z=>'<li>'+safe(z)+'</li>').join('')||'<li>À documenter</li>';
 const html='<!doctype html><html lang="fr"><head><meta charset="UTF-8"><title>Lambrix Immo — Dossier</title><style>body{font-family:Arial,sans-serif;margin:26px;color:#183c3b;line-height:1.55}h1{border-bottom:3px solid #14695c;padding:12px 0}table{border-collapse:collapse;width:100%}td,th{border:1px solid #cddbd7;padding:8px;text-align:left}th{background:#edf5f1;width:40%}h2{font-size:17px;margin-top:24px}@media print{body{margin:12mm}}</style></head><body><h1>Lambrix Immo · Dossier d’investissement</h1><p>'+safe(p.title)+' · '+safe(p.city)+' · '+new Date().toLocaleDateString('fr-FR')+'</p>'+listing+'<table>'+details.map(d=>row(...d)).join('')+'</table><h2>Analyse</h2><p>'+safe(p.notes||p.description)+'</p><h2>Travaux</h2><ul>'+list((workItems[p.id]||[]).map(w=>w.category+' : '+money(w.amount)))+'</ul><h2>Risques documentés</h2><ul>'+list((riskReviews[p.id]||[]).map(r=>r.category+' : '+r.assessment+' — '+r.finding))+'</ul><h2>Décisions</h2><ul>'+list((decisionLogs[p.id]||[]).map(d=>d.decision+' : '+d.comment))+'</ul><p>Document indicatif : données et justificatifs à vérifier, calculs fiscaux simplifiés et valeur de marché non garantie.</p></body></html>';
 const win=window.open('','_blank');if(!win)return notify('Autoriser les fenêtres contextuelles pour imprimer');win.document.open();win.document.write(html);win.document.close();win.focus();win.print();
}

function opportunity(p){
 const pros=[], risks=[];
 if(p.area&&p.price) pros.push('Prix affiché de '+money(num(p.price)/num(p.area))+'/m² (comparaison locale à vérifier)');
 if(p.rent_monthly){const y=grossYield(p);if(y!==null) pros.push('Rendement brut indicatif sur coût estimé : '+y.toFixed(1)+' %');}
 if(p.works_budget>0) risks.push('Travaux estimés à '+money(p.works_budget)+' : chiffrage à confirmer');
 if(['F','G'].includes(String(p.dpe).toUpperCase())) risks.push('DPE '+esc(p.dpe)+' : vérifier les obligations et coûts de rénovation');
 if(!p.rent_monthly) risks.push('Loyer non renseigné : rentabilité non calculable');
 if(!p.dpe) risks.push('DPE non renseigné');
 if(!p.source_url) risks.push('Lien de l’annonce à ajouter');
 const intro=p.notes?.trim()||p.description?.trim()?.slice(0,240)||'Informations insuffisantes pour une appréciation qualitative de ce bien.';
 return {intro,pros,risks};
}
function originalLink(p,label='Voir l’annonce ↗'){
 if(!p.source_url||!/^https?:\/\//i.test(p.source_url)) return '<span class="soft">Lien source manquant</span>';
 return `<a class="btn primary" target="_blank" rel="noopener noreferrer" href="${esc(p.source_url)}">${label}</a>`;
}
function quickStage(p){return `<select aria-label="Décision pour ${esc(p.title)}" data-stage="${p.id}">${stages.map(x=>`<option ${x===p.stage?'selected':''}>${esc(x)}</option>`).join('')}</select>`}
function card(p){const photo=Array.isArray(p.images)&&p.images[0],o=opportunity(p),gross=grossYield(p);
 return `<article class="property"><div class="property-main"><div class="photo">${photo?`<img src="${esc(photo)}" loading="lazy" onerror="this.style.display='none'" alt="Photo annoncée du bien">`:'⌂'}</div><div class="property-data"><div class="title-line"><h3>${esc(p.title)}</h3>${scoreSummary(p)}</div><div class="soft">${esc(p.city)} · ${p.area?esc(p.area)+' m²':'surface inconnue'} · DPE ${esc(p.dpe||'?')}</div>${listingInfo(p)}<div class="price">${money(p.price)} ${gross!=null?`<span class="soft">· ${gross.toFixed(1)} % brut indicatif</span>`:''}</div><div class="opportunity"><strong>Pourquoi examiner ce bien ?</strong><p>${esc(o.intro)}</p><div class="soft">${o.risks.length?'À vérifier : '+esc(o.risks[0]):'Vérifier prix du marché, charges et rentabilité.'}</div></div></div></div><div class="property-foot"><div class="toolbar">${originalLink(p)}<button class="btn tiny" data-action="detail" data-id="${p.id}">Analyse détaillée</button><button class="btn tiny" data-action="chat-open" data-id="${p.id}">💬 Discussion</button>${canManage(p)?`<button class="btn tiny" data-action="bank-open" data-id="${p.id}">Dossier bancaire</button>`:""}<button class="btn tiny" data-action="comparables" data-id="${p.id}">Comparables DVF</button><button class="btn tiny" data-action="workshop" data-id="${p.id}">Budget travaux</button><button class="btn tiny" data-action="risk" data-id="${p.id}">Risques</button><button class="btn tiny" data-action="rentalstrategies" data-id="${p.id}">Stratégies locatives</button>${quickStage(p)}<button class="btn tiny" data-action="simulate" data-id="${p.id}">SCI à l’IS</button><button class="btn tiny" data-action="merchant-simulate" data-id="${p.id}">Achat-revente</button><label class="soft compare-label"><input type="checkbox" data-compare="${p.id}" ${comparison.has(p.id)?'checked':''}> Comparer</label></div></div></article>`;
}
function detailHTML(){const p=editing||{};const photos=Array.isArray(p.images)?p.images:[],g=grossYield(p),o=opportunity(p);return `<div class="dialog-back"><div class="dialog"><div class="dialog-head"><h2>${esc(p.title)}</h2><button class="btn" data-action="close">Fermer ✕</button></div><div class="toolbar" style="margin-bottom:15px">${originalLink(p,'Ouvrir l’annonce originale ↗')}<span class="soft">Source : ${esc(p.source_name||'non identifiée')}</span></div><div class="photo-grid">${photos.length?photos.slice(0,4).map(u=>`<img loading="lazy" src="${esc(u)}" alt="Photo disponible du bien">`).join(''):'<div class="empty">Aucune photographie disponible ou autorisée</div>'}</div><div class="grid metrics">${metric('Prix',money(p.price))}${metric('Surface',p.area?p.area+' m²':'Non renseignée')}${metric('Loyer',p.rent_monthly?money(p.rent_monthly)+'/mois':'Non renseigné')}${metric('Rendement brut indicatif',g!==null?g.toFixed(2)+' %':'Non calculable')}</div><div class="panel"><h3>Analyse rapide de l’opportunité</h3>${listingInfo(p)}<div class="toolbar"><button class="btn tiny" data-action="checklisting" data-id="${p.id}" data-status="Active">Confirmer annonce active</button><button class="btn tiny" data-action="checklisting" data-id="${p.id}" data-status="Introuvable">Signaler introuvable</button><button class="btn tiny" data-action="checklisting" data-id="${p.id}" data-status="Retirée">Marquer retirée</button></div><p>${esc(o.intro)}</p><h3>Éléments d’intérêt</h3><ul>${(o.pros.length?o.pros:['Aucun avantage objectivé avec les données disponibles']).map(x=>`<li>${esc(x)}</li>`).join('')}</ul><h3>Points à vérifier</h3><ul>${(o.risks.length?o.risks:['Prix de marché, charges, demande locative et état du bien']).map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div><div class="results">${[['Localisation',p.address||p.city],['Type',p.property_type||'Non renseigné'],['DPE',p.dpe||'Non renseigné'],['Travaux estimés',p.works_budget?money(p.works_budget):'Non chiffrés'],['Stratégie',p.strategy],['Statut',p.stage],['Première détection',p.first_seen?new Date(p.first_seen).toLocaleDateString('fr-FR'):'Non renseignée']].map(([l,v])=>`<div class="result"><span>${esc(l)}</span><b>${esc(v)}</b></div>`).join('')}</div>${scoreDetail(p)}${decisionsPanel(p)}${chatPanel(p)}${comparablePanel(p)}${worksPanel(p)}${rentalPanel(p)}${riskPanel(p)}<h3>Description de l’annonce</h3><p>${esc(p.description||'Non renseignée')}</p><div class="notice">Cette analyse reflète les données saisies ou importées et ne prouve ni une décote ni une rentabilité. Vérifier l’annonce source et les justificatifs.</div><div class="toolbar">${originalLink(p)}${quickStage(p)}<button class="btn primary" data-action="simulate" data-id="${p.id}">Simulation locative</button><button class="btn" data-action="merchant-simulate" data-id="${p.id}">Simulation achat-revente</button><button class="btn" data-action="edit" data-id="${p.id}" >Compléter l’analyse</button><button class="btn primary" data-action="print-report" data-id="${p.id}">Dossier PDF</button><button class="btn primary" data-action="bank-open" data-id="${p.id}">Dossier bancaire</button></div></div></div>`}
function compareHTML(){const list=items.filter(p=>comparison.has(p.id));return `<div class="dialog-back"><div class="dialog"><div class="dialog-head"><h2>Comparaison de ${list.length} biens</h2><button class="btn" data-action="close">Fermer ✕</button></div><div style="overflow-x:auto"><table class="compare-table"><thead><tr><th>Indicateur</th>${list.map(p=>`<th>${esc(p.city)} — ${esc(p.title)}</th>`).join('')}</tr></thead><tbody>${[['Prix',p=>money(p.price)],['Surface',p=>p.area?p.area+' m²':'—'],['Prix/m²',p=>p.area?money(num(p.price)/num(p.area)):'—'],['DPE',p=>p.dpe||'—'],['Loyer mensuel',p=>p.rent_monthly?money(p.rent_monthly):'—'],['Rendement brut',p=>grossYield(p)!==null?grossYield(p).toFixed(2)+' %':'—'],['Score locatif',p=>propertyScores(p).loc??'Non calculé'],['Score revente',p=>propertyScores(p).flip??'À documenter'],['Statut',p=>p.stage]].map(([l,f])=>`<tr><th>${l}</th>${list.map(p=>`<td>${esc(f(p))}</td>`).join('')}</tr>`).join('')}</tbody></table></div><div class="notice">Comparaison basée sur les données enregistrées ; aucune estimation manquante n’est inventée.</div></div></div>`}
function blank(label,detail){return `<div class="empty"><b>${label}</b>${detail}</div>`}
function dashboard(){let shortlisted=items.filter(x=>!['Découverte','Écarté'].includes(x.stage)),avg=items.filter(x=>x.score!=null),top=[...items].sort((a,b)=>(propertyScores(b).loc??-1)-(propertyScores(a).loc??-1)).slice(0,4);return `<div class="grid metrics">${metric('Biens en veille',items.length,'Catalogue réel')}${metric('Présélectionnés',shortlisted.length,'Opérations en cours')}${metric('Budget de référence',money(settings.target),'Enveloppe locative')}${metric('Score moyen',avg.length?Math.round(avg.reduce((a,x)=>a+num(x.score),0)/avg.length)+'/100':'—','Scores renseignés')}</div><div class="panel"><div class="section-title"><h2>Opportunités à examiner</h2><button class="btn tiny" data-tab="catalog">Tout voir</button></div>${top.length?`<div class="property-list">${top.map(card).join('')}</div>`:blank('Aucune annonce importée','Ajoute un bien manuellement ou importe les résultats de ta veille immobilière.')}</div><div class="notice">Les scores et loyers sont à renseigner ou à valider : Lambrix Immo n'invente pas de données de marché. La collecte automatique des annonces n'est pas encore connectée.</div>`}
function catalog(){const cities=['Toutes',...new Set(items.map(x=>x.city))].sort(),filtered=items.filter(p=>(filter.strategy==='Toutes'||p.strategy===filter.strategy)&&(filter.city==='Toutes'||p.city===filter.city)&&(filter.dpe==='Tous'||p.dpe===filter.dpe)&&(filter.stage==='Tous'||p.stage===filter.stage)&&num(p.price)>=num(filter.min)&&num(p.price)<=num(filter.max)&&[p.title,p.city,p.description,p.address].join(' ').toLowerCase().includes(filter.q.toLowerCase())).sort((a,b)=>filter.sort==='merchantScore'?(propertyScores(b).flip??-1)-(propertyScores(a).flip??-1):filter.sort==='reliability'?propertyScores(b).reliability-propertyScores(a).reliability:filter.sort==='price'?num(a.price)-num(b.price):filter.sort==='yield'?(grossYield(b)??-1)-(grossYield(a)??-1):filter.sort==='date'?new Date(b.first_seen)-new Date(a.first_seen):(propertyScores(b).loc??-1)-(propertyScores(a).loc??-1));return `<div class="panel"><div class="section-title"><h2>Rechercher une opportunité</h2><button class="btn tiny" type="button" data-action="togglefilters" aria-expanded="${catalogFiltersOpen}" aria-controls="catalog-filter-controls">${catalogFiltersOpen?"Masquer les filtres ▲":"Afficher les filtres ▼"}</button></div><div id="catalog-filter-controls" style="${catalogFiltersOpen?'display:block':'display:none'}" ${catalogFiltersOpen?"":"hidden"}><div class="filters"><input id="search" placeholder="Ville, quartier, type, mots-clés…" value="${esc(filter.q)}"><select id="strategyFilter">${['Toutes','Locatif','Achat-revente','Patrimonial'].map(x=>`<option ${x===filter.strategy?'selected':''}>${x}</option>`).join('')}</select><select id="cityFilter">${cities.map(x=>`<option ${x===filter.city?'selected':''}>${esc(x)}</option>`).join('')}</select><select id="sortFilter"><option value="score" ${filter.sort==='score'?'selected':''}>Score locatif</option><option value="merchantScore" ${filter.sort==='merchantScore'?'selected':''}>Score achat-revente</option><option value="reliability" ${filter.sort==='reliability'?'selected':''}>Fiabilité</option><option value="yield" ${filter.sort==='yield'?'selected':''}>Meilleur rendement</option><option value="date" ${filter.sort==='date'?'selected':''}>Plus récent</option><option value="price" ${filter.sort==='price'?'selected':''}>Prix croissant</option></select></div><div class="filters extras"><label class="field">Prix min. (€)<input type="number" id="priceMin" min="0" value="${filter.min}"></label><label class="field">Prix max. (€)<input type="number" id="priceMax" min="0" value="${filter.max}"></label><label class="field">DPE<select id="dpeFilter">${['Tous','A','B','C','D','E','F','G'].map(x=>`<option ${x===filter.dpe?'selected':''}>${x}</option>`).join('')}</select></label><label class="field">Avancement<select id="stageFilter">${['Tous',...stages].map(x=>`<option ${x===filter.stage?'selected':''}>${x}</option>`).join('')}</select></label></div><div class="toolbar"><button class="btn tiny" data-action="resetfilters">Effacer les filtres</button><span class="soft">Import : liens individuels requis, doublons évités, historique des prix. Disponibilité à confirmer sur le portail.</span></div></div></div><div class="notice" style="margin-bottom:12px">Suivi des annonces : ${items.filter(p=>p.listing_status==='Active').length} actives confirmées · ${items.filter(p=>!p.last_checked_at).length} à recontrôler · ${items.filter(p=>['Retirée','Introuvable'].includes(p.listing_status)).length} retirées ou introuvables. </div><div class="section-title"><h2>${filtered.length} bien(s) correspondant aux critères</h2><div class="toolbar"><button class="btn" data-action="compare" ${comparison.size<2?'disabled':''}>Comparer (${comparison.size})</button><button class="btn" data-action="import">Importer JSON</button><button class="btn primary" data-action="new">+ Nouveau bien</button></div></div>${filtered.length?`<div class="property-list">${filtered.map(card).join('')}</div>`:blank('Aucune annonce correspondante','Ajoute des biens, importe ta veille quotidienne ou élargis les filtres.')}`}
function simulate(){const r=calcFinance(finance);return `<div class="twocol"><div class="panel"><h2>Hypothèses de financement locatif</h2><div class="fields">${field('Prix d’achat (€)','price',finance.price)}${field('Travaux (€)','works',finance.works)}${field('Frais acquisition (%)','fees',finance.fees)}${field('Apport (€)','deposit',finance.deposit)}${field('Taux nominal (%)','rate',finance.rate,'number','0.01')}${field('Durée (années)','years',finance.years)}${field('Loyer mensuel (€)','rent',finance.rent)}${field('Occupation (%)','occupancy',finance.occupancy)}${field('Charges annuelles (€)','charges',finance.charges)}${field('Assurance / an (%)','insurance',finance.insurance,'number','0.01')}${field('Amortissement annuel (€)','amort',finance.amort)}${field('IS hypothétique (%)','tax',finance.tax)}</div><p class="notice">Les hypothèses modifiables ne sont pas enregistrées dans la fiche de l’annonce. Elles servent à comparer différents scénarios.</p></div><div class="panel"><h2>Résultats — première année</h2><div id="financeresults">${financeResults(r)}</div><p class="footer-note">Estimation pédagogique : pas de report déficitaire, CFE détaillée, frais comptables distincts, fiscalité personnelle ni distribution des dividendes. La base amortissable, le taux d'IS et les intérêts doivent être validés par un expert-comptable. Les loyers ne sont pas un revenu disponible pour le couple.</p></div></div>`}
function financeResults(r){if(num(finance.rent)<=0)return `<div class="notice">Loyer mensuel non renseigné : ajoute une hypothèse de loyer pour afficher le cash-flow et la rentabilité. Aucune valeur locative n'est déduite automatiquement.</div><div class="results"><div class="result"><span>Coût global</span><b>${money(r.total)}</b></div><div class="result"><span>Mensualité crédit + assurance</span><b>${money(r.p+r.insurance)}</b></div></div>`;return `<div class="big-result"><div class="soft">Cash-flow mensuel estimé après IS</div><div class="value">${money(r.cf/12)}</div><div class="soft">Avant distribution, prélèvements personnels et dépenses non modélisées</div></div><div class="results">${[['Coût global',r.total],['Emprunt',r.loan],['Mensualité crédit + assurance',r.p+r.insurance],['Loyers encaissés année 1',r.receipts],['Intérêts année 1',r.interest],['Résultat fiscal simplifié',r.taxbase],['IS estimé',r.tax],['Cash-flow annuel',r.cf],['Capital remboursé année 1',r.capitalRepaid]].map(([l,v])=>`<div class="result"><span>${l}</span><b>${money(v)}</b></div>`).join('')}<div class="result"><span>Rentabilité brute / coût total</span><b>${r.gross.toFixed(2)} %</b></div></div>`}
function calcMerchant(v){
 const cost=num(v.price)*(1+num(v.fees)/100)+num(v.works)+num(v.holding);
 const saleFeesFraction=Math.min(100,Math.max(0,num(v.saleFees)))/100;
 const proceeds=num(v.sale)*(1-saleFeesFraction);
 const margin=proceeds-cost;
 const tax=Math.max(0,margin)*Math.min(100,Math.max(0,num(v.tax)))/100;
 const net=margin-tax;
 const returnPct=cost?net/cost*100:null;
 const targetFraction=Math.max(0,num(v.targetMargin))/100;
 const taxFraction=Math.min(100,Math.max(0,num(v.tax)))/100;
 const desiredProfit=cost*targetFraction;
 const targetSale=(1-saleFeesFraction)>0 && taxFraction<1? (cost+desiredProfit/(1-taxFraction))/(1-saleFeesFraction):null;
 const annualPct=returnPct!==null&&num(v.months)>0&&net>=-cost?((1+returnPct/100)**(12/num(v.months))-1)*100:null;
 return {cost,proceeds,margin,tax,net,returnPct,targetSale,annualPct};
}
function merchantPage(){const v=merchant;return `<div class="twocol"><div class="panel"><h2>Hypothèses d’achat-revente</h2><p class="soft">Préremplissage depuis l'annonce ; hypothèses modifiables.</p><div class="fields">${field('Prix d’achat (€)','price',v.price)}${field('Frais achat (%)','fees',v.fees,'number','0.1')}${field('Travaux (€)','works',v.works)}${field('Portage, financement et autres (€)','holding',v.holding)}${field('Prix de revente envisagé (€)','sale',v.sale)}${field('Frais vente (%)','saleFees',v.saleFees,'number','0.1')}${field('Impôt société hypothétique (%)','tax',v.tax,'number','0.1')}${field('Durée de l’opération (mois)','months',v.months)}${field('Marge nette cible / coût (%)','targetMargin',v.targetMargin,'number','0.1')}</div><div class="notice">Frais d'acquisition à renseigner selon l'éligibilité au régime de marchand de biens. Le coût de portage doit inclure, selon le cas, intérêts, assurance, charges, taxe foncière, frais fixes et imprévus. Aucun taux de TVA n'est présumé.</div></div><div class="panel"><h2>Marge et rentabilité prévisionnelles</h2><div id="merchantresults">${merchantResults()}</div><p class="footer-note">Estimation hors TVA immobilière (sur marge ou prix total selon le cas), récupération éventuelle de TVA, droits spéciaux, ventilation comptable et fiscalité définitive. La simulation ne valide ni le statut juridique, ni l'engagement de revendre, ni la marge réellement imposable. Faire vérifier le montage avant offre ferme.</p></div></div>`}
function merchantResults(){const r=calcMerchant(merchant);return `<div class="big-result"><div class="soft">Marge nette simplifiée après impôt hypothétique</div><div class="value">${money(r.net)}</div><div class="soft">Projection indicative hors régimes TVA particuliers</div></div><div class="results">${[['Coût total engagé',money(r.cost)],['Produit de revente après frais',money(r.proceeds)],['Marge avant impôt',money(r.margin)],['Impôt théorique',money(r.tax)],['Rentabilité nette sur coût',r.returnPct===null?'—':r.returnPct.toFixed(1)+' %'],['Rentabilité annualisée indicative',r.annualPct===null?'—':r.annualPct.toFixed(1)+' %'],['Prix de revente pour marge cible',r.targetSale===null?'Non calculable':money(r.targetSale)]].map(([l,v])=>`<div class="result"><span>${l}</span><b>${v}</b></div>`).join('')}</div>`}
function pipeline(){const cols=stages.filter(s=>s!=='Écarté');return `<div class="section-title"><h2>Suivi des dossiers</h2><button class="btn primary" data-action="new">+ Nouveau bien</button></div><div class="pipeline">${cols.map(s=>`<div class="column"><h3>${esc(s)} · ${items.filter(p=>p.stage===s).length}</h3>${items.filter(p=>p.stage===s).map(p=>`<div class="kanban-card"><b>${esc(p.city)}</b><span class="soft">${esc(p.title)} · ${money(p.price)}</span><select data-stage="${p.id}">${stages.map(x=>`<option ${x===p.stage?'selected':''}>${esc(x)}</option>`).join('')}</select></div>`).join('')}</div>`).join('')}</div>`}
function portfolio(){const selected=items.filter(p=>['Présélection','Contact agence','Visite','Négociation','Offre','Compromis','Acquisition'].includes(p.stage)&&p.strategy==='Locatif'),total=selected.reduce((a,p)=>a+num(p.price)*1.08+num(p.works_budget),0),rents=selected.reduce((a,p)=>a+num(p.rent_monthly),0);return `<div class="grid metrics">${metric('Enveloppe cible',money(settings.target))}${metric('Coût présélectionné',money(total),'Avec frais estimés à 8 %')}${metric('Reste sur enveloppe',money(settings.target-total))}${metric('Loyers bruts / mois',money(rents))}</div><div class="panel"><h2>Répartition des biens présélectionnés</h2>${selected.length?`<div class="bars">${selected.map(p=>`<div class="bar-item"><span style="width:130px;font-size:12px">${esc(p.city)}</span><div class="bar-bg"><div class="bar-fill" style="width:${Math.min(100,(num(p.price)*1.08+num(p.works_budget))/settings.target*100)}%"></div></div><b style="width:94px;text-align:right">${money(num(p.price)*1.08+num(p.works_budget))}</b></div>`).join('')}</div>`:blank('Aucune acquisition présélectionnée','Change le statut de biens locatifs depuis le pipeline.')}</div><div class="notice">Objectif du couple : ${money(settings.monthly)} par mois. La somme des loyers bruts n'est pas assimilable à un revenu patrimonial net distribuable.</div>`}
function criteriaPage(){
 const date=dailySearchCriteria.updated_at?new Date(dailySearchCriteria.updated_at).toLocaleString('fr-FR'):'Non renseignée';
 return `<div class="panel" style="max-width:900px"><h2>Modifier la veille quotidienne</h2><p>Cette consigne modifie les <strong>recherches de nouvelles annonces</strong> effectuées lors de la veille programmée à 8 h, et non le filtrage des annonces déjà enregistrées.</p><form id="dailyCriteriaForm"><label class="field" for="dailySearchPrompt">Consignes complémentaires de recherche<textarea id="dailySearchPrompt" name="extra_prompt" rows="9" maxlength="3000" style="width:100%;margin-top:8px;min-height:190px;padding:12px;border:1px solid #dce5e2;border-radius:8px;resize:vertical;font:inherit">${esc(dailySearchCriteria.extra_prompt)}</textarea></label><p class="soft">Exemple : rechercher des maisons avec terrain potentiellement divisible ; étudier l'accès indépendant, le PLU/PLUi et les coûts de viabilisation. Les critères de prix et de zones de la veille existante restent inchangés.</p><label style="display:flex;align-items:center;gap:8px;margin:12px 0"><input type="checkbox" name="enabled" ${dailySearchCriteria.enabled?'checked':''}> Appliquer ces consignes aux prochaines recherches quotidiennes</label><div class="toolbar"><button type="submit" class="btn primary">Enregistrer les critères de veille</button><span class="soft">Dernière modification : ${esc(date)}</span></div></form><p class="notice">Les deux comptes autorisés modifient une configuration commune. La tâche de veille relit les critères Supabase à chaque exécution ; si cet accès échoue, elle conserve ses consignes générales et signale l'échec.</p></div>`;
}
function settingsPage(){return `<div class="panel" style="max-width:760px"><h2>Paramètres patrimoniaux</h2><div class="fields">${field('Enveloppe investissements locatifs (€)','target',settings.target)}${field('Objectif de revenus mensuels (€)','monthly',settings.monthly)}</div><div class="toolbar" style="margin-top:18px"><button class="btn" data-action="export">Exporter les biens JSON</button><button class="btn" data-action="import">Importer JSON</button></div></div><div class="panel" style="max-width:760px"><h2>Connexion et confidentialité</h2><p>Connecté avec <b>${esc(session.user.email||'compte Supabase')}</b>. Les données sont protégées par des règles RLS : chaque utilisateur voit uniquement ses propres biens.</p><p class="soft">Le partage familial n'est pas encore implémenté dans cette V1. Pour partager entre deux comptes, une évolution des règles de groupe familial est nécessaire.</p><button class="btn warn" data-action="logout">Se déconnecter</button></div>`}
function title(){return view==='market'?['Marchés & réglementation','Prix, loyers, tendances territoriales et évolutions juridiques documentées']:view==='criteria'?['Critères de veille quotidienne','Définissez les recherches de nouvelles opportunités immobilières']:view==='portfolio'?['Portefeuille SCI','Trésorerie et projections des biens réellement détenus']:view==='map'?['Carte des opportunités','Localisez les annonces avec des coordonnées renseignées et vérifiées']:view==='pipeline'?['Sélection et suivi','Décidez de visiter, négocier, retenir ou écarter chaque bien']:view==='simulation'?['Simulation locative','Étudiez le financement et le cash-flow d’un bien locatif en SCI à l’IS']:view==='merchant'?["Simulation marchand de biens","Évaluez la marge et le prix de revente d’une opération d’achat-revente"]:['Analyse des annonces','Comprenez l’opportunité en quelques secondes, puis ouvrez l’annonce originale']}
function render(){if(!session){renderLogin();return}if(!['catalog','map','pipeline','simulation','merchant','portfolio','market','criteria'].includes(view))view='catalog';const [heading,sub]=title();$('#app').className='';$('#app').innerHTML=`<div class="mobile-top">Lambrix Immo <select id="mobile-nav">${tabs.map(([k,,n])=>`<option value="${k}" ${k===view?'selected':''}>${n}</option>`).join('')}</select></div><div class="shell"><aside><div class="brand"><img class="brand-mark" src="./lambrix-logo.svg" alt="" aria-hidden="true"><div class="brand-name">Lambrix <span>Immo</span><div class="brand-tagline">ANALYSE & SÉLECTION</div></div></div>${tabs.map(([k,icon,name])=>`<button class="nav ${view===k?'active':''}" data-tab="${k}"><span style="font-size:18px;width:20px">${icon}</span>${name}</button>`).join('')}<div class="side-bottom">● Base sécurisée Supabase<br>${esc(session.user.email||'')}<br><button class="btn tiny" style="margin-top:12px" data-action="logout">Déconnexion</button></div></aside><main><div class="top"><div><div class="eyebrow">Veille immobilière privée · V3.2</div><h1>${heading}</h1><p class="subtitle">${sub}</p></div><div class="toolbar"><button class="btn" data-action="refresh">↻ Actualiser</button><button class="btn primary" data-action="new">+ Ajouter un bien</button></div></div>${view==='catalog'?catalog():view==='map'?mapPage():view==='pipeline'?pipeline():view==='merchant'?merchantPage():view==='portfolio'?portfolioPage():view==='market'?marketPage():view==='criteria'?criteriaPage():simulate()}<div class="toolbar" style="margin-top:20px"><button class="btn" data-action="import">Importer une veille JSON</button><button class="btn" data-action="export">Exporter les annonces</button></div><div class="footer-note">Lambrix Immo V3.2 · Données protégées par compte · Analyse à valider sur l’annonce source</div></main></div>${modal==='detail'?detailHTML():modal==='compare'?compareHTML():modal==='asset'?portfolioAssetForm(editingAsset||{}):modal==='bank'?bankForm(editing||{}):modal?modalHTML():''}`;if(view==='map'){prepareMap();if(!geocodeTried&&!geocodeRunning&&items.some(p=>!validCoords(p)&&p.address&&p.city&&!p.geo_checked_at)){geocodeTried=true;void runGeocode()}}}
function modalHTML(){const p=editing||{},i=p.images||[],t=editing?'Modifier une fiche':'Ajouter un bien';return `<div class="dialog-back"><div class="dialog"><div class="dialog-head"><h2>${t}</h2><button class="btn tiny" data-action="close">Fermer ✕</button></div><form id="propertyForm"><div class="fields">${field('Titre *','title',p.title||'','text')}${field('Ville *','city',p.city||'','text')}${field('Prix d’achat (€) *','price',p.price||0)}${field('Surface (m²)','area',p.area||0,'number','0.1')}${pick('Stratégie','strategy',['Locatif','Achat-revente','Patrimonial'],p.strategy||'Locatif')}${pick('Statut','stage',stages,p.stage||'Découverte')}${pick('État de l’annonce','listing_status',listingStatuses,p.listing_status||'À vérifier')}${field('Loyer mensuel estimé (€)','rent_monthly',p.rent_monthly||0)}${field('Travaux estimés (€)','works_budget',p.works_budget||0)}${field('Charges annuelles (€)','expenses_annual',p.expenses_annual||0)}${field('Prix de marché comparable (€/m²)','market_price_sqm',p.market_price_sqm??'')}${field('Prix de revente estimé après travaux (€)','resale_estimate',p.resale_estimate??'')}${field('Type de bien','property_type',p.property_type||'Appartement','text')}${field('DPE','dpe',p.dpe||'','text')}${field('Lien annonce','source_url',p.source_url||'','url')}${field('Adresse','address',p.address||'','text')}${field('Latitude (si vérifiée)','latitude',p.latitude??'','number','0.000001')}${field('Longitude (si vérifiée)','longitude',p.longitude??'','number','0.000001')}${field('Précision / origine de la position','geo_precision',p.geo_precision||'','text')}</div><div class="notice">Scoring automatique : complète les données chiffrées et documente leurs sources ci-dessous. Sans justificatif, la fiabilité reste faible.</div><div class="fields">${field('Source des comparables de vente','market_evidence',p.market_evidence||'','text')}${field('Source du loyer','rent_evidence',p.rent_evidence||'','text')}${field('Source du chiffrage travaux','works_evidence',p.works_evidence||'','text')}${field('Étude de la demande locative','demand_evidence',p.demand_evidence||'','text')}${field('Source du prix de revente','resale_evidence',p.resale_evidence||'','text')}${field('Justificatifs copropriété / réglementation','legal_evidence',p.legal_evidence||'','text')}</div><div style="margin-top:12px" class="field">Description<textarea data-f="description">${esc(p.description||'')}</textarea></div><div class="field" style="margin-top:12px">Photos (une URL HTTPS par ligne, uniquement si vous avez le droit de les utiliser)<textarea data-f="photos">${esc(i.join('\n'))}</textarea></div><div class="field" style="margin-top:12px">Notes<textarea data-f="notes">${esc(p.notes||'')}</textarea></div><div class="toolbar" style="margin-top:18px;justify-content:flex-end">${editing?`<button type="button" class="btn warn" data-action="delete" data-id="${p.id}">Supprimer</button>`:''}${p.source_url?`<a class="btn" target="_blank" rel="noopener noreferrer" href="${esc(p.source_url)}">Annonce ↗</a>`:''}<button type="submit" class="btn primary">Enregistrer</button></div></form></div></div>`}
function renderLogin(){const current=$('#app');current.className='';current.innerHTML=`<div class="login"><div class="login-panel"><div class="eyebrow">Investissement immobilier</div><div class="login-brand"><img src="./lambrix-logo.svg" class="login-brand-mark" alt="Logo Lambrix Immo"><h1>Lambrix Immo</h1></div><p class="subtitle">Votre espace de veille et d'analyse patrimoniale sécurisé.</p><div class="hintbox">Connexion par e-mail avec Supabase Auth. Si vous n'avez pas encore de compte, créez-en un ci-dessous.</div><form id="authForm"><label class="field">Adresse e-mail<input required type="email" name="email" autocomplete="email" placeholder="vous@exemple.fr"></label><label class="field">Mot de passe<input required minlength="8" type="password" name="password" autocomplete="current-password" placeholder="8 caractères minimum"></label><button class="btn primary" type="submit">Se connecter</button></form><button class="btn" type="button" data-action="signup" style="margin-top:10px;width:100%">Créer mon accès</button><div id="signupFeedback" role="status" aria-live="polite" style="display:none;margin-top:12px;padding:12px;border-radius:8px;background:#fff2e1;color:#6b4512;font-size:13px;line-height:1.55"></div><p class="footer-note">Ne jamais communiquer votre mot de passe à un tiers. Un e-mail de confirmation peut être demandé selon les réglages du projet.</p></div></div>`}
async function load(){
 loading=true;
 const [pr,hr,ir,cr,wr,rr,risk,assets,decisions,shares,bank]=await Promise.all([
  db.from('properties').select('*').order('first_seen',{ascending:false}).limit(1000),
  db.from('price_history').select('property_id,price,recorded_at').order('recorded_at',{ascending:true}).limit(5000),
  db.from('listing_ingestion_runs').select('id,source,status,created_at,total,created_count,updated_count,price_changes,rejected_count,failed_count').order('created_at',{ascending:false}).limit(10),
  db.from('property_comparables').select('*').order('sold_at',{ascending:false}).limit(3000),
  db.from('property_work_items').select('*').order('created_at',{ascending:true}).limit(3000),
  db.from('property_rental_scenarios').select('*').order('created_at',{ascending:true}).limit(3000),
  db.from('property_risk_reviews').select('*').order('checked_at',{ascending:false}).limit(3000),
 db.from('portfolio_assets').select('*').order('created_at',{ascending:false}).limit(500),
 db.from('property_decision_log').select('*').order('created_at',{ascending:false}).limit(3000),
 db.from('family_shares').select('owner_id,member_id,created_at').limit(50),
 db.from('bank_financing_dossiers').select('*').limit(1000)
 ]);
 loading=false;
 if(pr.error)notify('Erreur de chargement : '+pr.error.message);else{items=pr.data||[];if(modal==='detail'&&editing?.id)editing=items.find(x=>x.id===editing.id)||editing;}
 priceHistory={};if(!hr.error)for(const h of hr.data||[])(priceHistory[h.property_id]??=[]).push(h);
 ingestionRuns=ir.error?[]:ir.data||[];
 saleComparables={};if(!cr.error)for(const c of cr.data||[])(saleComparables[c.property_id]??=[]).push(c);
 workItems={};if(!wr.error)for(const w of wr.data||[])(workItems[w.property_id]??=[]).push(w);else notify('Postes travaux indisponibles : '+wr.error.message);
 rentalScenarios={};if(!rr.error)for(const r of rr.data||[])(rentalScenarios[r.property_id]??=[]).push(r);else notify('Stratégies locatives indisponibles : '+rr.error.message);
 riskReviews={};if(!risk.error)for(const v of risk.data||[])(riskReviews[v.property_id]??=[]).push(v);else notify('Diagnostics indisponibles : '+risk.error.message);
portfolioAssets=assets.error?[]:assets.data||[];familyShares=shares.error?[]:shares.data||[];const criteria=await db.from('daily_search_criteria').select('extra_prompt,enabled,updated_at').eq('owner_id',workspaceOwner()).maybeSingle();if(!criteria.error&&criteria.data)dailySearchCriteria=criteria.data;else if(criteria.error)notify('Critères de veille indisponibles : '+criteria.error.message);bankDossiers={};if(!bank.error)for(const d of bank.data||[])bankDossiers[d.property_id]=d;else notify('Dossiers bancaires indisponibles : '+bank.error.message);decisionLogs={};if(!decisions.error)for(const d of decisions.data||[])(decisionLogs[d.property_id]??=[]).push(d);
 render();
}
function formData(form){const data={};form.querySelectorAll('[data-f]').forEach(x=>{let v=x.value.trim();if(['price','area','rent_monthly','works_budget','expenses_annual','market_price_sqm','resale_estimate','latitude','longitude'].includes(x.dataset.f))v=num(v);if(['latitude','longitude'].includes(x.dataset.f)&&x.value.trim()==='')v=null;if(x.dataset.f==='score')v=v===''?null:Math.max(0,Math.min(100,num(v)));if(x.dataset.f==='photos'){data.images=v.split('\n').map(s=>s.trim()).filter(x=>/^https:\/\//.test(x));return}data[x.dataset.f]=v});return data}
async function saveProperty(form){const p=formData(form);if(!p.title||!p.city||p.price<0){notify('Titre, ville et prix valides requis');return}if(p.source_url&&!/^https?:\/\//i.test(p.source_url)){notify('Lien d’annonce invalide');return}if((p.latitude===null)!==(p.longitude===null)||(p.latitude!==null&&(Math.abs(p.latitude)>90||Math.abs(p.longitude)>180))){notify('Latitude et longitude doivent être renseignées ensemble et dans leurs limites');return}const was=editing;const payload={...p,owner_id:was?.owner_id||workspaceOwner(),updated_at:new Date().toISOString()};if(p.latitude!==null)payload.geo_checked_at=new Date().toISOString();const resp=was?await db.from('properties').update(payload).eq('id',was.id).select().single():await db.from('properties').insert(payload).select().single();if(resp.error){notify('Enregistrement impossible : '+resp.error.message);return}if(!was||num(was.price)!==num(p.price)){const hist=await db.from('price_history').insert({property_id:resp.data.id,owner_id:resp.data.owner_id,price:p.price});if(hist.error)notify('Fiche sauvegardée, mais historique non enregistré : '+hist.error.message)}modal=null;editing=null;await load();notify('Fiche enregistrée')}
function validImport(p){return p&&typeof p==='object'&&typeof p.title==='string'&&typeof p.city==='string'&&p.title.trim()&&p.city.trim()&&Number.isFinite(Number(p.price))&&Number(p.price)>=0}
async function importJSON(file){
 if(!file||!session?.access_token)return;
 try{
  const raw=JSON.parse(await file.text());
  const payload=Array.isArray(raw)?{properties:raw,source:'import-json'}:{...raw,source:raw.source||'import-json'};
  if(!Array.isArray(payload.properties))throw Error('Tableau attendu : {properties:[...]}');
  const {data,error}=await db.functions.invoke('lambrix-ingest',{body:payload});
  if(error)throw Error(error.message||'Échec de la fonction sécurisée');
  if(!data?.run_id)throw Error('Réponse de la fonction incomplète');
  importReport={created:data.created,updated:data.updated,unchanged:data.unchanged,priceChanges:data.priceChanges,rejected:data.rejected,failed:data.failed,runId:data.run_id};
  await load();
  notify('Import enregistré : '+data.created+' nouveaux, '+data.updated+' actualisés, '+data.priceChanges+' variations, '+data.rejected+' rejetés'+(data.failed?', '+data.failed+' erreurs':''));
 }catch(e){notify('Import sécurisé impossible : '+e.message)}
}
async function exportJSON(){const b=new Blob([JSON.stringify(items,null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='lambrix-immo-biens-'+new Date().toISOString().slice(0,10)+'.json';a.click();URL.revokeObjectURL(a.href)}
async function eventClick(e){const btn=e.target.closest('[data-action],[data-tab]');if(!btn)return;const {action,tab,id}=btn.dataset;if(tab){clearChat();view=tab;modal=null;render();return}if(action==='togglefilters'){catalogFiltersOpen=!catalogFiltersOpen;render();return}if(action==='resetfilters'){filter={q:'',strategy:'Toutes',city:'Toutes',sort:'score',min:30000,max:150000,dpe:'Tous',stage:'Tous'};render();return}if(action==='compare'){if(comparison.size<2)return;modal='compare';render();return}if(['detail','comparables','workshop','rentalstrategies','risk','chat-open'].includes(action)){editing=items.find(p=>p.id===id);modal='detail';render();void openPropertyChat(id);const selector={comparables:'#comparableForm',workshop:'#workForm',rentalstrategies:'#rentalScenarioForm',risk:'#riskReviewForm','chat-open':'#chat-panel'}[action];if(selector)document.querySelector(selector)?.scrollIntoView({block:'center',behavior:'smooth'});return}if(action==='simulate'){const p=items.find(p=>p.id===id);if(!p)return;financeFrom(p);return}if(action==='merchant-simulate'){const p=items.find(p=>p.id===id);if(!p)return;merchantFrom(p);return}if(action==='new'){editing=null;modal='edit';render();return}if(action==='edit'){editing=items.find(p=>p.id===id);modal='edit';render();return}if(action==='close'){clearChat();modal=null;editing=null;render();return}if(action==='geocode'){geocodeTried=true;await runGeocode();return}if(action==='print-report'){const p=items.find(x=>x.id===id);if(p)printableReport(p);return}if(action==='bank-open'){const p=items.find(x=>x.id===id&&canManage(x));if(!p)return notify('Dossier bancaire réservé aux comptes autorisés');clearChat();editing=p;modal='bank';render();return}if(action==='print-bank'){const p=items.find(x=>x.id===id&&canManage(x));if(!p)return;const d=bankDossiers[id]||bankDraft(p);printBankDossier(p,d);return}if(action==='revoke-family'){if(!confirm('Révoquer l’accès de ce membre à tes données partagées ?'))return;const {error}=await db.from('family_shares').delete().eq('owner_id',workspaceOwner()).eq('member_id',id);if(error)notify('Révocation impossible : '+error.message);else{await load();notify('Accès révoqué')}return}if(action==='new-asset'){editingAsset=null;modal='asset';render();return}if(action==='edit-asset'){editingAsset=portfolioAssets.find(x=>x.id===id&&canManage(x))||null;if(!editingAsset)return notify('Actif non accessible pour ce compte');modal='asset';render();return}if(action==='delete-asset'){if(!editingAsset||!canManage(editingAsset))return;if(!confirm('Retirer cet actif sans supprimer son annonce ?'))return;const {error}=await db.from('portfolio_assets').delete().eq('id',id).eq('owner_id',workspaceOwner());if(error)notify(error.message);else{editingAsset=null;modal=null;await load();notify('Actif retiré')}return}if(action==='chat-refresh'){await refreshChat(id);return}if(action==='refresh'){await load();notify('Données actualisées');return}if(action==='remove-work'||action==='remove-rental'){
 const table=action==='remove-work'?'property_work_items':'property_rental_scenarios';
 if(!confirm('Supprimer cet élément ?'))return;
 const {error}=await db.from(table).delete().eq('id',id).eq('owner_id',workspaceOwner());
 if(error)notify('Suppression impossible : '+error.message);else{await load();notify('Élément supprimé')}
 return;
}
if(action==='apply-works'){
 const p=items.find(x=>x.id===id);if(!p)return;
 const a=worksAnalysis(p);if(!a.lines.length)return;
 if(!confirm('Remplacer le budget travaux actuel ('+money(p.works_budget)+') par '+money(a.total)+' (postes et 10 % imprévus) ?'))return;
 const {error}=await db.from('properties').update({works_budget:a.total,works_evidence:'Budget détaillé de '+a.lines.length+' poste(s) + 10 % imprévus ; vérifier les devis associés.',updated_at:new Date().toISOString()}).eq('id',p.id).eq('owner_id',workspaceOwner());
 if(error)notify('Mise à jour impossible : '+error.message);else{await load();notify('Budget global travaux actualisé')}
 return;
}
if(action==='removecomp'){if(!confirm('Retirer cette vente comparable ?'))return;const {error}=await db.from('property_comparables').delete().eq('id',id).eq('owner_id',workspaceOwner());if(error)notify(error.message);else{await load();notify('Comparables mis à jour')}return}if(action==='applycomp'){const p=items.find(x=>x.id===id),a=p&&comparableAnalysis(p);if(!a?.ready){notify('Au moins 3 comparables compatibles sont requis');return}const sources=a.matched.map(c=>c.source_url).join(' ; ');const {error}=await db.from('properties').update({market_price_sqm:Math.round(a.median),market_evidence:'Médiane de '+a.matched.length+' ventes enregistrées manuellement le '+new Date().toLocaleDateString('fr-FR')+'. Sources : '+sources,updated_at:new Date().toISOString()}).eq('id',p.id).eq('owner_id',workspaceOwner());if(error)notify('Enregistrement impossible : '+error.message);else{await load();notify('Médiane enregistrée. Prix de revente après travaux à saisir séparément.')}return}if(action==='checklisting'){if(!session?.user?.id||!listingStatuses.includes(btn.dataset.status))return;const payload={listing_status:btn.dataset.status,last_checked_at:new Date().toISOString(),updated_at:new Date().toISOString()};const {error}=await db.from('properties').update(payload).eq('id',id).eq('owner_id',workspaceOwner());if(error)notify('Vérification non enregistrée : '+error.message);else{await load();notify('État de l’annonce mis à jour')}return}if(action==='delete'){if(!confirm('Supprimer définitivement ce bien et son historique ?'))return;const {error}=await db.from('properties').delete().eq('id',id);if(error)notify(error.message);else{modal=null;await load();notify('Bien supprimé')}return}if(action==='logout'){await db.auth.signOut();return}if(action==='export'){exportJSON();return}if(action==='import'){const f=document.createElement('input');f.type='file';f.accept='.json,application/json';f.onchange=()=>importJSON(f.files[0]);f.click();return}if(action==='signup'){const form=$('#authForm'),box=$('#signupFeedback'),email=form?.elements.email.value?.trim(),password=form?.elements.password.value;const show=(message,success=false)=>{if(!box)return;box.style.display='block';box.style.background=success?'#e4f4eb':'#fff2e1';box.style.color=success?'#185a41':'#6b4512';box.textContent=message};if(!email||!password){show('Saisis ton adresse e-mail et un mot de passe (8 caractères minimum) avant de cliquer sur Créer mon accès.');return}if(!form.reportValidity())return;btn.disabled=true;btn.textContent='Création du compte…';try{const {data,error}=await db.auth.signUp({email,password,options:{emailRedirectTo:window.location.origin}});if(error)throw error;if(data?.session){show('Compte créé et session ouverte. Tu peux commencer à utiliser Lambrix Immo.',true)}else{show('Demande envoyée. Consulte ta boîte e-mail (et les spams) pour confirmer ton compte. Si rien ne parvient, vérifie les paramètres Authentication → Providers → Email de Supabase.',true)}}catch(err){show('Création impossible : '+(err?.message||String(err))+' — Copie ce message pour que nous corrigions le paramétrage Supabase.')}finally{btn.disabled=false;btn.textContent='Créer mon accès'}}}
document.addEventListener('click',eventClick);
document.addEventListener('submit',async e=>{if(e.target.id==='authForm'){e.preventDefault();const email=e.target.elements.email.value,password=e.target.elements.password.value;const {error}=await db.auth.signInWithPassword({email,password});if(error)notify('Connexion impossible : '+error.message)}else if(e.target.id==='propertyForm'){e.preventDefault();await saveProperty(e.target)}
else if(e.target.id==='dailyCriteriaForm'){e.preventDefault();const f=e.target;const extra_prompt=String(f.elements.extra_prompt.value||'').trim();const enabled=f.elements.enabled.checked;if(extra_prompt.length>3000){notify('Limite : 3000 caractères');return}const {data,error}=await db.from('daily_search_criteria').upsert({owner_id:workspaceOwner(),extra_prompt,enabled,updated_at:new Date().toISOString()},{onConflict:'owner_id'}).select('extra_prompt,enabled,updated_at').single();if(error){notify('Critères non enregistrés : '+error.message);return}dailySearchCriteria=data;render();notify('Critères enregistrés pour la veille quotidienne');}
else if(e.target.id==='bankDossierForm'){
 e.preventDefault();
 const f=e.target,id=f.dataset.propertyId,property=items.find(x=>x.id===id&&canManage(x));
 if(!property)return notify('Dossier bancaire réservé aux comptes autorisés');
 const values=new FormData(f),payload={owner_id:workspaceOwner(),property_id:id};
 for(const k of BANK_NUMERIC){
  const raw=String(values.get(k)||'').trim();
  const n=raw===''?null:Number(raw);
  if(n!==null&&(!Number.isFinite(n)||n<0)){notify('Montant invalide : '+k);return}
  payload[k]=n;
 }
 for(const k of ['project_name','borrower_entity','project_purpose','project_summary','bank_contact','project_strengths','major_risks','guarantees','documents'])payload[k]=String(values.get(k)||'').trim()||null;
 if(payload.interest_rate_pct>30||payload.insurance_pct>10||payload.loan_years!==null&&(!Number.isInteger(payload.loan_years)||payload.loan_years<1||payload.loan_years>40)||['occupancy_pct','stress_occupancy_pct','stress_expense_increase_pct'].some(k=>payload[k]!==null&&payload[k]>100)){
  notify('Vérifier taux, durée et pourcentages');return;
 }
 const {error}=await db.from('bank_financing_dossiers').upsert(payload,{onConflict:'owner_id,property_id'});
 if(error)return notify('Dossier non enregistré : '+error.message);
 await load();notify('Dossier bancaire enregistré. Vérifier les champs avant export PDF.');
}
else if(e.target.id==='chatForm'){
 e.preventDefault();if(chatBusy)return;
 const form=e.target,id=form.dataset.propertyId,property=items.find(p=>p.id===id);
 const message=String(new FormData(form).get('body')||'').trim();
 if(!property||!message||message.length>2000){notify('Message de 1 à 2000 caractères requis');return}
 chatBusy=true;const button=form.querySelector('button[type="submit"]');if(button)button.disabled=true;
 try{
  const {error}=await db.from('property_chat_messages').insert({property_id:id,owner_id:property.owner_id,author_id:session.user.id,body:message});
  if(error)throw error;
  form.reset();await refreshChat(id);
 }catch(e){notify('Message non envoyé : '+(e.message||e))}
 finally{chatBusy=false;if(button?.isConnected)button.disabled=false}
}
else if(e.target.id==='decisionForm'){
 e.preventDefault();const f=e.target,fd=new FormData(f),payload={owner_id:(items.find(p=>p.id===f.dataset.propertyId)||{}).owner_id,author_id:session.user.id,property_id:f.dataset.propertyId,decision:String(fd.get('decision')),comment:String(fd.get('comment')||'').trim()};
 if(!payload.comment)return notify('Motif requis');
 const {error}=await db.from('property_decision_log').insert(payload);
 if(error)notify(error.message);else{await load();notify('Décision enregistrée')}
}
else if(e.target.id==='familyInviteForm'){
 e.preventDefault();const fd=new FormData(e.target),email=String(fd.get('email')||'').trim();
 try{const {data,error}=await db.functions.invoke('lambrix-family-share',{body:{email}});
 if(error)throw Error(error.message||'Invitation impossible');
 if(data?.error)throw Error(data.error);
 await load();notify('Accès familial autorisé pour le compte confirmé.');}
 catch(e){notify('Partage non activé : '+(e.message||e))}
}
else if(e.target.id==='acquisitionProjectionForm'){
 e.preventDefault();
 const f=new FormData(e.target),v=k=>Number(f.get(k));
 const input=Object.fromEntries(['purchase_price','deposit','works','fees','rate','years','rent','occupancy','annual_costs','annual_depreciation'].map(k=>[k,v(k)]));
 if(Object.values(input).some(x=>!Number.isFinite(x)||x<0)||input.rate>30||input.years<=0||input.years>40||input.occupancy>100||input.purchase_price<=0||input.deposit>input.purchase_price+input.works+input.fees){notify('Paramètres d’acquisition invalides');return}
 const principal=Math.max(0,input.purchase_price+input.works+input.fees-input.deposit);
 const monthlyRate=input.rate/1200,months=Math.round(input.years*12);
 const monthly=principal>0?(monthlyRate===0?principal/months:principal*monthlyRate/(1-Math.pow(1+monthlyRate,-months))):0;
 projectedAcquisition={input,asset_name:'Acquisition hypothétique',legal_entity:'SCI à confirmer',outstanding_principal:principal,loan_rate_annual:input.rate,loan_remaining_months:months,loan_monthly:monthly,rental_income_monthly:input.rent,occupancy_percent:input.occupancy,nonrecoverable_expenses_annual:input.annual_costs,annual_other_deductible_costs:0,annual_depreciation:input.annual_depreciation};
 render();notify('Comparaison calculée à partir des hypothèses saisies');
}
else if(e.target.id==='assetForm'){
 e.preventDefault();const f=e.target,fd=new FormData(f),val=k=>Number(fd.get(k));
 const p={owner_id:workspaceOwner(),asset_name:String(fd.get('asset_name')||'').trim(),legal_entity:String(fd.get('legal_entity')||'').trim(),acquired_on:fd.get('acquired_on')||null,property_id:fd.get('property_id')||null,current_value:fd.get('current_value')===''?null:val('current_value'),notes:String(fd.get('notes')||'').trim(),loan_rate_annual:fd.get('loan_rate_annual')===''?null:val('loan_rate_annual'),loan_remaining_months:fd.get('loan_remaining_months')===''?null:val('loan_remaining_months'),annual_depreciation:fd.get('annual_depreciation')===''?null:val('annual_depreciation')};
 for(const k of ['purchase_price','works_paid','acquisition_fees','outstanding_principal','loan_monthly','rental_income_monthly','nonrecoverable_expenses_annual','annual_other_deductible_costs','occupancy_percent'])p[k]=val(k);
 if(!p.asset_name||!p.legal_entity||Object.values(p).some(x=>typeof x==='number'&&(!Number.isFinite(x)||x<0))||p.occupancy_percent>100)return notify('Montants ou occupation invalides');
 const q=f.dataset.assetId?db.from('portfolio_assets').update({...p,updated_at:new Date().toISOString()}).eq('id',f.dataset.assetId).eq('owner_id',workspaceOwner()):db.from('portfolio_assets').insert(p);
 const {error}=await q;if(error)return notify(error.message);
 editingAsset=null;modal=null;await load();notify('Actif enregistré')
}else if(e.target.id==='workForm'){
 e.preventDefault();const f=e.target,fd=new FormData(f),amount=Number(fd.get('amount'));
 if(!Number.isFinite(amount)||amount<0)return notify('Montant de travaux invalide');
 const payload={owner_id:workspaceOwner(),property_id:f.dataset.propertyId,category:String(fd.get('category')),amount,description:String(fd.get('description')||'').trim(),source:String(fd.get('source')||'').trim()||null};
 const {error}=await db.from('property_work_items').insert(payload);
 if(error)notify('Enregistrement impossible : '+error.message);else{await load();notify('Poste travaux ajouté')}
}else if(e.target.id==='rentalScenarioForm'){
 e.preventDefault();const f=e.target,fd=new FormData(f);
 const revenue=Number(fd.get('annual_revenue')),costs=Number(fd.get('annual_operating_costs')),occupancy=Number(fd.get('occupancy_pct')),fee=Number(fd.get('management_fee_pct'));
 if(![revenue,costs,occupancy,fee].every(Number.isFinite)||revenue<0||costs<0||occupancy<0||occupancy>100||fee<0||fee>100)return notify('Hypothèses financières invalides');
 const payload={owner_id:workspaceOwner(),property_id:f.dataset.propertyId,scenario_type:String(fd.get('scenario_type')),annual_revenue:revenue,annual_operating_costs:costs,occupancy_pct:occupancy,management_fee_pct:fee,assumptions:String(fd.get('assumptions')||'').trim()};
 const {error}=await db.from('property_rental_scenarios').upsert(payload,{onConflict:'owner_id,property_id,scenario_type'});
 if(error)notify('Scénario non enregistré : '+error.message);else{await load();notify('Scénario locatif enregistré')}
}else if(e.target.id==='riskReviewForm'){
 e.preventDefault();const f=e.target,fd=new FormData(f),url=String(fd.get('source_url')||'').trim();
 if(url&&!/^https?:\/\//i.test(url)){notify('Lien justificatif invalide');return}
 const payload={owner_id:workspaceOwner(),property_id:f.dataset.propertyId,category:String(fd.get('category')),assessment:String(fd.get('assessment')),finding:String(fd.get('finding')||'').trim(),source_url:url||null,checked_at:new Date().toISOString()};
 if(!payload.finding){notify('Décrire la vérification et sa source');return}if(payload.assessment==='Conforme selon justificatif'&&!payload.source_url){notify('Lien vers une preuve indispensable pour déclarer conforme');return}
 const {error}=await db.from('property_risk_reviews').upsert(payload,{onConflict:'owner_id,property_id,category'});
 if(error)notify('Échec enregistrement risque : '+error.message);else{await load();notify('Vérification de risque enregistrée')}
}else if(e.target.id==='comparableForm'){e.preventDefault();const f=e.target,fd=new FormData(f),propertyId=f.dataset.propertyId;const data={owner_id:workspaceOwner(),property_id:propertyId,sold_at:String(fd.get('sold_at')),city:String(fd.get('city')).trim(),district:String(fd.get('district')).trim()||null,property_type:String(fd.get('property_type')),area:Number(fd.get('area')),sale_price:Number(fd.get('sale_price')),source_name:String(fd.get('source_name')).trim(),source_url:String(fd.get('source_url')).trim(),description:String(fd.get('description')).trim()||null};if(!data.source_url.startsWith('https://')&&!data.source_url.startsWith('http://')){notify('Lien source requis');return}if(data.sale_price<=0||data.area<=0){notify('Prix ou surface non valides');return}const {error}=await db.from('property_comparables').insert(data);if(error){notify('Comparable refusé : '+error.message);return}await load();notify('Vente de référence ajoutée')} });
document.addEventListener('change',async e=>{const t=e.target;if(t.id==='mobile-nav'){view=t.value;render()}if(t.id==='strategyFilter'){filter.strategy=t.value;render()}if(t.id==='cityFilter'){filter.city=t.value;render()}if(t.id==='sortFilter'){filter.sort=t.value;render()}if(t.id==='dpeFilter'){filter.dpe=t.value;render()}if(t.id==='stageFilter'){filter.stage=t.value;render()}if(t.id==='priceMin'){filter.min=Math.max(0,num(t.value));render()}if(t.id==='priceMax'){filter.max=Math.max(0,num(t.value));render()}if(t.dataset.compare){if(t.checked)comparison.add(t.dataset.compare);else comparison.delete(t.dataset.compare);render()}if(t.dataset.stage){const {error}=await db.from('properties').update({stage:t.value}).eq('id',t.dataset.stage);if(error)notify(error.message);else await load()}});
document.addEventListener('input',e=>{const t=e.target;if(t.id==='search'){filter.q=t.value;const cursor=t.selectionStart;render();const x=$('#search');x?.focus();x?.setSelectionRange(cursor,cursor);return}if(!t.dataset.f||t.closest('#propertyForm'))return;const key=t.dataset.f,value=num(t.value);if(view==='simulation'){finance[key]=value;$('#financeresults').innerHTML=financeResults(calcFinance(finance))}if(view==='merchant'){merchant[key]=value;$('#merchantresults').innerHTML=merchantResults()}if(view==='settings'){settings[key]=value}});
(async()=>{try{const {data,error}=await db.auth.getSession();if(error)throw error;session=data.session;db.auth.onAuthStateChange((_event,s)=>{const prev=session?.user?.id;session=s;if(s&&s.user.id!==prev)load();else if(!s){items=[];renderLogin()}});if(session)await load();else renderLogin()}catch(e){$('#app').textContent='Connexion impossible à Supabase : '+e.message}})();

attachMarketFilters();
