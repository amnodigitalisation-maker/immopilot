# Lambrix Immo — V3.1 — analyse et pilotage immobilier collaboratif

Application web sans installation, adaptée au déploiement Cloudflare Pages et reliée au projet Supabase existant.

## Périmètre actif
- Analyse d'annonces : catalogue, recherche, filtres, comparaison, photos disponibles et source d'origine.
- Analyse rapide : texte de synthèse saisi/importé, points vérifiables dérivés des données et manques signalés. Aucun avantage de marché inventé.
- Sélection : Découverte → Présélection → Contact agence → Visite → Négociation → Offre → Compromis → Acquisition ou Écarté.
- Ajout, édition, import JSON et export des biens.
- Import de veille JSON non destructif : lien individuel requis, dédoublonnage par URL, conservation des notes et des étapes de sélection, mise à jour des prix avec historique.
- Statuts d'annonce séparés du pipeline d'investissement : À vérifier, Active, Introuvable, Retirée, Vendue. Contrôle manuel avec date de vérification. La disponibilité n'est jamais présumée à partir d'une URL.
- Synthèse d'import : nouveaux biens, mises à jour, variations de prix, rejets et erreurs.
- Authentification Supabase et RLS sur les données.
- Simulateur locatif SCI à l’IS accessible depuis chaque annonce et le menu principal : crédit, coûts, revenus, IS indicatif et cash-flow.
- Simulateur marchand de biens accessible depuis chaque annonce et le menu principal : coûts, marge, rentabilité nette, rendement annualisé et prix cible de revente.

Le pilotage patrimonial reste reporté. Les estimations de TVA immobilière et la fiscalité définitive des marchands de biens ne sont pas automatisées. La simulation SCI à l’IS est indicative et ne constitue pas un conseil fiscal.

## Publication sans installation
1. Sur Cloudflare Pages, utiliser l'option d'envoi direct des fichiers, ou connecter le dépôt GitHub.
2. Mettre **tous les fichiers de ce dossier à la racine** du site publié, avec `index.html` au premier niveau.
3. Configurer l'URL Cloudflare du site dans Supabase > Authentication > URL Configuration.
4. Activer le fournisseur Email, créer les comptes prévus et restreindre les inscriptions publiques une fois les comptes créés.
5. Tester connexion, ajout, modification, import, ouverture du lien annonce et avancement.

## Sécurité
`config.js` ne contient qu'une clé publiable. N'ajoutez jamais de clé `service_role` ou `sb_secret_` dans un fichier web. Chaque utilisateur ne voit que ses propres biens, sans partage familial automatique.

## Limites
- Les photos ne sont visibles que si une URL utilisable est renseignée et si les droits le permettent.
- L'automatisation intégrale de la collecte et de l'écriture dans Supabase reste à mettre en place. La V2.0 actuelle sécurise l'import, mais celui-ci reste manuel tant qu'un traitement authentifié n'est pas déployé.
- L'historique des prix se met à jour lors de l'import JSON dans l'interface et de la saisie manuelle ; les écritures externes doivent également écrire dans `price_history`.
- L'identité des annonces est fondée sur l'URL individuelle canonisée ; si une annonce change d'URL entre portails, un rapprochement supplémentaire par identifiant de source sera nécessaire.
- La synthèse qualitative provient des notes / de la description d'annonce : il ne s'agit pas d'une IA de vérification du marché.
- Le rendement indicatif n'est calculé que si un loyer est renseigné.
- L'état des prix dépend des enregistrements historisés.

## Fichiers
`index.html` : interface et style ; `app.js` : comportements ; `config.js` : configuration Supabase ; `exemple-import.json` : exemples fictifs ; `CAHIER_DES_CHARGES.md` : périmètre et critères de recette.


## Feuille de route priorisée

