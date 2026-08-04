# Changelog

Toutes les modifications notables de l'extension AI Context Monitor sont documentées dans ce fichier.

Le format suit [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) et le projet adhère au [Semantic Versioning](https://semver.org/lang/fr/).

## [0.1.0] - 2026-08-04

### Ajouté

- Surveillance multi-providers : Cline, Roo Code, Claude Code, Continue, Ollama, OpenAI, Anthropic, OpenRouter.
- Status Bar avec jauge de contexte colorée (vert / orange / rouge) et détail tokens optionnel.
- Dashboard Webview avec graphiques SVG inline : tendance tokens, temps de réponse, RAM/VRAM, métriques requêtes, appels MCP.
- Alertes progressives (info / warning / critical / blocage à 100 %) configurables, avec notifications et action rapide.
- Moteur d'auto-compaction intelligent (seuil, résumé optionnel, checkpoint préalable).
- Checkpoints et restauration par provider.
- Historique persisté dans les Memento de VS Code (snapshots, alertes, compactions, résumés, appels MCP).
- Client MCP avec auto-détection du serveur `@ai-context-monitor/mcp-server` (8 outils JSON-RPC).
- Serveur MCP stdio autonome (initialize, tools/list, tools/call).
- Suivi RAG optionnel (documents indexés, recherches, temps de recherche).
- Export de rapport JSON et nettoyage de l'historique.
- Tree view dans la barre d'activité avec menu contextuel.
- 12 commandes préfixées `ai-context-monitor.`.
- Tests unitaires (Mocha) : math, format, TokenCounter, RequestTracker, couleurs de Status Bar.
- Suite de tests d'intégration sur hôte VS Code (`@vscode/test-electron`).
- Documentation : README, architecture, changelog, licence MIT.
