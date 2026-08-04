# AI Context Monitor

[![CI](https://github.com/radnex91/ai-context-monitor/actions/workflows/ci.yml/badge.svg)](https://github.com/radnex91/ai-context-monitor/actions/workflows/ci.yml)

Surveillance en temps réel de la consommation du contexte des assistants IA dans VS Code : tokens, modèle actif, RAM/VRAM, alertes, auto-compaction et historique.

> **Version actuelle : 0.1.0** — voir [CHANGELOG.md](CHANGELOG.md)

## Fonctionnalités

- **Surveillance multi-providers** : Cline, Roo Code, Claude Code, Continue, Ollama, OpenAI, Anthropic, OpenRouter (activable/désactivable individuellement dans les paramètres).
- **Status Bar** : jauge `🧠 62%` colorée (vert < 60 %, orange 60–85 %, rouge ≥ 85 %), cliquable pour ouvrir le Dashboard, détail tokens optionnel.
- **Dashboard Webview** : carte du contexte (tokens utilisés/max, pourcentage, modèle), graphiques SVG de tendance (tokens, temps de réponse), RAM/VRAM, métriques de requêtes, appels MCP, fichiers surveillés.
- **Alertes progressives** : seuils info / warning / critical / blocage à 100 % (configurables), avec notification et action « Ouvrir le Dashboard ».
- **Auto-compaction intelligente** : déclenchée au seuil configuré (85 % par défaut), résumé optionnel avant compaction, checkpoint avant compaction.
- **Checkpoints** : sauvegarde et restauration de l'état de contexte par provider.
- **Historique** : snapshots de contexte, alertes, compactions, résumés, appels MCP — persisté dans les Memento de VS Code.
- **Intégration MCP** : détection automatique d'un serveur MCP `@ai-context-monitor/mcp-server` (8 outils : statut, usage, modèle, compacter, résumer, bloquer, checkpoint, RAG).
- **RAG (optionnel)** : suivi des documents indexés et des recherches.
- **Export** : rapport JSON de la session en cours.

## Installation

### Depuis le Marketplace (bientôt)

1. Ouvrir VS Code → Extensions (Ctrl+Shift+X)
2. Rechercher « AI Context Monitor »
3. Installer et recharger

### Depuis un .vsix

```
npm run package
code --install-extension ai-context-monitor-0.1.0.vsix
```

### Développement

Prérequis : Node.js ≥ 20.

```bash
npm install
npm run compile     # compilation TypeScript
npm run lint        # ESLint
npm run test:unit   # tests unitaires (Mocha)
npm run test        # tests d'intégration (hôte VS Code)
npm run package     # génère le .vsix
```

Lancer le débogage : ouvrir le dossier dans VS Code puis **Run Extension** (F5) — configuration incluse dans `.vscode/launch.json`.

## Utilisation

1. Activer la commande **AI Context Monitor : ouvrir le Dashboard** (icône dans la barre d'activité, ou commande palette).
2. La Status Bar affiche le pourcentage du contexte de l'assistant actif.
3. Cliquer sur la jauge pour ouvrir le Dashboard.

Toutes les commandes sont préfixées `ai-context-monitor.` :

| Commande | Description |
|---|---|
| `ai-context-monitor.openDashboard` | Ouvrir le Dashboard |
| `ai-context-monitor.refresh` | Actualiser les métriques |
| `ai-context-monitor.compact` | Compacter le contexte |
| `ai-context-monitor.summarize` | Résumer le contexte |
| `ai-context-monitor.block` | Bloquer les envois |
| `ai-context-monitor.unblock` | Débloquer les envois |
| `ai-context-monitor.checkpoint` | Créer un checkpoint |
| `ai-context-monitor.restoreCheckpoint` | Restaurer un checkpoint |
| `ai-context-monitor.openHistory` | Ouvrir l'historique |
| `ai-context-monitor.exportReport` | Exporter le rapport |
| `ai-context-monitor.clearHistory` | Effacer l'historique |
| `ai-context-monitor.toggleStatusBar` | Afficher/masquer la Status Bar |

## Configuration

Toutes les options sont dans `aiContextMonitor.*` (menu Paramètres → Extensions → AI Context Monitor) :

| Option | Défaut | Description |
|---|---|---|
| `polling.intervalMs` | `2000` | Intervalle de rafraîchissement (ms) |
| `statusBar.show` / `statusBar.showTokens` | `true` / `false` | Affichage Status Bar |
| `alerts.infoThreshold` / `warningThreshold` / `criticalThreshold` | `75` / `85` / `95` | Seuils d'alerte (%) |
| `alerts.notifications` / `alerts.autoBlockAt100` | `true` / `true` | Notifications / blocage à 100 % |
| `autoCompact.enabled` / `autoCompact.threshold` | `false` / `85` | Auto-compaction |
| `autoCompact.summarize` / `autoCompact.checkpoint` | `true` / `true` | Résumé / checkpoint avant compaction |
| `providers.*.enabled` | voir ci-dessous | Providers actifs |
| `ollama.baseUrl` | `http://127.0.0.1:11434` | URL du serveur Ollama |
| `tokenEstimation.charsPerToken` | `4` | Heuristique chars/token |
| `mcp.enabled` / `mcp.serverCommand` | `true` / `""` | MCP (vide = auto-détection) |
| `rag.enabled` / `rag.endpoint` / `rag.apiKey` | `false` / `""` / `""` | Suivi RAG |

Providers activés par défaut : Cline, Claude Code, Continue, Roo Code, Ollama. OpenAI, Anthropic et OpenRouter sont désactivés par défaut.

## Providers supportés

| Provider | Source de données | Compaction | Checkpoints |
|---|---|---|---|
| Cline | `~/.config/cline/tasks/*.json` | oui | oui |
| Roo Code | `~/.config/Roo-Code/tasks/*.json` | oui | oui |
| Claude Code | `~/.claude/projects/**/*.jsonl` | oui | oui |
| Continue | `~/.continue/sessions/*.json` | oui | oui |
| Ollama | API `/api/ps` + `/api/tags` | non | non |
| OpenAI / Anthropic / OpenRouter | heuristique de session | non | non |

## Intégration MCP

Le client détecte automatiquement un serveur MCP sur `stdin/stdout`. Par défaut, la commande de lancement est `npx -y @ai-context-monitor/mcp-server` (ou `mcp.serverCommand` si définie). Le serveur expose :

- `get_status` — état du monitoring (connected, providers actifs)
- `get_context_usage` — tokens utilisés / max / pourcentage
- `get_current_model` — modèle actif
- `compact_context` — déclencher une compaction
- `summarize_context` — résumer le contexte
- `block_sends` / `unblock_sends` — bloquer/débloquer les envois
- `create_checkpoint` — créer un checkpoint

## Architecture

```
src/
├── types/          # définitions de types (contexte, métriques, événements, providers, config)
├── utils/          # helpers purs (math, format, temps, couleurs)
├── services/       # token-counter, système, tracking requêtes, watcher fichiers
├── core/           # settings, event-bus, provider-manager, monitor, status-bar, alertes, auto-compact, historique
├── providers/      # implémentations par assistant (Strategy pattern)
├── mcp/            # client MCP + serveur stdio JSON-RPC
├── rag/            # suivi RAG optionnel
├── ui/             # dashboard Webview, charts SVG, tree view
├── commands/       # enregistrement des 12 commandes
└── test/           # tests unitaires + suite d'intégration
```

Documentation détaillée : [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Licence

MIT — voir [LICENSE](LICENSE).
