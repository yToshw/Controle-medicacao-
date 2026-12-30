# trabalho — Sistema de Gestão de Fazenda & Farmácia Veterinária (v2.0)

## Visão Geral
Aplicação web responsiva + API serverless no **Netlify** + bot dedicado no **Discord** (`discord-bot/` com `discord.js` v14 e `@google/genai`) para controle de medicações veterinárias, rebanho, pesagens (GMD), protocolos/carência sanitária e financeiro.

## Arquitetura & Pastas
- `public/` — Front-end modular (HTML/CSS/JS).
- `shared/clinical-data.mts` — Dados clínicos compartilhados (bulas, fórmulas, incompatibilidades).
- `netlify/functions/` — Endpoints REST serverless (auth via cookie `HttpOnly` HMAC-SHA256 `APP_PIN` para web e Bearer `API_BOT_TOKEN` para o bot).
- `db/` — Migrações e acesso Postgres (`migrations/`, `migrate.mts`, `schema-sql.mts`), com fallback padrão gratuito para **Netlify Blobs** (`farm_db_v2`).
- `discord-bot/` — Bot Node.js separado (`src/`, `run-forever.ps1`, `start-bot-hidden.vbs`, `.env` — **nunca expor segredos**).
- `tests/api.test.mts` — Suíte de testes da API.

## Comandos Essenciais
- Sempre que editar `shared/clinical-data.mts`, regenere o bundle do front-end:
  ```powershell
  npx.cmd esbuild shared/clinical-data.mts --bundle --format=esm --platform=browser --outfile=public/js/clinical-data.js
  ```
- Verificação obrigatória após mudanças:
  ```powershell
  npm.cmd run typecheck
  npm.cmd test
  ```
- Migração Postgres manual (quando `DATABASE_URL` estiver definida):
  ```powershell
  npm.cmd run db:migrate
  ```

## Regra de Deploy no Netlify (Otimização de Créditos)
- O plano Free do Netlify tem **300 créditos/mês** (ciclo do dia 8 ao dia 7) e **cada deploy em produção custa 15 créditos** (ao atingir 100%, o site é pausado até o próximo ciclo).
- **Lembrete obrigatório ao usuário:** Toda vez que o Otávio pedir para atualizar/publicar o sistema no Netlify — especialmente se for uma alteração pequena ou pontual — **lembre-o antes de fazer o deploy** que vale mais a pena **juntar várias melhorias em uma atualização grande (um único deploy)** para economizar créditos/tokens do plano gratuito. Teste tudo localmente (`npm.cmd run typecheck` + `npm.cmd test`) ou use Deploy Preview (`0 créditos`) e só publique em produção após confirmação ou quando houver um pacote maior de mudanças.

## Regras de Segurança
- **Nunca** coloque segredos em `netlify.toml` nem leia/exponha `.env` em respostas ou commits.
- Preserve as verificações clínicas de segurança (incompatibilidades como `Pirosan` × `Izoot/Imizol`, `Perical` × `Tormicina LA`, alertas de prenhez e carência de abate/leite).