| Version | Fonction | Critère de recette |
| --- | --- | --- |
| V2.0a — livré dans le code | Statuts d'annonces, import JSON dédoublonné, mises à jour non destructives et variations de prix | Réimporter le même JSON ne crée pas de doublon ; changer uniquement le prix alimente l'historique sans effacer notes ni étape de sélection. |
| V2.0b — à développer | Collecte quotidienne automatisée, contrôles des liens, photos sous conditions de droits, planification et journal d'ingestion | Les annonces nouvelles entrent dans Supabase sans action manuelle, avec un journal vérifiable et alertes en cas d'échec. Ne pas exposer de clé privilégiée côté navigateur. |
| V2.1a — socle livré dans le code | Saisie de ventes comparables sourcées, médiane de marché et fourchette de valeurs | Au moins trois références récentes (moins de 3 ans), même commune/type, surface ±40 %. La saisie est manuelle ; aucune transaction DVF n’est encore importée automatiquement. |
| V2.1b — amorcé | Prix d'offre cible et négociation | Offres maximales locative et marchand de biens affichées depuis les formules existantes, avec écart au prix affiché ; enrichissement par scénarios à développer. |
| V2.2a — premier lot livré dans le code | Budget travaux détaillé et scénarios locatifs (nue, meublée, colocation, courte durée, étudiant/été) | Postes travaux chiffrés avec provision 10 % et confirmation avant report ; comparaison de revenus ajustés par occupation, charges, gestion et cash-flow simplifié SCI IS. Saisonnalité mensuelle et fiscalité détaillée restent à développer. |
| V2.2b — premier lot livré dans le code | Carte interactive et diagnostic des risques | Coordonnées précises saisies manuellement ; secteurs communaux approximatifs pour Nantes, Rezé, Angers, La Roche-sur-Yon ; 5 catégories de risques documentables avec lien source et date. Géocodage de masse et APIs risques restent à développer. |
| V3.0a — premier lot publié dans le code | Portefeuille SCI, accès familial autorisé par e-mail après confirmation du compte, journal des décisions, projections de trésorerie simples | L’accès familial est en lecture seule sur les fiches et actifs ; ajout de décision permis aux membres ; révocation possible. Tests multi-comptes à mener. |
| V3.0b — premier lot publié dans le code | Dossier d’investissement imprimable en PDF | Fiche avec source, données, scores, comparables, travaux, risques et décisions ; impression PDF via le navigateur, sans rendu côté serveur. |

### Contrat d'import quotidien

Le format d'import accepte un tableau JSON ou l'objet `{"properties":[...]}`. Pour chaque fiche, renseigner au minimum `title`, `city`, `price` et une `source_url` individuelle utilisable (http/https). Une URL de recherche ou liste générique est refusée. Les champs non connus doivent rester absents au lieu d'être inventés. Le champ `listing_status` n'est actualisé que si un `last_checked_at` daté est également fourni. Lorsqu'une URL est déjà présente dans le catalogue, les notes et le statut du pipeline sont préservés.


## V2.0b — ingestion sécurisée opérationnelle côté serveur

- Supabase Edge Function `lambrix-ingest` déployée, code versionné dans `supabase/functions/lambrix-ingest/`. Authentification par JWT Supabase de la session connectée, contrôle du propriétaire via RLS, aucune clé `service_role` exposée.
- L'import JSON de l'interface appelle `db.functions.invoke('lambrix-ingest')` : dédoublonnage par URL individuelle, mise à jour non destructive, variations de prix historisées, bilan par exécution dans `public.listing_ingestion_runs`.
- Un journal des cinq dernières exécutions s'affiche dans le catalogue, tandis que dix traitements récents sont récupérés depuis Supabase.
- La tâche ChatGPT existante `Veille immobilière → Lambrix Immo` (8 h, Europe/Paris) est configurée pour écrire les annonces depuis le connecteur Supabase lorsqu'il est disponible et pour enregistrer son bilan dans `listing_ingestion_runs`. Si le connecteur n'est pas accessible pendant une exécution, la tâche doit indiquer l'échec de l'alimentation et fournir un JSON de repli.
- **Limite de recette** : les fonctions et la configuration existent, mais le déclenchement quotidien et l'import end-to-end via une session utilisateur n'ont pas encore été observés/validés en production. L'application doit être redéployée via Cloudflare, et le premier traitement planifié doit être contrôlé par comparaison au journal et aux biens réellement écrits.
- L'état `Active` nécessite une vérification de disponibilité sur la page source ; l'ingestion n'en déduit pas la validité d'une URL seule.


## V2.1 — comparables et prix d'offre (premier lot)

