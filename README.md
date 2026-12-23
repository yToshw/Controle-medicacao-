# Sistema de Gestão de Fazenda & Farmácia Veterinária (v2.0)

Evolução do controle de frascos em mL para um sistema completo de **farmácia veterinária, rebanho, pesagens (GMD), protocolos/carência sanitária, calendário sanitário e financeiro**, integrado a um **bot dedicado no Discord** com suporte a **áudio (`.ogg`/voz) e texto** via **Gemini**.

## Arquitetura (custo zero)

- **Front-end Web (`public/`):** HTML/CSS/JS modular, responsivo para celular, preservando as barras quadradas proporcionais em mL da aba **Medicações** e todas as **Bulas**, **Fórmulas** e **Alertas** existentes.
- **API Serverless (`netlify/functions/`):** Endpoints REST autenticados por cookie `HttpOnly` HMAC-SHA256 (`APP_PIN`) para web e Bearer token (`API_BOT_TOKEN`) para o bot.
- **Banco de Dados Dual (sem custo de Netlify DB):**
  - **Padrão gratuito (zero setup):** **Netlify Blobs** estruturado (`farm_db_v2`, `consistency: "strong"`), com migração automática dos dados legados da chave `inventory` e espelhamento de segurança.
  - **Opcional (SQL estruturado gratuito):** **Postgres** via driver padrão `pg` usando **Neon Free** ou **Supabase Free**. Basta definir `DATABASE_URL` no Netlify; na primeira requisição o schema (`db/migrations/001_init.sql`) é criado e os dados existentes são migrados automaticamente.
- **Bot Discord (`discord-bot/`):** Serviço Node.js separado (`discord.js` v14 + `@google/genai` `gemini-2.5-flash` + `node-cron`) restrito ao canal `#controle-de-medicacao`.

## Módulos Web

1. **Medicações:** barras quadradas proporcionais, lote, validade, preço do frasco (`R$/ml`), estoque mínimo, botões rápidos (`-1`, `-5`, `-10`, `+10`), modais **Aplicar** (com alertas de incompatibilidade/prenhez e recálculo por peso) e **Repor**.
2. **Histórico & Auditoria:** entradas, saídas e descartes com origem (`Web`, `Discord Áudio`, `Discord Texto`), saldo após movimentação e botão **Desfazer**.
3. **Rebanho (Animais, Lotes, Pesagem & Piquetes):** cadastro por brinco/categoria/prenhez, pesagens com **GMD** automático, ficha clínica individual e movimentação de lotes entre piquetes.
4. **Protocolos & Carência:** geração automática de doses futuras e datas de liberação de **abate** e **leite** (destaque visual de animais em carência ativa).
5. **Sanitário:** vacinas e vermifugações por lote com status automático (`em dia`, `pendente`, `atrasado`) e reagendamento recorrente ao concluir.
6. **Financeiro & Relatórios:** capital imobilizado, gasto mensal por doença/categoria, lista inteligente de reposição, exportação **CSV**, **Imprimir/PDF** e texto pronto para **WhatsApp**.
7. **Bulas, Fórmulas & Alertas:** calculadora por peso ou animal/lote (com aviso para prenhes), combos com estoque ao vivo e botão **Aplicar Combo**, alertas de incompatibilidade (`Pirosan` × `Izoot/Imizol`, `Perical` × `Tormicina LA`), itens no vermelho e validades próximas.

## Variáveis de Ambiente (Netlify)

Configure em **Site configuration → Environment variables** (use `.env.example` como modelo):

- `APP_PIN` — PIN de acesso ao painel web (opcional; se omitido, o painel abre sem login).
- `AUTH_SECRET` — segredo aleatório para assinar o cookie de sessão.
- `API_BOT_TOKEN` — token Bearer compartilhado com o `discord-bot/.env`.
- `DATABASE_URL` *(opcional)* — connection string Postgres gratuita (Neon ou Supabase).

## Deploy e Migração

- **Netlify:** faça commit e push na branch conectada (`main`) ou use deploy pelo painel/CLI. **Não** coloque segredos em `netlify.toml`.
- **Migração Postgres manual (opcional):**
  ```powershell
  $env:DATABASE_URL="postgresql://..."
  npm.cmd run db:migrate
  ```
- **Bot Discord:** veja instruções completas em [`discord-bot/README.md`](discord-bot/README.md).

## Desenvolvimento e Verificação

Se editar `shared/clinical-data.mts`, regenere o bundle do front-end:

```powershell
npx.cmd esbuild shared/clinical-data.mts --bundle --format=esm --platform=browser --outfile=public/js/clinical-data.js
```

Comandos de checagem:

```powershell
npm.cmd run typecheck
npm.cmd test
```
