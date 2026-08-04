# AI Context Monitor — Architecture

## 1. Vue d'ensemble

Extension VS Code (TypeScript, API officielle) qui surveille en temps réel la
consommation du contexte des assistants IA : Cline, Claude Code, Continue,
Roo Code, Ollama, OpenAI, Anthropic, OpenRouter.

**Zéro dépendance runtime** : uniquement l'API `vscode`. Tous les graphiques
sont générés en SVG inline, sans bibliothèque externe (respect du critère
« aucune dépendance inutile »).

```
┌─────────────────────────────────────────────────────────────┐
│                         extension.ts                         │
│                       (bootstrap / DI)                       │
└──────────────┬──────────────────────────────────────────────┘
               ▼
        ┌───────────────┐   events   ┌──────────────────┐
        │ ProviderManager│──────────▶│    EventBus      │
        │ (Registry)    │            │ (Observer pattern)│
        └───────┬───────┘            └──┬──────┬──────┬──┘
                │                       │      │      │
   ┌────────────┼────────────┐          ▼      ▼      ▼
   ▼            ▼            ▼     StatusBar  Alerts  Dashboard
 Cline      Claude      Ollama    (core)   (core)   (Webview UI)
 Roo        Continue    MCP/RAG
```

## 2. Flux de données

1. Les **providers** (`src/providers/*`) capturent la consommation auprès de
   chaque assistant via leurs canaux respectifs (fichiers de session, API
   REST locale, état du process).
2. Le **MonitorEngine** (`src/core/monitor.ts`) agrège les snapshots à
   intervalle régulier (EventEmitter, `setInterval` configurable).
3. Chaque mise à jour est émise sur l'**EventBus** (observer pattern).
4. Les **consommateurs** réagissent : StatusBar, AlertManager, AutoCompact,
   Dashboard Webview, HistoryStore, TreeView.
5. Les **commandes** (`src/commands/`) exposent les actions utilisateur
   (compact, summarize, checkpoint, restore, block, export…).

## 3. Arborescence et responsabilités

### `src/extension.ts`
Point d'entrée. Construit le container de services (DI manuelle légère),
enregistre les commandes, les vues et le cycle de vie (`activate`/`deactivate`).