- Table `public.property_comparables` : une vente par bien, date, prix, surface, commune, type, quartier, source et URL source. RLS par propriétaire.
- Dans « Analyse détaillée » : ajouter, consulter et retirer les références. Lien vers l'explorateur officiel DVF : https://explore.data.gouv.fr/fr/immobilier.
- Une estimation indicative n'est calculée qu'à partir d'au moins **3 ventes récentes** (moins de trois ans, même commune et type, surface de ±40 %). La médiane donne un point de référence et l'intervalle interquartile mesure une dispersion partielle, sans garantie statistique.
- Le bouton « Reporter la médiane » renseigne `market_price_sqm` et garde la liste des sources. Il **ne renseigne pas** automatiquement `resale_estimate` : la valeur de revente après travaux exige encore des ajustements explicites.
- La négociation distingue le plafond de prix compatible avec un cash-flow locatif ≥ 0 de celui permettant une marge nette simplifiée de 20 % du coût d'achat-revente. Il ne faut pas prendre ces plafonds pour des valeurs de marché prouvées.
- **Restent à réaliser :** ingestion automatique et correspondance géolocalisée des transactions officielles DVF, contrôle des ventes multi-lots et des dates, prise en compte qualitative de l'état des biens, bande de confiance et scénarios de marché stressés. Le déploiement Cloudflare et les tests en navigateur doivent être vérifiés séparément de la publication GitHub.


## V2.2a — travaux et comparaison locative (premier lot)

- `public.property_work_items` : montants TTC par poste, description, source du devis, propriété et propriétaire ; RLS activée. La synthèse ajoute une provision **fixe de 10 %**, modifiable dans une version ultérieure. Le report dans la fiche exige un clic et une confirmation : le montant existant n'est pas écrasé par une simple saisie.
- `public.property_rental_scenarios` : cinq stratégies (nue, meublée longue durée, colocation, courte durée, étudiant + été), CA annuel théorique à occupation 100 %, taux d'occupation en %, coût d'exploitation annuel, coût de gestion en % du CA encaissé et hypothèses écrites. Chaque type peut avoir un scénario actif par bien.
- Le tableau compare le chiffre d'affaires encaissé, les dépenses prévisionnelles et le **cash-flow mensuel indicatif** avec financement de référence. Les hypothèses doivent être saisies et sourcées par l'utilisateur : l'application n'invente pas la fréquentation Airbnb ni la demande étudiante.
- Le modèle SCI IS utilise les hypothèses pédagogiques de financement ; il ne constitue pas un calcul comptable ou fiscal validé. Pour la location saisonnière, vérifier notamment autorisation de courte durée, copropriété, CFE, taxes de séjour, frais de ménage, commission des plateformes et éventuelles obligations de TVA. Un véritable modèle mensuel saisonnier et les régimes fiscaux différenciés restent à construire.
- Ce lot est vérifié au niveau syntaxe JavaScript et schéma Supabase ; le déploiement Cloudflare et les tests réels en navigateur avec un compte authentifié restent à confirmer.


## V2.2b — Carte et contrôles réglementaires (premier lot)

- Onglet **Carte des biens** : Leaflet / OpenStreetMap ; marqueurs exacts uniquement lorsqu'une latitude ET une longitude sont renseignées, secteurs communaux représentés par de grands cercles distincts pour Nantes, Rezé, Angers et La Roche-sur-Yon. Les cercles approximatifs ne sont pas les adresses des biens et ne sont pas enregistrés comme coordonnées réelles.
- Champs latitude / longitude et niveau de précision dans les fiches ; la saisie est contrôlée pour imposer les coordonnées par paire et respecter les bornes géographiques.
- **Diagnostic des risques** : table `public.property_risk_reviews`, sécurisée par propriétaire, et cinq catégories (naturel/technologique, DPE, urbanisme, copropriété, location courte durée). Chaque constat documente état, justificatif et date. La déclaration « conforme selon justificatif » requiert une URL de preuve ; ce contrôle n'équivaut pas à une vérification automatique.
- Liens vers ERRIAL/Géorisques, Observatoire ADEME et Géoportail de l'urbanisme. Vérifier manuellement le rattachement de la source à la bonne parcelle et les obligations applicables.
- **Non livré :** recherche automatique d'une adresse précise, API Géorisques, API ADEME, calcul de temps d'accès et autorisations Airbnb par commune. Les 18 annonces ne disposent pas encore de coordonnées exactes validées ; elles sont présentées dans les secteurs communaux quand leur ville est reconnue.
- Contrôle réalisé : migration Supabase et syntaxe JavaScript. Le fonctionnement dans le navigateur et la publication Cloudflare restent à valider.


## V2.2c — Géolocalisation automatique des annonces

