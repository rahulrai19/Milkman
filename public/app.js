(() => {
  "use strict";

  const STORAGE_KEYS = {
    clients: "milkman_clients_v1",
    entries: "milkman_entries_v1",
    columns: "milkman_columns_v1",
    cyclePrefs: "milkman_cycle_prefs_v1",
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
    rate: false,
    fixed_fat: false,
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
    cycleMode: "10", // "7" | "10" | "15" | "monthly" | "custom"
    reportViewMode: "column", // "column" | "block"
    selectedCycle: 2,
    customStartDay: 1,
    customEndDay: 10,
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
    toggleRateColsBtn: document.getElementById("toggle-rate-cols-btn"),
    exportPdfBtn: document.getElementById("export-pdf-btn"),

    prevMonthBtn: document.getElementById("prev-month-btn"),
    nextMonthBtn: document.getElementById("next-month-btn"),
    currentMonthLabel: document.getElementById("current-month-label"),
    cycleModeSelect: document.getElementById("cycle-mode-select"),
    cycleTabsBar: document.getElementById("cycle-tabs-bar"),
    customRangeBar: document.getElementById("custom-range-bar"),
    customStartDay: document.getElementById("custom-start-day"),
    customEndDay: document.getElementById("custom-end-day"),

    sumTotalWeight: document.getElementById("sum-total-weight"),
    sumInOutWt: document.getElementById("sum-in-out-wt"),
    sumFinalWeight: document.getElementById("sum-final-weight"),
    sumTotalAmount: document.getElementById("sum-total-amount"),

    reportMainTitle: document.getElementById("report-main-title"),
    reportSubtitle: document.getElementById("report-subtitle"),
    reportTableCard: document.getElementById("report-table-card"),
    reportTable: document.getElementById("report-table"),
    reportTbody: document.getElementById("report-tbody"),
    viewColumnBtn: document.getElementById("view-column-btn"),
    viewBlockBtn: document.getElementById("view-block-btn"),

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

    exportModal: document.getElementById("export-modal"),
    closeExportModalBtn: document.getElementById("close-export-modal-btn"),
    cancelExportModalBtn: document.getElementById("cancel-export-modal-btn"),
    exportForm: document.getElementById("export-form"),
    exportScopePills: document.querySelectorAll(".scope-pill"),
    exportCurrentPreview: document.getElementById("export-current-preview"),
    exportDateRow: document.getElementById("export-date-row"),
    exportMonthWrap: document.getElementById("export-month-wrap"),
    exportMonthSelect: document.getElementById("export-month-select"),
    exportYearWrap: document.getElementById("export-year-wrap"),
    exportYearInput: document.getElementById("export-year-input"),
    exportCycleOptions: document.getElementById("export-cycle-options"),
    exportCycleModeSelect: document.getElementById("export-cycle-mode-select"),
    exportCycleWrap: document.getElementById("export-cycle-wrap"),
    exportCycleSelect: document.getElementById("export-cycle-select"),
    exportCustomRangeWrap: document.getElementById("export-custom-range-wrap"),
    exportCustomStart: document.getElementById("export-custom-start"),
    exportCustomEnd: document.getElementById("export-custom-end"),
    exportRateFatWrap: document.getElementById("export-rate-fat-wrap"),
    exportIncludeRateFat: document.getElementById("export-include-rate-fat"),
    exportEmptyWrap: document.getElementById("export-empty-wrap"),
    exportIncludeEmpty: document.getElementById("export-include-empty"),
    confirmExportBtn: document.getElementById("confirm-export-btn"),
    exportPrintArea: document.getElementById("export-print-area"),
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
        state.columns = { ...DEFAULT_COLUMNS, ...JSON.parse(rawCols), rate: false, fixed_fat: false };
      }
    } catch {
      state.columns = { ...DEFAULT_COLUMNS };
    }

    try {
      const rawPrefs = localStorage.getItem(STORAGE_KEYS.cyclePrefs);
      if (rawPrefs) {
        const prefs = JSON.parse(rawPrefs);
        if (["7", "10", "15", "monthly", "custom"].includes(prefs.cycleMode)) {
          state.cycleMode = prefs.cycleMode;
        }
        if (["column", "block"].includes(prefs.reportViewMode)) {
          state.reportViewMode = prefs.reportViewMode;
        }
        if (Number.isInteger(prefs.customStartDay) && prefs.customStartDay >= 1) {
          state.customStartDay = prefs.customStartDay;
        }
        if (Number.isInteger(prefs.customEndDay) && prefs.customEndDay >= 1) {
          state.customEndDay = prefs.customEndDay;
        }
      }
    } catch {
      // keep defaults
    }
  }

  function saveCyclePrefsToLocal() {
    localStorage.setItem(
      STORAGE_KEYS.cyclePrefs,
      JSON.stringify({
        cycleMode: state.cycleMode,
        reportViewMode: state.reportViewMode,
        customStartDay: state.customStartDay,
        customEndDay: state.customEndDay,
      })
    );
  }

  function applyReportViewMode() {
    const isBlock = state.reportViewMode === "block";
    el.reportTableCard.classList.toggle("view-block", isBlock);
    el.viewColumnBtn.classList.toggle("active", !isBlock);
    el.viewBlockBtn.classList.toggle("active", isBlock);
    el.viewColumnBtn.setAttribute("aria-pressed", String(!isBlock));
    el.viewBlockBtn.setAttribute("aria-pressed", String(isBlock));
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

  function getCyclesForMode(year, monthIndex, mode) {
    const daysInMonth = getDaysInMonth(year, monthIndex);
    if (mode === "7") {
      const cycles = [];
      let start = 1;
      let index = 1;
      while (start <= daysInMonth) {
        const end = Math.min(start + 6, daysInMonth);
        cycles.push({ index, start, end, label: `Cycle ${index} (${start}–${end})` });
        start = end + 1;
        index += 1;
      }
      return cycles;
    }
    if (mode === "15") {
      const firstEnd = Math.min(15, daysInMonth);
      return [
        { index: 1, start: 1, end: firstEnd, label: `Cycle 1 (1–${firstEnd})` },
        { index: 2, start: 16, end: daysInMonth, label: `Cycle 2 (16–${daysInMonth})` },
      ];
    }
    if (mode === "monthly") {
      return [
        { index: 1, start: 1, end: daysInMonth, label: `Full Month (1–${daysInMonth})` },
      ];
    }
    return [
      { index: 1, start: 1, end: 10, label: "Cycle 1 (1–10)" },
      { index: 2, start: 11, end: 20, label: "Cycle 2 (11–20)" },
      { index: 3, start: 21, end: daysInMonth, label: `Cycle 3 (21–${daysInMonth})` },
    ];
  }

  function getActiveDayRange() {
    const daysInMonth = getDaysInMonth(state.selectedYear, state.selectedMonth);
    if (state.cycleMode === "custom") {
      const start = Math.max(1, Math.min(state.customStartDay, daysInMonth));
      const end = Math.max(start, Math.min(state.customEndDay, daysInMonth));
      state.customStartDay = start;
      state.customEndDay = end;
      return { start, end, label: `Custom Days (${start}–${end})` };
    }
    const cycles = getCyclesForMode(state.selectedYear, state.selectedMonth, state.cycleMode);
    if (state.selectedCycle > cycles.length) {
      state.selectedCycle = cycles.length;
    }
    if (state.selectedCycle < 1) {
      state.selectedCycle = 1;
    }
    return cycles[state.selectedCycle - 1];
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

  function parsePositiveNumber(raw) {
    const parsed = parseNullableNumber(raw);
    return parsed !== null && parsed > 0 ? parsed : null;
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

    const daysInMonth = getDaysInMonth(state.selectedYear, state.selectedMonth);
    const monthLabel = getMonthLabel(state.selectedYear, state.selectedMonth);
    const activeRange = getActiveDayRange();

    el.headerClientName.textContent = client.name;
    el.headerClientMeta.textContent = `Rate: ₹${client.rate}   Fixed Fat: ${client.fixed_fat}`;

    el.currentMonthLabel.textContent = monthLabel;
    el.cycleModeSelect.value = state.cycleMode;
    el.reportMainTitle.textContent = `MILK REPORT — ${client.name}`;
    el.reportSubtitle.textContent = `${monthLabel} | ${activeRange.label} | Rate: ₹${client.rate} | Fixed Fat: ${client.fixed_fat}`;

    if (state.cycleMode === "custom") {
      el.cycleTabsBar.classList.add("hidden");
      el.customRangeBar.classList.remove("hidden");
      el.customStartDay.max = String(daysInMonth);
      el.customEndDay.max = String(daysInMonth);
      if (document.activeElement !== el.customStartDay) {
        el.customStartDay.value = String(activeRange.start);
      }
      if (document.activeElement !== el.customEndDay) {
        el.customEndDay.value = String(activeRange.end);
      }
    } else {
      el.customRangeBar.classList.add("hidden");
      el.cycleTabsBar.classList.remove("hidden");
      const cycles = getCyclesForMode(state.selectedYear, state.selectedMonth, state.cycleMode);
      el.cycleTabsBar.innerHTML = "";
      for (const c of cycles) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `cycle-tab${c.index === state.selectedCycle ? " active" : ""}`;
        btn.dataset.cycle = String(c.index);
        btn.setAttribute("role", "tab");
        btn.setAttribute("aria-selected", c.index === state.selectedCycle ? "true" : "false");
        btn.textContent = c.label;
        btn.addEventListener("click", () => {
          state.selectedCycle = c.index;
          renderReportSheet();
        });
        el.cycleTabsBar.appendChild(btn);
      }
    }
  }

  function buildCycleTableRows() {
    const client = getActiveClient();
    if (!client) return;

    const cycleRange = getActiveDayRange();
    const monthEntries = getClientMonthEntries(client.id, state.selectedYear, state.selectedMonth);

    el.reportTbody.innerHTML = "";
    const fragment = document.createDocumentFragment();

    for (let day = cycleRange.start; day <= cycleRange.end; day++) {
      for (const shift of ["AM", "PM"]) {
        const shiftKey = `${day}-${shift}`;
        const stored = monthEntries[shiftKey] || { weight: "", fat: "", rate: "", fixed_fat: "" };
        const hasCustomRate = String(stored.rate ?? "").trim() !== "";
        const hasCustomFat = String(stored.fixed_fat ?? "").trim() !== "";

        const tr = document.createElement("tr");
        tr.dataset.shiftKey = shiftKey;
        tr.dataset.day = String(day);
        tr.dataset.shift = shift;

        tr.innerHTML = `
          <td class="day-cell" data-col="day">${day}</td>
          <td data-col="shift">
            <span class="shift-badge ${shift.toLowerCase()}">${shift}</span>
          </td>
          <td data-col="weight" data-label="Weight">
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
          <td data-col="fat" data-label="Fat">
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
          <td class="calc-cell inout-cell calc-empty" data-col="inout" data-label="In/Out">—</td>
          <td class="calc-cell final-cell calc-empty" data-col="final" data-label="Final Wt">—</td>
          <td class="calc-cell amount-cell calc-empty" data-col="amount" data-label="Amount">
            <span class="amount-cell-wrap">
              <span class="amount-value">—</span>
              <button
                type="button"
                class="row-edit-trigger"
                title="Edit Rate &amp; Fixed Fat"
                aria-label="Edit Rate and Fixed Fat"
              >
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                </svg>
              </button>
            </span>
          </td>
          <td data-col="rate" data-label="Rate (₹)">
            <input
              type="number"
              step="any"
              min="0.01"
              inputmode="decimal"
              class="num-input override-input rate-input${hasCustomRate ? " is-overridden" : ""}"
              placeholder="${client.rate}"
              aria-label="Day ${day} ${shift} Rate"
            />
          </td>
          <td data-col="fixed_fat" data-label="Fixed Fat">
            <input
              type="number"
              step="any"
              min="0.01"
              inputmode="decimal"
              class="num-input override-input fixed-fat-input${hasCustomFat ? " is-overridden" : ""}"
              placeholder="${client.fixed_fat}"
              aria-label="Day ${day} ${shift} Fixed Fat"
            />
          </td>
        `;

        const weightInput = tr.querySelector(".weight-input");
        const fatInput = tr.querySelector(".fat-input");
        const rateInput = tr.querySelector(".rate-input");
        const fixedFatInput = tr.querySelector(".fixed-fat-input");
        const rowEditBtn = tr.querySelector(".row-edit-trigger");

        weightInput.value = stored.weight ?? "";
        fatInput.value = stored.fat ?? "";
        rateInput.value = stored.rate ?? "";
        fixedFatInput.value = stored.fixed_fat ?? "";

        const onShiftEdit = () =>
          handleShiftInputChange(day, shift, weightInput, fatInput, rateInput, fixedFatInput);

        weightInput.addEventListener("input", onShiftEdit);
        fatInput.addEventListener("input", onShiftEdit);
        rateInput.addEventListener("input", onShiftEdit);
        fixedFatInput.addEventListener("input", onShiftEdit);

        rowEditBtn.addEventListener("click", (evt) => {
          evt.stopPropagation();
          toggleRateFatEditColumns();
        });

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
            if (state.columns.rate) {
              rateInput.focus();
              rateInput.select();
              return;
            }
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

        rateInput.addEventListener("keydown", (evt) => {
          if (evt.key === "Enter") {
            evt.preventDefault();
            fixedFatInput.focus();
            fixedFatInput.select();
          }
        });

        fixedFatInput.addEventListener("keydown", (evt) => {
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

  function handleShiftInputChange(day, shift, weightInput, fatInput, rateInput, fixedFatInput) {
    const client = getActiveClient();
    if (!client) return;

    const shiftKey = `${day}-${shift}`;
    const monthEntries = getClientMonthEntries(client.id, state.selectedYear, state.selectedMonth);
    const weightVal = weightInput.value;
    const fatVal = fatInput.value;
    const rateVal = rateInput.value;
    const fixedFatVal = fixedFatInput.value;

    rateInput.classList.toggle("is-overridden", rateVal.trim() !== "");
    fixedFatInput.classList.toggle("is-overridden", fixedFatVal.trim() !== "");

    if (
      weightVal.trim() === "" &&
      fatVal.trim() === "" &&
      rateVal.trim() === "" &&
      fixedFatVal.trim() === ""
    ) {
      delete monthEntries[shiftKey];
    } else {
      monthEntries[shiftKey] = {
        weight: weightVal,
        fat: fatVal,
        rate: rateVal,
        fixed_fat: fixedFatVal,
      };
    }

    saveEntriesToLocal();
    triggerCycleCalculation();
    scheduleEntriesSave(client.id, getMonthKey(state.selectedYear, state.selectedMonth));
  }

  function gatherCycleEntriesPayload() {
    const client = getActiveClient();
    if (!client) return [];

    const cycleRange = getActiveDayRange();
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
          rate: parsePositiveNumber(stored.rate),
          fixed_fat: parsePositiveNumber(stored.fixed_fat),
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
      const effectiveRate =
        entry.rate !== null && entry.rate !== undefined ? entry.rate : client.rate;
      const effectiveFixedFat =
        entry.fixed_fat !== null && entry.fixed_fat !== undefined
          ? entry.fixed_fat
          : client.fixed_fat;

      if (entry.weight !== null && entry.fat !== null && effectiveFixedFat > 0) {
        const finalExact = (entry.weight * entry.fat) / effectiveFixedFat;
        const inOutExact = finalExact - entry.weight;
        const amountExact = finalExact * effectiveRate;

        totalWeightExact += entry.weight;
        totalInOutExact += inOutExact;
        totalFinalExact += finalExact;
        totalAmountExact += amountExact;
        completedShifts += 1;

        return {
          ...entry,
          rate: effectiveRate,
          fixed_fat: effectiveFixedFat,
          in_out_wt: inOutExact,
          final_wt: finalExact,
          amount: amountExact,
        };
      }
      return {
        ...entry,
        rate: effectiveRate,
        fixed_fat: effectiveFixedFat,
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
    const client = getActiveClient();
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
      const amountValEl = tr.querySelector(".amount-value");

      if (!r || r.in_out_wt === null || r.final_wt === null || r.amount === null) {
        inoutCell.textContent = "—";
        inoutCell.className = "calc-cell inout-cell calc-empty";

        finalCell.textContent = "—";
        finalCell.className = "calc-cell final-cell calc-empty";

        amountValEl.textContent = "—";
        amountValEl.removeAttribute("title");
        amountCell.className = "calc-cell amount-cell calc-empty";
      } else {
        const inoutFormatted = formatSigned(r.in_out_wt);
        const isNegative = inoutFormatted.startsWith("-");
        inoutCell.textContent = inoutFormatted;
        inoutCell.className = `calc-cell inout-cell ${isNegative ? "text-red" : "text-primary"}`;

        finalCell.textContent = formatDisplay(r.final_wt);
        finalCell.className = "calc-cell final-cell text-primary";

        const isCustomRateOrFat =
          client && (r.rate !== client.rate || r.fixed_fat !== client.fixed_fat);
        amountValEl.textContent = `${formatCurrency(r.amount)}${isCustomRateOrFat ? " *" : ""}`;
        if (isCustomRateOrFat) {
          amountValEl.title = `Custom Rate: ₹${r.rate} | Fixed Fat: ${r.fixed_fat}`;
        } else {
          amountValEl.removeAttribute("title");
        }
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

    const rateColsActive = Boolean(state.columns.rate || state.columns.fixed_fat);
    if (el.toggleRateColsBtn) {
      el.toggleRateColsBtn.classList.toggle("active", rateColsActive);
      el.toggleRateColsBtn.setAttribute("aria-pressed", String(rateColsActive));
    }
    el.reportTbody.querySelectorAll(".row-edit-trigger").forEach((btn) => {
      btn.classList.toggle("active", rateColsActive);
    });
  }

  function toggleRateFatEditColumns() {
    const nextVisible = !(state.columns.rate && state.columns.fixed_fat);
    state.columns.rate = nextVisible;
    state.columns.fixed_fat = nextVisible;
    applyColumnVisibility();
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
    state.cycleMode = "10";
    state.selectedCycle = 2;  // Cycle 2 (11-20)
    saveCyclePrefsToLocal();
    openClientReport(mukesh.id);
  }

  function clearCurrentCycleEntries() {
    const client = getActiveClient();
    if (!client) return;

    const cycleRange = getActiveDayRange();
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

    el.cycleModeSelect.addEventListener("change", () => {
      state.cycleMode = el.cycleModeSelect.value;
      state.selectedCycle = 1;
      saveCyclePrefsToLocal();
      renderReportSheet();
    });

    function applyCustomRangeFromInputs(clampStrict) {
      const daysInMonth = getDaysInMonth(state.selectedYear, state.selectedMonth);
      const rawStart = Number(el.customStartDay.value);
      const rawEnd = Number(el.customEndDay.value);

      if (!Number.isInteger(rawStart) || !Number.isInteger(rawEnd)) {
        if (clampStrict) renderReportSheet();
        return;
      }

      if (!clampStrict && (rawStart < 1 || rawEnd < 1 || rawStart > daysInMonth || rawEnd > daysInMonth || rawStart > rawEnd)) {
        return;
      }

      const start = Math.max(1, Math.min(rawStart, daysInMonth));
      const end = Math.max(start, Math.min(rawEnd, daysInMonth));
      state.customStartDay = start;
      state.customEndDay = end;
      saveCyclePrefsToLocal();
      renderReportSheet();
    }

    el.customStartDay.addEventListener("input", () => applyCustomRangeFromInputs(false));
    el.customEndDay.addEventListener("input", () => applyCustomRangeFromInputs(false));
    el.customStartDay.addEventListener("change", () => applyCustomRangeFromInputs(true));
    el.customEndDay.addEventListener("change", () => applyCustomRangeFromInputs(true));

    el.viewColumnBtn.addEventListener("click", () => {
      state.reportViewMode = "column";
      saveCyclePrefsToLocal();
      applyReportViewMode();
    });

    el.viewBlockBtn.addEventListener("click", () => {
      state.reportViewMode = "block";
      saveCyclePrefsToLocal();
      applyReportViewMode();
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

    if (el.toggleRateColsBtn) {
      el.toggleRateColsBtn.addEventListener("click", (evt) => {
        evt.stopPropagation();
        toggleRateFatEditColumns();
      });
    }

    document.addEventListener("click", (evt) => {
      if (!el.columnsMenu.classList.contains("hidden") && !evt.target.closest(".dropdown-wrap")) {
        el.columnsMenu.classList.add("hidden");
        el.columnsBtn.setAttribute("aria-expanded", "false");
      }
    });

    el.exportPdfBtn.addEventListener("click", openExportModal);
    el.closeExportModalBtn.addEventListener("click", closeExportModal);
    el.cancelExportModalBtn.addEventListener("click", closeExportModal);
    el.exportModal.addEventListener("click", (evt) => {
      if (evt.target === el.exportModal) closeExportModal();
    });
    el.exportScopePills.forEach((pill) => {
      pill.addEventListener("click", () => {
        setExportScope(pill.dataset.scope);
      });
    });
    el.exportCycleModeSelect.addEventListener("change", populateExportCycleOptions);
    el.exportMonthSelect.addEventListener("change", populateExportCycleOptions);
    el.exportYearInput.addEventListener("change", populateExportCycleOptions);
    el.exportForm.addEventListener("submit", handleExportPdfSubmit);

    window.addEventListener("afterprint", () => {
      document.body.classList.remove("printing-export");
      el.exportPrintArea.innerHTML = "";
    });

    el.clearCycleBtn.addEventListener("click", clearCurrentCycleEntries);
  }

  // -------------------------------------------------------------------------
  // Export PDF Filter (Cycle / Monthly / Yearly)
  // -------------------------------------------------------------------------

  let activeExportScope = "current";

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function setExportScope(scope) {
    activeExportScope = scope;
    el.exportScopePills.forEach((pill) => {
      pill.classList.toggle("active", pill.dataset.scope === scope);
    });
    el.exportCurrentPreview.classList.toggle("hidden", scope !== "current");
    el.exportDateRow.classList.toggle("hidden", scope === "current");
    el.exportMonthWrap.classList.toggle("hidden", scope === "yearly");
    el.exportCycleOptions.classList.toggle("hidden", scope !== "cycle");
    el.exportCustomRangeWrap.classList.toggle("hidden", scope !== "custom");
    el.exportRateFatWrap.classList.toggle("hidden", scope === "yearly");
    el.exportEmptyWrap.classList.toggle("hidden", scope !== "monthly");
  }

  function populateExportCycleOptions() {
    const year = Number(el.exportYearInput.value) || state.selectedYear;
    const monthIndex = Number(el.exportMonthSelect.value) || 0;
    const mode = el.exportCycleModeSelect.value || "10";
    const cycles = getCyclesForMode(year, monthIndex, mode);
    const prevValue = Number(el.exportCycleSelect.value) || 1;

    el.exportCycleSelect.innerHTML = "";
    for (const c of cycles) {
      const opt = document.createElement("option");
      opt.value = String(c.index);
      opt.textContent = c.label;
      el.exportCycleSelect.appendChild(opt);
    }

    const clamped = Math.max(1, Math.min(prevValue, cycles.length));
    el.exportCycleSelect.value = String(clamped);

    const daysInMonth = getDaysInMonth(year, monthIndex);
    el.exportCustomStart.max = String(daysInMonth);
    el.exportCustomEnd.max = String(daysInMonth);
  }

  function openExportModal() {
    el.columnsMenu.classList.add("hidden");
    el.columnsBtn.setAttribute("aria-expanded", "false");
    el.exportMonthSelect.value = String(state.selectedMonth);
    el.exportYearInput.value = String(state.selectedYear);

    const cycleLenForModal = ["7", "10", "15"].includes(state.cycleMode) ? state.cycleMode : "10";
    el.exportCycleModeSelect.value = cycleLenForModal;
    populateExportCycleOptions();
    if (["7", "10", "15"].includes(state.cycleMode)) {
      el.exportCycleSelect.value = String(state.selectedCycle);
    }

    const activeRange = getActiveDayRange();
    const monthLabel = getMonthLabel(state.selectedYear, state.selectedMonth);
    el.exportCurrentPreview.textContent = `Active View: ${monthLabel} | ${activeRange.label}`;

    el.exportCustomStart.value = String(activeRange.start);
    el.exportCustomEnd.value = String(activeRange.end);
    el.exportIncludeRateFat.checked = Boolean(state.columns.rate || state.columns.fixed_fat);
    el.exportIncludeEmpty.checked = false;

    setExportScope("current");
    el.exportModal.classList.remove("hidden");
  }

  function closeExportModal() {
    el.exportModal.classList.add("hidden");
  }

  async function fetchMonthEntriesForExport(clientId, year, monthIndex) {
    const monthKey = getMonthKey(year, monthIndex);
    try {
      const res = await fetch(
        `/api/entries/${encodeURIComponent(clientId)}/${encodeURIComponent(monthKey)}`
      );
      if (res.ok) {
        const data = await res.json();
        if (!state.entries[clientId]) state.entries[clientId] = {};
        state.entries[clientId][monthKey] = data.shifts || {};
        saveEntriesToLocal();
      }
    } catch {
      // Fall back to localStorage cache
    }
    return getClientMonthEntries(clientId, year, monthIndex);
  }

  async function fetchYearEntriesForExport(clientId, year) {
    try {
      const res = await fetch(
        `/api/entries/${encodeURIComponent(clientId)}/year/${encodeURIComponent(year)}`
      );
      if (res.ok) {
        const data = await res.json();
        if (!state.entries[clientId]) state.entries[clientId] = {};
        const serverMonths = data.months || {};
        for (let m = 0; m < 12; m++) {
          const mk = getMonthKey(year, m);
          state.entries[clientId][mk] = serverMonths[mk] || {};
        }
        saveEntriesToLocal();
      }
    } catch {
      // Fall back to localStorage cache
    }
    const yearMap = {};
    for (let m = 0; m < 12; m++) {
      yearMap[getMonthKey(year, m)] = getClientMonthEntries(clientId, year, m);
    }
    return yearMap;
  }

  function buildShiftListFromMonth(monthEntries, startDay, endDay) {
    const entries = [];
    for (let day = startDay; day <= endDay; day++) {
      for (const shift of ["AM", "PM"]) {
        const stored = monthEntries[`${day}-${shift}`] || {};
        entries.push({
          day,
          shift,
          weight: parseNullableNumber(stored.weight),
          fat: parseNullableNumber(stored.fat),
          rate: parsePositiveNumber(stored.rate),
          fixed_fat: parsePositiveNumber(stored.fixed_fat),
        });
      }
    }
    return entries;
  }

  async function calculateEntriesViaApiOrLocal(client, entries) {
    const hasCompleted = entries.some((e) => e.weight !== null && e.fat !== null);
    if (!hasCompleted) {
      return calculateLocalFallback(client, entries);
    }
    try {
      const res = await fetch("/api/calculate-cycle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rate: client.rate,
          fixed_fat: client.fixed_fat,
          entries,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch {
      return calculateLocalFallback(client, entries);
    }
  }

  function renderExportSummaryHtml(title, subtitle, totals) {
    const inoutSummary = formatSigned(totals.in_out_wt);
    const isNeg = inoutSummary.startsWith("-");
    return `
      <div class="summary-cards">
        <div class="summary-card">
          <div class="summary-label">TOTAL WEIGHT</div>
          <div class="summary-value text-primary">${formatDisplay(totals.total_weight)}</div>
        </div>
        <div class="summary-card">
          <div class="summary-label">IN/OUT WT</div>
          <div class="summary-value ${isNeg ? "text-red" : "text-primary"}">${inoutSummary}</div>
        </div>
        <div class="summary-card">
          <div class="summary-label">FINAL WEIGHT</div>
          <div class="summary-value text-primary">${formatDisplay(totals.final_weight)}</div>
        </div>
        <div class="summary-card">
          <div class="summary-label">TOTAL AMOUNT</div>
          <div class="summary-value text-primary">${formatCurrency(totals.total_amount)}</div>
        </div>
      </div>
      <div class="report-title-block">
        <h2 class="report-main-title">${escapeHtml(title)}</h2>
        <p class="report-subtitle">${escapeHtml(subtitle)}</p>
      </div>
    `;
  }

  function renderShiftReportTableHtml(rows, totals, emptyMessage, showRateFat = false) {
    const client = getActiveClient();
    const col = {
      ...state.columns,
      rate: Boolean(showRateFat),
      fixed_fat: Boolean(showRateFat),
    };
    const th = (key, label) => (col[key] ? `<th>${label}</th>` : "");
    const visibleColCount = Object.values(col).filter(Boolean).length || 1;

    const bodyRowsHtml =
      rows.length === 0
        ? `<tr><td colspan="${visibleColCount}" style="text-align:center;color:var(--text-muted);padding:14px;">${escapeHtml(emptyMessage)}</td></tr>`
        : rows
            .map((r) => {
              const hasCalc = r.in_out_wt !== null && r.final_wt !== null && r.amount !== null;
              const inoutText = hasCalc ? formatSigned(r.in_out_wt) : "—";
              const inoutCls = hasCalc
                ? inoutText.startsWith("-")
                  ? "text-red"
                  : "text-primary"
                : "calc-empty";

              return `
                <tr>
                  ${col.day ? `<td class="day-cell">${r.day}</td>` : ""}
                  ${col.shift ? `<td><span class="shift-badge ${r.shift.toLowerCase()}">${r.shift}</span></td>` : ""}
                  ${col.weight ? `<td>${r.weight !== null ? r.weight : "—"}</td>` : ""}
                  ${col.fat ? `<td>${r.fat !== null ? r.fat : "—"}</td>` : ""}
                  ${col.inout ? `<td class="calc-cell ${inoutCls}">${inoutText}</td>` : ""}
                  ${col.final ? `<td class="calc-cell ${hasCalc ? "text-primary" : "calc-empty"}">${hasCalc ? formatDisplay(r.final_wt) : "—"}</td>` : ""}
                  ${col.amount ? `<td class="calc-cell ${hasCalc ? "text-primary" : "calc-empty"}">${hasCalc ? formatCurrency(r.amount) : "—"}</td>` : ""}
                  ${col.rate ? `<td>₹${r.rate ?? client?.rate ?? ""}</td>` : ""}
                  ${col.fixed_fat ? `<td>${r.fixed_fat ?? client?.fixed_fat ?? ""}</td>` : ""}
                </tr>
              `;
            })
            .join("");

    const totalInOut = formatSigned(totals.in_out_wt);

    return `
      <div class="table-card">
        <table class="report-table">
          <thead>
            <tr>
              ${th("day", "DAY")}
              ${th("shift", "SHIFT")}
              ${th("weight", "WEIGHT")}
              ${th("fat", "FAT")}
              ${th("inout", "IN/OUT WT")}
              ${th("final", "FINAL WT")}
              ${th("amount", "AMOUNT (₹)")}
              ${th("rate", "RATE (₹)")}
              ${th("fixed_fat", "FIXED FAT")}
            </tr>
          </thead>
          <tbody>${bodyRowsHtml}</tbody>
          <tfoot>
            <tr class="total-row">
              ${col.day ? `<td>TOTAL</td>` : ""}
              ${col.shift ? `<td>—</td>` : ""}
              ${col.weight ? `<td>${formatDisplay(totals.total_weight)}</td>` : ""}
              ${col.fat ? `<td>—</td>` : ""}
              ${col.inout ? `<td>${totalInOut}</td>` : ""}
              ${col.final ? `<td>${formatDisplay(totals.final_weight)}</td>` : ""}
              ${col.amount ? `<td>${formatCurrency(totals.total_amount)}</td>` : ""}
              ${col.rate ? `<td>—</td>` : ""}
              ${col.fixed_fat ? `<td>—</td>` : ""}
            </tr>
          </tfoot>
        </table>
      </div>
    `;
  }

  function renderYearlyReportTableHtml(monthSummaries, yearTotals) {
    const rowsHtml = monthSummaries
      .map((m) => {
        const hasData = m.totals.completed_shifts > 0;
        const inoutText = hasData ? formatSigned(m.totals.in_out_wt) : "—";
        const inoutCls = hasData
          ? inoutText.startsWith("-")
            ? "text-red"
            : "text-primary"
          : "calc-empty";

        return `
          <tr>
            <td style="font-weight:700;">${escapeHtml(m.label)}</td>
            <td>${hasData ? m.totals.completed_shifts : "—"}</td>
            <td class="calc-cell ${hasData ? "" : "calc-empty"}">${hasData ? formatDisplay(m.totals.total_weight) : "—"}</td>
            <td class="calc-cell ${inoutCls}">${inoutText}</td>
            <td class="calc-cell ${hasData ? "text-primary" : "calc-empty"}">${hasData ? formatDisplay(m.totals.final_weight) : "—"}</td>
            <td class="calc-cell ${hasData ? "text-primary" : "calc-empty"}">${hasData ? formatCurrency(m.totals.total_amount) : "—"}</td>
          </tr>
        `;
      })
      .join("");

    return `
      <div class="table-card">
        <table class="report-table">
          <thead>
            <tr>
              <th>MONTH</th>
              <th>SHIFTS</th>
              <th>TOTAL WEIGHT</th>
              <th>IN/OUT WT</th>
              <th>FINAL WEIGHT</th>
              <th>AMOUNT (₹)</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
          <tfoot>
            <tr class="total-row">
              <td>YEAR TOTAL</td>
              <td>${yearTotals.completed_shifts}</td>
              <td>${formatDisplay(yearTotals.total_weight)}</td>
              <td>${formatSigned(yearTotals.in_out_wt)}</td>
              <td>${formatDisplay(yearTotals.final_weight)}</td>
              <td>${formatCurrency(yearTotals.total_amount)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    `;
  }

  async function handleExportPdfSubmit(evt) {
    evt.preventDefault();
    const client = getActiveClient();
    if (!client) return;

    const year = Number(el.exportYearInput.value);
    const monthIndex = Number(el.exportMonthSelect.value);
    const cycle = Number(el.exportCycleSelect.value);
    const includeEmpty = el.exportIncludeEmpty.checked;
    const showRateFat = el.exportIncludeRateFat.checked;

    if (activeExportScope !== "current" && (!Number.isInteger(year) || year < 1900 || year > 2100)) {
      return;
    }

    el.confirmExportBtn.disabled = true;
    const originalBtnText = el.confirmExportBtn.textContent;
    el.confirmExportBtn.textContent = "Preparing...";

    try {
      let printHtml = "";

      if (activeExportScope === "current") {
        const activeRange = getActiveDayRange();
        const monthEntries = getClientMonthEntries(
          client.id,
          state.selectedYear,
          state.selectedMonth
        );
        const entries = buildShiftListFromMonth(monthEntries, activeRange.start, activeRange.end);
        const calc = await calculateEntriesViaApiOrLocal(client, entries);

        const title = `MILK REPORT — ${client.name}`;
        const subtitle = `${getMonthLabel(state.selectedYear, state.selectedMonth)} | ${activeRange.label} | Rate: ₹${client.rate} | Fixed Fat: ${client.fixed_fat}`;
        printHtml =
          renderExportSummaryHtml(title, subtitle, calc.totals) +
          renderShiftReportTableHtml(
            calc.rows,
            calc.totals,
            "No entries in the current view.",
            showRateFat
          );
      } else if (activeExportScope === "cycle") {
        const monthEntries = await fetchMonthEntriesForExport(client.id, year, monthIndex);
        const mode = el.exportCycleModeSelect.value || "10";
        const cycles = getCyclesForMode(year, monthIndex, mode);
        const cycleObj = cycles[Math.max(0, Math.min(cycle - 1, cycles.length - 1))];
        const entries = buildShiftListFromMonth(monthEntries, cycleObj.start, cycleObj.end);
        const calc = await calculateEntriesViaApiOrLocal(client, entries);

        const title = `MILK REPORT — ${client.name}`;
        const subtitle = `${getMonthLabel(year, monthIndex)} | ${cycleObj.label} | Rate: ₹${client.rate} | Fixed Fat: ${client.fixed_fat}`;
        printHtml =
          renderExportSummaryHtml(title, subtitle, calc.totals) +
          renderShiftReportTableHtml(calc.rows, calc.totals, "No entries in this cycle.", showRateFat);
      } else if (activeExportScope === "custom") {
        const monthEntries = await fetchMonthEntriesForExport(client.id, year, monthIndex);
        const daysInMonth = getDaysInMonth(year, monthIndex);
        const rawStart = Number(el.exportCustomStart.value) || 1;
        const rawEnd = Number(el.exportCustomEnd.value) || daysInMonth;
        const startDay = Math.max(1, Math.min(rawStart, daysInMonth));
        const endDay = Math.max(startDay, Math.min(rawEnd, daysInMonth));

        const entries = buildShiftListFromMonth(monthEntries, startDay, endDay);
        const calc = await calculateEntriesViaApiOrLocal(client, entries);

        const title = `MILK REPORT — ${client.name}`;
        const subtitle = `${getMonthLabel(year, monthIndex)} | Custom Days (${startDay}–${endDay}) | Rate: ₹${client.rate} | Fixed Fat: ${client.fixed_fat}`;
        printHtml =
          renderExportSummaryHtml(title, subtitle, calc.totals) +
          renderShiftReportTableHtml(
            calc.rows,
            calc.totals,
            `No entries for days ${startDay}–${endDay}.`,
            showRateFat
          );
      } else if (activeExportScope === "monthly") {
        const monthEntries = await fetchMonthEntriesForExport(client.id, year, monthIndex);
        const daysInMonth = getDaysInMonth(year, monthIndex);
        const allEntries = buildShiftListFromMonth(monthEntries, 1, daysInMonth);
        const monthCalc = await calculateEntriesViaApiOrLocal(client, allEntries);

        const breakdownMode = ["7", "10", "15"].includes(state.cycleMode) ? state.cycleMode : "10";
        const cycles = getCyclesForMode(year, monthIndex, breakdownMode);
        const cycleResults = await Promise.all(
          cycles.map(async (c) => {
            const cEntries = buildShiftListFromMonth(monthEntries, c.start, c.end);
            const cCalc = await calculateEntriesViaApiOrLocal(client, cEntries);
            return { label: c.label, totals: cCalc.totals };
          })
        );

        const breakdownHtml = `
          <div class="cycle-breakdown" style="grid-template-columns: repeat(${Math.min(cycleResults.length, 3)}, minmax(0, 1fr));">
            ${cycleResults
              .map(
                (c) => `
              <div class="cycle-breakdown-card">
                <div class="cycle-breakdown-title">${escapeHtml(c.label)}</div>
                <div class="cycle-breakdown-meta">Wt: ${formatDisplay(c.totals.total_weight)} | Final: ${formatDisplay(c.totals.final_weight)} | ${formatCurrency(c.totals.total_amount)}</div>
              </div>
            `
              )
              .join("")}
          </div>
        `;

        const rowsToShow = includeEmpty
          ? monthCalc.rows
          : monthCalc.rows.filter((r) => r.weight !== null || r.fat !== null);

        const title = `MONTHLY MILK REPORT — ${client.name}`;
        const subtitle = `${getMonthLabel(year, monthIndex)} (1–${daysInMonth}) | Rate: ₹${client.rate} | Fixed Fat: ${client.fixed_fat}`;
        printHtml =
          renderExportSummaryHtml(title, subtitle, monthCalc.totals) +
          breakdownHtml +
          renderShiftReportTableHtml(
            rowsToShow,
            monthCalc.totals,
            `No shift entries recorded for ${getMonthLabel(year, monthIndex)}.`,
            showRateFat
          );
      } else {
        const yearMap = await fetchYearEntriesForExport(client.id, year);
        const monthSummaries = await Promise.all(
          Array.from({ length: 12 }, async (_, mIdx) => {
            const mk = getMonthKey(year, mIdx);
            const daysInMonth = getDaysInMonth(year, mIdx);
            const entries = buildShiftListFromMonth(yearMap[mk] || {}, 1, daysInMonth);
            const calc = await calculateEntriesViaApiOrLocal(client, entries);
            return {
              label: MONTH_NAMES[mIdx],
              entries,
              totals: calc.totals,
            };
          })
        );

        const allYearEntries = monthSummaries.flatMap((m) => m.entries);
        const yearCalc = await calculateEntriesViaApiOrLocal(client, allYearEntries);
        const yearTotals = yearCalc.totals;

        const title = `YEARLY MILK REPORT — ${client.name}`;
        const subtitle = `Year ${year} (January–December) | Rate: ₹${client.rate} | Fixed Fat: ${client.fixed_fat}`;
        printHtml =
          renderExportSummaryHtml(title, subtitle, yearTotals) +
          renderYearlyReportTableHtml(monthSummaries, yearTotals);
      }

      el.exportPrintArea.innerHTML = printHtml;
      closeExportModal();
      document.body.classList.add("printing-export");

      // Defer synchronous window.print() past paint frame to avoid INP blocking
      requestAnimationFrame(() => {
        setTimeout(() => {
          window.print();
        }, 50);
      });
    } finally {
      el.confirmExportBtn.disabled = false;
      el.confirmExportBtn.textContent = originalBtnText;
    }
  }

  // -------------------------------------------------------------------------
  // Boot
  // -------------------------------------------------------------------------

  function init() {
    loadLocalState();
    applyReportViewMode();
    bindEvents();
    renderClientsDirectory();
    syncClientsWithBackend();
  }

  init();
})();
