# Reprendre le pipeline HistoryDex sur un nouveau PC

État au **13 décembre 2026**, laissé par l'ancien PC. À lire de haut en bas : installation, puis état du catalogue, puis ce qui reste à faire.

## 1. Ce qui est dans git, et ce qui n'y est pas

Tout ce qui sert à **produire** des cartes est dans ce dépôt (`ValentinVieux/Historydex-scrap-data-cards`) :

- skills et agents Claude : `.claude/skills/`, `.claude/agents/`, règles `.claude/rules/` ;
- scripts du pipeline : `scripts/` (validate, push:db, traductions, images, séries…) ;
- schémas `schemas/`, registre des séries et liens `catalog/links.json`, docs `docs/`, `CLAUDE.md`.

Ce qui **n'est pas** dans git, et comment le récupérer :

| Élément | Où le trouver | Comment le restaurer |
|---|---|---|
| `data/` (les 2 131 cartes, images, audit, traductions de travail) | `OneDrive/Historydex/pipeline-data/data-AAAA-MM-JJ_HHMM.tar.gz` — prendre **la plus récente** | voir § 2, étape 4 |
| `.env` (identifiants InstantDB) | l'ancien PC, ou `../app/historydex/.env` (mêmes valeurs) | copier à la main, **jamais** dans git |
| Mémoire de Claude Code (préférences et décisions des sessions passées) | `OneDrive/Historydex/claude-memory/` | voir § 2, étape 7 |
| Tâche planifiée « HistoryDex - publication hebdo » | n'existe que sur l'ancien PC | voir § 2, étape 8 |

## 2. Installation, dans l'ordre

1. **Outils** : Git, Node.js 24 (l'ancien PC tourne en v24.15), GitHub CLI (`gh auth login`), Claude Code.
2. **Cloner les deux dépôts côte à côte** (le pipeline lit l'app voisine pour la liste des langues et les scripts de notification) :
   ```
   C:\projets\Historydex\scrap_historical_data   ← ce dépôt
   C:\projets\Historydex\app\historydex          ← l'app React Native
   ```
   Un autre emplacement pour l'app est possible : renseigner `HISTORYDEX_APP_DIR`.
3. `npm install` dans chacun des deux dépôts.
4. **Restaurer `data/`** depuis la racine du pipeline (sous Windows, le `tar` de Windows, pas celui de Git Bash) :
   ```
   C:\Windows\System32\tar.exe -xzf "%USERPROFILE%\OneDrive\Historydex\pipeline-data\data-<la plus récente>.tar.gz" -C .
   ```
5. **`.env`** : copier `.env.example` en `.env` et remplir `EXPO_PUBLIC_INSTANT_APP_ID` + `INSTANT_APP_ADMIN_TOKEN` (les mêmes que dans `../app/historydex/.env`). `ANTHROPIC_API_KEY` est facultatif (bouton 🤖 de l'app de review). Les clés Azure ne servent plus (Azure abandonné le 2026-11-21).
6. **Vérifier** :
   ```
   npm run validate                       # attendu : 0 erreur
   npx tsx scripts/sync-from-db.ts        # écart data/ ↔ base : doit être nul ou presque
   npm run push:db -- --dry-run           # doit se connecter et lister ce qui reste à publier
   ```
7. **Mémoire de Claude Code** : copier le contenu de `OneDrive/Historydex/claude-memory/` dans
   `%USERPROFILE%\.claude\projects\<dossier du projet>\memory\`. Le nom du dossier est le chemin du projet encodé (sur l'ancien PC : `c--projets-Historydex-scrap-historical-data`) ; le plus simple est d'ouvrir une première session Claude Code dans le dépôt, puis de regarder le dossier créé sous `%USERPROFILE%\.claude\projects\`. Copier aussi `OneDrive/Historydex/claude-memory/CLAUDE-global.md` en `%USERPROFILE%\.claude\CLAUDE.md` (préférences globales : réponses en français, tableau d'état des tâches).
8. **Publication hebdomadaire** — à recréer sur le nouveau PC **et** à désactiver sur l'ancien, pour éviter deux publications le même lundi :
   ```
   schtasks /Create /TN "HistoryDex - publication hebdo" /TR "C:\projets\Historydex\scrap_historical_data\scripts\weekly-publish.cmd" /SC WEEKLY /D MON /ST 09:00
   :: sur l'ancien PC :
   schtasks /Change /TN "HistoryDex - publication hebdo" /DISABLE
   ```
   La tâche ne tourne que si le PC est allumé et la session ouverte. Journal : `reports/weekly-publish-<date>.log`.

## 3. État du catalogue au 13/12/2026

- **2 131 cartes**, toutes `approved` (dexNum 001 à 2132).
- **En base : 2 131 cartes**, tout le catalogue. Le lot **2033-2132** (100 cartes, 26 langues) a été publié d'un coup le 13/12 (décision Valentin) : **il n'y a plus de stock** pour la publication hebdo.
- Séries et liens du lot 2033-2132 : déjà dans `catalog/links.json`.
- Audit honnêteté : fait sur tout le catalogue (`data/_audit/_progress.json`).
- 17 cadrages d'image du lot 2033-2132 étaient en confiance `low` avant l'approbation ; ils ont été approuvés tels quels.

## 4. Incidents récents à connaître

- **Publications du 30/11 et du 07/12 en échec.** Le 30/11 : la requête de diff de `push:db` dépassait le délai d'InstantDB (429 « query took too long », ~53 000 lignes de traductions). Corrigé le 13/12 : les cartes et les traductions sont lues en deux temps, traductions par pages de 5 000 (`scripts/_lib/push-db.ts`). Le 07/12 : pas de réseau au moment du lancement (`ENOTFOUND api.instantdb.com`).
- Les cartes 2033-2132 n'ont pas d'image manquante ; en revanche ~40 cartes anciennes n'ont plus leur `_images-final` local (perte de `data/` en novembre). Leurs images sont en base ; `push:db` affiche « texte poussé sans image » sans rien casser.

## 5. Prochaines étapes

1. **Priorité : reconstituer un stock.** Tant qu'aucune carte approuvée n'attend, la publication hebdo n'a rien à pousser. Produire un nouveau lot : `/generate-cards-batch` (curation → recherche → normalisation → images → audit), puis relecture dans `npm run review-images`, approbation, `/translate-cards-mt`. La publication du lundi pousse ensuite 50 cartes par semaine (`push:db -- --next 50`) ; vérifier son journal.
2. Garder au moins 50 cartes approuvées et traduites d'avance, sinon la publication hebdo échoue.
3. `npm run backup:data` en début de session et avant toute écriture de masse : `data/` n'existe nulle part ailleurs que dans ces archives.

Règles de travail détaillées : `CLAUDE.md` (racine) et `.claude/rules/`.
