import {
  ageMonthsFromBirthDate,
  escapeHtml,
  formatAgeMonths,
  formatDateBr,
  formatDateTimeBr,
  todayIso,
} from "../utils.js";

function matchesAgeFilter(ageMonths, state) {
  const mode = state.herdAgeFilter || "";
  if (!mode) return true;
  if (mode === "none") return ageMonths === null;
  if (ageMonths === null) return false;
  if (mode === "0-3") return ageMonths >= 0 && ageMonths <= 3;
  if (mode === "4-8") return ageMonths >= 4 && ageMonths <= 8;
  if (mode === "9-12") return ageMonths >= 9 && ageMonths <= 12;
  if (mode === "13-24") return ageMonths >= 13 && ageMonths <= 24;
  if (mode === "25-36") return ageMonths >= 25 && ageMonths <= 36;
  if (mode === "37+") return ageMonths >= 37;
  if (mode === "custom") {
    const rawMin = String(state.herdAgeMin ?? "").trim();
    const rawMax = String(state.herdAgeMax ?? "").trim();
    const min = rawMin === "" ? null : Number(rawMin);
    const max = rawMax === "" ? null : Number(rawMax);
    if (min !== null && Number.isFinite(min) && ageMonths < min) return false;
    if (max !== null && Number.isFinite(max) && ageMonths > max) return false;
    return true;
  }
  return true;
}

function buildWeightSparklineSvg(weighings) {
  if (!weighings || weighings.length < 2) return "";
  const ordered = [...weighings].reverse(); // mais antiga -> mais recente
  const vals = ordered.map((w) => Number(w.weightKg) || 0);
  const minV = Math.min(...vals);
  const maxV = Math.max(...vals);
  const range = Math.max(1, maxV - minV);
  const width = 280;
  const height = 64;
  const padX = 12;
  const padY = 10;

  const pts = ordered.map((w, i) => {
    const x = padX + (i / (ordered.length - 1)) * (width - padX * 2);
    const y = height - padY - (((Number(w.weightKg) || 0) - minV) / range) * (height - padY * 2);
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, w };
  });

  const polyline = pts.map((p) => `${p.x},${p.y}`).join(" ");
  const deltaKg = Math.round((vals[vals.length - 1] - vals[0]) * 10) / 10;
  const circles = pts
    .map(
      (p) =>
        `<circle cx="${p.x}" cy="${p.y}" r="3.5" fill="var(--primary)"><title>${p.w.weightKg} kg (${formatDateBr(p.w.weighedAt)})</title></circle>`
    )
    .join("");

  return `
    <div class="weight-sparkline">
      <div style="display:flex;justify-content:space-between;font-size:0.74rem;color:var(--text-muted);margin-bottom:2px;">
        <span>Evolução de peso (${ordered.length} pesagens)</span>
        <strong>${deltaKg >= 0 ? "+" : ""}${String(deltaKg).replace(".", ",")} kg (${vals[0]} → ${vals[vals.length - 1]} kg)</strong>
      </div>
      <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-label="Gráfico de evolução de peso">
        <polyline fill="none" stroke="var(--primary)" stroke-width="2.5" points="${polyline}" />
        ${circles}
      </svg>
    </div>
  `;
}

export function buildSigenBrackets(selectedAnimals) {
  const buckets = {
    "0-12": { M: 0, F: 0, label: "0 a 12 m" },
    "13-24": { M: 0, F: 0, label: "13 a 24 m" },
    "25-36": { M: 0, F: 0, label: "25 a 36 m" },
    "36+": { M: 0, F: 0, label: "+36 m" },
  };
  for (const a of selectedAnimals) {
    const m = ageMonthsFromBirthDate(a.birthDate);
    const sex = a.sex === "F" ? "F" : "M";
    if (m === null || m <= 12) buckets["0-12"][sex]++;
    else if (m <= 24) buckets["13-24"][sex]++;
    else if (m <= 36) buckets["25-36"][sex]++;
    else buckets["36+"][sex]++;
  }
  return buckets;
}

