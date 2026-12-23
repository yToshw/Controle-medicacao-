import { escapeHtml, formatDateBr, formatDateTimeBr } from "../utils.js";

export function renderHerdView(state, actions) {
  const sub = state.herdSubTab || "animals";
  document.querySelectorAll(".herd-sub-tab").forEach((b) => {
    b.classList.toggle("active", b.dataset.sub === sub);
  });

  const panel = document.getElementById("herdContent");
  if (!panel) return;

  const animals = state.animals || [];
  const lots = state.lots || [];
  const paddocks = state.paddocks || [];
  const weighings = state.weighings || [];
  const lotMap = new Map(lots.map((l) => [l.id, l]));
  const padMap = new Map(paddocks.map((p) => [p.id, p]));
  const withdrawalByAnimal = new Set(
    (state.withdrawals || []).map((w) => w.animalId).filter(Boolean)
  );

  const elTotal = document.getElementById("herdTotal");
  const elMales = document.getElementById("herdMales");
  const elFemales = document.getElementById("herdFemales");
  const elWd = document.getElementById("herdWithdrawals");
  if (elTotal) elTotal.textContent = String(animals.length);
  if (elMales) elMales.textContent = String(animals.filter((a) => a.sex === "M").length);
  if (elFemales) elFemales.textContent = String(animals.filter((a) => a.sex === "F").length);
  if (elWd) elWd.textContent = String(withdrawalByAnimal.size);

  if (sub === "animals") {
    const q = (state.herdSearch || "").toLowerCase();
    const filtered = animals.filter((a) => {
      if (!q) return true;
      const lotName = a.lotId ? lotMap.get(a.lotId)?.name || "" : "";
      const hay = `${a.tagCode} ${a.name} ${a.category} ${lotName}`.toLowerCase();
      return hay.includes(q);
    });

    if (filtered.length === 0) {
      panel.innerHTML = `<div class="empty-state">Nenhum animal cadastrado ainda. Clique em <strong>+ Novo Animal</strong> acima.</div>`;
      return;
    }

    panel.innerHTML = `<div class="card-list">${filtered
      .map((a) => {
        const lotName = a.lotId ? lotMap.get(a.lotId)?.name || "-" : "-";
        const padName = a.paddockId ? padMap.get(a.paddockId)?.name || "-" : "-";
        const lastW = weighings.find((w) => w.animalId === a.id && w.gmdKgDay !== null);
        const gmdBadge = lastW
          ? `<span class="badge ${lastW.gmdKgDay >= 0.5 ? "ok" : "warn"}">GMD ${String(lastW.gmdKgDay).replace(".", ",")} kg/d</span>`
          : "";
        const pregBadge = a.isPregnant ? `<span class="badge warn">PRENHE</span>` : "";
        const carBadge = withdrawalByAnimal.has(a.id) ? `<span class="badge low">EM CARÊNCIA</span>` : "";
        const animalWeighs = weighings.filter((w) => w.animalId === a.id).slice(0, 5);
        const animalMovs = (state.movements || []).filter((m) => m.animalId === a.id && !m.reverted).slice(0, 5);

        return `
          <div class="data-card ${withdrawalByAnimal.has(a.id) ? "is-low" : a.isPregnant ? "is-warn" : "is-ok"}">
            <div class="med-top">
              <div class="med-name-wrap">
                <span class="med-name">Brinco ${escapeHtml(a.tagCode)}${a.name ? ` — ${escapeHtml(a.name)}` : ""}</span>
                ${pregBadge}${carBadge}${gmdBadge}
              </div>
              <div class="med-readout">
                <strong>${a.lastWeightKg > 0 ? `${a.lastWeightKg} kg` : "Sem peso"}</strong>
              </div>
            </div>
            <div class="med-meta-row">
              <span>Categoria: <strong>${escapeHtml(a.category || "-")}</strong></span>
              <span>Sexo: <strong>${escapeHtml(a.sex || "-")}</strong></span>
              <span>Lote: <strong>${escapeHtml(lotName)}</strong></span>
              <span>Piquete: <strong>${escapeHtml(padName)}</strong></span>
            </div>
            <div class="med-actions" style="justify-content:flex-start;">
              <button class="btn-sm btn-primary" data-hact="apply" data-id="${escapeHtml(a.id)}">Aplicar Remédio</button>
              <button class="btn-sm btn-ok" data-hact="weigh" data-id="${escapeHtml(a.id)}">Pesar</button>
              <button class="btn-sm" data-hact="toggle-hist" data-id="${escapeHtml(a.id)}">Ficha Clínica</button>
              <button class="btn-sm" data-hact="edit-animal" data-id="${escapeHtml(a.id)}">Editar</button>
              <button class="btn-sm btn-danger" data-hact="del-animal" data-id="${escapeHtml(a.id)}">Excluir</button>
            </div>
            <div class="med-quick-bula" id="animal-hist-${escapeHtml(a.id)}">
              <div><strong>Últimas pesagens:</strong> ${animalWeighs.length ? animalWeighs.map((w) => `${w.weightKg} kg (${formatDateBr(w.weighedAt)}${w.gmdKgDay !== null ? `, GMD ${w.gmdKgDay}` : ""})`).join(" · ") : "Nenhuma"}</div>
              <div style="margin-top:6px;"><strong>Histórico clínico:</strong> ${animalMovs.length ? animalMovs.map((m) => `${m.medicationName} ${Math.abs(m.deltaMl)} ml (${m.diseaseReason || "-"}, ${formatDateTimeBr(m.occurredAt)})`).join(" · ") : "Nenhuma aplicação"}</div>
            </div>
          </div>
        `;
      })
      .join("")}</div>`;

    panel.querySelectorAll("button[data-hact]").forEach((btn) => {
      btn.addEventListener("click", () => {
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
              <button class="btn-sm btn-danger" data-lact="del" data-id="${escapeHtml(l.id)}">Excluir</button>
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
            <button class="btn-sm btn-danger" data-pact="del" data-id="${escapeHtml(p.id)}">Excluir</button>
          </div>
        </div>
      `;
    })
    .join("")}</div>`;

  panel.querySelectorAll("button[data-pact]").forEach((btn) => {
    btn.addEventListener("click", () => actions.deletePaddock(btn.dataset.id));
  });
}
