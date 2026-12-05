(() => {
  "use strict";

  const STORAGE_KEYS = {
    clients: "milkman_clients_v1",
    entries: "milkman_entries_v1",
    columns: "milkman_columns_v1",
  };

  const MONTH_NAMES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];

  const DEFAULT_COLUMNS = {
    day: true,
    shift: true,
    weight: true,
    fat: true,
    inout: true,
    final: true,
    amount: true,
  };

  const DEFAULT_CLIENTS = [
    {
      id: "client-1-mukesh",
      name: "1.MUKESH KUMAR AURANGABAD",
      rate: 56,
      fixed_fat: 60,
      ratio: 0.015,
      created_at: new Date().toISOString(),
    },
    {
      id: "client-3-jeetu",
      name: "3.JEETU AURANGABAD",
      rate: 55,
      fixed_fat: 65,
      ratio: 0.015,
      created_at: new Date().toISOString(),
    },
    {
      id: "client-11-rohit",
      name: "11.ROHIT AGWANA",
      rate: 60,
      fixed_fat: 65,
      ratio: 0.015,
      created_at: new Date().toISOString(),
    },
  ];

  // Sample Cycle 2 (Nov 2026) data for 1.MUKESH KUMAR AURANGABAD
  const DEMO_MUKESH_NOV_2026 = {
    "11-AM": { weight: "26.1", fat: "60" },
    "11-PM": { weight: "25", fat: "60" },
    "12-AM": { weight: "30", fat: "58" },
    "12-PM": { weight: "19.6", fat: "70" },
    "13-AM": { weight: "24", fat: "64" },
    "13-PM": { weight: "21.2", fat: "72" },
    "14-AM": { weight: "21", fat: "64" },
    "14-PM": { weight: "17", fat: "67" },
    "15-AM": { weight: "21", fat: "71" },
    "15-PM": { weight: "18.2", fat: "73" },
    "16-AM": { weight: "20", fat: "62" },
    "16-PM": { weight: "24.8", fat: "70" },
    "17-AM": { weight: "25.1", fat: "67" },
    "17-PM": { weight: "24", fat: "65" },
    "18-AM": { weight: "27", fat: "64" },
    "18-PM": { weight: "24", fat: "70" },
    "19-AM": { weight: "26.4", fat: "63" },
    "19-PM": { weight: "23.1", fat: "65" },
    "20-AM": { weight: "27.5", fat: "67" },
    "20-PM": { weight: "22.5", fat: "65" },
  };

  // Application State
  const now = new Date();
  const state = {
    clients: [],
    entries: {},
    columns: { ...DEFAULT_COLUMNS },
    activeClientId: null,
    selectedYear: now.getFullYear(),
    selectedMonth: now.getMonth(), // 0-indexed
    selectedCycle: 2, // 1, 2, or 3
    searchQuery: "",
    calcDebounceTimer: null,
    calcAbortController: null,
    entriesSaveTimer: null,
    entriesFetchController: null,
  };

  // DOM References
  const el = {
    clientsView: document.getElementById("clients-view"),
    reportView: document.getElementById("report-view"),
    clientsGrid: document.getElementById("clients-grid"),
    clientsEmpty: document.getElementById("clients-empty"),
    clientSearchInput: document.getElementById("client-search-input"),

    addClientBtn: document.getElementById("add-client-btn"),
    emptyAddClientBtn: document.getElementById("empty-add-client-btn"),
    loadDemoBtn: document.getElementById("load-demo-btn"),

    backToClientsBtn: document.getElementById("back-to-clients-btn"),
    headerClientName: document.getElementById("header-client-name"),
    headerClientMeta: document.getElementById("header-client-meta"),
    editActiveClientBtn: document.getElementById("edit-active-client-btn"),

    columnsBtn: document.getElementById("columns-btn"),
    columnsMenu: document.getElementById("columns-menu"),
    exportPdfBtn: document.getElementById("export-pdf-btn"),

    prevMonthBtn: document.getElementById("prev-month-btn"),
    nextMonthBtn: document.getElementById("next-month-btn"),
    currentMonthLabel: document.getElementById("current-month-label"),
    cycleTabs: document.querySelectorAll(".cycle-tab"),

    sumTotalWeight: document.getElementById("sum-total-weight"),
    sumInOutWt: document.getElementById("sum-in-out-wt"),
    sumFinalWeight: document.getElementById("sum-final-weight"),
    sumTotalAmount: document.getElementById("sum-total-amount"),

    reportMainTitle: document.getElementById("report-main-title"),
    reportSubtitle: document.getElementById("report-subtitle"),
    reportTable: document.getElementById("report-table"),
    reportTbody: document.getElementById("report-tbody"),

    footTotalWeight: document.getElementById("foot-total-weight"),
    footInOutWt: document.getElementById("foot-in-out-wt"),
    footFinalWeight: document.getElementById("foot-final-weight"),
    footTotalAmount: document.getElementById("foot-total-amount"),

    clearCycleBtn: document.getElementById("clear-cycle-btn"),

    clientModal: document.getElementById("client-modal"),
    modalTitle: document.getElementById("modal-title"),
    closeModalBtn: document.getElementById("close-modal-btn"),
    cancelModalBtn: document.getElementById("cancel-modal-btn"),
    clientForm: document.getElementById("client-form"),
    clientIdField: document.getElementById("client-id-field"),
    clientNameInput: document.getElementById("client-name-input"),
    clientRateInput: document.getElementById("client-rate-input"),
    clientFatInput: document.getElementById("client-fat-input"),
  };

  // -------------------------------------------------------------------------
  // Persistence Helpers
  // -------------------------------------------------------------------------

  function loadLocalState() {
    try {
      const rawClients = localStorage.getItem(STORAGE_KEYS.clients);
      state.clients = rawClients ? JSON.parse(rawClients) : [...DEFAULT_CLIENTS];
      if (!rawClients) {
        saveClientsToLocal();
      }
    } catch {
      state.clients = [...DEFAULT_CLIENTS];
    }

    try {
      const rawEntries = localStorage.getItem(STORAGE_KEYS.entries);
      state.entries = rawEntries ? JSON.parse(rawEntries) : {};
    } catch {
      state.entries = {};
    }

    try {
      const rawCols = localStorage.getItem(STORAGE_KEYS.columns);
      if (rawCols) {
        state.columns = { ...DEFAULT_COLUMNS, ...JSON.parse(rawCols) };
      }
    } catch {
      state.columns = { ...DEFAULT_COLUMNS };
    }
  }

  function saveClientsToLocal() {
    localStorage.setItem(STORAGE_KEYS.clients, JSON.stringify(state.clients));
  }

  function saveEntriesToLocal() {
    localStorage.setItem(STORAGE_KEYS.entries, JSON.stringify(state.entries));
  }

  function saveColumnsToLocal() {
    localStorage.setItem(STORAGE_KEYS.columns, JSON.stringify(state.columns));
  }

  // -------------------------------------------------------------------------
  // Date, Cycle & Formatting Helpers
  // -------------------------------------------------------------------------

  function getDaysInMonth(year, monthIndex) {
    return new Date(year, monthIndex + 1, 0).getDate();
  }

  function getMonthKey(year, monthIndex) {
    return `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
  }

  function getMonthLabel(year, monthIndex) {
    return `${MONTH_NAMES[monthIndex]} ${year}`;
  }

  function getCycleRange(year, monthIndex, cycle) {
    const daysInMonth = getDaysInMonth(year, monthIndex);
    if (cycle === 1) return { start: 1, end: 10, label: "Cycle 1 (1–10)" };
    if (cycle === 2) return { start: 11, end: 20, label: "Cycle 2 (11–20)" };
    return { start: 21, end: daysInMonth, label: `Cycle 3 (21–${daysInMonth})` };
  }

  function normalizeZero(val) {
    return Object.is(val, -0) || Math.abs(val) < 0.005 ? 0 : val;
  }

  function formatDisplay(val) {
    const rounded = Math.round((val + Number.EPSILON) * 100) / 100;
    return normalizeZero(rounded).toFixed(2);
  }

  function formatSigned(val) {
    const rounded = Math.round((val + Number.EPSILON) * 100) / 100;
    const clean = normalizeZero(rounded);
    return clean >= 0 ? `+${clean.toFixed(2)}` : clean.toFixed(2);
  }

  function formatCurrency(val) {
    return `₹ ${formatDisplay(val)}`;
  }

  function parseNullableNumber(raw) {
    if (raw === null || raw === undefined) return null;
    const trimmed = String(raw).trim();
    if (trimmed === "") return null;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0) return null;
    return parsed;
  }

  // -------------------------------------------------------------------------
  // API Helpers (with graceful offline / cold-start handling)
  // -------------------------------------------------------------------------

  async function syncClientsWithBackend() {
    try {
      const res = await fetch("/api/clients");
      if (!res.ok) return;
      const serverClients = await res.json();
      if (Array.isArray(serverClients)) {
        state.clients = serverClients;
        saveClientsToLocal();
        renderClientsDirectory();
        if (state.activeClientId && !el.reportView.classList.contains("hidden")) {
          if (getActiveClient()) {
            renderReportHeaderAndMeta();
            triggerCycleCalculation();
          } else {
            state.activeClientId = null;
            showClientsView();
          }
        }
      }
    } catch {
      // Offline fallback uses localStorage seamlessly
    }
  }

  async function pushMonthEntries(clientId, monthKey) {
    try {
      const shifts = (state.entries[clientId] && state.entries[clientId][monthKey]) || {};
      await fetch(`/api/entries/${encodeURIComponent(clientId)}/${encodeURIComponent(monthKey)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shifts }),
      });
    } catch {
      // localStorage already updated
    }
  }

  function scheduleEntriesSave(clientId, monthKey) {
    if (state.entriesSaveTimer) {
      clearTimeout(state.entriesSaveTimer);
    }
    state.entriesSaveTimer = setTimeout(() => {
      pushMonthEntries(clientId, monthKey);
    }, 350);
  }

  async function syncMonthEntriesFromBackend(clientId, year, monthIndex) {
    const monthKey = getMonthKey(year, monthIndex);
    if (state.entriesFetchController) {
      state.entriesFetchController.abort();
    }
    state.entriesFetchController = new AbortController();

    try {
      const res = await fetch(
        `/api/entries/${encodeURIComponent(clientId)}/${encodeURIComponent(monthKey)}`,
        { signal: state.entriesFetchController.signal }
      );
      if (!res.ok) return;
      const data = await res.json();

      // Only apply if user is still viewing the same client & month and not actively typing
      const stillSameView =
        state.activeClientId === clientId &&
        state.selectedYear === year &&
        state.selectedMonth === monthIndex &&
        !el.reportView.classList.contains("hidden");
      const userIsTyping =
        document.activeElement && el.reportTbody.contains(document.activeElement);

      if (!stillSameView || userIsTyping) return;

      const serverShifts = data.shifts || {};
      const localShifts = getClientMonthEntries(clientId, year, monthIndex);
      if (JSON.stringify(serverShifts) !== JSON.stringify(localShifts)) {
        state.entries[clientId][monthKey] = serverShifts;
        saveEntriesToLocal();
        buildCycleTableRows();
        triggerCycleCalculation();
      }
    } catch (err) {
      if (err.name === "AbortError") return;
      // Offline fallback uses localStorage seamlessly
    }
  }

  async function pushClientUpsert(client) {
    try {
      await fetch("/api/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(client),
      });
    } catch {
      // localStorage already updated
    }
  }

  async function pushClientDelete(clientId) {
    try {
      await fetch(`/api/clients/${encodeURIComponent(clientId)}`, {
        method: "DELETE",
      });
    } catch {
      // localStorage already updated
    }
  }

  // -------------------------------------------------------------------------
  // Client Management & Directory Rendering
  // -------------------------------------------------------------------------

  function getActiveClient() {
    return state.clients.find((c) => c.id === state.activeClientId) || null;
  }

  function getClientMonthEntries(clientId, year, monthIndex) {
    const monthKey = getMonthKey(year, monthIndex);
    if (!state.entries[clientId]) state.entries[clientId] = {};
    if (!state.entries[clientId][monthKey]) state.entries[clientId][monthKey] = {};
    return state.entries[clientId][monthKey];
  }

  function renderClientsDirectory() {
    const query = state.searchQuery.trim().toLowerCase();
    const filtered = state.clients.filter((c) => c.name.toLowerCase().includes(query));

    el.clientsGrid.innerHTML = "";

    if (filtered.length === 0) {
      el.clientsEmpty.classList.remove("hidden");
      return;
    }

    el.clientsEmpty.classList.add("hidden");

    for (const client of filtered) {
      const card = document.createElement("article");
      card.className = "client-card";
      card.tabIndex = 0;

      card.innerHTML = `
        <div class="client-card-top">
          <h3 class="client-card-title"></h3>
          <div class="client-card-actions">
            <button type="button" class="card-action-btn edit" title="Edit client">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 20h9"/>
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>
              </svg>
            </button>
            <button type="button" class="card-action-btn delete" title="Delete client">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                <path d="M10 11v6"/>
                <path d="M14 11v6"/>
              </svg>
            </button>
          </div>
        </div>
        <div class="client-card-badges">
          <span class="meta-chip">Rate: ₹${client.rate}</span>
          <span class="meta-chip">Fixed Fat: ${client.fixed_fat}</span>
        </div>
        <div class="client-card-footer">
          <span>10-Day AM/PM Ledger</span>
          <span class="open-sheet-link">Open Report →</span>
        </div>
      `;

      card.querySelector(".client-card-title").textContent = client.name;

      card.addEventListener("click", (evt) => {
        if (evt.target.closest(".edit")) {
          evt.stopPropagation();
          openClientModal(client);
          return;
        }
        if (evt.target.closest(".delete")) {
          evt.stopPropagation();
          handleDeleteClient(client);
          return;
        }
        openClientReport(client.id);
      });

      card.addEventListener("keydown", (evt) => {
        if (evt.key === "Enter" || evt.key === " ") {
          evt.preventDefault();
          openClientReport(client.id);
        }
      });

      el.clientsGrid.appendChild(card);
    }
  }

  function openClientModal(client = null) {
    if (client) {
      el.modalTitle.textContent = "Edit Client";
      el.clientIdField.value = client.id;
      el.clientNameInput.value = client.name;
      el.clientRateInput.value = client.rate;
      el.clientFatInput.value = client.fixed_fat;
    } else {
      el.modalTitle.textContent = "Add New Client";
      el.clientIdField.value = "";
      el.clientNameInput.value = "";
      el.clientRateInput.value = "";
      el.clientFatInput.value = "60";
    }
    el.clientModal.classList.remove("hidden");
    setTimeout(() => el.clientNameInput.focus(), 20);
  }

  function closeClientModal() {
    el.clientModal.classList.add("hidden");
  }

  async function handleSaveClient(evt) {
    evt.preventDefault();
    const existingId = el.clientIdField.value.trim();
    const name = el.clientNameInput.value.trim();
    const rate = Number(el.clientRateInput.value);
    const fixedFat = Number(el.clientFatInput.value);

    if (!name || !Number.isFinite(rate) || rate <= 0 || !Number.isFinite(fixedFat) || fixedFat <= 0) {
      return;
    }

    if (existingId) {
      const idx = state.clients.findIndex((c) => c.id === existingId);
      if (idx !== -1) {
        const updated = {
          ...state.clients[idx],
          name,
          rate,
          fixed_fat: fixedFat,
        };
        state.clients[idx] = updated;
        saveClientsToLocal();
        closeClientModal();
        renderClientsDirectory();
        if (state.activeClientId === existingId && !el.reportView.classList.contains("hidden")) {
          renderReportHeaderAndMeta();
          triggerCycleCalculation();
        }
        await pushClientUpsert(updated);
      }
      return;
    }

    const newClient = {
      id: `client-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      rate,
      fixed_fat: fixedFat,
      created_at: new Date().toISOString(),
    };

    state.clients.push(newClient);
    saveClientsToLocal();
    closeClientModal();
    renderClientsDirectory();
    await pushClientUpsert(newClient);
    openClientReport(newClient.id);
  }

  async function handleDeleteClient(client) {
    const confirmed = window.confirm(`Delete client "${client.name}" and all recorded milk entries?`);
    if (!confirmed) return;

    state.clients = state.clients.filter((c) => c.id !== client.id);
    delete state.entries[client.id];
    saveClientsToLocal();
    saveEntriesToLocal();

    if (state.activeClientId === client.id) {
      state.activeClientId = null;
      showClientsView();
    } else {
      renderClientsDirectory();
    }

    await pushClientDelete(client.id);
  }

  // -------------------------------------------------------------------------
  // View Switching
  // -------------------------------------------------------------------------

  function showClientsView() {
    el.reportView.classList.add("hidden");
    el.clientsView.classList.remove("hidden");
    renderClientsDirectory();
  }

  function openClientReport(clientId) {
    state.activeClientId = clientId;
    el.clientsView.classList.add("hidden");
    el.reportView.classList.remove("hidden");
    renderReportSheet();
  }

  // -------------------------------------------------------------------------
  // Milk Report Sheet Rendering & Calculation
  // -------------------------------------------------------------------------

  function renderReportHeaderAndMeta() {
    const client = getActiveClient();
    if (!client) return;

    const monthLabel = getMonthLabel(state.selectedYear, state.selectedMonth);
    const cycleRange = getCycleRange(state.selectedYear, state.selectedMonth, state.selectedCycle);

    el.headerClientName.textContent = client.name;
    el.headerClientMeta.textContent = `Rate: ₹${client.rate}   Fixed Fat: ${client.fixed_fat}`;

    el.currentMonthLabel.textContent = monthLabel;
    el.reportMainTitle.textContent = `MILK REPORT — ${client.name}`;
    el.reportSubtitle.textContent = `${monthLabel} | ${cycleRange.label} | Rate: ₹${client.rate} | Fixed Fat: ${client.fixed_fat}`;

    el.cycleTabs.forEach((tab) => {
      const tabCycle = Number(tab.dataset.cycle);
      tab.classList.toggle("active", tabCycle === state.selectedCycle);
      tab.setAttribute("aria-selected", tabCycle === state.selectedCycle ? "true" : "false");
    });
  }

  function buildCycleTableRows() {
    const client = getActiveClient();
    if (!client) return;

    const cycleRange = getCycleRange(state.selectedYear, state.selectedMonth, state.selectedCycle);
    const monthEntries = getClientMonthEntries(client.id, state.selectedYear, state.selectedMonth);

    el.reportTbody.innerHTML = "";
    const fragment = document.createDocumentFragment();

    for (let day = cycleRange.start; day <= cycleRange.end; day++) {
      for (const shift of ["AM", "PM"]) {
        const shiftKey = `${day}-${shift}`;
        const stored = monthEntries[shiftKey] || { weight: "", fat: "" };

        const tr = document.createElement("tr");
        tr.dataset.shiftKey = shiftKey;
        tr.dataset.day = String(day);
        tr.dataset.shift = shift;

        tr.innerHTML = `
          <td class="day-cell" data-col="day">${day}</td>
          <td data-col="shift">
            <span class="shift-badge ${shift.toLowerCase()}">${shift}</span>
          </td>
          <td data-col="weight">
            <input
              type="number"
              step="any"
              min="0"
              inputmode="decimal"
              class="num-input weight-input"
              placeholder="—"
              aria-label="Day ${day} ${shift} Weight"
            />
          </td>
          <td data-col="fat">
            <input
              type="number"
              step="any"
              min="0"
              inputmode="decimal"
              class="num-input fat-input"
              placeholder="—"
              aria-label="Day ${day} ${shift} Fat"
            />
          </td>
          <td class="calc-cell inout-cell calc-empty" data-col="inout">—</td>
          <td class="calc-cell final-cell calc-empty" data-col="final">—</td>
          <td class="calc-cell amount-cell calc-empty" data-col="amount">—</td>
        `;

        const weightInput = tr.querySelector(".weight-input");
        const fatInput = tr.querySelector(".fat-input");
        weightInput.value = stored.weight ?? "";
        fatInput.value = stored.fat ?? "";

        weightInput.addEventListener("input", () => handleShiftInputChange(day, shift, weightInput, fatInput));
        fatInput.addEventListener("input", () => handleShiftInputChange(day, shift, weightInput, fatInput));

        weightInput.addEventListener("keydown", (evt) => {
          if (evt.key === "Enter") {
            evt.preventDefault();
            fatInput.focus();
            fatInput.select();
          }
        });

        fatInput.addEventListener("keydown", (evt) => {
          if (evt.key === "Enter") {
            evt.preventDefault();
            const nextRow = tr.nextElementSibling;
            if (nextRow) {
              const nextWeight = nextRow.querySelector(".weight-input");
              if (nextWeight) {
                nextWeight.focus();
                nextWeight.select();
              }
            }
          }
        });

        fragment.appendChild(tr);
      }
    }

    el.reportTbody.appendChild(fragment);
    applyColumnVisibility();
  }

  function handleShiftInputChange(day, shift, weightInput, fatInput) {
    const client = getActiveClient();
    if (!client) return;

    const shiftKey = `${day}-${shift}`;
    const monthEntries = getClientMonthEntries(client.id, state.selectedYear, state.selectedMonth);
    const weightVal = weightInput.value;
    const fatVal = fatInput.value;

    if (weightVal.trim() === "" && fatVal.trim() === "") {
      delete monthEntries[shiftKey];
    } else {
      monthEntries[shiftKey] = { weight: weightVal, fat: fatVal };
    }

    saveEntriesToLocal();
    triggerCycleCalculation();
    scheduleEntriesSave(client.id, getMonthKey(state.selectedYear, state.selectedMonth));
  }

  function gatherCycleEntriesPayload() {
    const client = getActiveClient();
    if (!client) return [];

    const cycleRange = getCycleRange(state.selectedYear, state.selectedMonth, state.selectedCycle);
    const monthEntries = getClientMonthEntries(client.id, state.selectedYear, state.selectedMonth);
    const entries = [];

    for (let day = cycleRange.start; day <= cycleRange.end; day++) {
      for (const shift of ["AM", "PM"]) {
        const shiftKey = `${day}-${shift}`;
        const stored = monthEntries[shiftKey] || {};
        entries.push({
          day,
          shift,
          weight: parseNullableNumber(stored.weight),
          fat: parseNullableNumber(stored.fat),
        });
      }
    }
    return entries;
  }

  function calculateLocalFallback(client, entries) {
    let totalWeightExact = 0;
    let totalInOutExact = 0;
    let totalFinalExact = 0;
    let totalAmountExact = 0;
    let completedShifts = 0;

    const rows = entries.map((entry) => {
      if (entry.weight !== null && entry.fat !== null && client.fixed_fat > 0) {
        const finalExact = (entry.weight * entry.fat) / client.fixed_fat;
        const inOutExact = finalExact - entry.weight;
        const amountExact = finalExact * client.rate;

        totalWeightExact += entry.weight;
        totalInOutExact += inOutExact;
        totalFinalExact += finalExact;
        totalAmountExact += amountExact;
        completedShifts += 1;

        return {
          ...entry,
          in_out_wt: inOutExact,
          final_wt: finalExact,
          amount: amountExact,
        };
      }
      return {
        ...entry,
        in_out_wt: null,
        final_wt: null,
        amount: null,
      };
    });

    return {
      rows,
      totals: {
        total_weight: totalWeightExact,
        in_out_wt: totalInOutExact,
        final_weight: totalFinalExact,
        total_amount: totalAmountExact,
        completed_shifts: completedShifts,
      },
    };
  }

  function applyCalculationResults(result) {
    const rowMap = new Map();
    for (const r of result.rows) {
      rowMap.set(`${r.day}-${r.shift}`, r);
    }

    const trs = el.reportTbody.querySelectorAll("tr");
    for (const tr of trs) {
      const r = rowMap.get(tr.dataset.shiftKey);
      const inoutCell = tr.querySelector(".inout-cell");
      const finalCell = tr.querySelector(".final-cell");
      const amountCell = tr.querySelector(".amount-cell");

      if (!r || r.in_out_wt === null || r.final_wt === null || r.amount === null) {
        inoutCell.textContent = "—";
        inoutCell.className = "calc-cell inout-cell calc-empty";

        finalCell.textContent = "—";
        finalCell.className = "calc-cell final-cell calc-empty";

        amountCell.textContent = "—";
        amountCell.className = "calc-cell amount-cell calc-empty";
      } else {
        const inoutFormatted = formatSigned(r.in_out_wt);
        const isNegative = inoutFormatted.startsWith("-");
        inoutCell.textContent = inoutFormatted;
        inoutCell.className = `calc-cell inout-cell ${isNegative ? "text-red" : "text-primary"}`;

        finalCell.textContent = formatDisplay(r.final_wt);
        finalCell.className = "calc-cell final-cell text-primary";

        amountCell.textContent = formatCurrency(r.amount);
        amountCell.className = "calc-cell amount-cell text-primary";
      }
    }

    const { totals } = result;
    const inoutSummary = formatSigned(totals.in_out_wt);
    const isTotalNeg = inoutSummary.startsWith("-");

    el.sumTotalWeight.textContent = formatDisplay(totals.total_weight);
    el.sumInOutWt.textContent = inoutSummary;
    el.sumInOutWt.className = `summary-value ${isTotalNeg ? "text-red" : "text-primary"}`;
    el.sumFinalWeight.textContent = formatDisplay(totals.final_weight);
    el.sumTotalAmount.textContent = formatCurrency(totals.total_amount);

    el.footTotalWeight.textContent = formatDisplay(totals.total_weight);
    el.footInOutWt.textContent = inoutSummary;
    el.footFinalWeight.textContent = formatDisplay(totals.final_weight);
    el.footTotalAmount.textContent = formatCurrency(totals.total_amount);
  }

  function triggerCycleCalculation() {
    const client = getActiveClient();
    if (!client) return;

    const entries = gatherCycleEntriesPayload();

    // Instant local calculation so typing has zero lag
    const localResult = calculateLocalFallback(client, entries);
    applyCalculationResults(localResult);

    // Debounced FastAPI backend calculation
    if (state.calcDebounceTimer) {
      clearTimeout(state.calcDebounceTimer);
    }

    state.calcDebounceTimer = setTimeout(async () => {
      if (state.calcAbortController) {
        state.calcAbortController.abort();
      }
      state.calcAbortController = new AbortController();

      try {
        const res = await fetch("/api/calculate-cycle", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: state.calcAbortController.signal,
          body: JSON.stringify({
            rate: client.rate,
            fixed_fat: client.fixed_fat,
            ratio: client.ratio ?? 0.015,
            entries,
          }),
        });

        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const serverResult = await res.json();
        applyCalculationResults(serverResult);
      } catch (err) {
        if (err.name === "AbortError") return;
      }
    }, 200);
  }

  function renderReportSheet() {
    const client = getActiveClient();
    renderReportHeaderAndMeta();
    buildCycleTableRows();
    triggerCycleCalculation();
    if (client) {
      syncMonthEntriesFromBackend(client.id, state.selectedYear, state.selectedMonth);
    }
  }

  // -------------------------------------------------------------------------
  // Columns Visibility Toggle
  // -------------------------------------------------------------------------

  function applyColumnVisibility() {
    const checkboxes = el.columnsMenu.querySelectorAll('input[type="checkbox"]');
    checkboxes.forEach((cb) => {
      const col = cb.dataset.col;
      cb.checked = Boolean(state.columns[col]);
    });

    for (const [col, visible] of Object.entries(state.columns)) {
      const cells = el.reportTable.querySelectorAll(`[data-col="${col}"]`);
      cells.forEach((cell) => {
        cell.classList.toggle("hidden", !visible);
      });
    }
  }

  // -------------------------------------------------------------------------
  // Demo Loader & Clear Cycle
  // -------------------------------------------------------------------------

  function loadDemoData() {
    let mukesh = state.clients.find((c) => c.id === "client-1-mukesh");
    if (!mukesh) {
      mukesh = { ...DEFAULT_CLIENTS[0], created_at: new Date().toISOString() };
      state.clients.unshift(mukesh);
      saveClientsToLocal();
      pushClientUpsert(mukesh);
    }

    if (!state.entries[mukesh.id]) state.entries[mukesh.id] = {};
    state.entries[mukesh.id]["2026-11"] = { ...DEMO_MUKESH_NOV_2026 };
    saveEntriesToLocal();
    pushMonthEntries(mukesh.id, "2026-11");

    state.selectedYear = 2026;
    state.selectedMonth = 10; // November (0-indexed)
    state.selectedCycle = 2;  // Cycle 2 (11-20)
    openClientReport(mukesh.id);
  }

  function clearCurrentCycleEntries() {
    const client = getActiveClient();
    if (!client) return;

    const cycleRange = getCycleRange(state.selectedYear, state.selectedMonth, state.selectedCycle);
    const monthLabel = getMonthLabel(state.selectedYear, state.selectedMonth);
    const confirmed = window.confirm(
      `Clear all Weight and Fat entries for ${client.name} in ${monthLabel} (${cycleRange.label})?`
    );
    if (!confirmed) return;

    const monthEntries = getClientMonthEntries(client.id, state.selectedYear, state.selectedMonth);
    for (let day = cycleRange.start; day <= cycleRange.end; day++) {
      delete monthEntries[`${day}-AM`];
      delete monthEntries[`${day}-PM`];
    }

    saveEntriesToLocal();
    pushMonthEntries(client.id, getMonthKey(state.selectedYear, state.selectedMonth));
    renderReportSheet();
  }

  // -------------------------------------------------------------------------
  // Event Wiring
  // -------------------------------------------------------------------------

  function bindEvents() {
    el.clientSearchInput.addEventListener("input", (evt) => {
      state.searchQuery = evt.target.value;
      renderClientsDirectory();
    });

    el.addClientBtn.addEventListener("click", () => openClientModal());
    el.emptyAddClientBtn.addEventListener("click", () => openClientModal());
    el.loadDemoBtn.addEventListener("click", loadDemoData);

    el.closeModalBtn.addEventListener("click", closeClientModal);
    el.cancelModalBtn.addEventListener("click", closeClientModal);
    el.clientModal.addEventListener("click", (evt) => {
      if (evt.target === el.clientModal) closeClientModal();
    });
    el.clientForm.addEventListener("submit", handleSaveClient);

    el.backToClientsBtn.addEventListener("click", showClientsView);
    el.editActiveClientBtn.addEventListener("click", () => {
      const client = getActiveClient();
      if (client) openClientModal(client);
    });

    el.prevMonthBtn.addEventListener("click", () => {
      if (state.selectedMonth === 0) {
        state.selectedMonth = 11;
        state.selectedYear -= 1;
      } else {
        state.selectedMonth -= 1;
      }
      renderReportSheet();
    });

    el.nextMonthBtn.addEventListener("click", () => {
      if (state.selectedMonth === 11) {
        state.selectedMonth = 0;
        state.selectedYear += 1;
      } else {
        state.selectedMonth += 1;
      }
      renderReportSheet();
    });

    el.cycleTabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        state.selectedCycle = Number(tab.dataset.cycle);
        renderReportSheet();
      });
    });

    el.columnsBtn.addEventListener("click", (evt) => {
      evt.stopPropagation();
      const isOpen = !el.columnsMenu.classList.contains("hidden");
      el.columnsMenu.classList.toggle("hidden", isOpen);
      el.columnsBtn.setAttribute("aria-expanded", String(!isOpen));
    });

    el.columnsMenu.addEventListener("change", (evt) => {
      const cb = evt.target;
      if (cb && cb.matches('input[type="checkbox"]')) {
        const col = cb.dataset.col;
        state.columns[col] = cb.checked;
        saveColumnsToLocal();
        applyColumnVisibility();
      }
    });

    document.addEventListener("click", (evt) => {
      if (!el.columnsMenu.classList.contains("hidden") && !evt.target.closest(".dropdown-wrap")) {
        el.columnsMenu.classList.add("hidden");
        el.columnsBtn.setAttribute("aria-expanded", "false");
      }
    });

    el.exportPdfBtn.addEventListener("click", () => {
      el.columnsMenu.classList.add("hidden");
      el.columnsBtn.setAttribute("aria-expanded", "false");
      // Defer synchronous window.print() past the click paint frame to avoid INP blocking
      requestAnimationFrame(() => {
        setTimeout(() => {
          window.print();
        }, 50);
      });
    });

    el.clearCycleBtn.addEventListener("click", clearCurrentCycleEntries);
  }

  // -------------------------------------------------------------------------
  // Boot
  // -------------------------------------------------------------------------

  function init() {
    loadLocalState();
    bindEvents();
    renderClientsDirectory();
    syncClientsWithBackend();
  }

  init();
})();