- Fonction Supabase Edge `lambrix-geocode` déployée avec vérification de la session Supabase et RLS. Elle interroge le service de géocodage IGN Géoplateforme via les mentions d'adresse enregistrées dans la fiche (maximum 25 par demande).
- À la première ouverture de l'onglet Carte des biens, le navigateur authentifié lance le traitement pour les annonces sans coordonnées et actualise la carte. Un bouton « Géolocaliser les annonces automatiquement » permet une nouvelle tentative manuelle.
- Stockage des coordonnées retournées, du degré de précision, du libellé et de la date, sans convertir une localisation de quartier ou de rue en adresse d'immeuble certifiée. Les communes seules restent des secteurs approximatifs.
- Pour les 18 biens existants, les champs `address` sont remplis mais les coordonnées ne le sont pas encore tant que le traitement n'a pas été exécuté avec une session connectée. Aucun géocodage de production n'a été testé avec un jeton utilisateur authentifié dans cette livraison.
- L'accès au service IGN, le chargement du fond Leaflet et le déploiement Cloudflare nécessitent une recette en navigateur ; en cas d'indisponibilité, les anciens cercles communaux restent visibles.


## V3.0 — Portefeuille SCI et partage familial

- **Portefeuille distinct des annonces :** `public.portfolio_assets` ne contient que les actifs déclarés comme déjà détenus. Prix, travaux, frais, valeur déclarée, capital restant dû, mensualité, loyer, charges non récupérables et taux d'occupation ; RLS propriétaire. Aucun actif n'est ajouté automatiquement à partir de la veille.
- **Projections simplifiées :** trésorerie annuelle = loyer annuel potentiel × taux d'occupation – charges annuelles – mensualités de dette × 12. Cumul à 1, 3, 5, 10 et 15 ans à hypothèses constantes. La valeur nette actuelle est figée, avec substitution du coût historique quand la valeur de marché n'est pas renseignée. IS, amortissements comptables, évolution de la dette, inflation, investissements, fiscalité des dividendes et trésorerie réellement distribuable exclus.
- **Journal des décisions :** `public.property_decision_log` enregistre les commentaires datés et la décision sur une annonce, sans remplacer le statut du pipeline. Les auteurs partagés sont enregistrés via `author_id`.
- **Partage familial par compte :** `public.family_shares` et fonction serveur `lambrix-family-share`. L'utilisateur entre l'e-mail d'un membre qui doit déjà posséder un compte Supabase avec e-mail confirmé ; le serveur retrouve ce compte avec les droits d'administration non exposés au navigateur, puis crée une autorisation de lecture des biens et des données associées et d'ajout de décision. Les droits de modification des biens/actifs ne sont pas accordés aux membres. Révocation par le propriétaire dans « Portefeuille SCI ».
- **Dossiers :** bouton « Dossier PDF » dans l'analyse détaillée : ouvre une page d'impression contenant les données disponibles, références, risques, décisions et mises en garde. L'utilisateur choisit « Enregistrer au format PDF » dans le dialogue d'impression du navigateur. Les photos ne sont pas dupliquées et aucun montant manquant n'est inventé.
- **Recette encore nécessaire :** tester réellement avec deux comptes distincts et e-mails confirmés, vérifier la non-modification des fiches partagées, le rendu du dossier dans le navigateur, le déploiement Cloudflare et les paramètres de l'authentification.


## V3.1 — projections SCI et chat par bien

### Finances et projections

- `portfolio_assets` comprend quatre champs complémentaires : `loan_rate_annual` (taux nominal annuel en %), `loan_remaining_months`, `annual_depreciation` (amortissement comptable à justifier), `annual_other_deductible_costs`.
- Tableau de projection annuelle jusqu'à **15 ans** : loyers en fonction de l'occupation, charges, annuités de crédit, intérêts calculés mensuellement, capital restant dû, IS théorique et cash-flow annuel après IS.
- Si un prêt possède un capital restant dû sans taux, échéance restante ou mensualité cohérente, l'IS et le cash-flow après IS sont volontairement **non calculés** plutôt que fabriqués.
- Hypothèse d'**IS au taux normal de 25 %** appliquée par prudence au bénéfice positif de l'ensemble projeté ; les conditions du taux réduit de 15 % sur une première tranche de 42 500 € doivent être vérifiées individuellement. Les pertes fiscales reportables, l'éligibilité des amortissements par composants, la fiscalité de plusieurs SCI, le régime mère-fille, les plus-values, la distribution et l'imposition personnelle sont exclus. Les projections restent pédagogiques et ne peuvent pas servir de calcul d'acompte ou de déclaration fiscale.
- Un formulaire compare les effets d'une **acquisition hypothétique** (prix, apport, frais, travaux, taux, durée, loyer, occupation, charges et amortissement). Son financement est calculé par mensualités constantes ; aucun scénario n'est ajouté au patrimoine réel.

