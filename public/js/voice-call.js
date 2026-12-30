import { api } from "./api.js";

const LIVE_WS_BASE =
  "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained";

const VOICE_TOOLS = [
  {
    functionDeclarations: [
      {
        name: "consultar_estoque",
        description: "Consulta o estoque atual de medicamentos da fazenda em mL (todos ou filtrando por nome).",
        parameters: {
          type: "OBJECT",
          properties: {
            nome: { type: "STRING", description: "Nome opcional do medicamento para filtrar." },
          },
        },
      },
      {
        name: "lista_compras",
        description: "Retorna a lista inteligente de reposição (o que está no vermelho, vencendo ou faltando comprar) e gastos do mês.",
        parameters: { type: "OBJECT", properties: {} },
      },
      {
        name: "consultar_rebanho",
        description: "Consulta animais cadastrados, lotes, piquetes e pesos atuais.",
        parameters: {
          type: "OBJECT",
          properties: {
            busca: { type: "STRING", description: "Brinco, nome ou lote opcional para filtrar." },
          },
        },
      },
      {
        name: "consultar_agenda",
        description: "Consulta pendências de hoje e dos próximos 7 dias: doses atrasadas, carências ativas, vacinas e alertas.",
        parameters: { type: "OBJECT", properties: {} },
      },
      {
        name: "calcular_dose",
        description: "Calcula a dose exata em mL de um medicamento pela bula para o peso (kg) ou animal informado.",
        parameters: {
          type: "OBJECT",
          properties: {
            medicamento: { type: "STRING", description: "Nome do medicamento (ex: Floxiclin, Pirosan, Tormicina LA)." },
            peso_kg: { type: "NUMBER", description: "Peso do bovino em kg." },
            animal: { type: "STRING", description: "Brinco ou nome do animal opcional." },
          },
          required: ["medicamento"],
        },
      },
      {
        name: "aplicar_medicacao",
        description: "Registra aplicação de medicamento e dá baixa no estoque da fazenda.",
        parameters: {
          type: "OBJECT",
          properties: {
            medicamento: { type: "STRING", description: "Nome do medicamento." },
            dose_ml: { type: "NUMBER", description: "Volume aplicado em mL." },
            animal: { type: "STRING", description: "Brinco ou nome do animal." },
            doenca: { type: "STRING", description: "Motivo ou doença (ex: Pneumonia, TPB)." },
          },
          required: ["medicamento", "dose_ml"],
        },
      },
      {
        name: "repor_estoque",
        description: "Registra compra ou reposição de frasco no estoque.",
        parameters: {
          type: "OBJECT",
          properties: {
            medicamento: { type: "STRING", description: "Nome do medicamento." },
            ml_adicionados: { type: "NUMBER", description: "Volume em mL comprado/adicionado." },
            preco_brl: { type: "NUMBER", description: "Preço pago em reais (opcional)." },
          },
          required: ["medicamento", "ml_adicionados"],
        },
      },
      {
        name: "registrar_pesagem",
        description: "Registra pesagem em kg de um animal ou lote.",
        parameters: {
          type: "OBJECT",
          properties: {
            animal: { type: "STRING", description: "Brinco ou nome do animal." },
            lote: { type: "STRING", description: "Nome do lote (se pesagem de lote)." },
            peso_kg: { type: "NUMBER", description: "Peso em kg." },
          },
          required: ["peso_kg"],
        },
      },
    ],
  },
];

function downsampleTo16k(float32, inputSampleRate) {
  if (inputSampleRate === 16000) return float32;
  const ratio = inputSampleRate / 16000;
  const newLength = Math.floor(float32.length / ratio);
  const out = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(float32.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += float32[j];
      count++;
    }
    out[i] = count > 0 ? sum / count : 0;
  }
  return out;
}

