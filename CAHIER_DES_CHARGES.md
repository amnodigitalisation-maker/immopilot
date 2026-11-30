# ImmoPilot V1.4 — Cahier des charges validé (30/11/2026)

## Objectif
Analyser rapidement une annonce immobilière et décider de la suite à donner, en intégrant un simulateur locatif pour les biens retenus, sans module patrimonial, avec deux simulateurs financiers.

## Priorité 1 : analyse des annonces
1. Afficher le titre, la ville, le prix, la surface, le DPE et la stratégie visée.
2. Afficher immédiatement une **analyse rapide en 2 à 3 phrases**, fondée sur les notes saisies ou la description importée ; éviter les affirmations non justifiées.
3. Mettre en avant un **lien externe direct** vers l'annonce d'origine, accessible depuis la carte et la fiche détaillée.
4. Signaler les données manquantes, travaux à confirmer et points réglementaires manifestes (DPE F/G).
5. Présenter jusqu'à 4 photos disponibles et utilisables sur chaque fiche détaillée.
6. Recherche ville / mots clés, filtres stratégie, budget, DPE, statut et tri prix/score/rendement/date.
7. Comparaison de plusieurs biens ; import et export JSON.

## Priorité 2 : sélection
Statuts : Découverte, Présélection, Contact agence, Visite, Négociation, Offre, Compromis, Acquisition, Écarté.
Les changements sont enregistrés dans Supabase et le pipeline rassemble les biens par étape.

## Priorité 3 : simulation financière locative
Depuis une fiche ou le catalogue, ouvrir une simulation préremplie (prix, travaux, loyer renseigné, charges), puis ajuster apport, frais, financement, vacance, charges, amortissements et IS hypothétique. Afficher coût total, dette, mensualité, rendement brut, cash-flow annuel/mensuel et avertissements. Ne pas inventer de loyer manquant.

## Priorité 4 : simulation marchand de biens
Depuis une annonce ou depuis le menu : prix d’achat, frais, travaux, portage, prix de revente, frais de vente, impôt hypothétique, durée, marge cible. Calculs : coût total, produit net de vente, marge avant et après impôt, rendement sur coût, annualisation indicative, prix de vente nécessaire pour marge cible. Avertissement explicite : TVA immobilière non modélisée et montage juridique/fiscal à vérifier.

## Hors périmètre du déploiement initial
- Pilotage patrimonial
- Veille/scraping automatisés et notation prétendument vérifiée
- Synchronisation de comptes familiaux

## Critères de recette
- Une annonce avec URL source permet d'ouvrir l'annonce sur le site d'origine en un clic.
- Une annonce sans URL montre un lien manquant sans inventer d'adresse.
- Une annonce sans loyer ne présente pas de rendement calculé.
- Une annonce peut être présélectionnée ou écartée directement depuis sa carte.
- Chaque annonce peut ouvrir la simulation locative avec ses données connues, sans loyer inventé.
- Chaque annonce peut ouvrir la simulation achat-revente préremplie avec son prix et travaux, et l’utilisateur peut modifier la marge cible.
- L'avancement reste enregistré après reconnexion.
- Les données d'un compte ne sont pas lisibles par un autre compte (RLS).
- L'interface fonctionne sur un écran mobile.