export function buildEmbarqueWhatsappText(selectedAnimals, withdrawalMap) {
  const brackets = buildSigenBrackets(selectedAnimals);
  const males = selectedAnimals.filter((a) => a.sex === "M").length;
  const females = selectedAnimals.filter((a) => a.sex === "F").length;
  const weighed = selectedAnimals.filter((a) => a.lastWeightKg > 0);
  const totalKg = weighed.reduce((s, a) => s + a.lastWeightKg, 0);
  const blocked = selectedAnimals.filter((a) => withdrawalMap.has(a.id));

  const lines = [
    `*CHECKLIST DE EMBARQUE / GTA (${formatDateBr(todayIso())})*`,
    `Total: *${selectedAnimals.length} cabeça(s)* (${males} M · ${females} F)`,
  ];
  if (totalKg > 0) {
    const avg = Math.round(totalKg / weighed.length);
    const arrobas = (totalKg / 30).toFixed(1).replace(".", ",");
    lines.push(`Peso ref. (${weighed.length} pesados): *${totalKg} kg* (~${arrobas} @ est. · média ${avg} kg)`);
  }
  if (blocked.length > 0) {
    lines.push(
      `⚠️ *ATENÇÃO — EM CARÊNCIA DE ABATE (${blocked.length}):* ` +
        blocked
          .map((a) => `${a.tagCode} (até ${formatDateBr(withdrawalMap.get(a.id)?.slaughterWithdrawalUntil)})`)
          .join(", ")
    );
  }
  lines.push("");
  lines.push("*Faixas SIGEN+:*");
  for (const b of Object.values(brackets)) {
    if (b.M + b.F > 0) {
      lines.push(`• ${b.label}: ${b.M}M / ${b.F}F (total ${b.M + b.F})`);
    }
  }
  lines.push("");
  lines.push("*Brincos:*");
  selectedAnimals.forEach((a, i) => {
    const age = formatAgeMonths(ageMonthsFromBirthDate(a.birthDate));
    const w = a.lastWeightKg > 0 ? ` · ${a.lastWeightKg} kg` : "";
    lines.push(`${i + 1}. ${a.tagCode}${a.name ? ` (${a.name})` : ""} — ${a.sex || "-"} · ${age}${w}`);
  });
  return lines.join("\n");
}

function renderEmbarqueBar(state, animals, withdrawalMap, actions) {
  const bar = document.getElementById("embarqueBar");
  if (!bar) return;
  if (!state.embarqueMode) {
    bar.style.display = "none";
    return;
  }

  const selectedSet = state.embarqueSelectedIds || new Set();
  const selected = animals.filter((a) => selectedSet.has(a.id));
  const blocked = selected.filter((a) => withdrawalMap.has(a.id));
  const brackets = buildSigenBrackets(selected);
  const males = selected.filter((a) => a.sex === "M").length;
  const females = selected.filter((a) => a.sex === "F").length;
  const totalKg = selected.reduce((s, a) => s + (a.lastWeightKg || 0), 0);

  bar.style.display = "flex";
  bar.className = `embarque-bar${blocked.length > 0 ? " has-blocked" : ""}`;

  bar.innerHTML = `
    <div class="embarque-top">
      <div>
        <strong>📋 Modo Embarque / GTA:</strong>
        <span><strong>${selected.length}</strong> selecionado(s) (${males} M · ${females} F${totalKg > 0 ? ` · ${totalKg} kg / ~${(totalKg / 30).toFixed(1).replace(".", ",")} @` : ""})</span>
      </div>
      <div style="display:flex;gap:5px;flex-wrap:wrap;">
        <button type="button" class="btn-sm" id="btnEmbSelectFiltered">Marcar filtrados</button>
        <button type="button" class="btn-sm" id="btnEmbClear">Limpar</button>
        <button type="button" class="btn-sm btn-primary" id="btnEmbCopy" ${selected.length === 0 ? "disabled" : ""}>Copiar WhatsApp/GTA</button>
        <button type="button" class="btn-sm btn-ok" id="btnEmbExportJson" ${selected.length === 0 ? "disabled" : ""}>JSON p/ NF_Auto</button>
      </div>
    </div>
    ${
      blocked.length > 0
        ? `<div class="notice-bar danger" style="margin:0;">
            <strong>🚫 TRAVA DE CARÊNCIA DE ABATE:</strong> ${blocked
              .map(
                (a) =>
                  `Brinco <strong>${escapeHtml(a.tagCode)}</strong> liberado só em ${formatDateBr(withdrawalMap.get(a.id)?.slaughterWithdrawalUntil)}`
              )
              .join(" · ")}
          </div>`
        : ""
    }
    <div class="sigen-grid">
      ${Object.values(brackets)
        .map(
          (b) => `
          <div class="sigen-cell">
            <span>SIGEN+ ${b.label}</span>
            <strong>${b.M}M · ${b.F}F (${b.M + b.F})</strong>
          </div>
        `
        )
        .join("")}
    </div>
  `;

  bar.querySelector("#btnEmbSelectFiltered")?.addEventListener("click", () => actions.embarqueSelectVisible());
  bar.querySelector("#btnEmbClear")?.addEventListener("click", () => actions.embarqueClear());
  bar.querySelector("#btnEmbCopy")?.addEventListener("click", () => {
    const text = buildEmbarqueWhatsappText(selected, withdrawalMap);
    actions.copyText(text, "Resumo de embarque/GTA copiado!");
  });
  bar.querySelector("#btnEmbExportJson")?.addEventListener("click", () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      totalHeads: selected.length,
      males,
      females,
      totalWeightKg: totalKg,
      blockedByWithdrawal: blocked.map((a) => ({
        tagCode: a.tagCode,
        until: withdrawalMap.get(a.id)?.slaughterWithdrawalUntil || null,
      })),
      sigenBrackets: brackets,
      animals: selected.map((a) => ({
        id: a.id,
        tagCode: a.tagCode,
        name: a.name || "",
        sex: a.sex || "",
        category: a.category || "",
        ageMonths: ageMonthsFromBirthDate(a.birthDate),
        lastWeightKg: a.lastWeightKg || 0,
      })),
    };
    actions.downloadJson(payload, `embarque-gta-${todayIso()}.json`, "Arquivo JSON de embarque exportado!");
  });
}