### Chat collaboratif par annonce

- Table `public.property_chat_messages`, liée à un `property_id` et à l'authentification Supabase. Seuls le propriétaire du bien et les comptes explicitement autorisés via `family_shares` peuvent lire et écrire des messages, avec vérification serveur RLS sur chaque opération.
- Messages limités à 2 000 caractères, horodatés, et conservés sans possibilité de modification ou suppression dans cette version. Le propriétaire peut révoquer un accès familial, ce qui retire aussi l'accès aux messages.
- Bouton « 💬 Discussion » directement sur chaque carte, et discussion intégrée à la fiche détaillée ; affichage en bulles, actualisation manuelle et abonnement Supabase Realtime à l'arrivée de nouveaux messages. La table est ajoutée à `supabase_realtime`.
- Les échanges ne sont pas un système de messagerie générale : ils sont isolés **par bien**, sans pièces jointes, notifications par e-mail ou mentions de personnes. Les messages ne sont pas exposés publiquement.

### Validation et restrictions

- Migration Supabase appliquée ; RLS et publication Realtime contrôlées ; fichiers GitHub mis à jour avec vérification syntaxique du JavaScript.
- **Non confirmé** : publication effective via Cloudflare, fonctionnement authentifié multi-comptes, livraison temps réel en navigateur, comparaison financière de bout en bout avec données réelles.
- Tester d'abord avec un second compte réellement autorisé dans « Portefeuille SCI » avant toute utilisation familiale effective. Ne pas partager les mots de passe entre personnes.


## V3.2 — Dossier de demande de financement bancaire

- Table `public.bank_financing_dossiers`, avec **un brouillon par bien et propriétaire**, protégée par RLS ; l'accès à la création, mise à jour et lecture est réservé au propriétaire. Les membres invités ne reçoivent pas accès à ces données financières et personnelles sensibles.
- Bouton **Dossier bancaire** dans les cartes et l'analyse détaillée des biens détenus par le compte ; formulaire comprenant emprunteur, présentation du projet, prix, frais, travaux, apport, emprunt sollicité, taux, durée, assurance, exploitation, amortissement, scénario prudent, garanties, risques et pièces à fournir.
- La pré-saisie se limite aux informations effectivement disponibles dans Lambrix Immo (prix affiché, travaux chiffrés ou estimés, loyer, charges). Les frais de notaire, apport, taux, durée, assurance et paramètres de financement ne sont jamais renseignés arbitrairement.
- Calculs : coût total, écart de financement `coût - apport - emprunt`, mensualité à échéances constantes, assurance annuelle indicative sur capital initial, revenus locatifs ajustés par occupation, NOI, DSCR = NOI/service annuel de dette, cash-flow avant IS, première année de fiscalité IS simplifiée au taux normal de 25 %, et scénario dégradé (occupation réduite, charges majorées).
- Bouton **Générer le PDF bancaire** : document d'impression structuré en huit sections, destiné à être enregistré au format PDF depuis le navigateur. Les parties manquantes ne sont pas inventées ; le document est marqué **BROUILLON — NON PRÊT POUR TRANSMISSION** lorsque le plan n'est pas équilibré ou qu'il manque des paramètres obligatoires. Les photos et les justificatifs ne sont pas automatiquement joints : annexes à préparer manuellement.
- **Réserve importante** : ce dossier n'est pas une offre de crédit, une attestation bancaire, une comptabilité certifiée, ni une garantie de financement. Le DSCR est un indicateur d'exploitation indicatif. Le taux réduit d'IS, les déficits reportables, la distinction entre plusieurs SCI, les exigences bancaires particulières et le revenu distribuable ne sont pas modélisés. Les documents doivent être relus et validés avant transmission.
- **Tests réalisés :** migration Supabase, syntaxe JavaScript, test de calcul équilibré et scénario prudent. **Non encore validés :** déploiement Cloudflare, impression PDF réelle depuis un navigateur connecté et tests multi-utilisateurs.
