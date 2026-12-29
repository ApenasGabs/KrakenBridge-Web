# 📝 Changelog

Todas as mudanças notáveis deste projeto serão documentadas neste arquivo.

O formato é baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/),
e este projeto adere ao [Semantic Versioning](https://semver.org/lang/pt-BR/).

## [1.68.2](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.68.1...v1.68.2) (2026-12-29)

### 🐛 Bug Fixes

* **claude:** clear disk cache on auth invalidation, guard inflight generation and sanitize test fixtures (Refs [#286](https://github.com/ApenasGabs/KrakenBridge-Web/issues/286)) ([1296b7a](https://github.com/ApenasGabs/KrakenBridge-Web/commit/1296b7a7cdb5be94ce291693581ffe3461cb1f82))
* **claude:** discover available Claude models dynamically from Anthropic API (Refs [#286](https://github.com/ApenasGabs/KrakenBridge-Web/issues/286)) ([98a10aa](https://github.com/ApenasGabs/KrakenBridge-Web/commit/98a10aae35ff31be97ec287bfb58f7d601a33da6))

## [1.68.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.68.0...v1.68.1) (2026-12-28)

### 🐛 Bug Fixes

* **mcp-hub:** compact oversized downstream MCP tool schemas (>16KB) (Refs [#284](https://github.com/ApenasGabs/KrakenBridge-Web/issues/284)) ([8284ac7](https://github.com/ApenasGabs/KrakenBridge-Web/commit/8284ac706a92ea98e65bae57391aeecfcaaa8b38))

## [1.68.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.67.0...v1.68.0) (2026-12-28)

### ✨ Features

* **mcp-hub:** add Floorcery stdio downstream to Kraken MCP Hub Gateway (Refs [#282](https://github.com/ApenasGabs/KrakenBridge-Web/issues/282)) ([562b2a9](https://github.com/ApenasGabs/KrakenBridge-Web/commit/562b2a9b87cecd7c31d0501f8c8e1ad91046ef8c))

## [1.67.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.66.1...v1.67.0) (2026-12-27)

### ✨ Features

* **mcp-hub:** OAuth 2.1 (MCP Auth), fix GET /mcp leak and add Vikunja (Refs [#280](https://github.com/ApenasGabs/KrakenBridge-Web/issues/280)) ([2c3b583](https://github.com/ApenasGabs/KrakenBridge-Web/commit/2c3b583c4d22972ca41205a9542e75342bfc3f07))

### 🐛 Bug Fixes

* **mcp-oauth:** fix CSP form-action redirect, enforce OAuth 2.1 token checks and CSRF cookie (Refs [#280](https://github.com/ApenasGabs/KrakenBridge-Web/issues/280)) ([c377586](https://github.com/ApenasGabs/KrakenBridge-Web/commit/c37758673a48d61a22f2dece70386117a71f5ecd))

## [1.66.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.66.0...v1.66.1) (2026-12-26)

### 🐛 Bug Fixes

* **mcp:** address review findings on settings sync, error handling, and tests (Refs [#278](https://github.com/ApenasGabs/KrakenBridge-Web/issues/278)) ([389f601](https://github.com/ApenasGabs/KrakenBridge-Web/commit/389f601e641e7ac59bfe3385bdbd59610d9231e1))
* **mcp:** preserve shared 0640 permissions and sync core servers to settings.json (Refs [#278](https://github.com/ApenasGabs/KrakenBridge-Web/issues/278)) ([96532e7](https://github.com/ApenasGabs/KrakenBridge-Web/commit/96532e7249ec47f617888046edb8a5cf5479e8e6))

## [1.66.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.65.1...v1.66.0) (2026-12-24)

### ✨ Features

* **chat:** render inline color swatches and message color palette (Refs [#276](https://github.com/ApenasGabs/KrakenBridge-Web/issues/276)) ([2f51146](https://github.com/ApenasGabs/KrakenBridge-Web/commit/2f51146542c383865bd4e758a3b1e1fb533c7eb2))

### 🐛 Bug Fixes

* **chat:** address code review findings on color swatches and palette (Refs [#276](https://github.com/ApenasGabs/KrakenBridge-Web/issues/276)) ([990417a](https://github.com/ApenasGabs/KrakenBridge-Web/commit/990417a8373e44ba6876071b6a25e00e4411d944))

## [1.65.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.65.0...v1.65.1) (2026-12-24)

### 🐛 Bug Fixes

* **chat:** atualizar session.model em addMessage e sincronizar motor no OptionsBar e fila (Refs [#274](https://github.com/ApenasGabs/KrakenBridge-Web/issues/274)) ([eea094a](https://github.com/ApenasGabs/KrakenBridge-Web/commit/eea094ad1cc6835ec94860c02213461a226ce977))
* **chat:** sincronizar agent ao trocar de conversa e validar modelo do Claude Code (Refs [#274](https://github.com/ApenasGabs/KrakenBridge-Web/issues/274)) ([a185bd6](https://github.com/ApenasGabs/KrakenBridge-Web/commit/a185bd64d1ebcd24009812c1b8aeaf10f8d1004c))

## [1.65.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.64.1...v1.65.0) (2026-12-22)

### ✨ Features

* **mcp:** permitir incluir e remover servidor MCP por URL pelo menu (Refs [#272](https://github.com/ApenasGabs/KrakenBridge-Web/issues/272)) ([75c0106](https://github.com/ApenasGabs/KrakenBridge-Web/commit/75c0106a7f984ca7787bb608740df5c16a8a8ff0))

### 🐛 Bug Fixes

* **mcp:** aplicar ajustes de revisão de segurança, UX e acessibilidade (Refs [#272](https://github.com/ApenasGabs/KrakenBridge-Web/issues/272)) ([6b4e8af](https://github.com/ApenasGabs/KrakenBridge-Web/commit/6b4e8afe9a17c03363d1724f6dbaa9727abd39e1))

## [1.64.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.64.0...v1.64.1) (2026-12-19)

### 🐛 Bug Fixes

* **auth:** accept Paperclip agent Bearer token on workspace-heal endpoint (Refs [#270](https://github.com/ApenasGabs/KrakenBridge-Web/issues/270)) ([9b3fafc](https://github.com/ApenasGabs/KrakenBridge-Web/commit/9b3fafcf624cd81843289c9268dfa3a6144a2602))
* **auth:** enforce strict Bearer header, exact route match and fail-closed try/catch (Refs [#270](https://github.com/ApenasGabs/KrakenBridge-Web/issues/270)) ([43ff4a8](https://github.com/ApenasGabs/KrakenBridge-Web/commit/43ff4a88077383838c853264f505f5a6254991ee))

### 👌 Styles

* **auth:** use arrow functions in paperclipToken (Refs [#270](https://github.com/ApenasGabs/KrakenBridge-Web/issues/270)) ([6726c53](https://github.com/ApenasGabs/KrakenBridge-Web/commit/6726c53252fbd12e67c3774022be1a726e2bec8c))

## [1.64.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.63.1...v1.64.0) (2026-12-19)

### ✨ Features

* **sre:** add workspace-heal endpoint and surgical worktree permission fix (Refs [#268](https://github.com/ApenasGabs/KrakenBridge-Web/issues/268)) ([3a49ab9](https://github.com/ApenasGabs/KrakenBridge-Web/commit/3a49ab987e5377727db6ed585f1dbe09cccce45e))

### 🐛 Bug Fixes

* **sre:** prevent symlink escape, validate route inputs and expand PT-BR detection (Refs [#268](https://github.com/ApenasGabs/KrakenBridge-Web/issues/268)) ([3e278d9](https://github.com/ApenasGabs/KrakenBridge-Web/commit/3e278d9aad8a72530283fcc706646029ac3719e7))

## [1.63.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.63.0...v1.63.1) (2026-12-19)

### 🐛 Bug Fixes

* **sre:** auto-remediation suporta .worktrees, valida chmod, respeita blockedBy e circuit breaker ([a614fdb](https://github.com/ApenasGabs/KrakenBridge-Web/commit/a614fdbeed623c19a9152fda0e5e27765a5f92ca))
* **sre:** zera circuit breaker em sucesso/TTL, raiz de worktrees configurável e testes determinísticos ([af161ef](https://github.com/ApenasGabs/KrakenBridge-Web/commit/af161ef5572150f1954549b341f2f27bfdf9d8f3))

## [1.63.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.62.2...v1.63.0) (2026-12-16)

### ✨ Features

* **markdown:** resolver imagens relativas em .md no ArtifactDrawer ([#264](https://github.com/ApenasGabs/KrakenBridge-Web/issues/264)) ([dbefd04](https://github.com/ApenasGabs/KrakenBridge-Web/commit/dbefd04579f858db0cbc283c08869e39d8ee9d17))

### ♻️ Refactoring

* **markdown:** replace explicit any with ImgHTMLAttributes in ArtifactDrawer ([8923fcb](https://github.com/ApenasGabs/KrakenBridge-Web/commit/8923fcb3017225ac430737ea0361cba862024ae8))

## [1.62.2](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.62.1...v1.62.2) (2026-12-12)

### 🐛 Bug Fixes

* **agy:** atualizar IDs de modelo Gemini e adicionar fallback resiliente (Refs [#262](https://github.com/ApenasGabs/KrakenBridge-Web/issues/262)) ([4f24fe4](https://github.com/ApenasGabs/KrakenBridge-Web/commit/4f24fe440dd107b9094d7b271cffa0b931190625))
* **standards:** ajustar arrow function e blocos catch em config.ts (Refs [#262](https://github.com/ApenasGabs/KrakenBridge-Web/issues/262)) ([5e1fd4d](https://github.com/ApenasGabs/KrakenBridge-Web/commit/5e1fd4da48c68322630673cb9805193161b585df))

## [1.62.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.62.0...v1.62.1) (2026-12-10)

### 🐛 Bug Fixes

* **ux:** adicionar data-testid e remover glassmorphism do QuotaBubble (Refs [#260](https://github.com/ApenasGabs/KrakenBridge-Web/issues/260)) ([d1ffbfa](https://github.com/ApenasGabs/KrakenBridge-Web/commit/d1ffbfae2e3b1d5d89f443f57b282a067ad03e33))
* **ux:** corrigir bloqueios da auditoria UX/UI (Refs [#260](https://github.com/ApenasGabs/KrakenBridge-Web/issues/260)) ([cf45294](https://github.com/ApenasGabs/KrakenBridge-Web/commit/cf452942651807beb2c84d2c2d059927ab9bd0a2))
* **ux:** recolher balão de cotas no header por padrão sem sobrepor o composer (Refs [#260](https://github.com/ApenasGabs/KrakenBridge-Web/issues/260)) ([63c0e82](https://github.com/ApenasGabs/KrakenBridge-Web/commit/63c0e8252fe144fa0bbdb96d024ad6e5570f0aa7))

### 🧪 Tests

* **visual:** atualizar snapshots dos modais sem o balão de cotas expandido ao fundo (Refs [#260](https://github.com/ApenasGabs/KrakenBridge-Web/issues/260)) ([2914c96](https://github.com/ApenasGabs/KrakenBridge-Web/commit/2914c96e0b2939667a85aec4fd3efd7da3d92147))

## [1.62.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.61.1...v1.62.0) (2026-12-10)

### ✨ Features

* **browser-live:** adicionar modo interativo CDP e posicionamento flexível topo/base/cantos (Refs [#258](https://github.com/ApenasGabs/KrakenBridge-Web/issues/258)) ([96f1565](https://github.com/ApenasGabs/KrakenBridge-Web/commit/96f1565fdc1165fc4f814821a330c45fba9b06f8))

## [1.61.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.61.0...v1.61.1) (2026-12-10)

### 🐛 Bug Fixes

* **browser-live:** adicionar data-testid e remover slop visual no BrowserLivePopup (Refs [#256](https://github.com/ApenasGabs/KrakenBridge-Web/issues/256)) ([4fccbe7](https://github.com/ApenasGabs/KrakenBridge-Web/commit/4fccbe76c741f59e464a5baa0bcaab89d3cd24a2))

## [1.61.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.60.4...v1.61.0) (2026-12-09)

### ✨ Features

* **browser-live:** adicionar pop-up de visualização ao vivo do Browserless via CDP (Refs [#254](https://github.com/ApenasGabs/KrakenBridge-Web/issues/254)) ([633f2d1](https://github.com/ApenasGabs/KrakenBridge-Web/commit/633f2d1ab5b1836fc6af7e33fc74ec0d57c3f7c2))

## [1.60.4](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.60.3...v1.60.4) (2026-12-09)

### 🐛 Bug Fixes

* **merge:** padronizar merge de PRs para merge commit (--merge) em vez de squash (Refs [#252](https://github.com/ApenasGabs/KrakenBridge-Web/issues/252)) ([83cea8e](https://github.com/ApenasGabs/KrakenBridge-Web/commit/83cea8e444a392b01acb1b4b95a1d685c2081fbc))
* **ui:** adicionar data-testid no botão de merge de PR (Refs [#252](https://github.com/ApenasGabs/KrakenBridge-Web/issues/252)) ([71e3673](https://github.com/ApenasGabs/KrakenBridge-Web/commit/71e367388c29bb393a7af1660ca32aa07881b9f5))

## [1.60.3](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.60.2...v1.60.3) (2026-12-08)

### 🐛 Bug Fixes

* **sla:** require spec-code-review and PR comment resolution in 2h SLA mandate (Refs [#250](https://github.com/ApenasGabs/KrakenBridge-Web/issues/250)) ([#251](https://github.com/ApenasGabs/KrakenBridge-Web/issues/251)) ([e9273e3](https://github.com/ApenasGabs/KrakenBridge-Web/commit/e9273e35dfbfe4a4fe9fb4c7a423615c3b4fa8b5))

### 📚 Documentation

* **identity:** enforce pre-gate reviewer check before manual approval (Refs [#248](https://github.com/ApenasGabs/KrakenBridge-Web/issues/248)) ([#249](https://github.com/ApenasGabs/KrakenBridge-Web/issues/249)) ([fc39fcb](https://github.com/ApenasGabs/KrakenBridge-Web/commit/fc39fcbd241edcc08bd25691e29fbe73d07f8dd6))

## [1.60.2](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.60.1...v1.60.2) (2026-12-07)

### 🐛 Bug Fixes

* **quota:** isolar execução do QuotaService (agy usage) sem carregar servidores MCP ([#247](https://github.com/ApenasGabs/KrakenBridge-Web/issues/247)) ([d2f2767](https://github.com/ApenasGabs/KrakenBridge-Web/commit/d2f27678d5ef825d55420c21e24ec98270af600c)), closes [#246](https://github.com/ApenasGabs/KrakenBridge-Web/issues/246) [#246](https://github.com/ApenasGabs/KrakenBridge-Web/issues/246) [#246](https://github.com/ApenasGabs/KrakenBridge-Web/issues/246)

## [1.60.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.60.0...v1.60.1) (2026-12-06)

### 🐛 Bug Fixes

* **cloudflare:** expose real wrangler error and detect OS keyring capability (Refs [#190](https://github.com/ApenasGabs/KrakenBridge-Web/issues/190)) ([#245](https://github.com/ApenasGabs/KrakenBridge-Web/issues/245)) ([77e5d39](https://github.com/ApenasGabs/KrakenBridge-Web/commit/77e5d39835a5b4f9555abf9d0afb7534844319d6))

## [1.60.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.59.0...v1.60.0) (2026-12-05)

### ✨ Features

* **chat:** suportar anexo de planilhas e arquivos gerais no chat ([#244](https://github.com/ApenasGabs/KrakenBridge-Web/issues/244)) ([d563cf8](https://github.com/ApenasGabs/KrakenBridge-Web/commit/d563cf865c33b2835e148864e22a34551184d673)), closes [#243](https://github.com/ApenasGabs/KrakenBridge-Web/issues/243) [#243](https://github.com/ApenasGabs/KrakenBridge-Web/issues/243)

## [1.59.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.58.0...v1.59.0) (2026-12-02)

### ✨ Features

* **chat:** botão extra de tirar foto com a câmera no input do chat ([#242](https://github.com/ApenasGabs/KrakenBridge-Web/issues/242)) ([714123f](https://github.com/ApenasGabs/KrakenBridge-Web/commit/714123f9dc4274d2dea4763bc7298ed04c74f335))

## [1.58.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.57.0...v1.58.0) (2026-12-01)

### ✨ Features

* **metrics:** incluir tempo trabalhado do Paperclip e origem do modelo (Refs [#232](https://github.com/ApenasGabs/KrakenBridge-Web/issues/232)) ([#241](https://github.com/ApenasGabs/KrakenBridge-Web/issues/241)) ([d7d5279](https://github.com/ApenasGabs/KrakenBridge-Web/commit/d7d52791007b7fda3a1816a2fb014e9af537e820))

## [1.57.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.56.2...v1.57.0) (2026-12-01)

### ✨ Features

* **paperclip:** ativar Guardião de Pipeline sem IA como padrão e corrigir leitura de .env (Refs [#231](https://github.com/ApenasGabs/KrakenBridge-Web/issues/231)) ([#240](https://github.com/ApenasGabs/KrakenBridge-Web/issues/240)) ([19d15e5](https://github.com/ApenasGabs/KrakenBridge-Web/commit/19d15e52826c25b87963468e5a09d7b392bd0081))

## [1.56.2](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.56.1...v1.56.2) (2026-11-30)

### 🐛 Bug Fixes

* **mcp:** provisionar code-review-graph 2.4.0 persistente e detectar executável ausente (Closes [#225](https://github.com/ApenasGabs/KrakenBridge-Web/issues/225)) ([#239](https://github.com/ApenasGabs/KrakenBridge-Web/issues/239)) ([a8d3fe7](https://github.com/ApenasGabs/KrakenBridge-Web/commit/a8d3fe7f3c29e9bb04c4f727b561c6db0f18a592))

## [1.56.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.56.0...v1.56.1) (2026-11-29)

### 🐛 Bug Fixes

* **auth:** aplicar throttling RFC 8628 e backoff adaptativo no Device Flow do GitHub (Refs [#237](https://github.com/ApenasGabs/KrakenBridge-Web/issues/237)) ([#238](https://github.com/ApenasGabs/KrakenBridge-Web/issues/238)) ([e1f0eb5](https://github.com/ApenasGabs/KrakenBridge-Web/commit/e1f0eb57f399e6d6cb4536f0964e4bcf78be0338))

## [1.56.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.55.0...v1.56.0) (2026-11-29)

### ✨ Features

* **deploy:** slot de Conta Backup (GitHub + Vercel) com fork sync e deploy automatizado (Refs [#235](https://github.com/ApenasGabs/KrakenBridge-Web/issues/235)) ([ef32787](https://github.com/ApenasGabs/KrakenBridge-Web/commit/ef3278710e8ef6e2e4c9e6f11c8357ed5f0fdfdf))
* **deploy:** slot de Conta Backup (GitHub + Vercel) com fork sync e deploy automatizado (Refs [#235](https://github.com/ApenasGabs/KrakenBridge-Web/issues/235)) ([#236](https://github.com/ApenasGabs/KrakenBridge-Web/issues/236)) ([a065a94](https://github.com/ApenasGabs/KrakenBridge-Web/commit/a065a94c4f04ae06de8c5e5add88d66d796c707d))

## [1.55.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.54.0...v1.55.0) (2026-11-25)

### ✨ Features

* **paperclip:** Guardião de Pipeline sem IA, em modo sombra (Refs [#231](https://github.com/ApenasGabs/KrakenBridge-Web/issues/231)) ([#234](https://github.com/ApenasGabs/KrakenBridge-Web/issues/234)) ([d7cc207](https://github.com/ApenasGabs/KrakenBridge-Web/commit/d7cc207981a60b4ee83d0c44f692e8bf2dbb763a))

## [1.54.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.53.1...v1.54.0) (2026-11-25)

### ✨ Features

* **paperclip:** sincronização segura GitHub → Paperclip sem tokens de IA (Refs [#228](https://github.com/ApenasGabs/KrakenBridge-Web/issues/228)) ([#229](https://github.com/ApenasGabs/KrakenBridge-Web/issues/229)) ([0375141](https://github.com/ApenasGabs/KrakenBridge-Web/commit/0375141efcd40a6f6ad103737d8ebb8e5cf175c4))

## [1.53.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.53.0...v1.53.1) (2026-11-25)

### 🐛 Bug Fixes

* **security:** remover token da API do Paperclip do código (Refs [#230](https://github.com/ApenasGabs/KrakenBridge-Web/issues/230)) ([#233](https://github.com/ApenasGabs/KrakenBridge-Web/issues/233)) ([0f14b54](https://github.com/ApenasGabs/KrakenBridge-Web/commit/0f14b5487657f15c3f3efa1d3901946d53490f49))

## [1.53.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.52.1...v1.53.0) (2026-11-25)

### ✨ Features

* **metrics:** somar consumo do Paperclip ao painel geral de Status ([#227](https://github.com/ApenasGabs/KrakenBridge-Web/issues/227)) ([ed6c3f2](https://github.com/ApenasGabs/KrakenBridge-Web/commit/ed6c3f295d2d13914fb5f96e84e7a1756263b3da)), closes [#226](https://github.com/ApenasGabs/KrakenBridge-Web/issues/226) [#226](https://github.com/ApenasGabs/KrakenBridge-Web/issues/226) [#226](https://github.com/ApenasGabs/KrakenBridge-Web/issues/226)

## [1.52.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.52.0...v1.52.1) (2026-11-24)

### 🐛 Bug Fixes

* **mcp:** sincronizar Anytype e AI Memory em CLAUDE_CONFIG_DIR/.claude.json (Refs [#218](https://github.com/ApenasGabs/KrakenBridge-Web/issues/218)) ([#219](https://github.com/ApenasGabs/KrakenBridge-Web/issues/219)) ([544a06d](https://github.com/ApenasGabs/KrakenBridge-Web/commit/544a06d57dc0fdc93a5dc4970a6ae37e9e094cc1))

## [1.52.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.51.0...v1.52.0) (2026-11-24)

### ✨ Features

* **branding:** adotar logotipo e símbolo oficiais da pasta Logos ([#217](https://github.com/ApenasGabs/KrakenBridge-Web/issues/217)) ([36622f3](https://github.com/ApenasGabs/KrakenBridge-Web/commit/36622f347b98a888b10b5dc1abcabe83a2833c04)), closes [#216](https://github.com/ApenasGabs/KrakenBridge-Web/issues/216)

## [1.51.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.50.0...v1.51.0) (2026-11-24)

### ✨ Features

* **branding:** atualizar logotipo oficial para o novo design visual do Kraken ([#215](https://github.com/ApenasGabs/KrakenBridge-Web/issues/215)) ([9e7cf97](https://github.com/ApenasGabs/KrakenBridge-Web/commit/9e7cf971de5ecb6041bc1f22e6de5cc413d31c5e)), closes [#214](https://github.com/ApenasGabs/KrakenBridge-Web/issues/214) [#214](https://github.com/ApenasGabs/KrakenBridge-Web/issues/214)

## [1.50.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.49.0...v1.50.0) (2026-11-24)

### ✨ Features

* **metrics:** Exibir estimativa de custo (USD) por 1M tokens no Kraken e PaperclipDashboard ([#213](https://github.com/ApenasGabs/KrakenBridge-Web/issues/213)) ([b9a18f3](https://github.com/ApenasGabs/KrakenBridge-Web/commit/b9a18f36ecbdc64f6e23476c94b430f3f6bd58c6))

## [1.49.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.48.3...v1.49.0) (2026-11-23)

### ✨ Features

* **chat:** Suporte a envio de imagens e exibição inline com lightbox ([#211](https://github.com/ApenasGabs/KrakenBridge-Web/issues/211)) ([b54dd9f](https://github.com/ApenasGabs/KrakenBridge-Web/commit/b54dd9f6d51ac77b85e0d5ab2a62b8c07aa95a7b)), closes [#210](https://github.com/ApenasGabs/KrakenBridge-Web/issues/210) [#210](https://github.com/ApenasGabs/KrakenBridge-Web/issues/210) [#210](https://github.com/ApenasGabs/KrakenBridge-Web/issues/210)

## [1.48.3](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.48.2...v1.48.3) (2026-11-22)

### 🐛 Bug Fixes

* **mcp:** endpoints de status relativos ao mount path e remove teste tautológico (Refs [#204](https://github.com/ApenasGabs/KrakenBridge-Web/issues/204)) ([#209](https://github.com/ApenasGabs/KrakenBridge-Web/issues/209)) ([2ce3451](https://github.com/ApenasGabs/KrakenBridge-Web/commit/2ce34519ad9db75fae7b9f50306c00d7f6b2e08b))

## [1.48.2](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.48.1...v1.48.2) (2026-11-21)

### 🐛 Bug Fixes

* **claude:** preservar --resume entre mudanças de cwd e truncamento head+tail no fallback ([#208](https://github.com/ApenasGabs/KrakenBridge-Web/issues/208)) ([fd408e6](https://github.com/ApenasGabs/KrakenBridge-Web/commit/fd408e6e77b73dd3d2248e38f02fc6ca649b494a)), closes [#207](https://github.com/ApenasGabs/KrakenBridge-Web/issues/207) [#207](https://github.com/ApenasGabs/KrakenBridge-Web/issues/207)

## [1.48.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.48.0...v1.48.1) (2026-11-21)

### 🐛 Bug Fixes

* **routing:** suporte a PAPERCLIP_PUBLIC_URL para links externos no WhatsApp e OfficeView (Refs [#205](https://github.com/ApenasGabs/KrakenBridge-Web/issues/205)) ([#206](https://github.com/ApenasGabs/KrakenBridge-Web/issues/206)) ([98364cb](https://github.com/ApenasGabs/KrakenBridge-Web/commit/98364cbae96acccf8e3d663c2bcde58b085e70a0))

## [1.48.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.47.0...v1.48.0) (2026-11-20)

### ✨ Features

* **mcp:** gateway agregador mcp unificado em /mcp (ai-memory + anytype) ([#204](https://github.com/ApenasGabs/KrakenBridge-Web/issues/204)) ([76f04c5](https://github.com/ApenasGabs/KrakenBridge-Web/commit/76f04c5ec78e7602264d4edb9971b977fc238f08)), closes [#203](https://github.com/ApenasGabs/KrakenBridge-Web/issues/203) [#203](https://github.com/ApenasGabs/KrakenBridge-Web/issues/203) [#203](https://github.com/ApenasGabs/KrakenBridge-Web/issues/203) [#203](https://github.com/ApenasGabs/KrakenBridge-Web/issues/203)

## [1.47.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.46.0...v1.47.0) (2026-11-18)

### ✨ Features

* **chat:** fallback de histórico no prompt para troca de agente e cwd efêmero ([#202](https://github.com/ApenasGabs/KrakenBridge-Web/issues/202)) ([d22eaa8](https://github.com/ApenasGabs/KrakenBridge-Web/commit/d22eaa82872536ed568a286a376b360b60ad23c2)), closes [#189](https://github.com/ApenasGabs/KrakenBridge-Web/issues/189) [#189](https://github.com/ApenasGabs/KrakenBridge-Web/issues/189) [#189](https://github.com/ApenasGabs/KrakenBridge-Web/issues/189)

## [1.46.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.45.0...v1.46.0) (2026-11-17)

### ✨ Features

* **mcp:** garantir auto-provisionamento do Anytype MCP para o Claude Code ([#201](https://github.com/ApenasGabs/KrakenBridge-Web/issues/201)) ([e2a3496](https://github.com/ApenasGabs/KrakenBridge-Web/commit/e2a3496a5b8d8a0be0415069cba783460288686f)), closes [#200](https://github.com/ApenasGabs/KrakenBridge-Web/issues/200) [#200](https://github.com/ApenasGabs/KrakenBridge-Web/issues/200)

## [1.45.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.44.3...v1.45.0) (2026-11-17)

### ✨ Features

* **whats-next:** ações em lote para issues (refinar, reavaliar, delegar ao Paperclip) ([#199](https://github.com/ApenasGabs/KrakenBridge-Web/issues/199)) ([c63d689](https://github.com/ApenasGabs/KrakenBridge-Web/commit/c63d6893c903f176d6ee52de260d149aa1a99403)), closes [#198](https://github.com/ApenasGabs/KrakenBridge-Web/issues/198) [#198](https://github.com/ApenasGabs/KrakenBridge-Web/issues/198)

## [1.44.3](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.44.2...v1.44.3) (2026-11-17)

### 🐛 Bug Fixes

* **guardrails:** blindagem multicamada contra coautoria e creditos de bots (Refs [#194](https://github.com/ApenasGabs/KrakenBridge-Web/issues/194)) ([420c7ad](https://github.com/ApenasGabs/KrakenBridge-Web/commit/420c7ad21c511a5549e5cd993cb7381ec8c5de95))
* **version:** usar --force no git fetch de tags para evitar rejeicao por clobber (Refs [#196](https://github.com/ApenasGabs/KrakenBridge-Web/issues/196)) ([052c1fd](https://github.com/ApenasGabs/KrakenBridge-Web/commit/052c1fda295dcc3020ce9c8e71d77e60564dd4a3))

### 🧪 Tests

* **guardrails:** nomear testes pelos requisitos exatos da issue 194 (Refs [#194](https://github.com/ApenasGabs/KrakenBridge-Web/issues/194)) ([5f39c92](https://github.com/ApenasGabs/KrakenBridge-Web/commit/5f39c92e9dde680fe089f58b0ddcf357b697b8ed))
* **version:** validar uso de --force no git fetch de tags (Refs [#196](https://github.com/ApenasGabs/KrakenBridge-Web/issues/196)) ([755c4b2](https://github.com/ApenasGabs/KrakenBridge-Web/commit/755c4b2c01903110a203aeae96508c104af98073))

### 🔧 Chores

* **release:** 1.39.0 [skip ci] ([83a71ef](https://github.com/ApenasGabs/KrakenBridge-Web/commit/83a71efc80b8dea06c3fddb734078c63ee27488e)), closes [#166](https://github.com/ApenasGabs/KrakenBridge-Web/issues/166) [#174](https://github.com/ApenasGabs/KrakenBridge-Web/issues/174) [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176) [#186](https://github.com/ApenasGabs/KrakenBridge-Web/issues/186) [#187](https://github.com/ApenasGabs/KrakenBridge-Web/issues/187) [#170](https://github.com/ApenasGabs/KrakenBridge-Web/issues/170) [#180](https://github.com/ApenasGabs/KrakenBridge-Web/issues/180) [#181](https://github.com/ApenasGabs/KrakenBridge-Web/issues/181) [#184](https://github.com/ApenasGabs/KrakenBridge-Web/issues/184) [#185](https://github.com/ApenasGabs/KrakenBridge-Web/issues/185) [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176) [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176) [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176) [#182](https://github.com/ApenasGabs/KrakenBridge-Web/issues/182) [#168](https://github.com/ApenasGabs/KrakenBridge-Web/issues/168) [#188](https://github.com/ApenasGabs/KrakenBridge-Web/issues/188) [#191](https://github.com/ApenasGabs/KrakenBridge-Web/issues/191) [#174](https://github.com/ApenasGabs/KrakenBridge-Web/issues/174) [#194](https://github.com/ApenasGabs/KrakenBridge-Web/issues/194) [#192](https://github.com/ApenasGabs/KrakenBridge-Web/issues/192) [#193](https://github.com/ApenasGabs/KrakenBridge-Web/issues/193) [#162](https://github.com/ApenasGabs/KrakenBridge-Web/issues/162) [#172](https://github.com/ApenasGabs/KrakenBridge-Web/issues/172) [#172](https://github.com/ApenasGabs/KrakenBridge-Web/issues/172) [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176) [#179](https://github.com/ApenasGabs/KrakenBridge-Web/issues/179) [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176) [#170](https://github.com/ApenasGabs/KrakenBridge-Web/issues/170) [#179](https://github.com/ApenasGabs/KrakenBridge-Web/issues/179) [#166](https://github.com/ApenasGabs/KrakenBridge-Web/issues/166) [#182](https://github.com/ApenasGabs/KrakenBridge-Web/issues/182) [#174](https://github.com/ApenasGabs/KrakenBridge-Web/issues/174) [#168](https://github.com/ApenasGabs/KrakenBridge-Web/issues/168) [#194](https://github.com/ApenasGabs/KrakenBridge-Web/issues/194) [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176) [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176) [#162](https://github.com/ApenasGabs/KrakenBridge-Web/issues/162) [#166](https://github.com/ApenasGabs/KrakenBridge-Web/issues/166) [#168](https://github.com/ApenasGabs/KrakenBridge-Web/issues/168) [#166](https://github.com/ApenasGabs/KrakenBridge-Web/issues/166) [#168](https://github.com/ApenasGabs/KrakenBridge-Web/issues/168) [#170](https://github.com/ApenasGabs/KrakenBridge-Web/issues/170) [#170](https://github.com/ApenasGabs/KrakenBridge-Web/issues/170) [#172](https://github.com/ApenasGabs/KrakenBridge-Web/issues/172) [#172](https://github.com/ApenasGabs/KrakenBridge-Web/issues/172) [#174](https://github.com/ApenasGabs/KrakenBridge-Web/issues/174) [#174](https://github.com/ApenasGabs/KrakenBridge-Web/issues/174) [#174](https://github.com/ApenasGabs/KrakenBridge-Web/issues/174) [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176) [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176) [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176) [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176) [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176) [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176) [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176) [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176) [#179](https://github.com/ApenasGabs/KrakenBridge-Web/issues/179) [#179](https://github.com/ApenasGabs/KrakenBridge-Web/issues/179) [#182](https://github.com/ApenasGabs/KrakenBridge-Web/issues/182) [#182](https://github.com/ApenasGabs/KrakenBridge-Web/issues/182) [#180](https://github.com/ApenasGabs/KrakenBridge-Web/issues/180) [#181](https://github.com/ApenasGabs/KrakenBridge-Web/issues/181) [#184](https://github.com/ApenasGabs/KrakenBridge-Web/issues/184) [#185](https://github.com/ApenasGabs/KrakenBridge-Web/issues/185) [#186](https://github.com/ApenasGabs/KrakenBridge-Web/issues/186) [#187](https://github.com/ApenasGabs/KrakenBridge-Web/issues/187) [#188](https://github.com/ApenasGabs/KrakenBridge-Web/issues/188) [#191](https://github.com/ApenasGabs/KrakenBridge-Web/issues/191) [#192](https://github.com/ApenasGabs/KrakenBridge-Web/issues/192) [#193](https://github.com/ApenasGabs/KrakenBridge-Web/issues/193)

## [1.39.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.38.0...v1.39.0) (2026-11-16)

### ✨ Features

* **auth:** suporte ao Claude Code CLI com fluxo OAuth idêntico ao Google (Refs [#166](https://github.com/ApenasGabs/KrakenBridge-Web/issues/166)) ([a011cb7](https://github.com/ApenasGabs/KrakenBridge-Web/commit/a011cb7af86cc20f00b6a2404e4927bbdfaed128))
* **chat:** quick action chips de resposta e correcao sandbox claude code (Refs [#174](https://github.com/ApenasGabs/KrakenBridge-Web/issues/174)) ([24eac6f](https://github.com/ApenasGabs/KrakenBridge-Web/commit/24eac6fa64f288702b7284de38af58b44f82753d))
* **models:** suporte ao Gemini 4 Hydrogen e cascata inteligente para AGY e Claude (Refs [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176)) ([7f20918](https://github.com/ApenasGabs/KrakenBridge-Web/commit/7f209186b6c30dd85a483d6c049b1bb2c518bbaf))
* **quota:** persistent multi-account cache with auto-refresh for AGY and Claude Code (Refs [#186](https://github.com/ApenasGabs/KrakenBridge-Web/issues/186)) ([#187](https://github.com/ApenasGabs/KrakenBridge-Web/issues/187)) ([2532b67](https://github.com/ApenasGabs/KrakenBridge-Web/commit/2532b672d0a221c864575f62fdefc0afbc234ba1))
* **ui:** adicionar referência visual entre Antigravity e Claude Code no seletor de modelos (Refs [#170](https://github.com/ApenasGabs/KrakenBridge-Web/issues/170)) ([f43108b](https://github.com/ApenasGabs/KrakenBridge-Web/commit/f43108bd6df85870f1b93531be10a36b3fbb74a1))
* **ui:** reformular layout mobile/tablet e limpar funcionalidades (Refs [#180](https://github.com/ApenasGabs/KrakenBridge-Web/issues/180)) ([#181](https://github.com/ApenasGabs/KrakenBridge-Web/issues/181)) ([f3a078c](https://github.com/ApenasGabs/KrakenBridge-Web/commit/f3a078ca648f3abda6c973515c65e8fcd6d0ffa1))

### 🐛 Bug Fixes

* **agent-core:** guardrails mecânicos de narração e code review para o Claude Code (Closes [#184](https://github.com/ApenasGabs/KrakenBridge-Web/issues/184)) ([#185](https://github.com/ApenasGabs/KrakenBridge-Web/issues/185)) ([427ce6f](https://github.com/ApenasGabs/KrakenBridge-Web/commit/427ce6f9b94e4a4de157f00712dea239c8842f98))
* **auth:** ampliar timeout da sessao oauth do claude para 30 minutos (Refs [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176)) ([148d57c](https://github.com/ApenasGabs/KrakenBridge-Web/commit/148d57c50ee404986af62192f7daf034b1cbca24))
* **auth:** atender apontamentos do Sentinel com isolamento de testes, seguranca 0o600 e fallback 5-5 (Refs [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176)) ([502abf0](https://github.com/ApenasGabs/KrakenBridge-Web/commit/502abf00a359e8fb1050391858cad303f9b8465a))
* **auth:** persistencia duradoura do Claude Code com cofre auto-curativo e setup-token de 1 ano (Refs [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176)) ([da08309](https://github.com/ApenasGabs/KrakenBridge-Web/commit/da08309273e4d30162ffc2099e1f3542ffee54b5))
* **auth:** regex limpa para url oauth e aumento do timeout para 25s com sigkill ([66d5628](https://github.com/ApenasGabs/KrakenBridge-Web/commit/66d5628159652c6ced0719b7e766908880545ab4))
* **auth:** usar claude auth login para headless container e evitar orfaos com SIGKILL imediato (Refs [#182](https://github.com/ApenasGabs/KrakenBridge-Web/issues/182)) ([d43921a](https://github.com/ApenasGabs/KrakenBridge-Web/commit/d43921a4b7565e4b82097e1ddd359e30f2ac9747))
* **ci:** sincronizar package-lock.json com @anthropic-ai/claude-code (Refs [#168](https://github.com/ApenasGabs/KrakenBridge-Web/issues/168)) ([db37e5a](https://github.com/ApenasGabs/KrakenBridge-Web/commit/db37e5ae2b936db70326c13b25375d41823a3b61))
* **claude:** retomar sessão com --resume e persistir claudeSessionId (Closes [#188](https://github.com/ApenasGabs/KrakenBridge-Web/issues/188)) ([#191](https://github.com/ApenasGabs/KrakenBridge-Web/issues/191)) ([bfedcf4](https://github.com/ApenasGabs/KrakenBridge-Web/commit/bfedcf4a4b1b2b5f5a2c4525006b1986db7ad4b5))
* **e2e:** data-allow-x-scroll no QuickActionChips e protocolo de monitoramento de CI/CD (Refs [#174](https://github.com/ApenasGabs/KrakenBridge-Web/issues/174)) ([6851ceb](https://github.com/ApenasGabs/KrakenBridge-Web/commit/6851cebaf37a1330612e9835e16eb592f4bb2ad1))
* **guardrails:** blindagem multicamada contra coautoria e creditos de bots (Refs [#194](https://github.com/ApenasGabs/KrakenBridge-Web/issues/194)) ([420c7ad](https://github.com/ApenasGabs/KrakenBridge-Web/commit/420c7ad21c511a5549e5cd993cb7381ec8c5de95))
* **guardrails:** impedir créditos e coautoria do Claude Code em commits e PRs (Refs [#192](https://github.com/ApenasGabs/KrakenBridge-Web/issues/192)) ([#193](https://github.com/ApenasGabs/KrakenBridge-Web/issues/193)) ([b2bc66f](https://github.com/ApenasGabs/KrakenBridge-Web/commit/b2bc66f55e975146e309a7ce2c07fe3e4d31b8a3))
* **office:** sincronizar chats ativos e sessões do Kraken no Office Floor (Refs [#162](https://github.com/ApenasGabs/KrakenBridge-Web/issues/162)) ([090e01a](https://github.com/ApenasGabs/KrakenBridge-Web/commit/090e01abaa360e932557f02c6f3ec6c9522c39a7))
* **pwa:** auto-recarga, invalidação de cache e auto-atualização do Service Worker após releases (Refs [#172](https://github.com/ApenasGabs/KrakenBridge-Web/issues/172)) ([879f225](https://github.com/ApenasGabs/KrakenBridge-Web/commit/879f2259d82eebc4a9ebddcd3dc56cfa388347bd))
* **review:** resolver apontamentos de standards e spec do code review (Refs [#172](https://github.com/ApenasGabs/KrakenBridge-Web/issues/172)) ([c93b45e](https://github.com/ApenasGabs/KrakenBridge-Web/commit/c93b45ee9ed74a899b77dbcd9c667597bfd306d8))
* **standards:** converter para arrow function e remover console.log em claudeAuthService (Refs [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176)) ([8fbb2ed](https://github.com/ApenasGabs/KrakenBridge-Web/commit/8fbb2ed0cf05df6766be04178c66a217a228a969))

### 📚 Documentation

* **auth:** registrar evidencias de SIGKILL e isolamento de /DATA/.claude (Refs [#179](https://github.com/ApenasGabs/KrakenBridge-Web/issues/179)) ([92fafc3](https://github.com/ApenasGabs/KrakenBridge-Web/commit/92fafc385bc1615b38142c3c50182317a13d0881))
* **governance:** registrar diretriz de temporizadores obrigatorios e prevencao de bloqueios (Refs [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176)) ([d409994](https://github.com/ApenasGabs/KrakenBridge-Web/commit/d409994bcf7c2a1e63eda3d03ac539566e0a237c))

### ♻️ Refactoring

* **types:** eliminar explicit any e tipar modelos estritamente (Refs [#170](https://github.com/ApenasGabs/KrakenBridge-Web/issues/170)) ([c285429](https://github.com/ApenasGabs/KrakenBridge-Web/commit/c28542930751ed102ff4bfeec434106c10e1ae3b))

### 🧪 Tests

* **auth:** adicionar testes para parsing de URL com escape ANSI OSC 8 (Refs [#179](https://github.com/ApenasGabs/KrakenBridge-Web/issues/179)) ([e29d673](https://github.com/ApenasGabs/KrakenBridge-Web/commit/e29d67335d30c70d8c792dc73385bd97fd0d5114))
* **auth:** cobrir formalmente fluxos de início, submissão de código e status do Claude (Refs [#166](https://github.com/ApenasGabs/KrakenBridge-Web/issues/166)) ([f37ce71](https://github.com/ApenasGabs/KrakenBridge-Web/commit/f37ce710bb89bfb58c740d48ee254719614d94a7))
* **auth:** validar via suite de testes unitarios e testes E2E no Browserless do Dell (Refs [#182](https://github.com/ApenasGabs/KrakenBridge-Web/issues/182)) ([7c16649](https://github.com/ApenasGabs/KrakenBridge-Web/commit/7c16649bada9d8745ee7f1fe457a782f200da28b))
* **chat:** alinhamento semantico de testes e documentacao de requisitos (Refs [#174](https://github.com/ApenasGabs/KrakenBridge-Web/issues/174)) ([75905f2](https://github.com/ApenasGabs/KrakenBridge-Web/commit/75905f2d444ddf508216428f64aba2c7402b2261))
* **ci:** adicionar teste de integridade do lockfile e validação de npm ci (Refs [#168](https://github.com/ApenasGabs/KrakenBridge-Web/issues/168)) ([54e9177](https://github.com/ApenasGabs/KrakenBridge-Web/commit/54e9177c340b7fead226a7c246ecae9e3f6bfc59))
* **guardrails:** nomear testes pelos requisitos exatos da issue 194 (Refs [#194](https://github.com/ApenasGabs/KrakenBridge-Web/issues/194)) ([5f39c92](https://github.com/ApenasGabs/KrakenBridge-Web/commit/5f39c92e9dde680fe089f58b0ddcf357b697b8ed))
* **paperclip:** validar integracao e credenciais do Claude no Paperclip (Refs [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176)) ([fcc1523](https://github.com/ApenasGabs/KrakenBridge-Web/commit/fcc1523a4834aa03cc00c3d7a9216972649092ed))
* **review:** registrar conformidade de testes e code review (Refs [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176)) ([16d00f4](https://github.com/ApenasGabs/KrakenBridge-Web/commit/16d00f4c0e257e805a63adfffebd65f2f42010c7))

### 🔧 Chores

* **release:** 1.38.1 [skip ci] ([9d4892e](https://github.com/ApenasGabs/KrakenBridge-Web/commit/9d4892ef6e7993ff64a9dd55ad10988221449c55)), closes [#162](https://github.com/ApenasGabs/KrakenBridge-Web/issues/162)
* **release:** 1.39.0 [skip ci] ([d9c2876](https://github.com/ApenasGabs/KrakenBridge-Web/commit/d9c2876dc8bb33afa0094e7e91938c1a01317ef1)), closes [#166](https://github.com/ApenasGabs/KrakenBridge-Web/issues/166) [#168](https://github.com/ApenasGabs/KrakenBridge-Web/issues/168) [#166](https://github.com/ApenasGabs/KrakenBridge-Web/issues/166) [#168](https://github.com/ApenasGabs/KrakenBridge-Web/issues/168)
* **release:** 1.40.0 [skip ci] ([3a4bcb3](https://github.com/ApenasGabs/KrakenBridge-Web/commit/3a4bcb39410dd2967ae0f3de23ac7467798b68f7)), closes [#170](https://github.com/ApenasGabs/KrakenBridge-Web/issues/170) [#170](https://github.com/ApenasGabs/KrakenBridge-Web/issues/170)
* **release:** 1.40.1 [skip ci] ([0453c00](https://github.com/ApenasGabs/KrakenBridge-Web/commit/0453c00b9967191a83cb7e07660253890005948f)), closes [#172](https://github.com/ApenasGabs/KrakenBridge-Web/issues/172) [#172](https://github.com/ApenasGabs/KrakenBridge-Web/issues/172)
* **release:** 1.41.0 [skip ci] ([a6d7735](https://github.com/ApenasGabs/KrakenBridge-Web/commit/a6d7735cc8c9769d3bd359f3ac6c274879d8f559)), closes [#174](https://github.com/ApenasGabs/KrakenBridge-Web/issues/174) [#174](https://github.com/ApenasGabs/KrakenBridge-Web/issues/174) [#174](https://github.com/ApenasGabs/KrakenBridge-Web/issues/174)
* **release:** 1.42.0 [skip ci] ([915331d](https://github.com/ApenasGabs/KrakenBridge-Web/commit/915331dce550b92ac1a7a547e372c831cc1e3a8e)), closes [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176) [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176) [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176) [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176) [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176) [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176) [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176) [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176)
* **release:** 1.42.1 [skip ci] ([ef79047](https://github.com/ApenasGabs/KrakenBridge-Web/commit/ef79047299a09f2d754a6e7b9ea483ad5bab2bab)), closes [#179](https://github.com/ApenasGabs/KrakenBridge-Web/issues/179) [#179](https://github.com/ApenasGabs/KrakenBridge-Web/issues/179)
* **release:** 1.42.2 [skip ci] ([6e20140](https://github.com/ApenasGabs/KrakenBridge-Web/commit/6e20140b0fd003994c2d9946944e49ee45757912)), closes [#182](https://github.com/ApenasGabs/KrakenBridge-Web/issues/182) [#182](https://github.com/ApenasGabs/KrakenBridge-Web/issues/182)
* **release:** 1.43.0 [skip ci] ([7147350](https://github.com/ApenasGabs/KrakenBridge-Web/commit/714735048e627f4f51b387a30856b499792b233b)), closes [#180](https://github.com/ApenasGabs/KrakenBridge-Web/issues/180) [#181](https://github.com/ApenasGabs/KrakenBridge-Web/issues/181)
* **release:** 1.43.1 [skip ci] ([02c413f](https://github.com/ApenasGabs/KrakenBridge-Web/commit/02c413f7d1f9eff7af42e12b1ffd04e1af4cb92c)), closes [#184](https://github.com/ApenasGabs/KrakenBridge-Web/issues/184) [#185](https://github.com/ApenasGabs/KrakenBridge-Web/issues/185)
* **release:** 1.44.0 [skip ci] ([89dbfb3](https://github.com/ApenasGabs/KrakenBridge-Web/commit/89dbfb38e48d75d6e75774e53d5824805d360e1e)), closes [#186](https://github.com/ApenasGabs/KrakenBridge-Web/issues/186) [#187](https://github.com/ApenasGabs/KrakenBridge-Web/issues/187)
* **release:** 1.44.1 [skip ci] ([1eacc38](https://github.com/ApenasGabs/KrakenBridge-Web/commit/1eacc389d56092ccfccf2c77faca4969d12f0846)), closes [#188](https://github.com/ApenasGabs/KrakenBridge-Web/issues/188) [#191](https://github.com/ApenasGabs/KrakenBridge-Web/issues/191)
* **release:** 1.44.2 [skip ci] ([934a453](https://github.com/ApenasGabs/KrakenBridge-Web/commit/934a453545e92f7cdd58568fc86a319dd8915bc9)), closes [#192](https://github.com/ApenasGabs/KrakenBridge-Web/issues/192) [#193](https://github.com/ApenasGabs/KrakenBridge-Web/issues/193)

## [1.44.2](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.44.1...v1.44.2) (2026-11-16)

### 🐛 Bug Fixes

* **guardrails:** impedir créditos e coautoria do Claude Code em commits e PRs (Refs [#192](https://github.com/ApenasGabs/KrakenBridge-Web/issues/192)) ([#193](https://github.com/ApenasGabs/KrakenBridge-Web/issues/193)) ([567cc15](https://github.com/ApenasGabs/KrakenBridge-Web/commit/567cc15c78fc7d00fe732d734f93cf69d87913bf))

## [1.44.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.44.0...v1.44.1) (2026-11-16)

### 🐛 Bug Fixes

* **claude:** retomar sessão com --resume e persistir claudeSessionId (Closes [#188](https://github.com/ApenasGabs/KrakenBridge-Web/issues/188)) ([#191](https://github.com/ApenasGabs/KrakenBridge-Web/issues/191)) ([59468db](https://github.com/ApenasGabs/KrakenBridge-Web/commit/59468dba4aad15c9c677073a3e70130505449ef3))

## [1.44.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.43.1...v1.44.0) (2026-11-15)

### ✨ Features

* **quota:** persistent multi-account cache with auto-refresh for AGY and Claude Code (Refs [#186](https://github.com/ApenasGabs/KrakenBridge-Web/issues/186)) ([#187](https://github.com/ApenasGabs/KrakenBridge-Web/issues/187)) ([c687afe](https://github.com/ApenasGabs/KrakenBridge-Web/commit/c687afe03d696be2fa16d89607abff6e0334e9b3))

## [1.43.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.43.0...v1.43.1) (2026-11-15)

### 🐛 Bug Fixes

* **agent-core:** guardrails mecânicos de narração e code review para o Claude Code (Closes [#184](https://github.com/ApenasGabs/KrakenBridge-Web/issues/184)) ([#185](https://github.com/ApenasGabs/KrakenBridge-Web/issues/185)) ([f3895cf](https://github.com/ApenasGabs/KrakenBridge-Web/commit/f3895cf0c2dc8bdd00f0757758aed561d67b6d05))

## [1.43.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.42.2...v1.43.0) (2026-11-15)

### ✨ Features

* **ui:** reformular layout mobile/tablet e limpar funcionalidades (Refs [#180](https://github.com/ApenasGabs/KrakenBridge-Web/issues/180)) ([#181](https://github.com/ApenasGabs/KrakenBridge-Web/issues/181)) ([323ee06](https://github.com/ApenasGabs/KrakenBridge-Web/commit/323ee06a04714ed9f2737315704fba0d2ee3ecba))

## [1.42.2](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.42.1...v1.42.2) (2026-11-15)

### 🐛 Bug Fixes

* **auth:** usar claude auth login para headless container e evitar orfaos com SIGKILL imediato (Refs [#182](https://github.com/ApenasGabs/KrakenBridge-Web/issues/182)) ([62840c4](https://github.com/ApenasGabs/KrakenBridge-Web/commit/62840c47b61abf0dd0e38e699f6369d2b3790830))

### 🧪 Tests

* **auth:** validar via suite de testes unitarios e testes E2E no Browserless do Dell (Refs [#182](https://github.com/ApenasGabs/KrakenBridge-Web/issues/182)) ([90a9d27](https://github.com/ApenasGabs/KrakenBridge-Web/commit/90a9d272e153fdb8f5da441059cd3ea4b89d2c26))

## [1.42.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.42.0...v1.42.1) (2026-11-14)

### 🐛 Bug Fixes

* **auth:** regex limpa para url oauth e aumento do timeout para 25s com sigkill ([16a77e0](https://github.com/ApenasGabs/KrakenBridge-Web/commit/16a77e05f39de8d766b5d91c4545bca8ae8147a2))

### 📚 Documentation

* **auth:** registrar evidencias de SIGKILL e isolamento de /DATA/.claude (Refs [#179](https://github.com/ApenasGabs/KrakenBridge-Web/issues/179)) ([f4471ee](https://github.com/ApenasGabs/KrakenBridge-Web/commit/f4471eed7309b2d92693eb4f30211905f8199f47))

### 🧪 Tests

* **auth:** adicionar testes para parsing de URL com escape ANSI OSC 8 (Refs [#179](https://github.com/ApenasGabs/KrakenBridge-Web/issues/179)) ([29b7ca0](https://github.com/ApenasGabs/KrakenBridge-Web/commit/29b7ca03871c705a925b09647780ccc4ef2f12e6))

## [1.42.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.41.0...v1.42.0) (2026-11-14)

### ✨ Features

* **models:** suporte ao Gemini 4 Hydrogen e cascata inteligente para AGY e Claude (Refs [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176)) ([c153296](https://github.com/ApenasGabs/KrakenBridge-Web/commit/c153296134c7bb64d75eb56f9283fabfa2a84781))

### 🐛 Bug Fixes

* **auth:** ampliar timeout da sessao oauth do claude para 30 minutos (Refs [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176)) ([04acc76](https://github.com/ApenasGabs/KrakenBridge-Web/commit/04acc76fc1ea4f8ac91a2a07df5181d2c4e4d470))
* **auth:** atender apontamentos do Sentinel com isolamento de testes, seguranca 0o600 e fallback 5-5 (Refs [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176)) ([86edd7e](https://github.com/ApenasGabs/KrakenBridge-Web/commit/86edd7e80ebdb110a98145b7de9e44451a3445a5))
* **auth:** persistencia duradoura do Claude Code com cofre auto-curativo e setup-token de 1 ano (Refs [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176)) ([e63cc3f](https://github.com/ApenasGabs/KrakenBridge-Web/commit/e63cc3f25b5a1bc16033307d298c4a34167dba59))
* **standards:** converter para arrow function e remover console.log em claudeAuthService (Refs [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176)) ([4cc2ef7](https://github.com/ApenasGabs/KrakenBridge-Web/commit/4cc2ef73411177013c3f3b7b8ff6aad4c64b7924))

### 📚 Documentation

* **governance:** registrar diretriz de temporizadores obrigatorios e prevencao de bloqueios (Refs [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176)) ([f03398f](https://github.com/ApenasGabs/KrakenBridge-Web/commit/f03398f8f01603defd73b3be28c93999dbe855c2))

### 🧪 Tests

* **paperclip:** validar integracao e credenciais do Claude no Paperclip (Refs [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176)) ([f75c962](https://github.com/ApenasGabs/KrakenBridge-Web/commit/f75c962fa22fd3c805baa5bfffd71576653a97b2))
* **review:** registrar conformidade de testes e code review (Refs [#176](https://github.com/ApenasGabs/KrakenBridge-Web/issues/176)) ([79cf6fa](https://github.com/ApenasGabs/KrakenBridge-Web/commit/79cf6fadd904ab7405761196dd4b1a19f4d80f88))

## [1.41.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.40.1...v1.41.0) (2026-11-14)

### ✨ Features

* **chat:** quick action chips de resposta e correcao sandbox claude code (Refs [#174](https://github.com/ApenasGabs/KrakenBridge-Web/issues/174)) ([d797108](https://github.com/ApenasGabs/KrakenBridge-Web/commit/d79710838b108b58a7cc23fe3e5b878b18cdf82a))

### 🐛 Bug Fixes

* **e2e:** data-allow-x-scroll no QuickActionChips e protocolo de monitoramento de CI/CD (Refs [#174](https://github.com/ApenasGabs/KrakenBridge-Web/issues/174)) ([c6b4dda](https://github.com/ApenasGabs/KrakenBridge-Web/commit/c6b4dda3f4aa284009f0faf1725cb312f39beace))

### 🧪 Tests

* **chat:** alinhamento semantico de testes e documentacao de requisitos (Refs [#174](https://github.com/ApenasGabs/KrakenBridge-Web/issues/174)) ([7c20901](https://github.com/ApenasGabs/KrakenBridge-Web/commit/7c20901bbd278c27d9505778318d078a3b2a637f))

## [1.40.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.40.0...v1.40.1) (2026-11-14)

### 🐛 Bug Fixes

* **pwa:** auto-recarga, invalidação de cache e auto-atualização do Service Worker após releases (Refs [#172](https://github.com/ApenasGabs/KrakenBridge-Web/issues/172)) ([c915d80](https://github.com/ApenasGabs/KrakenBridge-Web/commit/c915d80e195f05b37b831baa23dac55a85ff71fa))
* **review:** resolver apontamentos de standards e spec do code review (Refs [#172](https://github.com/ApenasGabs/KrakenBridge-Web/issues/172)) ([514f17b](https://github.com/ApenasGabs/KrakenBridge-Web/commit/514f17b4bc9f0a384f25c6ab73164a3358eb4a0a))

## [1.40.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.39.0...v1.40.0) (2026-11-14)

### ✨ Features

* **ui:** adicionar referência visual entre Antigravity e Claude Code no seletor de modelos (Refs [#170](https://github.com/ApenasGabs/KrakenBridge-Web/issues/170)) ([f50e797](https://github.com/ApenasGabs/KrakenBridge-Web/commit/f50e7971fa3b3e270ce80d994c52b15329198e7b))

### ♻️ Refactoring

* **types:** eliminar explicit any e tipar modelos estritamente (Refs [#170](https://github.com/ApenasGabs/KrakenBridge-Web/issues/170)) ([c1d1873](https://github.com/ApenasGabs/KrakenBridge-Web/commit/c1d1873bd619c4eca3d264e5162e17751bf7f174))

## [1.39.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.38.1...v1.39.0) (2026-11-13)

### ✨ Features

* **auth:** suporte ao Claude Code CLI com fluxo OAuth idêntico ao Google (Refs [#166](https://github.com/ApenasGabs/KrakenBridge-Web/issues/166)) ([7f13bac](https://github.com/ApenasGabs/KrakenBridge-Web/commit/7f13baca2520462fa58614efd3213f87b745b13a))

### 🐛 Bug Fixes

* **ci:** sincronizar package-lock.json com @anthropic-ai/claude-code (Refs [#168](https://github.com/ApenasGabs/KrakenBridge-Web/issues/168)) ([0948b59](https://github.com/ApenasGabs/KrakenBridge-Web/commit/0948b595b6b457ebbc9e1f2afa686775b263fc71))

### 🧪 Tests

* **auth:** cobrir formalmente fluxos de início, submissão de código e status do Claude (Refs [#166](https://github.com/ApenasGabs/KrakenBridge-Web/issues/166)) ([8758923](https://github.com/ApenasGabs/KrakenBridge-Web/commit/8758923627e7cfe2c7e2db0f55f10e9d2ebf8569))
* **ci:** adicionar teste de integridade do lockfile e validação de npm ci (Refs [#168](https://github.com/ApenasGabs/KrakenBridge-Web/issues/168)) ([62fe907](https://github.com/ApenasGabs/KrakenBridge-Web/commit/62fe9072ca66895f2e594c42bf5a36a86d88c066))

## [1.38.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.38.0...v1.38.1) (2026-11-13)

### 🐛 Bug Fixes

* **office:** sincronizar chats ativos e sessões do Kraken no Office Floor (Refs [#162](https://github.com/ApenasGabs/KrakenBridge-Web/issues/162)) ([37034de](https://github.com/ApenasGabs/KrakenBridge-Web/commit/37034de86af00d8cec2baaeb7320fd6aafd2ce35))

## [1.38.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.37.0...v1.38.0) (2026-11-13)

### ✨ Features

* **sre:** ✨ serviço autônomo de auto-remediação de bloqueios do Paperclip (Refs [#163](https://github.com/ApenasGabs/KrakenBridge-Web/issues/163)) ([e4e0799](https://github.com/ApenasGabs/KrakenBridge-Web/commit/e4e07990cdb99bfa975045196cd49e9b2440d515))

### 🐛 Bug Fixes

* **sre:** tipagem estrita no PaperclipAutoRemediationService sem any e especificações da issue (Refs [#163](https://github.com/ApenasGabs/KrakenBridge-Web/issues/163)) ([28243ca](https://github.com/ApenasGabs/KrakenBridge-Web/commit/28243ca4dc4ea798c3fc0eb0e421f3fc64f90f0f))

## [1.37.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.36.0...v1.37.0) (2026-11-13)

### ✨ Features

* **sla:** fluxo de notificação no WhatsApp de MR/PR com escalação de 2h para o Kraken Sentinel (Refs [#160](https://github.com/ApenasGabs/KrakenBridge-Web/issues/160)) ([7437521](https://github.com/ApenasGabs/KrakenBridge-Web/commit/7437521e3651f2fd0702809ab37ccb483aa7a399))

### 🐛 Bug Fixes

* **review:** resolver apontamentos de standards e spec da issue [#160](https://github.com/ApenasGabs/KrakenBridge-Web/issues/160) ([753a8bc](https://github.com/ApenasGabs/KrakenBridge-Web/commit/753a8bc195b28d4d432b823dfad87ee3195c5450))

## [1.36.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.35.0...v1.36.0) (2026-11-13)

### ✨ Features

* **whats-next:** ação em lote para triagem e despacho com notas ao agente (Refs [#158](https://github.com/ApenasGabs/KrakenBridge-Web/issues/158)) ([c645c8a](https://github.com/ApenasGabs/KrakenBridge-Web/commit/c645c8a0aff6366f8d0f255a11bf7c287300546f))

### 🧪 Tests

* **whats-next:** adicionar cobertura para itens mistos, transição da barra e fluxos de estado (Refs [#158](https://github.com/ApenasGabs/KrakenBridge-Web/issues/158)) ([62e3121](https://github.com/ApenasGabs/KrakenBridge-Web/commit/62e3121ad77c78a17c6f5cfb198e8451bb4cbe61))

## [1.35.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.34.0...v1.35.0) (2026-11-13)

### ✨ Features

* **sre:** silenciar ruído e notificar apenas ações humanas requeridas (Refs [#156](https://github.com/ApenasGabs/KrakenBridge-Web/issues/156)) ([a5f197c](https://github.com/ApenasGabs/KrakenBridge-Web/commit/a5f197cdbe2594fe9b669444ebee6d362155681d))

### 🧪 Tests

* **paperclip:** adicionar asserção de conformidade do agent-standards (Refs [#156](https://github.com/ApenasGabs/KrakenBridge-Web/issues/156)) ([68f9131](https://github.com/ApenasGabs/KrakenBridge-Web/commit/68f913125f1f3c54ab8c13f6b508ace39567dfd9))

## [1.34.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.33.0...v1.34.0) (2026-11-11)

### ✨ Features

* **office:** ✨ integrar subagentes e tarefas locais do Kraken no visualizador Office Floor 2D (Refs [#154](https://github.com/ApenasGabs/KrakenBridge-Web/issues/154)) ([7e79561](https://github.com/ApenasGabs/KrakenBridge-Web/commit/7e79561c493076c907282cc0b005a02572908a25))

### 🐛 Bug Fixes

* **office:** 🐛 corrigir cor de accent de subagent-swarm para tokens válidos (Refs [#154](https://github.com/ApenasGabs/KrakenBridge-Web/issues/154)) ([e6cc155](https://github.com/ApenasGabs/KrakenBridge-Web/commit/e6cc155a7d9959ef775910a0f947f036e693798e))

## [1.33.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.32.1...v1.33.0) (2026-11-11)

### ✨ Features

* **office:** ✨ integrar visualizador 2D Office Floor (Pixi.js) com status do Paperclip (Refs [#152](https://github.com/ApenasGabs/KrakenBridge-Web/issues/152)) ([ddb63aa](https://github.com/ApenasGabs/KrakenBridge-Web/commit/ddb63aa3eb2b26b9b5b3fc7d1b1c9b67012c1900))

### 🐛 Bug Fixes

* 🧹 sanar casts any e logs residuais no visualizador office (Refs [#152](https://github.com/ApenasGabs/KrakenBridge-Web/issues/152)) ([6a5264f](https://github.com/ApenasGabs/KrakenBridge-Web/commit/6a5264f64a7d4a5d8da6fddc8471efe45462b5e4))
* **navbar:** 📱 otimizar responsividade das abas e seletores no mobile e tablet (Refs [#152](https://github.com/ApenasGabs/KrakenBridge-Web/issues/152)) ([42baf43](https://github.com/ApenasGabs/KrakenBridge-Web/commit/42baf4314c69aae6382282d0079f5b95029f1d77))
* **standards:** ♻️ converter funções para arrow functions e remover type casts (Refs [#152](https://github.com/ApenasGabs/KrakenBridge-Web/issues/152)) ([7fe1dce](https://github.com/ApenasGabs/KrakenBridge-Web/commit/7fe1dce3716001ee5b5937e9c60cf583f6aee166))

## [1.32.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.32.0...v1.32.1) (2026-11-11)

### 🐛 Bug Fixes

* **system:** instalar dependências de backend e frontend antes da compilação no auto-update (Refs APE-66) ([d0b4cfb](https://github.com/ApenasGabs/KrakenBridge-Web/commit/d0b4cfb35f6ef7eaec0c4f45a6e59b5e2d01038c))

## [1.32.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.31.0...v1.32.0) (2026-11-11)

### ✨ Features

* **paperclip:** status em tempo real, detector de stalls e notificações (Refs [#141](https://github.com/ApenasGabs/KrakenBridge-Web/issues/141)) ([c00862e](https://github.com/ApenasGabs/KrakenBridge-Web/commit/c00862e141678785950d04524c0cad3e555c3744))
* **paperclip:** testes automatizados de backend, unref de timers e otimizacao de polling (Refs [#141](https://github.com/ApenasGabs/KrakenBridge-Web/issues/141)) ([f6ced28](https://github.com/ApenasGabs/KrakenBridge-Web/commit/f6ced2835b4421f48e4c9e164d1ccef8ef8f6d23))

### 🐛 Bug Fixes

* **standards:** resolver apontamentos de spec e tipagem estrita no paperclip (Refs [#141](https://github.com/ApenasGabs/KrakenBridge-Web/issues/141)) ([2f801f7](https://github.com/ApenasGabs/KrakenBridge-Web/commit/2f801f72579d57759f3b3e38fa2e881f17634893))

### 🧪 Tests

* **visual:** atualizar snapshots de regressao visual com botao do paperclip (Refs [#141](https://github.com/ApenasGabs/KrakenBridge-Web/issues/141)) ([a6cda85](https://github.com/ApenasGabs/KrakenBridge-Web/commit/a6cda85982d910b457da8558fd86590737751f46))

## [1.31.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.30.1...v1.31.0) (2026-11-10)

### ✨ Features

* **chat:** remover ícones de perfil das mensagens para otimizar espaço (Refs [#150](https://github.com/ApenasGabs/KrakenBridge-Web/issues/150)) ([7be1c2d](https://github.com/ApenasGabs/KrakenBridge-Web/commit/7be1c2d62ba673200aec4b7b6d557e8e1bedb290))
* **standards:** instituir auditoria obrigatoria do agent-standards e aviso transparente no chat (Refs [#150](https://github.com/ApenasGabs/KrakenBridge-Web/issues/150)) ([56ac990](https://github.com/ApenasGabs/KrakenBridge-Web/commit/56ac990d022bf35e0edf9f079871c1355cd84e26))

## [1.30.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.30.0...v1.30.1) (2026-11-09)

### 🐛 Bug Fixes

* **files:** resolução resiliente de arquivos no visualizador (Refs [#148](https://github.com/ApenasGabs/KrakenBridge-Web/issues/148)) ([fac596f](https://github.com/ApenasGabs/KrakenBridge-Web/commit/fac596f6c1269ea6d64f9fb74fc222c11e0c41c2))

## [1.30.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.29.0...v1.30.0) (2026-11-07)

### ✨ Features

* **guardrails:** 🛡️ implementar travas de execução para impedir commits e pushes na main (Refs [#140](https://github.com/ApenasGabs/KrakenBridge-Web/issues/140)) ([ad31edc](https://github.com/ApenasGabs/KrakenBridge-Web/commit/ad31edc2dbe37af0352e76f359d969a54aad1d5d))

### 🐛 Bug Fixes

* **guardrails:** remover console.log residual em produção ([da9743e](https://github.com/ApenasGabs/KrakenBridge-Web/commit/da9743e82fb0cdb7cc3e7a733146b3613ce2e8e4))

### 🧪 Tests

* **e2e:** ajustar estabilização e tolerância de renderização visual no CI ([7438da1](https://github.com/ApenasGabs/KrakenBridge-Web/commit/7438da128bd7b89a5bee8dea25cc125234410043))

## [1.29.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.28.0...v1.29.0) (2026-11-07)

### ✨ Features

* **cloudflare:** suporte a autenticação OAuth, Device Code Flow e porta 8976 no Wrangler CLI (Refs [#146](https://github.com/ApenasGabs/KrakenBridge-Web/issues/146)) ([0ce7d3d](https://github.com/ApenasGabs/KrakenBridge-Web/commit/0ce7d3ddf461d35e2483a012ebd805b7b7289bc8))

## [1.28.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.27.1...v1.28.0) (2026-11-06)

### ✨ Features

* **cloudflare:** suporte oficial à CLI Wrangler e autenticação Cloudflare (Refs [#143](https://github.com/ApenasGabs/KrakenBridge-Web/issues/143)) ([1e27075](https://github.com/ApenasGabs/KrakenBridge-Web/commit/1e270751b8072e22448fa11870898352e23b52aa))

## [1.27.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.27.0...v1.27.1) (2026-11-05)

### 🐛 Bug Fixes

* **ui:** barra de status passa a seguir a cor real do tema e remove meta estática (Refs [#137](https://github.com/ApenasGabs/KrakenBridge-Web/issues/137)) ([#138](https://github.com/ApenasGabs/KrakenBridge-Web/issues/138)) ([490fea6](https://github.com/ApenasGabs/KrakenBridge-Web/commit/490fea6580be10df3b6ce999d7ca074efae7993d))

## [1.27.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.26.2...v1.27.0) (2026-11-05)

### ✨ Features

* **ui:** alterar cor da barra de status do Android dinamicamente com React Helmet (Refs [#135](https://github.com/ApenasGabs/KrakenBridge-Web/issues/135)) ([9a6a979](https://github.com/ApenasGabs/KrakenBridge-Web/commit/9a6a97915d26c3700872eacd7d16fe2246615c7a))

## [1.26.2](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.26.1...v1.26.2) (2026-11-04)

### 🐛 Bug Fixes

* **routing:** preservar barra em /chat/ e adaptar baseHref no Service Worker (Refs [#133](https://github.com/ApenasGabs/KrakenBridge-Web/issues/133)) ([a738aba](https://github.com/ApenasGabs/KrakenBridge-Web/commit/a738aba88f923609b2a582263285c829dc04a39c))

## [1.26.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.26.0...v1.26.1) (2026-11-04)

### 🐛 Bug Fixes

* **pwa:** suporte dinâmico ao subcaminho /chat no manifest e escopo do PWA (Refs [#131](https://github.com/ApenasGabs/KrakenBridge-Web/issues/131)) ([f1a5cf8](https://github.com/ApenasGabs/KrakenBridge-Web/commit/f1a5cf8734a390e9baab4118fad8e02f9500dd79))
* **pwa:** tornar adaptacao de baseHref totalmente generica e agnostica (Refs [#131](https://github.com/ApenasGabs/KrakenBridge-Web/issues/131)) ([67ff361](https://github.com/ApenasGabs/KrakenBridge-Web/commit/67ff361a34ab5902424e798e59b273ca9120c82c))

## [1.26.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.25.5...v1.26.0) (2026-11-04)

### ✨ Features

* **pwa:** implementar PWA completo com Workbox precache, IndexedDB offline e icones nativos (Closes [#129](https://github.com/ApenasGabs/KrakenBridge-Web/issues/129)) ([4e1f5b9](https://github.com/ApenasGabs/KrakenBridge-Web/commit/4e1f5b95bde205c07a2719d3f8dcc202c3df4f58))

## [1.25.5](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.25.4...v1.25.5) (2026-11-04)

### 🐛 Bug Fixes

* **ui:** eliminar bleed horizontal no Header e corrigir contraste no balao de usuario (Refs [#125](https://github.com/ApenasGabs/KrakenBridge-Web/issues/125)) ([511dd3d](https://github.com/ApenasGabs/KrakenBridge-Web/commit/511dd3d9aaf78eb072159f028d84f24f8c6f26e4))
* **ui:** eliminar scroll lateral e header inacessivel no chat mobile ([06d7401](https://github.com/ApenasGabs/KrakenBridge-Web/commit/06d7401e23c11f819e55fd0d6045b97fc7216ee9)), closes [#125](https://github.com/ApenasGabs/KrakenBridge-Web/issues/125)

### 🔧 Chores

* **merge:** resolver conflito em ChatView.tsx com main (Refs [#125](https://github.com/ApenasGabs/KrakenBridge-Web/issues/125), [#127](https://github.com/ApenasGabs/KrakenBridge-Web/issues/127)) ([39a9427](https://github.com/ApenasGabs/KrakenBridge-Web/commit/39a9427df494e28113e73f77d7f2f39c4c8e3d7c))

## [1.25.4](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.25.3...v1.25.4) (2026-11-04)

### 🐛 Bug Fixes

* **chat:** permitir scroll manual para cima sem forcar auto-scroll durante execucao (Refs [#127](https://github.com/ApenasGabs/KrakenBridge-Web/issues/127)) ([c3a22d1](https://github.com/ApenasGabs/KrakenBridge-Web/commit/c3a22d1b569784b0d74213b0226d0b235920b252))

## [1.25.3](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.25.2...v1.25.3) (2026-11-03)

### 🐛 Bug Fixes

* **infra:** anonimizar dados de url hostname e credenciais para uso publico no homelab ([fc4c88a](https://github.com/ApenasGabs/KrakenBridge-Web/commit/fc4c88a1014670e8217aed6ab7732b7e6b2e7419))
* **routing:** suporte a tag auto-fechada no base href para subcaminho /chat (Refs [#114](https://github.com/ApenasGabs/KrakenBridge-Web/issues/114)) ([0782dc6](https://github.com/ApenasGabs/KrakenBridge-Web/commit/0782dc6aa70563bc56d0a47308fa91b3c8d352ac))

### 🔧 Chores

* **merge:** sincronizar main e resolver conflitos no spaRoutingHelper e testes ([aa6498f](https://github.com/ApenasGabs/KrakenBridge-Web/commit/aa6498ffa05ed6a905e5149386a5c4a07f019615))

## [1.25.2](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.25.1...v1.25.2) (2026-11-02)

### 🐛 Bug Fixes

* **auth:** injetar token github no systemVersionService e propagar git credentials em accountHome (Refs [#122](https://github.com/ApenasGabs/KrakenBridge-Web/issues/122)) ([#123](https://github.com/ApenasGabs/KrakenBridge-Web/issues/123)) ([0bf0f58](https://github.com/ApenasGabs/KrakenBridge-Web/commit/0bf0f5852ce6baec73b49f86d6f1938438eba025))

## [1.25.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.25.0...v1.25.1) (2026-11-02)

### 🐛 Bug Fixes

* **routing:** suporte resiliente a subcaminho /chat no Cloudflare Tunnel e regex de base href (Refs [#114](https://github.com/ApenasGabs/KrakenBridge-Web/issues/114)) ([405ac76](https://github.com/ApenasGabs/KrakenBridge-Web/commit/405ac761044e215593a7bfc24d98d24d2f9fd320))

## [1.25.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.24.0...v1.25.0) (2026-11-02)

### ✨ Features

* **ui:** spinner verbs contextuais no estilo claude code e correcao mobile refinar/mcp (Refs [#120](https://github.com/ApenasGabs/KrakenBridge-Web/issues/120)) ([#121](https://github.com/ApenasGabs/KrakenBridge-Web/issues/121)) ([c1449ef](https://github.com/ApenasGabs/KrakenBridge-Web/commit/c1449efadb2b0545ec27b408d35164ae4ac824a3))

## [1.24.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.23.0...v1.24.0) (2026-10-31)

### ✨ Features

* **metrics:** converter integralmente todas as ocorrencias de tokens para litros de agua (Refs [#117](https://github.com/ApenasGabs/KrakenBridge-Web/issues/117)) ([#118](https://github.com/ApenasGabs/KrakenBridge-Web/issues/118)) ([f622fcf](https://github.com/ApenasGabs/KrakenBridge-Web/commit/f622fcfe7b4a458b4454dc0cffd53427f10b48d5))

## [1.23.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.22.0...v1.23.0) (2026-10-31)

### ✨ Features

* **metrics:** adicionar botão e visualização de consumo equivalente em litros de água (Refs [#115](https://github.com/ApenasGabs/KrakenBridge-Web/issues/115)) ([#116](https://github.com/ApenasGabs/KrakenBridge-Web/issues/116)) ([1174ef4](https://github.com/ApenasGabs/KrakenBridge-Web/commit/1174ef40fd58d5b593d6600908b2ece5482d486b))

## [1.22.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.21.0...v1.22.0) (2026-10-31)

### ✨ Features

* **quota:** seleção inteligente por modelo com transição automática de conta e exibição de cotas (closes [#112](https://github.com/ApenasGabs/KrakenBridge-Web/issues/112)) ([#113](https://github.com/ApenasGabs/KrakenBridge-Web/issues/113)) ([ea33972](https://github.com/ApenasGabs/KrakenBridge-Web/commit/ea3397236f4e6592438aad32945f852c5629ca4f))

## [1.21.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.20.0...v1.21.0) (2026-10-29)

### ✨ Features

* **observability:** expose standardized /healthz and /readyz endpoints (Refs [#110](https://github.com/ApenasGabs/KrakenBridge-Web/issues/110)) ([#111](https://github.com/ApenasGabs/KrakenBridge-Web/issues/111)) ([2b92587](https://github.com/ApenasGabs/KrakenBridge-Web/commit/2b925874f139b6fc7029c75ff4558edc29b81160))

## [1.20.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.19.0...v1.20.0) (2026-10-29)

### ✨ Features

* **system:** feedback dinamico de etapas no auto-update e blindagem do Pod Drain (Refs [#108](https://github.com/ApenasGabs/KrakenBridge-Web/issues/108)) ([#109](https://github.com/ApenasGabs/KrakenBridge-Web/issues/109)) ([3e4dbeb](https://github.com/ApenasGabs/KrakenBridge-Web/commit/3e4dbeb7fe0a2bda0583d596774c969ddcb4c442))

## [1.19.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.18.8...v1.19.0) (2026-10-29)

### ✨ Features

* **chat:** add on-demand prompt refiner with Groq -> AI Studio -> agy fallback (Refs [#103](https://github.com/ApenasGabs/KrakenBridge-Web/issues/103)) ([133ea3c](https://github.com/ApenasGabs/KrakenBridge-Web/commit/133ea3c1415fb6043f547c34b5773e3bddb1639a))

## [1.18.8](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.18.7...v1.18.8) (2026-10-29)

### 🐛 Bug Fixes

* **system:** checkout resiliente com descarte de drift em atualizacoes de producao Refs [#105](https://github.com/ApenasGabs/KrakenBridge-Web/issues/105) ([df085b7](https://github.com/ApenasGabs/KrakenBridge-Web/commit/df085b78d7d12dcb41f95abd3e21613c14518838))

## [1.18.7](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.18.6...v1.18.7) (2026-10-29)

### 🐛 Bug Fixes

* **system:** integracao mandatoria do ai-memory e retencao de contexto no chat Refs [#102](https://github.com/ApenasGabs/KrakenBridge-Web/issues/102) ([1c1dbd0](https://github.com/ApenasGabs/KrakenBridge-Web/commit/1c1dbd0f1ac1581d1c3df86dfc1a9f23e87f6a62))

### 📚 Documentation

* **policy:** proibir varreduras recursivas irrestritas na raiz do workspace ([a32ec6f](https://github.com/ApenasGabs/KrakenBridge-Web/commit/a32ec6fa035e01465b6abcc2d048e034cffbf906))

## [1.18.6](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.18.5...v1.18.6) (2026-10-28)

### 🐛 Bug Fixes

* **ux:** adequar touch targets mobile nas abas da Navbar, controles do Prompt e QuotaBubble (Refs [#98](https://github.com/ApenasGabs/KrakenBridge-Web/issues/98)) ([#101](https://github.com/ApenasGabs/KrakenBridge-Web/issues/101)) ([c1943e9](https://github.com/ApenasGabs/KrakenBridge-Web/commit/c1943e9fac6931c762b02674e8b8dd99f06bfe04))

## [1.18.5](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.18.4...v1.18.5) (2026-10-28)

### 🐛 Bug Fixes

* **ux:** corrigir colis?o de texto na Navbar Desktop e overflow no Tablet (Refs [#96](https://github.com/ApenasGabs/KrakenBridge-Web/issues/96)) ([#100](https://github.com/ApenasGabs/KrakenBridge-Web/issues/100)) ([abc7f2e](https://github.com/ApenasGabs/KrakenBridge-Web/commit/abc7f2ee96d9d3faa2fd4b4bd2f4f62cad22eb29))

## [1.18.4](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.18.3...v1.18.4) (2026-10-28)

### 🐛 Bug Fixes

* **ux:** QuotaBubble recolhido em mobile/tablet e z-index abaixo do Drawer ([#99](https://github.com/ApenasGabs/KrakenBridge-Web/issues/99)) ([661f1f1](https://github.com/ApenasGabs/KrakenBridge-Web/commit/661f1f1e63290cbc85cad9df4e93d84f32390c5e)), closes [#97](https://github.com/ApenasGabs/KrakenBridge-Web/issues/97)

## [1.18.3](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.18.2...v1.18.3) (2026-10-27)

### 🐛 Bug Fixes

* **core:** resiliência de update por OOM, reconexão de SSE e rastreabilidade de encerramentos (Refs [#76](https://github.com/ApenasGabs/KrakenBridge-Web/issues/76)) ([9429d12](https://github.com/ApenasGabs/KrakenBridge-Web/commit/9429d12ccaa8940dc5895ec3c24bbc002bd357d9))

## [1.18.2](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.18.1...v1.18.2) (2026-10-27)

### 🐛 Bug Fixes

* **routing:** corrigir tela branca ao recarregar página em rotas de chat (Refs [#93](https://github.com/ApenasGabs/KrakenBridge-Web/issues/93)) ([d45abba](https://github.com/ApenasGabs/KrakenBridge-Web/commit/d45abbab421de85cb3e4980061853caee0f63e9d))

## [1.18.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.18.0...v1.18.1) (2026-10-27)

### 🐛 Bug Fixes

* **system:** resiliência no graceful reload do pod drain e salvaguarda do workspace ([#92](https://github.com/ApenasGabs/KrakenBridge-Web/issues/92)) ([1b8971a](https://github.com/ApenasGabs/KrakenBridge-Web/commit/1b8971a13f9de6cdcdd69414fbeb666cff8f5242))

## [1.18.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.17.0...v1.18.0) (2026-10-26)

### ✨ Features

* **routing:** roteamento por URL (/c/:id), resiliência SSE e correção do visualizador de arquivos (Refs [#87](https://github.com/ApenasGabs/KrakenBridge-Web/issues/87)) ([79d57a4](https://github.com/ApenasGabs/KrakenBridge-Web/commit/79d57a46cd5f9d31ac089a5aeabdd5a478be683f))

## [1.17.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.16.0...v1.17.0) (2026-10-26)

### ✨ Features

* **skills:** integrar classificador semântico via gemini-3.8-flash-low no Skill Scout (Refs [#88](https://github.com/ApenasGabs/KrakenBridge-Web/issues/88)) ([50f3de0](https://github.com/ApenasGabs/KrakenBridge-Web/commit/50f3de0044f4adb1bcea647967b5128b5632e56c))
* **skills:** integrar classificador semântico via gemini-3.8-flash-low no Skill Scout (Refs [#88](https://github.com/ApenasGabs/KrakenBridge-Web/issues/88)) ([#89](https://github.com/ApenasGabs/KrakenBridge-Web/issues/89)) ([985c197](https://github.com/ApenasGabs/KrakenBridge-Web/commit/985c1978c43dd4c7719dc3a1c95c406226a8c986))

## [1.16.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.15.0...v1.16.0) (2026-10-26)

### ✨ Features

* **skills:** provisionar Skill Scout nativo e integração out-of-the-box com skills.sh (Refs [#85](https://github.com/ApenasGabs/KrakenBridge-Web/issues/85)) ([#86](https://github.com/ApenasGabs/KrakenBridge-Web/issues/86)) ([6b078e2](https://github.com/ApenasGabs/KrakenBridge-Web/commit/6b078e29a3e31193c00e412109e17191ef85027b))

## [1.15.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.14.0...v1.15.0) (2026-10-25)

### ✨ Features

* **chat:** corrigir links file:// e integrar Shiki, Prism, CodeMirror e Monaco no ArtifactDrawer (Refs [#81](https://github.com/ApenasGabs/KrakenBridge-Web/issues/81)) ([#83](https://github.com/ApenasGabs/KrakenBridge-Web/issues/83)) ([cde3945](https://github.com/ApenasGabs/KrakenBridge-Web/commit/cde394594298e12faf5f4df2106b21e6dc55b17f))

## [1.14.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.13.2...v1.14.0) (2026-10-24)

### ✨ Features

* **architecture:** isolar workspace de desenvolvimento em /workspace/KrakenBridge-Web e restringir /app a releases oficiais ([#82](https://github.com/ApenasGabs/KrakenBridge-Web/issues/82)) ([#84](https://github.com/ApenasGabs/KrakenBridge-Web/issues/84)) ([3a0583d](https://github.com/ApenasGabs/KrakenBridge-Web/commit/3a0583d20949ae94a674d46ea4e22999bc74676c))

## [1.13.2](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.13.1...v1.13.2) (2026-10-21)

### 🐛 Bug Fixes

* **auth:** incluir client_secret oficial do Google Antigravity e detalhar erros (Refs [#79](https://github.com/ApenasGabs/KrakenBridge-Web/issues/79)) ([#80](https://github.com/ApenasGabs/KrakenBridge-Web/issues/80)) ([2db5687](https://github.com/ApenasGabs/KrakenBridge-Web/commit/2db56879e4c4d891f0fbe4cd90535664f5d7188a))

## [1.13.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.13.0...v1.13.1) (2026-10-21)

### ⚡ Performance

* **memory:** otimizar consumo de RAM, remover playwright local e ajustar limite para 2GB (Refs [#77](https://github.com/ApenasGabs/KrakenBridge-Web/issues/77)) ([#78](https://github.com/ApenasGabs/KrakenBridge-Web/issues/78)) ([9f945b1](https://github.com/ApenasGabs/KrakenBridge-Web/commit/9f945b1958bc42d0ad7f8702110d88424e36736b))

## [1.13.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.12.1...v1.13.0) (2026-10-17)

### ✨ Features

* **chat:** manter spinner verbs visiveis durante todo o periodo de espera (Refs [#74](https://github.com/ApenasGabs/KrakenBridge-Web/issues/74)) ([#75](https://github.com/ApenasGabs/KrakenBridge-Web/issues/75)) ([a801cf6](https://github.com/ApenasGabs/KrakenBridge-Web/commit/a801cf607c4ff9917df60f9b12e82dc024ff7d51))

## [1.12.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.12.0...v1.12.1) (2026-10-17)

### 🐛 Bug Fixes

* **ci:** adicionar controle de concorrencia e sincronizacao de tags remotas no workflow de release ([#73](https://github.com/ApenasGabs/KrakenBridge-Web/issues/73)) ([d00a86e](https://github.com/ApenasGabs/KrakenBridge-Web/commit/d00a86ef2c148b8422209ac8a2a7c8c08728d8e4))

## [1.12.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.11.0...v1.12.0) (2026-10-17)

### ✨ Features

* **mcp:** integrar suporte ao motor de extração estruturada Crawl4AI ([#51](https://github.com/ApenasGabs/KrakenBridge-Web/issues/51)) ([5aa4a29](https://github.com/ApenasGabs/KrakenBridge-Web/commit/5aa4a29d8d560a378926582a87bfe0a0ecd61a1e)), closes [#47](https://github.com/ApenasGabs/KrakenBridge-Web/issues/47)
* **system:** fluxo de atualizacao do Kraken com botao de update, seletor de versao e fixacao pin ([#71](https://github.com/ApenasGabs/KrakenBridge-Web/issues/71)) ([e86d9ca](https://github.com/ApenasGabs/KrakenBridge-Web/commit/e86d9ca96ee55b290d45cbf606f1afd5b95021c4))

### 🔧 Chores

* **release:** 1.12.0 [skip ci] ([8685b91](https://github.com/ApenasGabs/KrakenBridge-Web/commit/8685b911e3efa7ade40cfcfe02fc8ce078e2f332)), closes [#47](https://github.com/ApenasGabs/KrakenBridge-Web/issues/47)

## [1.12.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.11.0...v1.12.0) (2026-10-17)

### ✨ Features

* **mcp:** integrar suporte ao motor de extração estruturada Crawl4AI ([#51](https://github.com/ApenasGabs/KrakenBridge-Web/issues/51)) ([5aa4a29](https://github.com/ApenasGabs/KrakenBridge-Web/commit/5aa4a29d8d560a378926582a87bfe0a0ecd61a1e)), closes [#47](https://github.com/ApenasGabs/KrakenBridge-Web/issues/47)

## [1.11.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.10.0...v1.11.0) (2026-10-17)

### ✨ Features

* **mobile:** implementar servidor do protocolo Coucou Phone Link para monitoramento e aprovacao via smartphone ([#70](https://github.com/ApenasGabs/KrakenBridge-Web/issues/70)) ([2a2b86c](https://github.com/ApenasGabs/KrakenBridge-Web/commit/2a2b86c264ae2c41d5a879cc039e8725fa2fb538))

## [1.10.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.9.0...v1.10.0) (2026-10-16)

### ✨ Features

* **pwa:** transformar frontend em PWA com Web Push e notificações móveis de agentes ([#69](https://github.com/ApenasGabs/KrakenBridge-Web/issues/69)) ([140d913](https://github.com/ApenasGabs/KrakenBridge-Web/commit/140d913b918056234eb05eb0b240c885b8bbb7ab))

## [1.9.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.8.0...v1.9.0) (2026-10-16)

### ✨ Features

* implementar skill de testes de regressao visual e validacao responsiva mobile ([#49](https://github.com/ApenasGabs/KrakenBridge-Web/issues/49)) ([#68](https://github.com/ApenasGabs/KrakenBridge-Web/issues/68)) ([a83a9b5](https://github.com/ApenasGabs/KrakenBridge-Web/commit/a83a9b5477d43f17d95af3ceb5758b8e7790b1c3))

## [1.8.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.7.1...v1.8.0) (2026-10-16)

### ✨ Features

* **chat:** visualizador in-app de artefatos e arquivos com ArtifactDrawer inspirado em Orca e Claude ([#50](https://github.com/ApenasGabs/KrakenBridge-Web/issues/50)) ([#67](https://github.com/ApenasGabs/KrakenBridge-Web/issues/67)) ([3670e63](https://github.com/ApenasGabs/KrakenBridge-Web/commit/3670e637478f5e04e227453eb27987e31071acc2))

## [1.7.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.7.0...v1.7.1) (2026-10-16)

### 🐛 Bug Fixes

* **auth:** fallback para client_id do Google Antigravity e validacao na criacao de URL ([#63](https://github.com/ApenasGabs/KrakenBridge-Web/issues/63)) ([#66](https://github.com/ApenasGabs/KrakenBridge-Web/issues/66)) ([6751856](https://github.com/ApenasGabs/KrakenBridge-Web/commit/67518569e0284a2e73d11b236e8568ea6bdbb0cf))

## [1.7.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.6.0...v1.7.0) (2026-10-16)

### ✨ Features

* **mcp:** auto-provisionamento de servidores MCP SQLite para gabot e ai-memory ([#48](https://github.com/ApenasGabs/KrakenBridge-Web/issues/48)) ([#65](https://github.com/ApenasGabs/KrakenBridge-Web/issues/65)) ([9955e58](https://github.com/ApenasGabs/KrakenBridge-Web/commit/9955e58c7e0619437288006132964f60dfd2a293))

## [1.6.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.5.0...v1.6.0) (2026-10-16)

### ✨ Features

* **workspace:** isolamento de workspace efêmero para execução concorrente de múltiplos agentes ([#59](https://github.com/ApenasGabs/KrakenBridge-Web/issues/59)) ([#62](https://github.com/ApenasGabs/KrakenBridge-Web/issues/62)) ([597c9ee](https://github.com/ApenasGabs/KrakenBridge-Web/commit/597c9eece1bef484b5fadb4debe7f649347788ba))

## [1.5.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.4.1...v1.5.0) (2026-10-16)

### ✨ Features

* **chat:** spinner verbs customizáveis estilo Claude Code (Claudionary) com cronômetro e toggle de exibição ([#58](https://github.com/ApenasGabs/KrakenBridge-Web/issues/58)) ([#61](https://github.com/ApenasGabs/KrakenBridge-Web/issues/61)) ([9348d62](https://github.com/ApenasGabs/KrakenBridge-Web/commit/9348d625a60a68ba2f813a9491499a28d172ebf7))

## [1.4.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.4.0...v1.4.1) (2026-10-16)

### 🐛 Bug Fixes

* **infra:** instalar binario oficial gh no dockerfile e robustecer symlinks ([#30](https://github.com/ApenasGabs/KrakenBridge-Web/issues/30)) ([#60](https://github.com/ApenasGabs/KrakenBridge-Web/issues/60)) ([cb43588](https://github.com/ApenasGabs/KrakenBridge-Web/commit/cb4358826adcd480789fc5aa105237c03569191e))

## [1.4.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.3.0...v1.4.0) (2026-10-16)

### ✨ Features

* **whats-next:** permitir fechar issues e prs diretamente na interface ([#55](https://github.com/ApenasGabs/KrakenBridge-Web/issues/55)) ([#57](https://github.com/ApenasGabs/KrakenBridge-Web/issues/57)) ([0839ebf](https://github.com/ApenasGabs/KrakenBridge-Web/commit/0839ebfe9e1cd83d7c0ee7beeacab237fa2dfc8c))

## [1.3.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.2.0...v1.3.0) (2026-10-16)

### ✨ Features

* **quota/mcp:** dynamic quota groups, living model fallback, and streaming indicator ([#54](https://github.com/ApenasGabs/KrakenBridge-Web/issues/54)) ([#56](https://github.com/ApenasGabs/KrakenBridge-Web/issues/56)) ([ffecff9](https://github.com/ApenasGabs/KrakenBridge-Web/commit/ffecff9558eb8e49f8e3331edc7aced322ab8563))

## [1.2.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.1.1...v1.2.0) (2026-10-16)

### ✨ Features

* **ux:** feedback visual de Pod Drain, bloqueio preventivo de chat e reconexao automatica (Refs [#45](https://github.com/ApenasGabs/KrakenBridge-Web/issues/45)) ([#46](https://github.com/ApenasGabs/KrakenBridge-Web/issues/46)) ([2a8d07a](https://github.com/ApenasGabs/KrakenBridge-Web/commit/2a8d07a4305cbd556fd82f71cd25f5e18b5c9358))

## [1.1.1](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.1.0...v1.1.1) (2026-10-16)

### 🐛 Bug Fixes

* **chat:** 🐛 memoizar componentes markdown para evitar remounting do MermaidBlock (Refs [#43](https://github.com/ApenasGabs/KrakenBridge-Web/issues/43)) ([f704c5a](https://github.com/ApenasGabs/KrakenBridge-Web/commit/f704c5ab8b336a805b343f66934934d2a18c2084))
* **e2e:** 🐛 corrigir autenticação do mock de PIN e adicionar validação de pipeline às diretrizes (Refs [#43](https://github.com/ApenasGabs/KrakenBridge-Web/issues/43)) ([e65521a](https://github.com/ApenasGabs/KrakenBridge-Web/commit/e65521a1840470a16539fc9f5a20cdb6f0f5e9a9))

## [1.1.0](https://github.com/ApenasGabs/KrakenBridge-Web/compare/v1.0.0...v1.1.0) (2026-10-16)

### ✨ Features

* **chat:** modo leitura por voz da resposta com Web Speech API (Refs [#39](https://github.com/ApenasGabs/KrakenBridge-Web/issues/39)) ([1960cdf](https://github.com/ApenasGabs/KrakenBridge-Web/commit/1960cdff5b35b02c0c5856e59d167b8f9a633da1))
* **chat:** suporte à leitura de resposta final, seletor de seções e velocidade da fala (Refs [#39](https://github.com/ApenasGabs/KrakenBridge-Web/issues/39)) ([0ed7777](https://github.com/ApenasGabs/KrakenBridge-Web/commit/0ed7777bb9fcf3e516d08ce174161e1e67685179))

### 🔧 Chores

* merge main into feat/[#39](https://github.com/ApenasGabs/KrakenBridge-Web/issues/39)-modo-leitura-voz ([5df6508](https://github.com/ApenasGabs/KrakenBridge-Web/commit/5df65089db799de7c52a359fea8de4f217c8cc33))
* merge release v1.0.0 into feat/[#39](https://github.com/ApenasGabs/KrakenBridge-Web/issues/39)-modo-leitura-voz ([76c0544](https://github.com/ApenasGabs/KrakenBridge-Web/commit/76c0544b99ed3ec3344299c68c3941b34c06d041))

## 1.0.0 (2026-10-16)

### ✨ Features

* add CasaOS/ZimaOS official AppStore v2 package and specifications ([983f537](https://github.com/ApenasGabs/KrakenBridge-Web/commit/983f5370d126772da55288b7220d3bcd826ff6bd))
* add integrated web-based authentication modal and inline OAuth flow ([baaf8da](https://github.com/ApenasGabs/KrakenBridge-Web/commit/baaf8da48d5b5e8a143db72183860f4083079a65))
* adicionar intellisense de comandos slash no prompt e gestor de servidores mcp ([dbbd6f9](https://github.com/ApenasGabs/KrakenBridge-Web/commit/dbbd6f94e2eb62cf4b51f53c0c2d5687f4402a70))
* **agent:** support isolated multi-account execution per chat session ([b50b5c8](https://github.com/ApenasGabs/KrakenBridge-Web/commit/b50b5c8684543896167c120c6faa937c1b788f4c))
* **auth:** add GitHub CLI Device Code flow and PAT login in AuthModal ([214eb64](https://github.com/ApenasGabs/KrakenBridge-Web/commit/214eb64dda2b010dab58d56a960051b6e0b6f0c1))
* **auth:** adicionar suporte e integração completa ao Vercel CLI via Device Code Flow e PAT (Refs [#20](https://github.com/ApenasGabs/KrakenBridge-Web/issues/20)) ([a509a0d](https://github.com/ApenasGabs/KrakenBridge-Web/commit/a509a0d5e0145e0e5a3187b4ce79352c2bccc644))
* **auth:** suporte a multiplas contas com alternancia em 1-clique e correcao do fluxo oauth ([d7bff23](https://github.com/ApenasGabs/KrakenBridge-Web/commit/d7bff2391af28dd52c1c94f1914c3074c2b7c3cd))
* **autonomy:** grant Kraken full autonomy to manage Docker, CasaOS apps and Homelab on ZimaOS ([c08f0a4](https://github.com/ApenasGabs/KrakenBridge-Web/commit/c08f0a48c479d1aba35d41785ef17cdef7e73ec9))
* **backend:** transcrever backend para TypeScript com zero downtime e pod drain ([c9ff5e2](https://github.com/ApenasGabs/KrakenBridge-Web/commit/c9ff5e2950ef7215080d09a5bc710e4898cb0195))
* brand project as krakenbridge-web and add multi-agent support ([406ac1c](https://github.com/ApenasGabs/KrakenBridge-Web/commit/406ac1c12a4dac64b9c2c8715f9d7e713a83f0c5))
* categorização dinâmica e tags semânticas contextuais para conversas ([ab17545](https://github.com/ApenasGabs/KrakenBridge-Web/commit/ab175454c80657d2018ccef42c192ea91fb9235c))
* **chat:** add force send option and fix queue auto-dispatch reliability ([377c605](https://github.com/ApenasGabs/KrakenBridge-Web/commit/377c6056c8e32cc365bb6378a972ffc9721a46ba))
* **chat:** add inline file diff card and code preview viewer (Refs [#12](https://github.com/ApenasGabs/KrakenBridge-Web/issues/12)) ([7847243](https://github.com/ApenasGabs/KrakenBridge-Web/commit/78472430e4cf959cbcd5295ac415bf37cc3a103c))
* **chat:** adicionar seletor de modelos direto no prompt e reconhecimento de voz por microfone ([5c115f0](https://github.com/ApenasGabs/KrakenBridge-Web/commit/5c115f0297db77a58d914037836fb45768675fc3))
* **chat:** full terminal output cards, thinking process accordion, and robust message sync ([f201b22](https://github.com/ApenasGabs/KrakenBridge-Web/commit/f201b2251b081ab8483be17120c3ece4af8eaace))
* **chat:** renderizador visual interativo de diagramas Mermaid no Chat (Refs [#14](https://github.com/ApenasGabs/KrakenBridge-Web/issues/14)) ([74eaac2](https://github.com/ApenasGabs/KrakenBridge-Web/commit/74eaac21ca1251210f0495d4655c91291b2af523))
* **ci:** ✨ pipeline de release automatizada e changelog com semantic-release (Refs [#41](https://github.com/ApenasGabs/KrakenBridge-Web/issues/41)) ([b85edfe](https://github.com/ApenasGabs/KrakenBridge-Web/commit/b85edfed1894d79917b18d992b0ed1b8a4342f0d))
* dashboard What's Next (backlog de issues) e central de revisão interativa de PRs (closes [#22](https://github.com/ApenasGabs/KrakenBridge-Web/issues/22)) ([#23](https://github.com/ApenasGabs/KrakenBridge-Web/issues/23)) ([9f65afc](https://github.com/ApenasGabs/KrakenBridge-Web/commit/9f65afc86ba157c6f632fa4e688da1a26bf00404))
* **dashboard:** busca agnóstica de PRs/MRs, cache persistente e filtros avançados (Refs [#24](https://github.com/ApenasGabs/KrakenBridge-Web/issues/24)) ([#25](https://github.com/ApenasGabs/KrakenBridge-Web/issues/25)) ([511e539](https://github.com/ApenasGabs/KrakenBridge-Web/commit/511e539a82e2feb4b22c1bdc7fdbcd67936edc04))
* **directive:** enforce pre-action transparency narration and fix file operation card display ([7056121](https://github.com/ApenasGabs/KrakenBridge-Web/commit/70561213c11520fd569845e14d2225df72f1dad6))
* expansão da varredura global do GitHub para PRs/MRs e Issues com ordenação unificada (closes [#26](https://github.com/ApenasGabs/KrakenBridge-Web/issues/26)) ([#27](https://github.com/ApenasGabs/KrakenBridge-Web/issues/27)) ([e3fd5c8](https://github.com/ApenasGabs/KrakenBridge-Web/commit/e3fd5c85ac9d654be0af16ef859e0d731314c9e6))
* **frontend:** migrar arquitetura de Vanilla JS para React + Vite + TypeScript + DaisyUI (baseado em ApenasTemplate) ([2201fba](https://github.com/ApenasGabs/KrakenBridge-Web/commit/2201fbae633d7d5414cad79a87b16900d133fd08))
* **hub:** adicionar visao em malha interativa de agentes com React Flow e melhorar responsividade mobile ([c145e30](https://github.com/ApenasGabs/KrakenBridge-Web/commit/c145e30e61569cddbfb88f6c94f2248b129abbbc))
* **identity:** add .kraken-identity.json and inject Kraken self-awareness into system directives ([91b671b](https://github.com/ApenasGabs/KrakenBridge-Web/commit/91b671b22704d7cc0fa520fde22a6cc807653e2a))
* implementar fila de mensagens em execucao e auto-vinculacao correta de projetos ([c22310e](https://github.com/ApenasGabs/KrakenBridge-Web/commit/c22310e29aecc6a0bf82366184cbd0085f6a4ca8))
* initial commit for zimaos-antigravity-studio ([04cc7b6](https://github.com/ApenasGabs/KrakenBridge-Web/commit/04cc7b6d592012773490ffd45d35c6f4dd6aa676))
* **mcp,chat:** autenticacao manual OAuth/PIN ([#4](https://github.com/ApenasGabs/KrakenBridge-Web/issues/4)) e modo somente chat com suporte a MCPs ([#5](https://github.com/ApenasGabs/KrakenBridge-Web/issues/5)) ([f34cbb0](https://github.com/ApenasGabs/KrakenBridge-Web/commit/f34cbb076ee2a0917e2279cc4b8c4b183da6dff6))
* **mcp,chat:** autenticacao manual OAuth/PIN ([#4](https://github.com/ApenasGabs/KrakenBridge-Web/issues/4)) e modo somente chat com suporte a MCPs ([#5](https://github.com/ApenasGabs/KrakenBridge-Web/issues/5)) ([3a68d38](https://github.com/ApenasGabs/KrakenBridge-Web/commit/3a68d38737640331063d7fe864d3725a4234bf6c))
* **memory:** integrate ai-memory for cross-session long-term memory (Refs [#35](https://github.com/ApenasGabs/KrakenBridge-Web/issues/35)) ([9007144](https://github.com/ApenasGabs/KrakenBridge-Web/commit/900714436caffbfcee760e726758577e7b92d34f))
* **mobile:** melhorias de usabilidade no seletor e troca de contas no mobile ([6a269e3](https://github.com/ApenasGabs/KrakenBridge-Web/commit/6a269e3f2a92938a6663d152631fe08befe53a52))
* **quota:** alinhar cotas com padrao oficial Antigravity e limites reais ([febff95](https://github.com/ApenasGabs/KrakenBridge-Web/commit/febff95574448b2582b0105e466c46c6b03dfd21))
* **quota:** consulta oficial ao vivo de cotas do Google via agy ([aa13c30](https://github.com/ApenasGabs/KrakenBridge-Web/commit/aa13c30abc3fb4f198d5af820bd0b14d1018226c))
* **quota:** implementar rastreamento de cotas horaria e semanal com balao flutuante ([6e8b2b5](https://github.com/ApenasGabs/KrakenBridge-Web/commit/6e8b2b58e2086e45940379769d86ea84fdae100a))
* **sdlc:** garantir obrigatoriedade de assignee do usuário em issues e PRs ([62adc9b](https://github.com/ApenasGabs/KrakenBridge-Web/commit/62adc9be4c41c9a878234f06d9b927792b1782a2))
* **search:** motor de busca inteligente por conteúdo e relevância contextual (Refs [#17](https://github.com/ApenasGabs/KrakenBridge-Web/issues/17)) ([#29](https://github.com/ApenasGabs/KrakenBridge-Web/issues/29)) ([03915cc](https://github.com/ApenasGabs/KrakenBridge-Web/commit/03915ccf037be8cbf942ed60f56e49699b60a971))
* **status:** add split screen Status view with topology mesh and Orca-style AI metrics ([b1f8ddb](https://github.com/ApenasGabs/KrakenBridge-Web/commit/b1f8ddb72bb1759abce4c61e9ff0d07b0fe5a260))
* **system:** add self-evolution engine with decoupled reload and post-boot resume ([cdd1dd2](https://github.com/ApenasGabs/KrakenBridge-Web/commit/cdd1dd2f553d55a1974e435c6b55943d78ec96ee))
* **system:** implement Pod Drain pattern for zero-interruption graceful self-reload ([2378905](https://github.com/ApenasGabs/KrakenBridge-Web/commit/2378905e6d8e8a4ecf0d6fa95c460cc9d04cc6af))
* **telemetry:** auto-provisionamento out-of-the-box da stack SRE, correção do cAdvisor/containerd, alertas PromQL e chat de setup (Refs [#28](https://github.com/ApenasGabs/KrakenBridge-Web/issues/28)) ([6509875](https://github.com/ApenasGabs/KrakenBridge-Web/commit/6509875b4e229930269aa1a7100fc3df4849baac))
* **testing:** add Playwright E2E and visual regression test suite (Refs [#9](https://github.com/ApenasGabs/KrakenBridge-Web/issues/9)) ([4e1d27e](https://github.com/ApenasGabs/KrakenBridge-Web/commit/4e1d27e48f953b14df0a8f98362885784114d1b7))
* **whats-next:** migrar serviço de coleta do GitHub para API GraphQL nativa com alta performance ([#32](https://github.com/ApenasGabs/KrakenBridge-Web/issues/32)) ([6e8d8e6](https://github.com/ApenasGabs/KrakenBridge-Web/commit/6e8d8e63b05cf86810c0678a482744f17dfe9bfc)), closes [#31](https://github.com/ApenasGabs/KrakenBridge-Web/issues/31)
* **whatsnext:** implementar cache local e sincronização a cada 5 minutos (Refs [#33](https://github.com/ApenasGabs/KrakenBridge-Web/issues/33)) ([#34](https://github.com/ApenasGabs/KrakenBridge-Web/issues/34)) ([cca11df](https://github.com/ApenasGabs/KrakenBridge-Web/commit/cca11df0ac3ddc459ee95c06016a7635d3daaae1))
* **workflow:** implement structured SDLC GitHub Flow (Issue -> Branch -> PR -> Manual Approval) ([372b050](https://github.com/ApenasGabs/KrakenBridge-Web/commit/372b050e02aec233ab2a8a1124ae74d46d528a5f))

### 🐛 Bug Fixes

* **auth:** auto-detect PIN changes, clear stale token and enforce Anytype documentation directive ([8294003](https://github.com/ApenasGabs/KrakenBridge-Web/commit/8294003828acfe06c00cc72a4f00fe9c6158f7f7))
* **auth:** detectar sessao ativa do Antigravity CLI e exibir conta conectada no modal ([0874555](https://github.com/ApenasGabs/KrakenBridge-Web/commit/08745551f73795d3ff9b24c032641eac96133b2e))
* **auth:** permitir self-reload a partir de localhost sem PIN ([97e113f](https://github.com/ApenasGabs/KrakenBridge-Web/commit/97e113fc31ee027adf0af5ab533c588524a92385))
* **chat:** exibir comandos executados, saida detalhada e deduplicar steps de ferramentas ([7e1652a](https://github.com/ApenasGabs/KrakenBridge-Web/commit/7e1652a7ec73fb41cf1efb96564ce0cb46ebdcc2))
* **chat:** manter execucao do agente em background ao sair da tela e persistir historico incrementalmente ([dd82fa6](https://github.com/ApenasGabs/KrakenBridge-Web/commit/dd82fa6d24c0fdfbd600015528334db6f6b7941a))
* **chat:** stream thinking deltas, flush SSE headers, and prevent aborting background tasks on client disconnect ([2bceabb](https://github.com/ApenasGabs/KrakenBridge-Web/commit/2bceabbe75fec03ea6645d787a745df28b6e5d2a))
* **cli:** alinhar selecao de modelos e modos aos parametros aceitos pelo Antigravity CLI ([a80c1ae](https://github.com/ApenasGabs/KrakenBridge-Web/commit/a80c1ae94eaef59079be1b01fc4702883faa7164))
* conversation switching reactivity and agyConvId destructuring ([c2b7a52](https://github.com/ApenasGabs/KrakenBridge-Web/commit/c2b7a525d15386ed606d821872919278506c82f4))
* **docker:** configurar timezone padrão America/Sao_Paulo no krakenbridge-web (Refs [#18](https://github.com/ApenasGabs/KrakenBridge-Web/issues/18)) ([a9c541a](https://github.com/ApenasGabs/KrakenBridge-Web/commit/a9c541a68279ada656194d14df68ebf00a6662f2))
* **frontend:** resolve React hook error [#310](https://github.com/ApenasGabs/KrakenBridge-Web/issues/310) in AuthModal (Closes [#8](https://github.com/ApenasGabs/KrakenBridge-Web/issues/8)) ([3d57559](https://github.com/ApenasGabs/KrakenBridge-Web/commit/3d575593bbcb3cb9dd5c6e7ebf5f612d1b6f0140))
* **mobile:** corrigir responsividade do header, seletor de temas e overflow no mobile (Refs [#15](https://github.com/ApenasGabs/KrakenBridge-Web/issues/15)) ([52bd9a1](https://github.com/ApenasGabs/KrakenBridge-Web/commit/52bd9a12779aaee7b672a5dd1ed008b08dae2927))
* resolve mermaid syntax error and add ghcr docker publish workflow ([990c854](https://github.com/ApenasGabs/KrakenBridge-Web/commit/990c85433c1549d799b36f015161fc81d7c35865))
* **stability:** use node:sqlite, prevent orphaned agy processes, and add atomic writes ([9dfe86a](https://github.com/ApenasGabs/KrakenBridge-Web/commit/9dfe86a19cbeccf33cd7d40eb02b815447f20fb8))
* **supervisor:** exclude PID 1 when detecting node server process in self-reload.sh ([a5a822b](https://github.com/ApenasGabs/KrakenBridge-Web/commit/a5a822bc0e840ed5fd9b290549162bf4585251ba))
* **telemetry:** ajustar flags containerd/moby e limites de RAM da stack para evitar swap thrashing (Refs [#28](https://github.com/ApenasGabs/KrakenBridge-Web/issues/28)) ([99dbf3a](https://github.com/ApenasGabs/KrakenBridge-Web/commit/99dbf3a1c36dc3d022445b915d39ee2e5bceb17c))
* **ui:** corrigir renderizacao de inline code no markdown e adicionar keep-alive no sse ([cbfed96](https://github.com/ApenasGabs/KrakenBridge-Web/commit/cbfed96d3acc5bd7ea6c0502d3f58eed76432999))

### 📚 Documentation

* **changelog:** 📚 gerar histórico retroativo completo da v1.0.0 (Refs [#41](https://github.com/ApenasGabs/KrakenBridge-Web/issues/41)) ([8e54d3d](https://github.com/ApenasGabs/KrakenBridge-Web/commit/8e54d3d83a813996a154593635cc181746f9b851))
* **cicd:** registrar regra de deploy automático contínuo via Vercel ([ea5d2bf](https://github.com/ApenasGabs/KrakenBridge-Web/commit/ea5d2bfc269d9e90ecccc40c1e26342f5299a924))
* document Kraken architecture, self-evolution and Pod Drain pattern ([78e3020](https://github.com/ApenasGabs/KrakenBridge-Web/commit/78e3020700fa316d827c6506cadaf03fe44dc9a0))
* **identity:** add pull --rebase and push steps to self-evolution protocol ([5d12dfa](https://github.com/ApenasGabs/KrakenBridge-Web/commit/5d12dfa1c993e40de6a9660fd32efa0fc4a5649b))
* **identity:** enforce git commit step in self-evolution directives ([bdb0bc6](https://github.com/ApenasGabs/KrakenBridge-Web/commit/bdb0bc6d29734ec9b011a61e9e4fdde1534fc575))
* sync homelab and dashboard visibility directives in kraken identity ([7583d03](https://github.com/ApenasGabs/KrakenBridge-Web/commit/7583d0314e95b75447caf54e1d0240e3aacfe53f))

### 👌 Styles

* aperfeicoar responsividade da navbar, tabs e drawer da sidebar ([5a39148](https://github.com/ApenasGabs/KrakenBridge-Web/commit/5a3914853123c2d6b88a877f210df8ffb299ee8e))
* clean up README header and remove distorted ascii art ([ebd20e6](https://github.com/ApenasGabs/KrakenBridge-Web/commit/ebd20e6cb17dbed126f5217faccf7fb862babdda))

### ♻️ Refactoring

* modular architecture, conversation history sidebar, advanced CLI options, and clean SVG UI ([5d438ad](https://github.com/ApenasGabs/KrakenBridge-Web/commit/5d438adfd63d5de01f4005d5a2f699aaee1b7372))

### 🧱 CI/CD

* add GitHub Actions workflow as blocking check for merges (Refs [#9](https://github.com/ApenasGabs/KrakenBridge-Web/issues/9)) ([f22493e](https://github.com/ApenasGabs/KrakenBridge-Web/commit/f22493e9037796f3898a6cc19398e06a7aace620))

### 🔧 Chores

* atualizar package-lock.json com vercel ([655f50c](https://github.com/ApenasGabs/KrakenBridge-Web/commit/655f50cc9aa892c16d11f5022aef014b5b7206c2))
* **docker:** update docker-compose and appstore manifests with full homelab autonomy mounts ([4caf1fb](https://github.com/ApenasGabs/KrakenBridge-Web/commit/4caf1fb122e8e65518b6f9da50eb51d644988cd5))
* merge main ([#36](https://github.com/ApenasGabs/KrakenBridge-Web/issues/36)) into feat/[#28](https://github.com/ApenasGabs/KrakenBridge-Web/issues/28)-out-of-box-telemetry-and-autoconfig ([95fe556](https://github.com/ApenasGabs/KrakenBridge-Web/commit/95fe55677a99c7e25b102d66a32c09ce9f73217d))

## 1.0.0 (2026-10-16)

### ✨ Features

* **chat:** renderizador visual interativo de diagramas Mermaid no Chat (Refs [#14](https://github.com/ApenasGabs/KrakenBridge-Web/issues/14)) ([74eaac2](https://github.com/ApenasGabs/KrakenBridge-Web/commit/74eaac21ca1251210f0495d4655c91291b2af523))
* **telemetry:** auto-provisionamento out-of-the-box da stack SRE, correção do cAdvisor/containerd, alertas PromQL e chat de setup (Refs [#28](https://github.com/ApenasGabs/KrakenBridge-Web/issues/28)) ([6509875](https://github.com/ApenasGabs/KrakenBridge-Web/commit/6509875b4e229930269aa1a7100fc3df4849baac))
* **memory:** integrate ai-memory for cross-session long-term memory (Refs [#35](https://github.com/ApenasGabs/KrakenBridge-Web/issues/35)) ([9007144](https://github.com/ApenasGabs/KrakenBridge-Web/commit/900714436caffbfcee760e726758577e7b92d34f))
* **whatsnext:** implementar cache local e sincronização a cada 5 minutos (Refs [#33](https://github.com/ApenasGabs/KrakenBridge-Web/issues/33)) ([#34](https://github.com/ApenasGabs/KrakenBridge-Web/pull/34)) ([cca11df](https://github.com/ApenasGabs/KrakenBridge-Web/commit/cca11df0ac3ddc459ee95c06016a7635d3daaae1))
* **whats-next:** migrar serviço de coleta do GitHub para API GraphQL nativa com alta performance ([#32](https://github.com/ApenasGabs/KrakenBridge-Web/pull/32)) ([6e8d8e6](https://github.com/ApenasGabs/KrakenBridge-Web/commit/6e8d8e63b05cf86810c0678a482744f17dfe9bfc))
* **search:** motor de busca inteligente por conteúdo e relevância contextual (Refs [#17](https://github.com/ApenasGabs/KrakenBridge-Web/issues/17)) ([#29](https://github.com/ApenasGabs/KrakenBridge-Web/pull/29)) ([03915cc](https://github.com/ApenasGabs/KrakenBridge-Web/commit/03915ccf037be8cbf942ed60f56e49699b60a971))
* expansão da varredura global do GitHub para PRs/MRs e Issues com ordenação unificada (closes [#26](https://github.com/ApenasGabs/KrakenBridge-Web/issues/26)) ([#27](https://github.com/ApenasGabs/KrakenBridge-Web/pull/27)) ([e3fd5c8](https://github.com/ApenasGabs/KrakenBridge-Web/commit/e3fd5c85ac9d654be0af16ef859e0d731314c9e6))
* **dashboard:** busca agnóstica de PRs/MRs, cache persistente e filtros avançados (Refs [#24](https://github.com/ApenasGabs/KrakenBridge-Web/issues/24)) ([#25](https://github.com/ApenasGabs/KrakenBridge-Web/pull/25)) ([511e539](https://github.com/ApenasGabs/KrakenBridge-Web/commit/511e539a82e2feb4b22c1bdc7fdbcd67936edc04))
* **sdlc:** garantir obrigatoriedade de assignee do usuário em issues e PRs ([62adc9b](https://github.com/ApenasGabs/KrakenBridge-Web/commit/62adc9be4c41c9a878234f06d9b927792b1782a2))
* dashboard What's Next (backlog de issues) e central de revisão interativa de PRs (closes [#22](https://github.com/ApenasGabs/KrakenBridge-Web/issues/22)) ([#23](https://github.com/ApenasGabs/KrakenBridge-Web/pull/23)) ([9f65afc](https://github.com/ApenasGabs/KrakenBridge-Web/commit/9f65afc86ba157c6f632fa4e688da1a26bf00404))
* **directive:** enforce pre-action transparency narration and fix file operation card display ([7056121](https://github.com/ApenasGabs/KrakenBridge-Web/commit/70561213c11520fd569845e14d2225df72f1dad6))
* **auth:** adicionar suporte e integração completa ao Vercel CLI via Device Code Flow e PAT (Refs [#20](https://github.com/ApenasGabs/KrakenBridge-Web/issues/20)) ([a509a0d](https://github.com/ApenasGabs/KrakenBridge-Web/commit/a509a0d5e0145e0e5a3187b4ce79352c2bccc644))
* **chat:** add inline file diff card and code preview viewer (Refs [#12](https://github.com/ApenasGabs/KrakenBridge-Web/issues/12)) ([7847243](https://github.com/ApenasGabs/KrakenBridge-Web/commit/78472430e4cf959cbcd5295ac415bf37cc3a103c))
* **testing:** add Playwright E2E and visual regression test suite (Refs [#9](https://github.com/ApenasGabs/KrakenBridge-Web/issues/9)) ([4e1d27e](https://github.com/ApenasGabs/KrakenBridge-Web/commit/4e1d27e48f953b14df0a8f98362885784114d1b7))
* **workflow:** implement structured SDLC GitHub Flow (Issue -> Branch -> PR -> Manual Approval) ([372b050](https://github.com/ApenasGabs/KrakenBridge-Web/commit/372b050e02aec233ab2a8a1124ae74d46d528a5f))
* **backend:** transcrever backend para TypeScript com zero downtime e pod drain ([c9ff5e2](https://github.com/ApenasGabs/KrakenBridge-Web/commit/c9ff5e2950ef7215080d09a5bc710e4898cb0195))
* categorização dinâmica e tags semânticas contextuais para conversas ([ab17545](https://github.com/ApenasGabs/KrakenBridge-Web/commit/ab175454c80657d2018ccef42c192ea91fb9235c))
* **chat:** full terminal output cards, thinking process accordion, and robust message sync ([f201b22](https://github.com/ApenasGabs/KrakenBridge-Web/commit/f201b2251b081ab8483be17120c3ece4af8eaace))
* **autonomy:** grant Kraken full autonomy to manage Docker, CasaOS apps and Homelab on ZimaOS ([c08f0a4](https://github.com/ApenasGabs/KrakenBridge-Web/commit/c08f0a48c479d1aba35d41785ef17cdef7e73ec9))
* **status:** add split screen Status view with topology mesh and Orca-style AI metrics ([b1f8ddb](https://github.com/ApenasGabs/KrakenBridge-Web/commit/b1f8ddb72bb1759abce4c61e9ff0d07b0fe5a260))
* **chat:** add force send option and fix queue auto-dispatch reliability ([377c605](https://github.com/ApenasGabs/KrakenBridge-Web/commit/377c6056c8e32cc365bb6378a972ffc9721a46ba))
* **identity:** add .kraken-identity.json and inject Kraken self-awareness into system directives ([91b671b](https://github.com/ApenasGabs/KrakenBridge-Web/commit/91b671b22704d7cc0fa520fde22a6cc807653e2a))
* **system:** implement Pod Drain pattern for zero-interruption graceful self-reload ([2378905](https://github.com/ApenasGabs/KrakenBridge-Web/commit/2378905e6d8e8a4ecf0d6fa95c460cc9d04cc6af))
* **system:** add self-evolution engine with decoupled reload and post-boot resume ([cdd1dd2](https://github.com/ApenasGabs/KrakenBridge-Web/commit/cdd1dd2f553d55a1974e435c6b55943d78ec96ee))
* **agent:** support isolated multi-account execution per chat session ([b50b5c8](https://github.com/ApenasGabs/KrakenBridge-Web/commit/b50b5c8684543896167c120c6faa937c1b788f4c))
* **auth:** add GitHub CLI Device Code flow and PAT login in AuthModal ([214eb64](https://github.com/ApenasGabs/KrakenBridge-Web/commit/214eb64dda2b010dab58d56a960051b6e0b6f0c1))
* **mcp,chat:** autenticacao manual OAuth/PIN ([#4](https://github.com/ApenasGabs/KrakenBridge-Web/pull/4)) e modo somente chat com suporte a MCPs ([#5](https://github.com/ApenasGabs/KrakenBridge-Web/pull/5)) ([f34cbb0](https://github.com/ApenasGabs/KrakenBridge-Web/commit/f34cbb076ee2a0917e2279cc4b8c4b183da6dff6))
* **mcp,chat:** autenticacao manual OAuth/PIN ([#4](https://github.com/ApenasGabs/KrakenBridge-Web/pull/4)) e modo somente chat com suporte a MCPs ([#5](https://github.com/ApenasGabs/KrakenBridge-Web/pull/5)) ([3a68d38](https://github.com/ApenasGabs/KrakenBridge-Web/commit/3a68d38737640331063d7fe864d3725a4234bf6c))
* **mobile:** melhorias de usabilidade no seletor e troca de contas no mobile ([6a269e3](https://github.com/ApenasGabs/KrakenBridge-Web/commit/6a269e3f2a92938a6663d152631fe08befe53a52))
* **quota:** consulta oficial ao vivo de cotas do Google via agy ([aa13c30](https://github.com/ApenasGabs/KrakenBridge-Web/commit/aa13c30abc3fb4f198d5af820bd0b14d1018226c))
* **auth:** suporte a multiplas contas com alternancia em 1-clique e correcao do fluxo oauth ([d7bff23](https://github.com/ApenasGabs/KrakenBridge-Web/commit/d7bff2391af28dd52c1c94f1914c3074c2b7c3cd))
* implementar fila de mensagens em execucao e auto-vinculacao correta de projetos ([c22310e](https://github.com/ApenasGabs/KrakenBridge-Web/commit/c22310e29aecc6a0bf82366184cbd0085f6a4ca8))
* **hub:** adicionar visao em malha interativa de agentes com React Flow e melhorar responsividade mobile ([c145e30](https://github.com/ApenasGabs/KrakenBridge-Web/commit/c145e30e61569cddbfb88f6c94f2248b129abbbc))
* adicionar intellisense de comandos slash no prompt e gestor de servidores mcp ([dbbd6f9](https://github.com/ApenasGabs/KrakenBridge-Web/commit/dbbd6f94e2eb62cf4b51f53c0c2d5687f4402a70))
* **chat:** adicionar seletor de modelos direto no prompt e reconhecimento de voz por microfone ([5c115f0](https://github.com/ApenasGabs/KrakenBridge-Web/commit/5c115f0297db77a58d914037836fb45768675fc3))
* **quota:** alinhar cotas com padrao oficial Antigravity e limites reais ([febff95](https://github.com/ApenasGabs/KrakenBridge-Web/commit/febff95574448b2582b0105e466c46c6b03dfd21))
* **quota:** implementar rastreamento de cotas horaria e semanal com balao flutuante ([6e8b2b5](https://github.com/ApenasGabs/KrakenBridge-Web/commit/6e8b2b58e2086e45940379769d86ea84fdae100a))
* **frontend:** migrar arquitetura de Vanilla JS para React + Vite + TypeScript + DaisyUI (baseado em ApenasTemplate) ([2201fba](https://github.com/ApenasGabs/KrakenBridge-Web/commit/2201fbae633d7d5414cad79a87b16900d133fd08))
* add integrated web-based authentication modal and inline OAuth flow ([baaf8da](https://github.com/ApenasGabs/KrakenBridge-Web/commit/baaf8da48d5b5e8a143db72183860f4083079a65))
* add CasaOS/ZimaOS official AppStore v2 package and specifications ([983f537](https://github.com/ApenasGabs/KrakenBridge-Web/commit/983f5370d126772da55288b7220d3bcd826ff6bd))
* brand project as krakenbridge-web and add multi-agent support ([406ac1c](https://github.com/ApenasGabs/KrakenBridge-Web/commit/406ac1c12a4dac64b9c2c8715f9d7e713a83f0c5))
* initial commit for zimaos-antigravity-studio ([04cc7b6](https://github.com/ApenasGabs/KrakenBridge-Web/commit/04cc7b6d592012773490ffd45d35c6f4dd6aa676))

### 🐛 Bug Fixes

* **telemetry:** ajustar flags containerd/moby e limites de RAM da stack para evitar swap thrashing (Refs [#28](https://github.com/ApenasGabs/KrakenBridge-Web/issues/28)) ([99dbf3a](https://github.com/ApenasGabs/KrakenBridge-Web/commit/99dbf3a1c36dc3d022445b915d39ee2e5bceb17c))
* **auth:** auto-detect PIN changes, clear stale token and enforce Anytype documentation directive ([8294003](https://github.com/ApenasGabs/KrakenBridge-Web/commit/8294003828acfe06c00cc72a4f00fe9c6158f7f7))
* **auth:** permitir self-reload a partir de localhost sem PIN ([97e113f](https://github.com/ApenasGabs/KrakenBridge-Web/commit/97e113fc31ee027adf0af5ab533c588524a92385))
* **docker:** configurar timezone padrão America/Sao_Paulo no krakenbridge-web (Refs [#18](https://github.com/ApenasGabs/KrakenBridge-Web/issues/18)) ([a9c541a](https://github.com/ApenasGabs/KrakenBridge-Web/commit/a9c541a68279ada656194d14df68ebf00a6662f2))
* **mobile:** corrigir responsividade do header, seletor de temas e overflow no mobile (Refs [#15](https://github.com/ApenasGabs/KrakenBridge-Web/issues/15)) ([52bd9a1](https://github.com/ApenasGabs/KrakenBridge-Web/commit/52bd9a12779aaee7b672a5dd1ed008b08dae2927))
* **chat:** stream thinking deltas, flush SSE headers, and prevent aborting background tasks on client disconnect ([2bceabb](https://github.com/ApenasGabs/KrakenBridge-Web/commit/2bceabbe75fec03ea6645d787a745df28b6e5d2a))
* **stability:** use node:sqlite, prevent orphaned agy processes, and add atomic writes ([9dfe86a](https://github.com/ApenasGabs/KrakenBridge-Web/commit/9dfe86a19cbeccf33cd7d40eb02b815447f20fb8))
* **frontend:** resolve React hook error #310 in AuthModal (closes [#8](https://github.com/ApenasGabs/KrakenBridge-Web/issues/8)) ([3d57559](https://github.com/ApenasGabs/KrakenBridge-Web/commit/3d575593bbcb3cb9dd5c6e7ebf5f612d1b6f0140))
* **supervisor:** exclude PID 1 when detecting node server process in self-reload.sh ([a5a822b](https://github.com/ApenasGabs/KrakenBridge-Web/commit/a5a822bc0e840ed5fd9b290549162bf4585251ba))
* **chat:** manter execucao do agente em background ao sair da tela e persistir historico incrementalmente ([dd82fa6](https://github.com/ApenasGabs/KrakenBridge-Web/commit/dd82fa6d24c0fdfbd600015528334db6f6b7941a))
* **ui:** corrigir renderizacao de inline code no markdown e adicionar keep-alive no sse ([cbfed96](https://github.com/ApenasGabs/KrakenBridge-Web/commit/cbfed96d3acc5bd7ea6c0502d3f58eed76432999))
* **chat:** exibir comandos executados, saida detalhada e deduplicar steps de ferramentas ([7e1652a](https://github.com/ApenasGabs/KrakenBridge-Web/commit/7e1652a7ec73fb41cf1efb96564ce0cb46ebdcc2))
* **cli:** alinhar selecao de modelos e modos aos parametros aceitos pelo Antigravity CLI ([a80c1ae](https://github.com/ApenasGabs/KrakenBridge-Web/commit/a80c1ae94eaef59079be1b01fc4702883faa7164))
* **auth:** detectar sessao ativa do Antigravity CLI e exibir conta conectada no modal ([0874555](https://github.com/ApenasGabs/KrakenBridge-Web/commit/08745551f73795d3ff9b24c032641eac96133b2e))
* conversation switching reactivity and agyConvId destructuring ([c2b7a52](https://github.com/ApenasGabs/KrakenBridge-Web/commit/c2b7a525d15386ed606d821872919278506c82f4))
* resolve mermaid syntax error and add ghcr docker publish workflow ([990c854](https://github.com/ApenasGabs/KrakenBridge-Web/commit/990c85433c1549d799b36f015161fc81d7c35865))

### 📚 Documentation

* **cicd:** registrar regra de deploy automático contínuo via Vercel ([ea5d2bf](https://github.com/ApenasGabs/KrakenBridge-Web/commit/ea5d2bfc269d9e90ecccc40c1e26342f5299a924))
* sync homelab and dashboard visibility directives in kraken identity ([7583d03](https://github.com/ApenasGabs/KrakenBridge-Web/commit/7583d0314e95b75447caf54e1d0240e3aacfe53f))
* document Kraken architecture, self-evolution and Pod Drain pattern ([78e3020](https://github.com/ApenasGabs/KrakenBridge-Web/commit/78e3020700fa316d827c6506cadaf03fe44dc9a0))
* **identity:** add pull --rebase and push steps to self-evolution protocol ([5d12dfa](https://github.com/ApenasGabs/KrakenBridge-Web/commit/5d12dfa1c993e40de6a9660fd32efa0fc4a5649b))
* **identity:** enforce git commit step in self-evolution directives ([bdb0bc6](https://github.com/ApenasGabs/KrakenBridge-Web/commit/bdb0bc6d29734ec9b011a61e9e4fdde1534fc575))

### 👌 Styles

* aperfeicoar responsividade da navbar, tabs e drawer da sidebar ([5a39148](https://github.com/ApenasGabs/KrakenBridge-Web/commit/5a3914853123c2d6b88a877f210df8ffb299ee8e))
* clean up README header and remove distorted ascii art ([ebd20e6](https://github.com/ApenasGabs/KrakenBridge-Web/commit/ebd20e6cb17dbed126f5217faccf7fb862babdda))

### ♻️ Refactoring

* modular architecture, conversation history sidebar, advanced CLI options, and clean SVG UI ([5d438ad](https://github.com/ApenasGabs/KrakenBridge-Web/commit/5d438adfd63d5de01f4005d5a2f699aaee1b7372))

### 🧱 CI/CD

* add GitHub Actions workflow as blocking check for merges (Refs [#9](https://github.com/ApenasGabs/KrakenBridge-Web/issues/9)) ([f22493e](https://github.com/ApenasGabs/KrakenBridge-Web/commit/f22493e9037796f3898a6cc19398e06a7aace620))

### 🔧 Chores

* atualizar package-lock.json com vercel ([655f50c](https://github.com/ApenasGabs/KrakenBridge-Web/commit/655f50cc9aa892c16d11f5022aef014b5b7206c2))
* **docker:** update docker-compose and appstore manifests with full homelab autonomy mounts ([4caf1fb](https://github.com/ApenasGabs/KrakenBridge-Web/commit/4caf1fb122e8e65518b6f9da50eb51d644988cd5))