### `src/types/`
Contrats TypeScript partagés, zéro logique :
- `context.ts` — `ContextUsage`, `Snapshot`, `ModelInfo`, `ModelStatus`
- `metrics.ts` — RAM, VRAM, temps de réponse, fichiers, MCP, RAG
- `events.ts` — vocabulaire d'événements typés du bus
- `provider.ts` — interface `IContextProvider` (contrat d'extension)
- `config.ts` — interface de la configuration `aiContextMonitor.*`
- `index.ts` — ré-export

### `src/core/`
Moteur de l'extension, indépendant de l'UI :
- `settings.ts` — wrapper typé sur `workspace.getConfiguration`
- `event-bus.ts` — bus d'événements (subscribe/publish, Disposable)
- `provider-manager.ts` — registre des providers, détection, activation
- `monitor.ts` — boucle de collecte, agrégation, génération des snapshots
- `status-bar.ts` — StatusBar moderne (🧠 62% | 106k/131k), couleurs par seuil
- `alert-manager.ts` — alertes 75/85/95/100 % + blocage à 100 %
- `auto-compact.ts` — moteur d'auto-compaction intelligent (checkpoint + résumé)
- `history-store.ts` — historique persistant (consommation, compactages,
  résumés, appels MCP) via `Memento`

### `src/providers/`
Chaque assistant IA = un provider. Pattern **Strategy** via
`IContextProvider` + `BaseProvider` :
- `cline/cline-provider.ts` — lit les fichiers de session Cline
- `roo/roo-provider.ts` — idem pour Roo Code
- `claude/claude-provider.ts` — sessions `.claude` (fichiers JSONL)
- `continue/continue-provider.ts` — sessions Continue (`~/.continue`)
- `ollama/ollama-provider.ts` — API REST `/api/ps`, `/api/tags` :
  modèle chargé, keep_alive, contexte, RAM/VRAM, CPU/GPU, temps de chargement
- `openai/openai-provider.ts`, `anthropic/anthropic-provider.ts`,
  `openrouter/openrouter-provider.ts` — intégration API (usage tokens)

### `src/mcp/`
- `mcp-client.ts` — détection et client d'un serveur MCP AI Context Monitor
- `mcp-server.ts` — serveur MCP autonome exposant 8 outils :
  `context_status`, `context_summary`, `context_compact`, `context_checkpoint`,
  `context_restore`, `context_history`, `token_usage`, `workflow_status`

### `src/rag/`
`rag-manager.ts` — état RAG si connecté : documents indexés, requêtes,
temps de recherche, documents récupérés.

### `src/services/`
- `token-counter.ts` — estimation heuristique du nombre de tokens
  (configurable, défaut ~4 caractères/token)
- `system-info.ts` — RAM totale/utilisée, VRAM (nvidia-smi si dispo),
  charge CPU
- `request-tracker.ts` — fenêtre glissante : temps de réponse moyen,
  nombre de requêtes, tokens entrée/sortie
- `file-watcher.ts` — compte les fichiers envoyés au modèle et modifiés
  (TreeView + éditeur actif)

### `src/ui/`
- `dashboard.ts` — Webview moderne (HTML/CSS/JS séparés dans `media/`),
  mode clair/sombre automatique via CSS variables, animations fluides
- `charts/charts.ts` — génération SVG : contexte, RAM, VRAM, temps de
  réponse, tokens (sans dépendance)
- `tree-view.ts` — TreeView de la barre d'activité

### `src/commands/`
`commands.ts` — enregistre les 12 commandes VS Code et leur logique.

### `src/utils/`
- `format.ts` — formatage : tokens (106k), octets (Mo/GiB), pourcentages
- `math.ts` — moyenne mobile, clamp, arrondis
- `time.ts` — `now()`, `formatDuration`

### `src/test/`
- `unit/` — tests unitaires (types purs, core, services)
- `suite/` — tests d'intégration dans l'hôte d'extension VS Code
- `runTest.ts` — lanceur `@vscode/test-electron`

### `media/`
Ressources statiques de la Webview (CSS, JS client, HTML).

### `resources/icons/`
Icônes SVG : barre d'activité, TreeView.

## 4. Extension de l'architecture (nouveau provider)

1. Implémenter `IContextProvider` (ou étendre `BaseProvider`) dans
   `src/providers/<name>/`.
2. Ajouter le toggle `aiContextMonitor.providers.<name>.enabled` dans
   `package.json` et `types/config.ts`.
3. Enregistrer le provider dans `provider-manager.ts` (fabrique).
4. Le `MonitorEngine` l'interroge automatiquement via `getSnapshot()`.

Les événements (`events.ts`) sont le point de couplage unique : un nouveau
consommateur (alerte, graphique…) n'a qu'à s'abonner à l'EventBus.

## 5. Stratégie de surveillance par assistant

| Assistant    | Source                    | Données capturées                       |
|--------------|---------------------------|-----------------------------------------|
| Cline / Roo  | fichiers de session       | tokens utilisés/max, modèle, files      |
| Claude Code  | sessions `.claude` (JSONL)| tokens, modèle, timings                 |
| Continue     | `~/.continue` sessions    | tokens, modèle                          |
| Ollama       | REST `/api/ps`            | modèle chargé, keep_alive, ctx, RAM/VRAM |
| OpenAI/Anthropic/OpenRouter | API usage   | tokens in/out, coût                     |
| MCP          | serveur MCP               | outils exposés (8)                      |

## 6. Alertes et auto-compaction

- **AlertManager** : seuils configurables (75/85/95/100 %). Notifications
  discrètes (toasts), changement de couleur de la StatusBar.
- **AutoCompact** : au-delà du seuil → checkpoint (historique) → résumé →
  envoi du résumé au modèle → archivage des détails. Vérifie `maxTokens`.
- **Block** : à 100 %, `blockSend()` est appelé sur le provider actif ;
  le dashboard propose Compact / Résumer / Continuer / Sauvegarder.

## 7. Performances

- Une seule boucle d'interrogation (engine), les consumers sont passifs.
- Debounce sur les lectures de fichiers de session.
- Webview chargée à la demande, graphes en SVG générés côté hôte.
- Tous les objets d'abonnement sont des `Disposable` retournés par
  `createDisposables()` pour un nettoyage systématique.

## 8. Tests

- `npm run test:unit` — tests unitaires (Mocha + ts-node).
- `npm test` — compile puis lance les tests d'intégration dans un
  `ExtensionDevelopmentHost` jetable.
- `npm run lint`, `npm run format:check` — qualité.

## 9. Publication Marketplace

```
npm install
npm run lint
npm test
npm run package   # génère ai-context-monitor-0.1.0.vsix
```

Puis `npx vsce publish` après connexion (`npx vsce login <publisher>`).
