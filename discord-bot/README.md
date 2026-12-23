# Bot Dedicado Discord — `#controle-de-medicacao`

Bot em Node.js (`discord.js` v14) separado de outros bots do servidor, escutando exclusivamente o canal configurado em `DISCORD_CHANNEL_ID` e apenas usuários em `DISCORD_ALLOWED_USER_IDS`.

Usa **Gemini (`gemini-2.5-flash`)** via `@google/genai` para transcrever áudios (`.ogg`/voz, `.mp3`, `.wav`, `.m4a`, `.webm`) e interpretar mensagens em texto livre.

## 1. Configuração no Discord Developer Portal

1. Acesse https://discord.com/developers/applications e crie uma nova aplicação.
2. Em **Bot**:
   - Clique em **Reset Token** e copie para `DISCORD_BOT_TOKEN`.
   - Ative **Message Content Intent** (obrigatório para ler texto livre e atalhos).
3. Em **OAuth2 → URL Generator**:
   - Scopes: `bot`
   - Permissões: `View Channels`, `Send Messages`, `Read Message History`, `Embed Links`
   - Convide para o servidor e dê acesso ao canal `#controle-de-medicacao`.

## 2. Variáveis de Ambiente

Copie `.env.example` para `.env`:

```powershell
Copy-Item .env.example .env
```

Preencha:
- `DISCORD_BOT_TOKEN`
- `DISCORD_CHANNEL_ID` (Ative Modo Desenvolvedor no Discord → clique direito no canal → Copiar ID)
- `DISCORD_ALLOWED_USER_IDS` (seu ID de usuário, separados por vírgula se houver mais pessoas)
- `FARM_API_URL` (ex: `https://controle-de-medicacao.netlify.app`)
- `API_BOT_TOKEN` (mesmo token configurado no Netlify)
- `GEMINI_API_KEY` (Google AI Studio: https://aistudio.google.com/)

## 3. Rodar localmente

```powershell
npm.cmd install
npm.cmd start
```

## 4. Hospedagem 24/7 gratuita/barata

Como bots Discord precisam de conexão WebSocket persistente, não rodam em Netlify Functions:
- **PC local / VM / Oracle Free Tier:** rodar com `pm2 start src/index.js --name fazenda-bot`
- **Railway / Render / Fly.io:** subir a pasta `discord-bot/` com comando `npm start` e as mesmas variáveis de ambiente.

## 5. Comandos e exemplos

Atalhos instantâneos (sem gastar tokens da IA):
- `!agenda` / `!hoje`
- `!estoque`
- `!carencia`
- `!resumo`

Linguagem natural (áudio ou texto):
- *"Apliquei 10 ml de Floxiclin e 15 ml de Analget no bezerro 14 do piquete 3 por pneumonia"*
- *"Comprei um frasco de 100 ml de Izoot B12 por 95 reais"*
- *"Pesei o bezerro 14 com 185 kg"*
- *"Movi o lote 2 para o piquete 5"*
- *"Quanto tem de Hepavet?"*
- *"Qual a dose de Pirosan pra 300 kg?"*
- *"Quais animais estão em carência?"*