export function renderHerdView(state, actions) {
  const sub = state.herdSubTab || "animals";
  document.querySelectorAll(".herd-sub-tab").forEach((b) => {
    b.classList.toggle("active", b.dataset.sub === sub);
  });

  const filterBar = document.getElementById("herdFilterBar");
  if (filterBar) filterBar.style.display = sub === "animals" ? "" : "none";

  const embBtn = document.getElementById("btnToggleEmbarque");
  if (embBtn) {
    embBtn.classList.toggle("btn-primary", Boolean(state.embarqueMode));
    embBtn.textContent = state.embarqueMode ? "✓ Sair do Embarque" : "📋 Embarque / GTA";
  }

  const panel = document.getElementById("herdContent");
  if (!panel) return;

  const animals = state.animals || [];
  const lots = state.lots || [];
  const paddocks = state.paddocks || [];
  const weighings = state.weighings || [];
  const lotMap = new Map(lots.map((l) => [l.id, l]));
  const padMap = new Map(paddocks.map((p) => [p.id, p]));
  const withdrawalMap = new Map();
  for (const w of state.withdrawals || []) {
    if (w.animalId) withdrawalMap.set(w.animalId, w);
  }

  // Atualiza selects de Lote e Piquete mantendo a seleção atual
  const lotSel = document.getElementById("herdLotFilter");
  if (lotSel) {
    const cur = state.herdLotFilter || "";
    lotSel.innerHTML =
      `<option value="">Todos os lotes</option><option value="__none">Sem lote</option>` +
      lots.map((l) => `<option value="${escapeHtml(l.id)}">${escapeHtml(l.name)}</option>`).join("");
    lotSel.value = cur;
  }
  const padSel = document.getElementById("herdPaddockFilter");
  if (padSel) {
    const cur = state.herdPaddockFilter || "";
    padSel.innerHTML =
      `<option value="">Todos os piquetes</option><option value="__none">Sem piquete</option>` +
      paddocks.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join("");
    padSel.value = cur;
  }

  const elTotal = document.getElementById("herdTotal");
  const elMales = document.getElementById("herdMales");
  const elFemales = document.getElementById("herdFemales");
  const elWd = document.getElementById("herdWithdrawals");
  if (elTotal) elTotal.textContent = String(animals.length);
  if (elMales) elMales.textContent = String(animals.filter((a) => a.sex === "M").length);
  if (elFemales) elFemales.textContent = String(animals.filter((a) => a.sex === "F").length);
  if (elWd) elWd.textContent = String(withdrawalMap.size);

  if (sub === "animals") {
    const q = (state.herdSearch || "").trim().toLowerCase();
    let filtered = animals.filter((a) => {
      const ageMonths = ageMonthsFromBirthDate(a.birthDate);
      if (!matchesAgeFilter(ageMonths, state)) return false;

      if (state.herdLotFilter === "__none" && a.lotId) return false;
      if (state.herdLotFilter && state.herdLotFilter !== "__none" && a.lotId !== state.herdLotFilter) return false;

      if (state.herdPaddockFilter === "__none" && a.paddockId) return false;
      if (state.herdPaddockFilter && state.herdPaddockFilter !== "__none" && a.paddockId !== state.herdPaddockFilter)
        return false;

      const sf = state.herdSexFilter || "";
      if (sf === "M" && a.sex !== "M") return false;
      if (sf === "F" && a.sex !== "F") return false;
      if (sf === "pregnant" && !a.isPregnant) return false;
      if (sf === "withdrawal" && !withdrawalMap.has(a.id)) return false;
      if (sf === "free" && withdrawalMap.has(a.id)) return false;

      if (!q) return true;
      const lotName = a.lotId ? lotMap.get(a.lotId)?.name || "" : "";
      const padName = a.paddockId ? padMap.get(a.paddockId)?.name || "" : "";
      const ageLabel = ageMonths !== null ? formatAgeMonths(ageMonths) : "";
      const ageExtra = ageMonths !== null ? `${ageMonths}m ${ageMonths} meses` : "";
      const hay = `${a.tagCode} ${a.name} ${a.category} ${lotName} ${padName} ${ageLabel} ${ageExtra}`.toLowerCase();
      return hay.includes(q);
    });

    const sortMode = state.herdSort || "default";
    if (sortMode === "age_desc") {
      filtered = [...filtered].sort(
        (a, b) => (ageMonthsFromBirthDate(b.birthDate) ?? -1) - (ageMonthsFromBirthDate(a.birthDate) ?? -1)
      );
    } else if (sortMode === "age_asc") {
      filtered = [...filtered].sort(
        (a, b) => (ageMonthsFromBirthDate(a.birthDate) ?? 9999) - (ageMonthsFromBirthDate(b.birthDate) ?? 9999)
      );
    } else if (sortMode === "weight_desc") {
      filtered = [...filtered].sort((a, b) => (b.lastWeightKg || 0) - (a.lastWeightKg || 0));
    } else if (sortMode === "tag_asc") {
      filtered = [...filtered].sort((a, b) => String(a.tagCode).localeCompare(String(b.tagCode), "pt-BR", { numeric: true }));
    }

    state.lastFilteredAnimalIds = filtered.map((a) => a.id);
    renderEmbarqueBar(state, animals, withdrawalMap, actions);

    if (filtered.length === 0) {
      const emptyMsg =
        animals.length === 0
          ? `Nenhum animal cadastrado ainda. Clique em <strong>+ Novo Animal</strong> acima.`
          : `Nenhum animal encontrado para os filtros atuais.`;
      panel.innerHTML = `<div class="empty-state">${emptyMsg}</div>`;
      return;
    }

    const selectedSet = state.embarqueSelectedIds || new Set();

    panel.innerHTML = `<div class="card-list">${filtered
      .map((a) => {
        const lotName = a.lotId ? lotMap.get(a.lotId)?.name || "-" : "-";
        const padName = a.paddockId ? padMap.get(a.paddockId)?.name || "-" : "-";
        const ageMonths = ageMonthsFromBirthDate(a.birthDate);
        const ageLabel = formatAgeMonths(ageMonths);
        const lastW = weighings.find((w) => w.animalId === a.id && w.gmdKgDay !== null);
        const gmdBadge = lastW
          ? `<span class="badge ${lastW.gmdKgDay >= 0.5 ? "ok" : "warn"}">GMD ${String(lastW.gmdKgDay).replace(".", ",")} kg/d</span>`
          : "";
        const pregBadge = a.isPregnant ? `<span class="badge warn">PRENHE</span>` : "";
        const wd = withdrawalMap.get(a.id);
        const carBadge = wd
          ? `<span class="badge low">CARÊNCIA${wd.slaughterWithdrawalUntil ? ` até ${formatDateBr(wd.slaughterWithdrawalUntil)}` : ""}</span>`
          : "";
        const animalWeighs = weighings.filter((w) => w.animalId === a.id).slice(0, 8);
        const animalMovs = (state.movements || []).filter((m) => m.animalId === a.id && !m.reverted).slice(0, 5);
        const isChecked = state.embarqueMode && selectedSet.has(a.id);

        return `
          <div class="data-card ${wd ? "is-low" : a.isPregnant ? "is-warn" : "is-ok"}${isChecked ? " is-selected" : ""}">
            <div class="med-top">
              <div class="med-name-wrap">
                ${
                  state.embarqueMode
                    ? `<label class="embarque-check-label">
                        <input type="checkbox" data-emb-check="${escapeHtml(a.id)}" ${isChecked ? "checked" : ""}>
                        <span class="med-name">Brinco ${escapeHtml(a.tagCode)}${a.name ? ` — ${escapeHtml(a.name)}` : ""}</span>
                      </label>`
                    : `<span class="med-name">Brinco ${escapeHtml(a.tagCode)}${a.name ? ` — ${escapeHtml(a.name)}` : ""}</span>`
                }
                ${pregBadge}${carBadge}${gmdBadge}
              </div>
              <div class="med-readout">
                <strong>${a.lastWeightKg > 0 ? `${a.lastWeightKg} kg` : "Sem peso"}</strong>
              </div>
            </div>
            <div class="med-meta-row">
              <span>Categoria: <strong>${escapeHtml(a.category || "-")}</strong></span>
              <span>Sexo: <strong>${escapeHtml(a.sex || "-")}</strong></span>
              <span>Idade: <strong>${escapeHtml(ageLabel)}</strong></span>
              <span>Lote: <strong>${escapeHtml(lotName)}</strong></span>
              <span>Piquete: <strong>${escapeHtml(padName)}</strong></span>
            </div>
            <div class="med-actions" style="justify-content:flex-start;">
              <button class="btn-sm btn-primary" data-hact="apply" data-id="${escapeHtml(a.id)}">Aplicar</button>
              <button class="btn-sm btn-ok" data-hact="weigh" data-id="${escapeHtml(a.id)}">Pesar</button>
              <button class="btn-sm" data-hact="toggle-hist" data-id="${escapeHtml(a.id)}">Ficha Clínica</button>
              <details class="card-more">
                <summary aria-label="Mais opções">⋯</summary>
                <div class="card-more-menu">
                  <button type="button" data-hact="edit-animal" data-id="${escapeHtml(a.id)}">Editar animal</button>
                  <button type="button" class="btn-danger" data-hact="del-animal" data-id="${escapeHtml(a.id)}">Excluir</button>
                </div>
              </details>
            </div>
            <div class="med-quick-bula" id="animal-hist-${escapeHtml(a.id)}">
              <div><strong>Últimas pesagens:</strong> ${animalWeighs.length ? animalWeighs.map((w) => `${w.weightKg} kg (${formatDateBr(w.weighedAt)}${w.gmdKgDay !== null ? `, GMD ${w.gmdKgDay}` : ""})`).join(" · ") : "Nenhuma"}</div>
              ${buildWeightSparklineSvg(animalWeighs)}
              <div style="margin-top:6px;"><strong>Histórico clínico:</strong> ${animalMovs.length ? animalMovs.map((m) => `${m.medicationName} ${Math.abs(m.deltaMl)} ml (${m.diseaseReason || "-"}, ${formatDateTimeBr(m.occurredAt)})`).join(" · ") : "Nenhuma aplicação"}</div>
            </div>
          </div>
        `;
      })
      .join("")}</div>`;

    panel.querySelectorAll("input[data-emb-check]").forEach((chk) => {
      chk.addEventListener("change", () => actions.embarqueToggle(chk.dataset.embCheck, chk.checked));
    });

    panel.querySelectorAll("button[data-hact]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const details = btn.closest("details");
        if (details) details.open = false;
        const id = btn.dataset.id;
        const act = btn.dataset.hact;
        if (act === "apply") actions.openApplyModal([], { animalId: id });
        else if (act === "weigh") actions.openWeighModal({ animalId: id });
        else if (act === "toggle-hist") {
          const el = document.getElementById(`animal-hist-${id}`);
          if (el) el.classList.toggle("open");
        } else if (act === "edit-animal") actions.openAnimalModal(id);
        else if (act === "del-animal") actions.deleteAnimal(id);
      });
    });
    return;
  }

  const bar = document.getElementById("embarqueBar");
  if (bar) bar.style.display = "none";

  if (sub === "lots") {
    if (lots.length === 0) {
      panel.innerHTML = `<div class="empty-state">Nenhum lote cadastrado ainda. Clique em <strong>+ Novo Lote</strong> acima.</div>`;
      return;
    }

    panel.innerHTML = `<div class="card-list">${lots
      .map((l) => {
        const padName = l.paddockId ? padMap.get(l.paddockId)?.name || "-" : "Sem piquete";
        const linkedCount = animals.filter((a) => a.lotId === l.id).length;
        return `
          <div class="data-card is-info">
            <div class="med-top">
              <div class="med-name-wrap">
                <span class="med-name">${escapeHtml(l.name)}</span>
                ${l.category ? `<span class="badge">${escapeHtml(l.category)}</span>` : ""}
              </div>
              <div class="med-readout">
                <strong>${l.headCount || linkedCount} cab.</strong>
                <span class="med-capacity">· Médio: ${l.avgWeightKg > 0 ? `${l.avgWeightKg} kg` : "-"}</span>
              </div>
            </div>
            <div class="med-meta-row">
              <span>Piquete atual: <strong>${escapeHtml(padName)}</strong></span>
              ${l.note ? `<span>Obs: ${escapeHtml(l.note)}</span>` : ""}
            </div>
            <div class="med-actions" style="justify-content:flex-start;">
              <button class="btn-sm btn-primary" data-lact="move" data-id="${escapeHtml(l.id)}">Mover Piquete</button>
              <button class="btn-sm btn-ok" data-lact="weigh" data-id="${escapeHtml(l.id)}">Pesar Lote</button>
              <button class="btn-sm" data-lact="apply" data-id="${escapeHtml(l.id)}">Aplicar no Lote</button>
              <details class="card-more">
                <summary aria-label="Mais opções">⋯</summary>
                <div class="card-more-menu">
                  <button type="button" class="btn-danger" data-lact="del" data-id="${escapeHtml(l.id)}">Excluir lote</button>
                </div>
              </details>
            </div>
          </div>
        `;
      })
      .join("")}</div>`;

    panel.querySelectorAll("button[data-lact]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.id;
        const act = btn.dataset.lact;
        if (act === "move") actions.openMovePaddockModal(id);
        else if (act === "weigh") actions.openWeighModal({ lotId: id });
        else if (act === "apply") actions.openApplyModal([], { lotId: id });
        else if (act === "del") actions.deleteLot(id);
      });
    });
    return;
  }

  // Piquetes
  if (paddocks.length === 0) {
    panel.innerHTML = `<div class="empty-state">Nenhum piquete cadastrado ainda. Clique em <strong>+ Novo Piquete</strong> acima.</div>`;
    return;
  }

  panel.innerHTML = `<div class="card-list">${paddocks
    .map((p) => {
      const lotsHere = lots.filter((l) => l.paddockId === p.id);
      const headsHere = lotsHere.reduce((s, l) => s + (l.headCount || 0), 0);
      return `
        <div class="data-card is-ok">
          <div class="med-top">
            <div class="med-name-wrap">
              <span class="med-name">${escapeHtml(p.name)}</span>
              ${p.forageType ? `<span class="badge">${escapeHtml(p.forageType)}</span>` : ""}
            </div>
            <div class="med-readout">
              <strong>${p.areaHa > 0 ? `${p.areaHa} ha` : ""}</strong>
              <span class="med-capacity">Lotação: ${headsHere}/${p.capacityHeads || "-"}</span>
            </div>
          </div>
          <div class="med-meta-row">
            <span>Lotes presentes: <strong>${lotsHere.length ? lotsHere.map((l) => escapeHtml(l.name)).join(", ") : "Vazio (descanso)"}</strong></span>
          </div>
          <div class="med-actions" style="justify-content:flex-start;">
            <details class="card-more">
              <summary aria-label="Mais opções">⋯</summary>
              <div class="card-more-menu">
                <button type="button" class="btn-danger" data-pact="del" data-id="${escapeHtml(p.id)}">Excluir piquete</button>
              </div>
            </details>
          </div>
        </div>
      `;
    })
    .join("")}</div>`;

  panel.querySelectorAll("button[data-pact]").forEach((btn) => {
    btn.addEventListener("click", () => actions.deletePaddock(btn.dataset.id));
  });
}