function floatToPcm16Base64(float32) {
  const bytes = new Uint8Array(float32.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function pcm16Base64ToFloat32(base64) {
  const bin = atob(base64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
  const view = new DataView(bytes.buffer);
  const samples = Math.floor(len / 2);
  const out = new Float32Array(samples);
  for (let i = 0; i < samples; i++) {
    out[i] = view.getInt16(i * 2, true) / 32768;
  }
  return out;
}

export function createVoiceCallController({ refreshAfterMutation, showToast }) {
  let ws = null;
  let mediaStream = null;
  let inputCtx = null;
  let outputCtx = null;
  let processor = null;
  let activeSources = [];
  let nextPlayTime = 0;
  let isActive = false;
  let isMuted = false;
  let timerInterval = null;
  let callStartedAt = 0;
  let fallbackHistory = [];
  let isRecordingTurn = false;
  let mediaRecorder = null;
  let recordedChunks = [];

  const setStatus = (text, orbState = "") => {
    const st = document.getElementById("voiceStatusText");
    const orb = document.getElementById("voiceOrb");
    if (st) st.textContent = text;
    if (orb) {
      orb.className = `voice-orb${orbState ? ` ${orbState}` : ""}`;
    }
  };

  const appendTranscript = (cls, text) => {
    const box = document.getElementById("voiceTranscript");
    if (!box || !text) return;
    const div = document.createElement("div");
    div.className = cls;
    div.textContent = text;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  };

  const updateControls = ({ active, fallback = false }) => {
    const startBtn = document.getElementById("btnStartVoiceCall");
    const muteBtn = document.getElementById("btnMuteVoiceCall");
    const endBtn = document.getElementById("btnEndVoiceCall");
    const pttBtn = document.getElementById("btnPushToTalk");
    if (startBtn) startBtn.style.display = active ? "none" : "";
    if (muteBtn) muteBtn.style.display = active && !fallback ? "" : "none";
    if (endBtn) endBtn.style.display = active ? "" : "none";
    if (pttBtn) pttBtn.style.display = fallback ? "" : "none";
  };

  const stopPlaybackQueue = () => {
    for (const src of activeSources) {
      try {
        src.stop();
      } catch {
        // ignora
      }
    }
    activeSources = [];
    if (outputCtx) nextPlayTime = outputCtx.currentTime;
  };

  const enqueuePcm24kAudio = (base64Pcm) => {
    if (!outputCtx) return;
    if (outputCtx.state === "suspended") outputCtx.resume().catch(() => {});
    const float32 = pcm16Base64ToFloat32(base64Pcm);
    if (!float32.length) return;
    const buffer = outputCtx.createBuffer(1, float32.length, 24000);
    buffer.copyToChannel(float32, 0);
    const src = outputCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(outputCtx.destination);

    const now = outputCtx.currentTime;
    if (nextPlayTime < now + 0.02) nextPlayTime = now + 0.02;
    src.start(nextPlayTime);
    nextPlayTime += buffer.duration;
    activeSources.push(src);
    setStatus("Assistente falando...", "speaking");

    src.onended = () => {
      activeSources = activeSources.filter((s) => s !== src);
      if (activeSources.length === 0 && isActive) {
        setStatus(isMuted ? "Microfone mutado" : "Ouvindo você...", isMuted ? "muted" : "listening");
      }
    };
  };

  async function executeToolCall(fnCall) {
    const name = fnCall.name;
    const args = fnCall.args || {};
    appendTranscript("voice-msg-tool", `⚙️ ${name.replace(/_/g, " ")}...`);
    try {
      if (name === "consultar_estoque") {
        const res = await api.getMeds();
        const q = String(args.nome || "").toLowerCase().trim();
        const list = (res.meds || []).filter((m) => !q || m.name.toLowerCase().includes(q));
        return {
          total: list.length,
          medicamentos: list.map((m) => ({
            nome: m.name,
            atual_ml: m.current,
            frasco_ml: m.capacity,
            minimo_ml: m.minStockMl,
            validade: m.expiresAt,
          })),
        };
      }
      if (name === "lista_compras") {
        const rep = await api.getFinance();
        return {
          mes: rep.month,
          resumo: rep.summary,
          comprar: rep.shoppingList || [],
        };
      }
      if (name === "consultar_rebanho") {
        const herd = await api.getHerd();
        const q = String(args.busca || "").toLowerCase().trim();
        const animals = (herd.animals || []).filter(
          (a) => !q || `${a.tagCode} ${a.name} ${a.category}`.toLowerCase().includes(q)
        );
        return {
          total_animais: animals.length,
          animais: animals.slice(0, 30).map((a) => ({
            brinco: a.tagCode,
            nome: a.name,
            sexo: a.sex,
            categoria: a.category,
            peso_kg: a.lastWeightKg,
            prenhe: a.isPregnant,
          })),
          lotes: (herd.lots || []).map((l) => ({ nome: l.name, cabecas: l.headCount, peso_medio: l.avgWeightKg })),
        };
      }
      if (name === "consultar_agenda") {
        const ag = await api.getAgenda(7);
        return {
          contagens: ag.counts,
          doses_atrasadas: ag.overdueDoses || [],
          carencias_ativas: ag.activeWithdrawals || [],
          estoque_vermelho: (ag.lowStockMeds || []).map((m) => `${m.name}: ${m.current} ml`),
          sanitario_atrasado: ag.overdueSanitary || [],
        };
      }
      if (name === "calcular_dose") {
        return await api.calcDose(args.medicamento, Number(args.peso_kg) || 0, args.animal || "");
      }
      if (name === "aplicar_medicacao") {
        const res = await api.applyMeds({
          items: [{ medicationName: args.medicamento, doseMl: Number(args.dose_ml) || 0 }],
          animalTag: args.animal || undefined,
          disease: args.doenca || "Aplicação por voz",
          source: "web",
        });
        refreshAfterMutation(["meds", "movements", "treatments", "agenda", "finance"]).catch(() => {});
        return { ok: true, movimentos: res.movements, alertas: res.alerts, custo_brl: res.totalCostBrl };
      }
      if (name === "repor_estoque") {
        const res = await api.restockMed({
          medicationName: args.medicamento,
          addMl: Number(args.ml_adicionados) || 0,
          bottlePriceBrl: Number(args.preco_brl) || undefined,
          source: "web",
        });
        refreshAfterMutation(["meds", "movements", "agenda", "finance"]).catch(() => {});
        return { ok: true, novo_saldo_ml: res.med?.current, nome: res.med?.name };
      }
      if (name === "registrar_pesagem") {
        const res = await api.recordWeighing({
          animalTag: args.animal || undefined,
          lotName: args.lote || undefined,
          weightKg: Number(args.peso_kg) || 0,
          source: "web",
        });
        refreshAfterMutation(["herd"]).catch(() => {});
        return { ok: true, pesagem: res.weighing };
      }
      return { erro: `Ferramenta desconhecida: ${name}` };
    } catch (err) {
      return { erro: err.message || "Falha ao consultar sistema." };
    }
  }

  const startTimer = () => {
    callStartedAt = Date.now();
    const el = document.getElementById("voiceCallTimer");
    if (el) el.textContent = "00:00";
    timerInterval = setInterval(() => {
      const secs = Math.floor((Date.now() - callStartedAt) / 1000);
      const mm = String(Math.floor(secs / 60)).padStart(2, "0");
      const ss = String(secs % 60).padStart(2, "0");
      if (el) el.textContent = `${mm}:${ss}`;
    }, 1000);
  };

  const cleanup = () => {
    isActive = false;
    isMuted = false;
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    stopPlaybackQueue();
    if (processor) {
      try {
        processor.disconnect();
      } catch {
        // ignora
      }
      processor = null;
    }
    if (mediaStream) {
      mediaStream.getTracks().forEach((t) => t.stop());
      mediaStream = null;
    }
    if (inputCtx) {
      inputCtx.close().catch(() => {});
      inputCtx = null;
    }
    if (outputCtx) {
      outputCtx.close().catch(() => {});
      outputCtx = null;
    }
    if (ws) {
      try {
        ws.close();
      } catch {
        // ignora
      }
      ws = null;
    }
    updateControls({ active: false, fallback: false });
  };

  const startLiveSession = async (tokenData, modelToUse) => {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(`${LIVE_WS_BASE}?access_token=${encodeURIComponent(tokenData.token)}`);
      ws = socket;
      let setupDone = false;

      const setupTimeout = setTimeout(() => {
        if (!setupDone) {
          socket.close();
          reject(new Error("Tempo esgotado ao conectar ligação ao vivo."));
        }
      }, 9000);

      socket.addEventListener("open", () => {
        socket.send(
          JSON.stringify({
            setup: {
              model: modelToUse,
              generationConfig: {
                responseModalities: ["AUDIO"],
              },
              systemInstruction: {
                parts: [{ text: tokenData.systemInstruction }],
              },
              tools: VOICE_TOOLS,
              outputAudioTranscription: {},
              inputAudioTranscription: {},
            },
          })
        );
      });

      socket.addEventListener("message", async (ev) => {
        let msg;
        try {
          const text = typeof ev.data === "string" ? ev.data : await ev.data.text();
          msg = JSON.parse(text);
        } catch {
          return;
        }

        if (msg.setupComplete && !setupDone) {
          setupDone = true;
          clearTimeout(setupTimeout);
          resolve(socket);
          return;
        }

        // Barge-in (usuário interrompeu a fala da IA)
        if (msg.serverContent?.interrupted) {
          stopPlaybackQueue();
        }

        // Transcrições em tempo real
        const inTxt = msg.serverContent?.inputTranscription?.text;
        if (inTxt) appendTranscript("voice-msg-user", `Você: ${inTxt}`);
        const outTxt = msg.serverContent?.outputTranscription?.text;
        if (outTxt) appendTranscript("voice-msg-ai", `IA: ${outTxt}`);

        // Áudio PCM 24kHz da IA
        const parts = msg.serverContent?.modelTurn?.parts || [];
        for (const p of parts) {
          if (p.inlineData?.data) {
            enqueuePcm24kAudio(p.inlineData.data);
          }
          if (p.text) {
            appendTranscript("voice-msg-ai", `IA: ${p.text}`);
          }
        }

        // Function calling ao vivo
        const calls = msg.toolCall?.functionCalls || [];
        if (calls.length > 0 && socket.readyState === WebSocket.OPEN) {
          const functionResponses = [];
          for (const fc of calls) {
            const response = await executeToolCall(fc);
            functionResponses.push({
              id: fc.id,
              name: fc.name,
              response,
            });
          }
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ toolResponse: { functionResponses } }));
          }
        }
      });

      socket.addEventListener("error", () => {
        clearTimeout(setupTimeout);
        if (!setupDone) reject(new Error("Falha na conexão WebSocket da ligação ao vivo."));
      });

      socket.addEventListener("close", (ev) => {
        clearTimeout(setupTimeout);
        if (!setupDone) {
          reject(new Error(`Conexão encerrada (${ev.code}).`));
          return;
        }
        if (isActive) {
          cleanup();
          setStatus("Ligação encerrada.");
        }
      });
    });
  };

  const startCall = async () => {
    if (isActive) return;
    if (!navigator.onLine) {
      setStatus("Sem internet: a ligação de voz precisa de Wi-Fi ou 4G.");
      return;
    }

    const box = document.getElementById("voiceTranscript");
    if (box) box.innerHTML = "";

    setStatus("Pedindo acesso ao microfone...");
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch {
      setStatus("Permita o acesso ao microfone no navegador para ligar.");
      return;
    }

    setStatus("Conectando com a Fazenda IA...");
    try {
      const tokenData = await api.getVoiceToken();
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      outputCtx = new AudioCtx({ sampleRate: 24000 });
      if (outputCtx.state === "suspended") await outputCtx.resume();

      try {
        await startLiveSession(tokenData, tokenData.model);
      } catch {
        // Tenta modelo live reserva antes de cair para modo turno
        await startLiveSession(tokenData, tokenData.fallbackModel);
      }

      inputCtx = new AudioCtx();
      if (inputCtx.state === "suspended") await inputCtx.resume();
      const source = inputCtx.createMediaStreamSource(mediaStream);
      processor = inputCtx.createScriptProcessor(4096, 1, 1);
      const silentGain = inputCtx.createGain();
      silentGain.gain.value = 0;

      processor.onaudioprocess = (e) => {
        if (!isActive || isMuted || !ws || ws.readyState !== WebSocket.OPEN) return;
        const input = e.inputBuffer.getChannelData(0);
        const down = downsampleTo16k(input, inputCtx.sampleRate);
        const b64 = floatToPcm16Base64(down);
        ws.send(
          JSON.stringify({
            realtimeInput: {
              audio: {
                mimeType: "audio/pcm;rate=16000",
                data: b64,
              },
            },
          })
        );
      };

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(inputCtx.destination);

      isActive = true;
      updateControls({ active: true, fallback: false });
      startTimer();
      setStatus("Ligação ativa · Pode falar!", "listening");
      appendTranscript("voice-msg-tool", "📞 Conectado ao vivo! Pergunte o que comprar, doses ou peça para lançar algo.");
    } catch (err) {
      // Fallback automático para Modo Turno de Voz (gravação + síntese local)
      cleanup();
      updateControls({ active: true, fallback: true });
      setStatus("Modo Turno de Voz pronto (toque em Falar Turno)");
      appendTranscript(
        "voice-msg-tool",
        `Ligação ao vivo indisponível (${err.message || "rede"}). Usando modo Turno de Voz automático.`
      );
      showToast("Ativado modo Turno de Voz.");
    }
  };

  const togglePushToTalk = async () => {
    const btn = document.getElementById("btnPushToTalk");
    if (!isRecordingTurn) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        recordedChunks = [];
        mediaRecorder = new MediaRecorder(stream);
        mediaRecorder.ondataavailable = (e) => {
          if (e.data.size > 0) recordedChunks.push(e.data);
        };
        mediaRecorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(recordedChunks, { type: mediaRecorder.mimeType || "audio/webm" });
          setStatus("Consultando a fazenda...");
          try {
            const dataUrl = await new Promise((res, rej) => {
              const r = new FileReader();
              r.onload = () => res(String(r.result || ""));
              r.onerror = rej;
              r.readAsDataURL(blob);
            });
            const turn = await api.voiceTurn({
              audioBase64: dataUrl,
              mimeType: blob.type || "audio/webm",
              history: fallbackHistory,
            });
            const reply = turn.reply || "";
            fallbackHistory.push({ role: "ai", text: reply });
            appendTranscript("voice-msg-ai", `IA: ${reply}`);
            setStatus("Respondendo...", "speaking");
            if ("speechSynthesis" in window && reply) {
              window.speechSynthesis.cancel();
              const utt = new SpeechSynthesisUtterance(reply);
              utt.lang = "pt-BR";
              utt.onend = () => setStatus("Pronto · Toque em Falar Turno");
              window.speechSynthesis.speak(utt);
            } else {
              setStatus("Pronto · Toque em Falar Turno");
            }
          } catch (err) {
            setStatus(err.message || "Erro no turno de voz.");
          }
        };
        mediaRecorder.start();
        isRecordingTurn = true;
        if (btn) btn.textContent = "⏹️ Enviar Fala";
        setStatus("Gravando sua fala...", "listening");
      } catch {
        setStatus("Permita o microfone para falar.");
      }
    } else {
      isRecordingTurn = false;
      if (btn) btn.textContent = "🎙️ Falar Turno";
      if (mediaRecorder && mediaRecorder.state !== "inactive") mediaRecorder.stop();
    }
  };

  const endCall = () => {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    cleanup();
    setStatus("Ligação encerrada.");
    const el = document.getElementById("voiceCallTimer");
    if (el) el.textContent = "00:00";
  };

  const bind = () => {
    document.getElementById("btnStartVoiceCall")?.addEventListener("click", startCall);
    document.getElementById("btnEndVoiceCall")?.addEventListener("click", endCall);
    document.getElementById("btnCloseVoiceModal")?.addEventListener("click", endCall);
    document.getElementById("btnPushToTalk")?.addEventListener("click", togglePushToTalk);
    document.getElementById("btnMuteVoiceCall")?.addEventListener("click", () => {
      isMuted = !isMuted;
      const btn = document.getElementById("btnMuteVoiceCall");
      if (btn) btn.textContent = isMuted ? "🎙️ Ativar Mic" : "🔇 Mudo";
      setStatus(isMuted ? "Microfone mutado" : "Ouvindo você...", isMuted ? "muted" : "listening");
    });
  };

  return { bind, endCall };
}
