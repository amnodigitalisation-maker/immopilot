// Lambrix Immo — tableau de bord Marchés & Réglementation
// Instantané éditorial vérifié le 30 novembre 2026. Aucune actualisation automatique.
const OBS_DATE='30 novembre 2026';
const sources={
ma:'https://www.meilleursagents.com/prix-immobilier/pays-de-la-loire/',
oll:'https://www.observatoires-des-loyers.org/connaitre-les-loyers/carte-des-niveaux-de-loyers?annee=2025',
ollNantes:'https://www.observatoires-des-loyers.org/connaitre-les-loyers/carte-des-niveaux-de-loyers/agglomeration-de-nantes',
notaires:'https://www.vlt.notaires.fr/documents/note-de-conjoncture-immobiliere-73-octobre-2026.pdf',
dpe:'https://www.service-public.gouv.fr/particuliers/vosdroits/F35978/0_1?lang=fr',
rent:'https://www.service-public.fr/particuliers/actualites/A17566',
leases:'https://www.service-public.gouv.fr/particuliers/actualites/A19067?lang=fr',
tourism:'https://www.service-public.gouv.fr/particuliers/vosdroits/F2043',
valencia:'https://sede.gva.es/es/detall-tramit?id_proc=19207&version=red',
tax:'https://www.service-public.gouv.fr/particuliers/actualites/A18896',
dvf:'https://explore.data.gouv.fr/fr/immobilier',
epci:'https://www.data.gouv.fr/datasets/loyers-prix-et-rendement-locatif-brut-par-commune-millesime-2026'
};
const zones=[
{id:'nantes',name:'Nantes',scope:'Ville et métropole',price:3330,rent:14.7,market:'Estimation au 1er novembre 2026, appartements (MeilleursAgents). À comparer à la médiane des actes notariés, non aux seuls prix affichés.',evolution:'Médiane notariale des appartements anciens : 3 280 €/m², −3,1 % sur un an au T2 2026 (périmètre et méthode différents).',rentContext:'Agglomération de Nantes : 12,2 €/m²/mois hors charges, médiane des loyers en place (observatoire 2025).',note:'Analyser par quartier, copropriété et desserte. Le loyer de relocation d’un studio ne correspond pas nécessairement à la médiane des loyers en place.',links:['ma','notaires','ollNantes']},
{id:'reze',name:'Rezé et Nantes Sud',scope:'Périphérie prioritaire',price:null,rent:null,market:'Pas d’indicateur communal suffisamment homogène retenu dans cet instantané.',evolution:'Suivre les actes DVF par adresse, le type de logement et les transactions comparables.',rentContext:'Utiliser l’observatoire de Nantes par secteur plutôt que la médiane de toute la métropole.',note:'Privilégier la proximité de Nantes, transports, demande étudiante et charges de copropriété.',links:['ollNantes','dvf']},
{id:'angers',name:'Angers',scope:'Zone complémentaire',price:3213,rent:14.0,market:'Estimation au 1er novembre 2026, appartements, et loyer d’annonce estimé (MeilleursAgents).',evolution:'Pas de variation annuelle comparable validée pour ce même indicateur dans cet instantané.',rentContext:'Le loyer affiché est une estimation de marché, non une garantie de location.',note:'Confronter les petites surfaces aux loyers réellement accessibles et à la demande étudiante.',links:['ma','dvf']},
{id:'roche',name:'La Roche-sur-Yon',scope:'Zone complémentaire',price:2324,rent:12.2,market:'Estimation au 1er novembre 2026, appartements et loyer estimé (MeilleursAgents).',evolution:'Pas de tendance annuelle homogène retenue pour cette source.',rentContext:'Agglomération : loyer médian observé en 2025 de 9,6 €/m²/mois hors charges, sur les baux en place.',note:'Coût d’entrée plus modéré ; valider la tension réelle, la copropriété et les travaux avant de privilégier le rendement.',links:['ma','oll']},
{id:'challans',name:'Challans et Vendée',scope:'Périphérie et complément',price:null,rent:null,market:'Aucun prix médian comparable retenu pour cette zone à cette date.',evolution:'Analyse locale nécessaire : transactions DVF et stock d’annonces.',rentContext:'Les marchés résidentiels et saisonniers doivent être distingués.',note:'Comparer la location annuelle, l’étudiant + été et la saisonnière seulement après vérification des règles locales.',links:['dvf','oll']},
{id:'calpe',name:'Calpe (Calp)',scope:'Espagne — investissement patrimonial',price:null,rent:null,market:'Pas de chiffre de prix au m² suffisamment homogène et vérifié dans cette édition.',evolution:'Surveiller séparément les prix demandés et les ventes conclues ; les annonces ne constituent pas une série de transactions.',rentContext:'Les hypothèses de loyer et de taux d’occupation touristique nécessitent des données locales documentées.',note:'Priorité au règlement de copropriété, aux autorisations touristiques et à la fiscalité franco-espagnole avant toute simulation.',links:['valencia']}
];
const rules=[
{date:'2025–2034',country:'France',theme:'Longue durée',severity:'Échéances',title:'Décence énergétique et DPE',body:'En métropole, les logements classés G ne satisfont plus au critère de décence énergétique depuis 2025 ; l’échéance est 2028 pour F et 2034 pour E, selon le calendrier applicable aux baux concernés. Les loyers des F/G connaissent aussi des restrictions d’augmentation. Vérifier les règles et éventuelles exceptions avant achat.',impact:'Un bien F ou G doit intégrer un scénario de rénovation chiffré avant valorisation locative.',links:['dpe']},
{date:'Juillet 2026 – juillet 2027',country:'France',theme:'Longue durée',severity:'En vigueur',title:'Encadrement de l’évolution des loyers',body:'La limitation de certaines hausses de loyers en zones tendues est prolongée jusqu’au 31 juillet 2027. Elle est distincte du plafonnement par loyers de référence appliqué dans certaines communes : ne pas confondre les deux dispositifs.',impact:'Tester le loyer autorisé à l’adresse exacte et la situation du bail précédent.',links:['rent']},
{date:'Octobre 2026',country:'France',theme:'Longue durée',severity:'Nouveauté',title:'Modèles de bail et notice actualisés',body:'Les modèles de contrat et la notice d’information aux locataires ont évolué en 2026. Utiliser les documents réglementaires à jour lors de toute nouvelle mise en location résidentielle.',impact:'Actualiser les modèles de bail avant signature et faire vérifier les annexes.',links:['leases']},
{date:'Mai 2026',country:'France',theme:'Courte durée',severity:'En vigueur',title:'Enregistrement et règles locales des meublés de tourisme',body:'Un enregistrement national des meublés de tourisme a été mis en place. Pour une résidence secondaire, vérifier également la déclaration locale, l’éventuel changement d’usage, le règlement de copropriété et les obligations énergétiques.',impact:'Ne pas retenir un scénario Airbnb dans le business plan sans vérifier sa faisabilité à l’adresse.',links:['tourism']},
{date:'2024–2029',country:'Espagne',theme:'Courte durée',severity:'Vigilance',title:'Communauté valencienne : autorisations touristiques',body:'La Generalitat Valenciana prévoit une compatibilité urbanistique favorable et une inscription touristique généralement valable cinq ans. Le régime des séjours touristiques visés porte sur des séjours de dix jours ou moins au même locataire. Les règles de transfert lors de la vente doivent être contrôlées.',impact:'À Calpe, vérifier le dossier municipal, l’immeuble et la possibilité d’exploiter avant acquisition.',links:['valencia']},
{date:'2027',country:'France',theme:'Fiscalité',severity:'À anticiper',title:'Évolution de la fiscalité des logements vacants',body:'Un dispositif fiscal unifié sur la vacance immobilière est prévu à compter de 2027. Les modalités et l’exposition dépendent notamment de la commune et de l’occupation réelle.',impact:'Intégrer le risque fiscal dans les budgets de détention ou de travaux prolongés.',links:['tax']}
];
const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const moneySq=n=>n==null?'Non consolidé':new Intl.NumberFormat('fr-FR',{maximumFractionDigits:0}).format(n)+' €/m²';
const rentSq=n=>n==null?'Non consolidé':new Intl.NumberFormat('fr-FR',{maximumFractionDigits:1}).format(n)+' €/m²/mois';
const link=(id,text)=>'<a href="'+escapeHtml(sources[id])+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(text||'Consulter la source')+' ↗</a>';
const state={zone:'all',theme:'Tous'};
export function marketPage(){
 const zonesShown=state.zone==='all'?zones:zones.filter(z=>z.id===state.zone);
 const rulesShown=rules.filter(r=>state.theme==='Tous'||r.theme===state.theme).filter(r=>state.zone!=='calpe'?state.zone==='all'||r.country==='France':r.country==='Espagne');
 return '<section class="marketpage" id="market-root">'
 +'<div class="notice"><strong>Édition du '+OBS_DATE+'</strong> · Veille documentaire statique, non actualisée automatiquement. Prix et loyers sont des indicateurs de sources/méthodes distinctes : ne pas les combiner pour déduire une rentabilité garantie. Chaque chiffre doit être daté et recoupé.</div>'
 +'<div class="panel"><div class="section-title"><h2>Panorama des territoires</h2><span class="tag">6 zones suivies</span></div>'
 +'<div class="fields market-filters"><label class="field">Territoire<select id="market-zone"><option value="all">Toutes les zones</option>'+zones.map(z=>'<option value="'+z.id+'" '+(state.zone===z.id?'selected':'')+'>'+escapeHtml(z.name)+'</option>').join('')+'</select></label>'
 +'<label class="field">Réglementation<select id="market-theme">'+['Tous','Longue durée','Courte durée','Fiscalité'].map(t=>'<option '+(state.theme===t?'selected':'')+'>'+t+'</option>').join('')+'</select></label></div>'
 +'<div class="market-grid">'+zonesShown.map(z=>'<article class="market-zone"><div class="section-title"><h3>'+escapeHtml(z.name)+'</h3><span class="tag">'+escapeHtml(z.scope)+'</span></div><div class="market-kpis"><div><span class="soft">Prix appartement estimé</span><strong>'+moneySq(z.price)+'</strong></div><div><span class="soft">Loyer estimé d’annonce</span><strong>'+rentSq(z.rent)+'</strong></div></div><p>'+escapeHtml(z.market)+'</p><p><strong>Évolution :</strong> '+escapeHtml(z.evolution)+'</p><p><strong>Location :</strong> '+escapeHtml(z.rentContext)+'</p><p class="market-note"><strong>Lecture investisseur :</strong> '+escapeHtml(z.note)+'</p><div class="market-sources">'+z.links.map(i=>link(i,i==='dvf'?'DVF':i==='ma'?'Prix et loyers':i==='oll'?'Observatoires des loyers':i==='notaires'?'Notaires':'Source officielle')).join('')+'</div></article>').join('')+'</div>'
 +'<p class="footer-note">Sources : MeilleursAgents (estimations au 01/11/2026, appartements), Observatoires locaux des loyers (médianes de baux en place 2025), Notaires de France (actes au T2 2026). Les valeurs affichées concernent des indicateurs différents, pas une même population statistique.</p></div>'
 +'<div class="panel"><div class="section-title"><h2>Évolutions réglementaires</h2><span class="tag">'+rulesShown.length+' points de vigilance</span></div>'
 +'<div class="market-rules">'+(rulesShown.length?rulesShown.map(r=>'<article class="market-rule"><div class="market-rule-meta"><span class="tag">'+escapeHtml(r.theme)+'</span><span class="soft">'+escapeHtml(r.country)+' · '+escapeHtml(r.date)+' · '+escapeHtml(r.severity)+'</span></div><h3>'+escapeHtml(r.title)+'</h3><p>'+escapeHtml(r.body)+'</p><p class="market-note"><strong>Conséquence pour Lambrix Immo :</strong> '+escapeHtml(r.impact)+'</p><div class="market-sources">'+r.links.map(i=>link(i,'Texte / fiche officielle')).join('')+'</div></article>').join(''):'<p class="soft">Aucune note correspondant à ce filtre. Les règles de location résidentielle de Calpe feront l’objet d’une fiche espagnole dédiée.</p>')+'</div></div>'
 +'<div class="panel"><h2>Utilisation dans l’analyse d’un bien</h2><p>Vérifier le prix au m² avec au moins trois transactions comparables, documenter le loyer selon le type de bail, contrôler DPE, copropriété et règlement local. Un rendement affiché sans ces vérifications reste une hypothèse.</p><div class="toolbar">'+link('dvf','Transactions françaises')+link('epci','Jeu de données communal 2026')+'</div></div>'
 +'<p class="footer-note">Synthèse informative, non conseil juridique, fiscal ou notarial. Validité à vérifier à la date d’engagement.</p></section>';
}
export function attachMarketFilters(){
 document.addEventListener('change',e=>{
  if(e.target.id!=='market-zone'&&e.target.id!=='market-theme')return;
  if(e.target.id==='market-zone')state.zone=e.target.value;
  if(e.target.id==='market-theme')state.theme=e.target.value;
  const root=document.getElementById('market-root');
  if(root)root.outerHTML=marketPage();
 });
}
