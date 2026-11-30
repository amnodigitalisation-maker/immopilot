# Lambrix Immo — V1.4 Analyse, sélection et double simulation

Application web sans installation, adaptée au déploiement Cloudflare Pages et reliée au projet Supabase existant.

## Périmètre actif
- Analyse d'annonces : catalogue, recherche, filtres, comparaison, photos disponibles et source d'origine.
- Analyse rapide : texte de synthèse saisi/importé, points vérifiables dérivés des données et manques signalés. Aucun avantage de marché inventé.
- Sélection : Découverte → Présélection → Contact agence → Visite → Négociation → Offre → Compromis → Acquisition ou Écarté.
- Ajout, édition, import JSON et export des biens.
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
- Les annonces ne sont pas collectées automatiquement : l'import de veille reste manuel.
- La synthèse qualitative provient des notes / de la description d'annonce : il ne s'agit pas d'une IA de vérification du marché.
- Le rendement indicatif n'est calculé que si un loyer est renseigné.
- L'état des prix dépend des enregistrements historisés.

## Fichiers
`index.html` : interface et style ; `app.js` : comportements ; `config.js` : configuration Supabase ; `exemple-import.json` : exemples fictifs ; `CAHIER_DES_CHARGES.md` : périmètre et critères de recette.
