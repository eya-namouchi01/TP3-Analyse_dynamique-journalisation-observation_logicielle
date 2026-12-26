# A1 — Grille Où / Quoi / Comment

Q1 : « Le rapport d'exploitation est lent. Où passe le temps ? »
Q2 : « Une location vient d'échouer. À quelle étape, et à cause de quoi ? »
Q3 : « Combien de locations ont été ouvertes, depuis quelles stations, et pour quels montants ? »

## 1. La grille

| # | Objectif | Où | Quoi | Comment | Déjà fourni par l'agent ? | Risque et traitement |
|---|---|---|---|---|---|---|
| 1 | Q1 | `locations` — appel sortant de `ClientParcHttp.indiceRotation` | span client `GET` vers le parc, et propagation du contexte | — | **Déjà fourni par l'agent (ne pas réémettre)** : client HTTP du JDK | aucun |
| 2 | Q1 | `parc` — `ServiceParc.consolider` (couche service : c'est là que le temps est consommé, ni dans le contrôleur qui convertit, ni dans le dépôt qui range) | span `parc.consolidation_indice`, attribut `parc.station` | span par annotation `@WithSpan` + `@SpanAttribute` | Non : l'agent voit le span serveur et les requêtes SQL, mais pas ce calcul, qui ne touche ni au réseau ni à la base | code de station : 6 valeurs, aucun risque |
| 3 | Q1 | frontal — `parc-store.ts`, geste `voirRapport` | span `geste.voir_rapport` | span manuel (API `@opentelemetry/api`, dans `traces.ts`) | Non : l'instrumentation de `fetch` voit la requête, pas le geste | aucun |
| 4 | Q2 | `locations` — `ServiceLocations.ouvrir` (la couche qui décide d'ouvrir ou non) | span `location.ouverture` ; attributs `location.station_depart`, `location.reference` (si succès), `location.motif` et `location.origine` (si échec) ; événement `location.velo_retire` ; statut ERROR et exception enregistrée en cas d'échec | span explicite (il porte des attributs du métier) | Non : l'agent ignore qu'il existe des locations | message d'exception enregistré : vérifié, aucun ne contient l'adresse ni le mot de passe. Référence = forte cardinalité : acceptable en attribut, jamais dans un nom de span |
| 5 | Q2 | `locations` — `ServiceLocations.ouvrir` | journaux `location.refusee` et `location.echec`, champs `location.station_depart`, `location.motif`, `location.origine` (`locations` ou `parc`) | journal structuré ; `location.refusee` en WARN pour un refus (`abonne_refuse`, `aucun_velo_disponible`, `station_inconnue`), `location.echec` en ERROR + exception pour `parc_indisponible` | Non | ne jamais journaliser `DemandeLocation` en entier (son `toString()` contient le mot de passe) ; ni courriel ni mot de passe |
| 6 | Q2 | `parc` — `ServiceParc.retirer` | journal `parc.retrait_refuse`, champs `parc.station`, `parc.motif` (`station_hors_service`, `aucun_velo_disponible`) | journal structuré, WARN (le parc fonctionne, il refuse) | Non : l'agent donne le code 409/503, pas le motif | aucun |
| 7 | Q2 | `locations` et `parc` — contrôleurs et `GestionErreurs` | code de statut de chaque réponse (401, 404, 409, 503) | — | **Déjà fourni par l'agent (ne pas réémettre)** : span serveur avec route et code | aucun journal dans les contrôleurs |
| 8 | Q2 | frontal — `parc-store.ts`, enveloppe `geste` | journal `geste.echec`, champs `geste`, `echec.categorie`, `echec.statut`, `trace_id` | journal console en JSON ; WARN pour un refus, ERROR si injoignable ou inattendu | Non | on ne recopie pas le message d'erreur |
| 9 | Q3 | `locations` — `ServiceLocations.ouvrir` | journal `location.ouverte`, champs `location.reference`, `location.station_depart`, `location.velo` | journal structuré, INFO (jalon du métier) | Non | l'abonné n'est pas journalisé (voir § 2) |
| 10 | Q3 | `locations` — `ServiceLocations.restituer` (le montant n'existe qu'à la clôture) | journal `location.cloturee`, champs `location.reference`, `location.station_depart`, `location.station_arrivee`, `location.duree_minutes`, `location.montant_eur` | journal structuré, INFO | Non | aucun |
| 11 | Q3 | frontal — `parc-store.ts`, geste `louer` | journal `location.ouverte`, champs `location.reference`, `location.station_depart`, `trace_id` | journal console en JSON, INFO | Non | aucun |

## 2. Ce que nous avons décidé de ne pas observer

- **Le mot de passe et l'adresse complète** : interdits (§ 5.3 du sujet).
- **Le domaine de l'adresse** : aucune des trois questions n'en a besoin. Nous ne l'émettons donc pas du tout, ni dans les journaux ni dans les spans.
- **Les corps et en-têtes des requêtes** : ils contiennent le secret. Aucun journaliseur de cadriciel n'est passé en DEBUG.
- **Les lectures** (liste des stations, des locations) et **le rapport réussi** : le span serveur de l'agent suffit ; un journal le redirait.
- **Les échecs de restitution** (404, 409) : Q2 porte sur l'ouverture ; le code de statut est déjà dans le span serveur.
- **Les métriques** : non demandées dans la partie obligatoire (bonus D3).
