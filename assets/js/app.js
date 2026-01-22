// Help format number to BRL mask for input
function maskCurrency(value) {
    if (!value) return '';

    // Remove all non-digits
    let cleanValue = String(value).replace(/\D/g, "");

    // Manual formatting to ensure comma and R$
    let v = (parseInt(cleanValue) || 0) / 100;
    let s = v.toFixed(2).replace('.', ',');
    // Add thousands separator
    s = s.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return s;
}


// Helper for safe Safe execution
window.dayTrips = []; // Global Fallback to prevent "is not defined" crashes

// --- RECREATED REPORTS MODULE ---

// 1. Data Access Layer (DAL) - Read Only from State/LocalStorage
function getStoredTrips() {
    const active = Array.isArray(state.trips) ? state.trips : [];
    const archived = (state.sessions || []).flatMap(s => s.tripList || []);
    return [...active, ...archived];
}

function getStoredExpenses() {
    const active = Array.isArray(state.sangrias) ? state.sangrias : [];
    const archived = (state.sessions || []).flatMap(s => s.expenseList || []);
    return [...active, ...archived];
}

function getStoredSessions() {
    return Array.isArray(state.sessions) ? state.sessions : [];
}

function getStoredReceivables() {
    return Array.isArray(state.receivableTrips) ? state.receivableTrips : [];
}

function getCurrentShift() {
    return state.currentShift || null;
}

// 2. Helpers
function formatCurrency(value) {
    return parseFloat(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatTimeRange(startStr, endStr) {
    if (!startStr) return '--:--';
    const s = new Date(startStr);
    const sh = String(s.getHours()).padStart(2, '0');
    const sm = String(s.getMinutes()).padStart(2, '0');

    if (!endStr) return `${sh}:${sm} às (Em andamento)`;

    const e = new Date(endStr);
    const eh = String(e.getHours()).padStart(2, '0');
    const em = String(e.getMinutes()).padStart(2, '0');
    return `${sh}:${sm} às ${eh}:${em}`;
}

function calcDuration(startStr, endStr) {
    if (!startStr) return 0;
    const start = new Date(startStr).getTime();
    const end = endStr ? new Date(endStr).getTime() : Date.now();
    const diff = end - start;
    return diff > 0 ? diff : 0; // ms
}

function msToTime(duration) {
    const hours = Math.floor(duration / (1000 * 60 * 60));
    const minutes = Math.floor((duration / (1000 * 60)) % 60);
    return `${hours}h ${String(minutes).padStart(2, '0')}m`;
}

function safeHourlyRate(profit, hoursFloat) {
    if (hoursFloat < 0.08) return 'R$ 0,00/h'; // Less than 5 mins
    const rate = profit / hoursFloat;
    if (!isFinite(rate)) return 'R$ 0,00/h';
    return formatCurrency(rate) + '/h';
}

// Help format number to BRL mask for input
function parseCurrency(value) {
    if (!value) return 0;
    // Remove dots and replace comma with dot
    return parseFloat(value.replace(/\./g, '').replace(',', '.')) || 0;
}

// === PAYMENT RECEIVING HELPERS (Global Access) ===
window.getLocalDayKey = function (dateObj) {
    if (!dateObj) dateObj = new Date();
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

/**
 * Normalizes any date input into a YYYY-MM-DD string
 */
window.toDateKey = function (date) {
    if (!date) return window.getLocalDayKey();
    if (date instanceof Date) return window.getLocalDayKey(date);
    if (typeof date === 'string') {
        // If ISO string
        if (date.includes('T')) return date.split('T')[0];
        // If already YYYY-MM-DD
        if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
    }
    return window.getLocalDayKey(new Date(date));
};

/**
 * Formats YYYY-MM-DD to DD/MM/AAAA
 */
window.formatBRDate = function (dateKey) {
    if (!dateKey || !dateKey.includes('-')) return '--/--/----';
    const [y, m, d] = dateKey.split('-');
    return `${d}/${m}/${y}`;
};

window.markTripAsReceived = function (id) {
    const idx = state.trips.findIndex(t => String(t.id) === String(id));
    if (idx !== -1) {
        const modal = document.getElementById('modal-receive-payment');
        if (modal) {
            document.getElementById('receive-payment-id').value = id;
            const now = new Date();
            document.getElementById('receive-date').value = window.getLocalDayKey(now);
            document.getElementById('receive-time').value = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

            modal.classList.remove('hidden');
        } else {
            console.error('Modal receive-payment not found!');
        }
    } else {
        console.error('Trip ID not found:', id);
    }
};

window.closeReceiveModal = function () {
    const modal = document.getElementById('modal-receive-payment');
    if (modal) modal.classList.add('hidden');
};

window.confirmReceivePayment = function () {
    try {
        const id = document.getElementById('receive-payment-id').value;
        const dateStr = document.getElementById('receive-date').value;
        const timeStr = document.getElementById('receive-time').value;

        if (!dateStr || !timeStr) {
            alert('Por favor, informe a data e hora do recebimento.');
            return;
        }

        const idx = state.trips.findIndex(t => String(t.id) === String(id));
        if (idx !== -1) {
            const dateTimeStr = `${dateStr}T${timeStr}:00`;
            const receivedDateObj = new Date(dateTimeStr);

            state.trips[idx].received = true;
            state.trips[idx].receivedAt = receivedDateObj.toISOString();
            state.trips[idx].receivedDateKey = dateStr;
            state.trips[idx].receivedTime = timeStr;

            saveData();
            window.closeReceiveModal();
            updateUI();

            // Auto refresh summary if active
            if (typeof refreshDailySummary === 'function') refreshDailySummary();

            showToast('Recebimento confirmado!', '💰');
        }
    } catch (e) {
        console.error("Error confirming payment:", e);
        alert("Erro ao confirmar recebimento: " + e.message);
    }
};

// === NEW FORMATTING HELPERS ===
function formatDecimal(value, decimals = 1, append = '') {
    if (!value && value !== 0) return '';

    // Ensure we have a number
    const num = typeof value === 'string' ? parseDecimal(value) : value;

    // Format to Brazilian standard (comma decimal)
    const formatted = num.toLocaleString('pt-BR', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
    });

    return formatted + (append ? ` ${append}` : '');
}

function parseDecimal(value) {
    if (!value) return 0;
    // If it's already a number, return it
    if (typeof value === 'number') return value;

    // Handle "1.234,56" or "1,5" or "1.5"
    // Remove text links like " km" or " R$"
    let clean = value.replace(/[^\d,.-]/g, '');

    // Normalize to dot decimal for JS
    // If contains comma, we assume comma is decimal separator
    if (clean.includes(',')) {
        clean = clean.replace(/\./g, '').replace(',', '.');
    }

    return parseFloat(clean) || 0;
}

// Helper to parse numbers in PT-BR (comma as decimal)
function parsePtNumber(str) {
    if (!str) return 0;
    if (typeof str === 'number') return str;
    // Replace comma with dot and remove any thousands separator dots
    let cleaned = str.replace(/\./g, '').replace(',', '.');
    return parseFloat(cleaned) || 0;
}

// App State and Persistence
// App State and Persistence
let state = {
    sessions: [], // Closed sessions history
    trips: [],
    sangrias: [],
    currentTab: 'dashboard',
    modalType: null, // 'trip' or 'sangria'
    editingId: null,
    modalMode: 'new', // 'new', 'edit', 'delete'
    currentShift: null, // Active or last closed shift state
    dailyGoal: 0, // Target daily income
    goalMode: 'gross', // 'gross' or 'net'
    monthlyViewMode: 'list', // 'list' or 'calendar'
    calendarMetric: 'net', // 'net' or 'income'
    appReceivables: [], // Pending and received app payments
    pendingPayments: [], // Cliente pendente pagamentos
    clientReceipts: [] // Recebimentos de cliente (caixa)
};

// State for summary views (Daily, Monthly, Period)
const summaryState = {
    currentSubTab: 'daily',
    monthlyMonth: new Date().getMonth(),
    monthlyYear: new Date().getFullYear(),
    monthlyDetailVisible: false,
    periodStart: window.getLocalDayKey ? window.getLocalDayKey() : new Date().toISOString().split('T')[0],
    periodEnd: window.getLocalDayKey ? window.getLocalDayKey() : new Date().toISOString().split('T')[0],
    periodDetailVisible: false
};

const appLogos = {
    '99': 'assets/img/logos/99.png',
    'InDrive': 'assets/img/logos/indrive.png'
};

const appSvgs = {
    'Uber': `<svg class="badge-svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="20" fill="black"/><text x="50" y="65" font-family="Arial, sans-serif" font-size="28" fill="white" text-anchor="middle" font-weight="bold">Uber</text></svg>`,
    'Garupa': `<svg class="badge-svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="20" fill="#22c55e"/><text x="50" y="72" font-family="Arial, sans-serif" font-size="75" fill="white" text-anchor="middle" font-weight="900">g</text></svg>`,
    'Buski': `<svg class="badge-svg" viewBox="0 0 24 24"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z" fill="white"/></svg>`
};

const appIcons = {
    'Particular': 'ðŸ¤',
    'Outros': 'âž•'
};

// Load data from LocalStorage



// === STRICT SAFETY HELPERS ===
function safeParse(key, fallback) {
    try {
        const item = localStorage.getItem(key);
        return item ? JSON.parse(item) : fallback;
    } catch (e) {
        console.warn(`Error parsing ${key}, using fallback:`, e);
        return fallback;
    }
}

function normalizeDateKey(date) {
    if (!date) return '';
    // Handle "YYYY-MM-DD" or ISO strings
    if (date instanceof Date) return date.toISOString().split('T')[0];
    if (typeof date === 'string') return date.split('T')[0];
    return '';
}

function loadData() {
    // Strict Safe Loading
    const saved = localStorage.getItem('driverAppData');
    let parsed = {};

    if (saved) {
        try {
            parsed = JSON.parse(saved);
        } catch (e) {
            console.error("Critical: corrupt driverAppData", e);
            parsed = {};
        }
    }

    // Merge into state with strict array enforcement where possible, 
    // but honestly the user asked for safeParse() usage individually. 
    // However, existing architecture loads one big 'driverAppData' object.
    // We will ensure the properties are arrays after merge.

    state = { ...state, ...parsed };

    // Enforce Arrays (Fallback Safe)
    if (!Array.isArray(state.trips)) state.trips = [];
    if (!Array.isArray(state.sangrias)) state.sangrias = [];
    if (!Array.isArray(state.sessions)) state.sessions = [];
    if (!Array.isArray(state.clients)) state.clients = [];
    if (!Array.isArray(state.receivableTrips)) state.receivableTrips = [];
    if (!Array.isArray(state.appReceivables)) state.appReceivables = [];

    // --- ID NORMALIZATION: Ensure all client IDs and trip clientIds are strings ---
    state.clients.forEach(c => { if (c.id) c.id = String(c.id); });
    state.receivableTrips.forEach(t => {
        if (t.id) t.id = String(t.id);
        if (t.clientId) t.clientId = String(t.clientId);
    });

    // --- DATA MIGRATION: Ensure all entries have dateKey ---
    state.trips.forEach(t => { if (!t.dateKey && t.date) t.dateKey = window.toDateKey(t.date); });
    state.sangrias.forEach(s => { if (!s.dateKey && s.date) s.dateKey = window.toDateKey(s.date); });
    state.sessions.forEach(s => {
        if (!s.dateKey && s.startTime) s.dateKey = window.toDateKey(s.startTime);
        // Migrate legacy trips/expenses inside sessions if they exist
        if (s.tripList) s.tripList.forEach(t => { if (!t.dateKey && t.date) t.dateKey = window.toDateKey(t.date); });
        if (s.expenseList) s.expenseList.forEach(ex => { if (!ex.dateKey && ex.date) ex.dateKey = window.toDateKey(ex.date); });
    });
    if (state.currentShift && !state.currentShift.dateKey && state.currentShift.startTime) {
        state.currentShift.dateKey = window.toDateKey(state.currentShift.startTime);
    }

    if (!state.goalMode) state.goalMode = 'gross';

    // Force Dashboard on Load (User Preference)
    state.currentTab = 'dashboard';

    updateUI();
}
function saveData() {
    localStorage.setItem('driverAppData', JSON.stringify({
        sessions: state.sessions,
        trips: state.trips,
        sangrias: state.sangrias,
        currentShift: state.currentShift,
        dailyGoal: state.dailyGoal,
        goalMode: state.goalMode,
        clients: state.clients,
        receivableTrips: state.receivableTrips,
        appReceivables: state.appReceivables
    }));
}

// UI Navigation
function switchTab(tabId) {
    state.currentTab = tabId;

    // Update Content
    document.querySelectorAll('.tab-content').forEach(tab => {
        const isActive = tab.id === `tab-${tabId}`;
        tab.classList.toggle('active', isActive);
        if (isActive) tab.classList.remove('hidden');
        else tab.classList.add('hidden');
    });

    // Default to 'trips' sub-tab when opening history
    if (tabId === 'trips') {
        renderHistoryTab();
    } else if (tabId === 'goals') {
        renderGoalsTab();
    } else if (tabId === 'receivables') {
        renderReceivablesTab();
    } else if (tabId === 'app-receivables') {
        renderAppReceivablesTab();
    } else if (tabId === 'summary') {
        const today = window.getLocalDayKey ? window.getLocalDayKey() : new Date().toISOString().split('T')[0];
        if (summaryState.currentSubTab === 'daily') {
            renderDailySummary(today);
        } else if (summaryState.currentSubTab === 'monthly') {
            const mKey = `${summaryState.monthlyYear}-${String(summaryState.monthlyMonth + 1).padStart(2, '0')}`;
            renderMonthlySummary(mKey);
        } else if (summaryState.currentSubTab === 'period') {
            renderPeriodSummary();
        }
    }
    updateUI();
}


window.resetAllData = function () {
    if (confirm("ATENÇÃO: Isso apagará permanentemente todo o seu histórico, corridas, despesas e configurações. Deseja continuar?")) {
        localStorage.removeItem('driverAppData');
        location.reload();
    }
};




// Close Modal Function
// ---------------------------------------------------
// UNIFIED SHIFT CLICK HANDLER to prevent binding errors
// ---------------------------------------------------
window.handleShiftClick = function () {
    console.log('🔘 Shift Button Clicked! Current Context:', state.currentShift);

    // Safety check for day active
    const isDayActive = state.currentShift && state.currentShift.status === 'active';

    if (isDayActive) {
        console.log('Day is active -> Opening End Day Modal');
        window.openEndDayModal();
    } else {
        console.log('Day is inactive -> Opening Start Day Modal');
        window.openStartDayModal();
    }
};

window.openStartDayModal = function () {
    console.log('🚀 openStartDayModal EXECUTED!');

    // Double check just in case
    if (state.currentShift && state.currentShift.status === 'active') {
        alert('O dia já está em andamento! Use o botão Encerrar Dia.');
        return;
    }

    const kmInput = document.getElementById('shift-start-km');
    if (kmInput) kmInput.value = '';

    const overlay = document.getElementById('modal-overlay');
    const modal = document.getElementById('modal-shift-start');

    if (!overlay || !modal) {
        alert("Erro: Modal não encontrado no HTML.");
        return;
    }

    // MEGA FORCE VISIBILITY
    overlay.classList.remove('hidden');
    overlay.style.cssText = 'display: flex !important; opacity: 1 !important; z-index: 999999 !important; pointer-events: auto !important; position: fixed !important; inset: 0 !important; background: rgba(0,0,0,0.85) !important;';

    modal.classList.remove('hidden');
    modal.style.cssText = 'display: block !important; opacity: 1 !important; z-index: 1000000 !important; transform: none !important;';

    console.log('Modal Forced Object:', overlay);

    setTimeout(() => kmInput?.focus(), 100);
};

// ---------------------------------------------------
// GLOBAL MODAL ACTIONS (Redefined for Safety)
// ---------------------------------------------------

window.closeModal = function () {
    console.log('❌ Closing Modals...');
    const overlay = document.getElementById('modal-overlay');
    const modals = document.querySelectorAll('.modal');

    // Reset Overlay
    if (overlay) {
        overlay.classList.add('hidden');
        // Reset the forced styles we added
        overlay.style.display = '';
        overlay.style.opacity = '';
        overlay.style.pointerEvents = '';
        overlay.style.zIndex = '';
        overlay.style.position = '';
        overlay.style.inset = '';
        overlay.style.background = '';
    }

    // Reset Modals
    modals.forEach(modal => {
        modal.classList.add('hidden');
        modal.style.display = '';
        modal.style.opacity = '';
        modal.style.zIndex = '';
        modal.style.transform = '';
    });
};

window.confirmStartDay = function () {
    console.log('✅ Confirming Start Day...');

    // ARCHIVE PREVIOUS DAY DATA (Reset Logic)
    // Moves visible trips from the "still active" view to the archive of the last session
    if (state.sessions && state.sessions.length > 0) {
        const lastClosed = state.sessions[0];

        // Move Active Trips to Archive
        if (state.trips && state.trips.length > 0) {
            lastClosed.tripList = [...state.trips];
            state.trips = [];
        }

        // Move Active Expenses to Archive
        if (state.sangrias && state.sangrias.length > 0) {
            lastClosed.expenseList = [...state.sangrias];
            state.sangrias = [];
        }
    }

    const kmInput = document.getElementById('shift-start-km');
    // Parse KM safely
    let kmVal = 0;
    if (kmInput && kmInput.value) {
        // Remove dots, replace comma with dot
        kmVal = parseFloat(kmInput.value.replace(/\./g, '').replace(',', '.')) || 0;
    }

    state.currentShift = {
        id: String(Date.now()),
        startTime: new Date().toISOString(),
        status: 'active',
        odometerStart: kmVal,
        odometerEnd: 0,
        kmRodados: 0,
        dateKey: window.toDateKey()
    };

    saveData();
    closeModal();
    updateUI();
    showCenterAnimation('start');

    // Auto refresh summary if active
    if (typeof refreshDailySummary === 'function') refreshDailySummary();
};

window.openEndDayModal = function () {
    if (!state.currentShift) return;
    console.log('Opening End Day Modal');

    // Reset error and fields
    const errorEl = document.getElementById('shift-end-error');
    if (errorEl) errorEl.classList.add('hidden');

    const kmInput = document.getElementById('shift-end-km');
    if (kmInput) {
        kmInput.value = '';
        kmInput.placeholder = state.currentShift.odometerStart > 0 ?
            `Mínimo: ${formatDecimal(state.currentShift.odometerStart)}` : "Ex: 50150,0";
    }

    const obsInput = document.getElementById('shift-end-observation');
    if (obsInput) obsInput.value = '';

    const hintEl = document.getElementById('hint-km-required');
    if (hintEl) {
        if (state.currentShift.odometerStart > 0) {
            hintEl.classList.remove('hidden');
        } else {
            hintEl.classList.add('hidden');
        }
    }

    // Show modal
    const overlay = document.getElementById('modal-overlay');
    const modal = document.getElementById('modal-shift-end');

    if (overlay) {
        overlay.classList.remove('hidden');
        overlay.style.cssText = 'display: flex !important; position: fixed !important; top: 0; left: 0; width: 100%; height: 100%; z-index: 9999; background: rgba(0,0,0,0.8); opacity: 1; pointer-events: auto;';
    }
    if (modal) {
        modal.classList.remove('hidden');
        modal.style.cssText = 'display: block !important; opacity: 1 !important; visibility: visible !important;';
    }

    // Focus
    setTimeout(() => kmInput?.focus(), 100);
};

window.confirmEndDay = function () {
    console.log('Confirming End Day');
    const kmStart = state.currentShift.odometerStart || 0;
    const kmEndStr = document.getElementById('shift-end-km').value;
    const kmEnd = parsePtNumber(kmEndStr);
    const obs = document.getElementById('shift-end-observation').value;

    // Rules
    if (kmStart > 0) {
        if (!kmEndStr || kmEnd <= kmStart) {
            alert('A quilometragem final deve ser maior que a inicial!');
            const errorEl = document.getElementById('shift-end-error');
            if (errorEl) {
                errorEl.textContent = 'A KM final deve ser maior que a inicial.';
                errorEl.classList.remove('hidden');
            }
            return;
        }
    }

    // Calculate KM
    const kmDiff = (kmEnd > 0 && kmEnd >= kmStart) ? (kmEnd - kmStart) : 0;

    // Get stats for the day to freeze them
    const stats = getTodayStats();

    const closingShift = {
        ...state.currentShift,
        endTime: new Date().toISOString(),
        status: 'closed',
        odometerEnd: kmEnd,
        kmRodados: kmDiff,
        observation: obs,
        income: stats.income,
        expenses: stats.expenses // Total numeric value
    };

    state.sessions.unshift(closingShift);
    state.currentShift = null;

    saveData();
    closeModal();
    updateUI();
    showCenterAnimation('end');

    // Auto refresh summary if active
    if (typeof refreshDailySummary === 'function') refreshDailySummary();
};

window.toggleHistoryTab = function (subTab) {
    // FORCE Update Buttons
    const buttons = document.querySelectorAll('.sub-tab-btn');
    buttons.forEach(btn => {
        if (btn.id === `sub-btn-${subTab}`) {
            btn.classList.add('active');
            btn.style.background = 'var(--primary)'; // Force style
            btn.style.color = 'white';
        } else {
            btn.classList.remove('active');
            btn.style.background = 'transparent';
            btn.style.color = 'var(--text-muted)';
        }
    });

    // FORCE Update Content
    const contents = document.querySelectorAll('.sub-content');
    contents.forEach(content => {
        if (content.id === `sub-content-${subTab}`) {
            content.classList.remove('hidden');
            content.classList.add('active');
            content.style.display = 'block'; // Force display
        } else {
            content.classList.add('hidden');
            content.classList.remove('active');
            content.style.display = 'none'; // Force hide
        }
    });

    // Refresh UI to ensure lists are populated
    updateUI();
};

// Modal Logic
function openModal(type, id = null, mode = 'new') {
    // Clear any pending summary opening to prevent collision
    if (state.summaryTimeout) {
        clearTimeout(state.summaryTimeout);
        state.summaryTimeout = null;
    }

    // Restriction: Can only add Trip/Sangria if Day is Started
    if ((type === 'trip' || type === 'sangria') && mode === 'new') {
        if (!state.currentShift || state.currentShift.status !== 'active') {
            alert('Você precisa iniciar o dia antes de lançar corridas ou despesas.');
            return;
        }
    }

    state.modalType = type;
    state.editingId = id;
    state.modalMode = mode;

    let title = '';
    let btnText = '';

    if (type === 'end-day') {
        title = 'Encerrar Dia';
        btnText = 'Confirmar';
    } else if (mode === 'new') {
        title = type === 'trip' ? 'Nova Viagem' : 'Nova Despesa';
        btnText = 'Confirmar';
    } else if (mode === 'edit') {
        title = type === 'trip' ? 'Editar Viagem' : 'Editar Despesa';
        btnText = 'Atualizar';
    } else if (mode === 'delete') {
        title = type === 'trip' ? 'Excluir Viagem' : 'Excluir Despesa';
        btnText = 'Confirmar Exclusão';
    }
    const modalTitleEl = document.getElementById('modal-title');

    if (modalTitleEl) {
        modalTitleEl.style.display = 'block';
        modalTitleEl.textContent = title;
    }
    const submitBtnEl = document.getElementById('btn-submit-modal');
    if (submitBtnEl) submitBtnEl.textContent = btnText;

    // Dynamic Label for the value field
    const entryValLabel = document.getElementById('entry-value-label');
    if (entryValLabel) entryValLabel.textContent = type === 'trip' ? 'Valor da Corrida' : 'Valor da Despesa';

    // Toggle trip fields and calculator visibility
    const tripFields = document.getElementById('trip-only-fields');
    const tripEstimation = document.getElementById('trip-estimation-calculator');
    const tripChangeCalc = document.getElementById('trip-change-calculator');
    const sangriaFields = document.getElementById('sangria-only-fields');
    const valueShortcuts = document.getElementById('value-shortcuts'); // Renamed from sangria-shortcuts
    const shiftFields = document.getElementById('shift-only-fields');
    const shiftStartGroup = document.getElementById('shift-start-group');
    const shiftEndGroup = document.getElementById('shift-end-group');

    // Reset visibility and required attributes
    if (tripFields) tripFields.style.display = 'none';
    if (tripEstimation) tripEstimation.style.display = 'none';
    if (tripChangeCalc) tripChangeCalc.style.display = 'none';
    if (sangriaFields) sangriaFields.classList.add('hidden');

    // Show shortcuts for both by default, but hide if shift modal
    if (valueShortcuts) valueShortcuts.classList.remove('hidden');

    if (shiftFields) shiftFields.classList.add('hidden');
    if (shiftStartGroup) shiftStartGroup.classList.add('hidden');
    if (shiftEndGroup) shiftEndGroup.classList.add('hidden');

    const entryValEl = document.getElementById('entry-value');
    const entryDescEl = document.getElementById('entry-desc');
    const valueGroup = entryValEl ? entryValEl.parentElement : null;
    const descGroup = entryDescEl ? entryDescEl.parentElement : null;
    const valInput = entryValEl;

    // Reset required attribute
    valInput.required = false;

    if (type === 'trip' && mode !== 'delete') {
        tripFields.style.display = 'block';
        if (tripEstimation) tripEstimation.style.display = 'block';
        if (tripEstimation) tripEstimation.style.display = 'block';

        // Initial check for Calculator visibility (Only for Dinheiro)
        const payMethod = document.querySelector('input[name="pay-method"]:checked')?.value;
        if (tripChangeCalc) {
            if (payMethod === 'Dinheiro') {
                tripChangeCalc.classList.remove('hidden');
                tripChangeCalc.style.display = 'block'; // Ensure block
            } else {
                tripChangeCalc.classList.add('hidden');
            }
        }
        if (valueGroup) valueGroup.style.display = 'block';
        if (descGroup) descGroup.style.display = 'block';
        if (valInput) valInput.required = true;
    } else if (type === 'sangria' && mode !== 'delete') {
        if (sangriaFields) sangriaFields.classList.remove('hidden');
        if (valueShortcuts) valueShortcuts.classList.remove('hidden');
        if (valueGroup) valueGroup.style.display = 'block';
        if (descGroup) descGroup.style.display = 'block';
        if (valInput) valInput.required = true;

        const modalEl = document.getElementById('modal-standard-entry');
        if (modalEl) modalEl.style.maxWidth = '320px';
    } else if (type === 'end-day') {
        shiftFields.classList.remove('hidden');
        shiftEndGroup.classList.remove('hidden');
        if (valueGroup) valueGroup.style.display = 'none';
        if (descGroup) descGroup.style.display = 'none';
        const entryVal = document.getElementById('entry-value');
        if (entryVal) entryVal.required = false;
        const shiftObs = document.getElementById('shift-observation');
        if (shiftObs) shiftObs.disabled = false;

        // JS styling removed to allow CSS control
        const modalEl = document.getElementById('modal-standard-entry');
        if (modalEl) modalEl.style.maxWidth = '320px';

        // Odometer Logic: Show End Input only if Start was provided
        const endOdoGroup = document.getElementById('odometer-end-group');
        const endOdoInput = document.getElementById('odometer-end');

        if (state.currentShift && state.currentShift.odometerStart) {
            endOdoGroup.classList.remove('hidden');
            endOdoInput.required = true;
            endOdoInput.placeholder = "Ex: 52510"; // Updated placeholder
            endOdoInput.value = '';

            // Visual label update to indicate mandatory
            const label = endOdoGroup.querySelector('label');
            if (label) label.textContent = 'Quilometragem Final (Obrigatório)';
        } else {
            if (endOdoGroup) endOdoGroup.classList.add('hidden');
            if (endOdoInput) endOdoInput.required = false;
        }

    } else {
        if (valueGroup) valueGroup.style.display = 'block';
        if (descGroup) descGroup.style.display = 'block';
        const entryVal = document.getElementById('entry-value');
        if (entryVal) entryVal.required = mode !== 'delete';
    }

    // Toggle justification visibility
    const justificationGroup = document.getElementById('justification-group');
    const justificationInput = document.getElementById('entry-justification');

    if (justificationGroup && justificationInput) {
        if (mode === 'new') {
            justificationGroup.classList.add('hidden');
            justificationInput.required = false;
        } else {
            justificationGroup.classList.remove('hidden');
            const label = justificationGroup.querySelector('label');
            if (label) label.textContent = mode === 'delete' ? 'Motivo da Exclusão (Opcional)' : 'Justificativa / Motivo';
            justificationInput.required = false;
            // Auto-focus if delete
            if (mode === 'delete') setTimeout(() => justificationInput.focus(), 100);
        }
    }

    // Force Button Text Translation
    const submitBtn = document.getElementById('btn-submit-modal');
    if (submitBtn) {
        if (mode === 'delete') {
            submitBtn.textContent = 'Excluir';
            submitBtn.classList.add('btn-danger'); // Add red style if available
        } else if (mode === 'edit') {
            submitBtn.textContent = 'Salvar';
            submitBtn.classList.remove('btn-danger');
        } else {
            submitBtn.textContent = 'Confirmar';
            submitBtn.classList.remove('btn-danger');
        }
    }

    const modalEl = document.getElementById('modal-standard-entry');

    // Populate data if editing or deleting
    if (id) {
        const item = [...(state.trips || []), ...(state.sangrias || [])].find(i => String(i.id) === String(id));
        if (item) {
            const entryValueInput = document.getElementById('entry-value');
            const entryDescInput = document.getElementById('entry-desc');
            const entryJustificationInput = document.getElementById('entry-justification');

            if (entryValueInput) entryValueInput.value = maskCurrency(Math.round(item.value * 100));
            if (entryDescInput) entryDescInput.value = item.desc || '';
            if (entryJustificationInput) entryJustificationInput.value = mode === 'delete' ? '' : (item.justification || '');

            // Force update calculator displays
            updateChangeResult();
            updateSmartBills();

            // Set Payment Method
            if (item.payMethod) {
                const payRadio = document.querySelector(`input[name="pay-method"][value="${item.payMethod}"]`);
                if (payRadio) payRadio.checked = true;

                const calc = document.getElementById('change-calculator');
                if (calc) {
                    if (item.payMethod === 'Dinheiro') {
                        calc.classList.remove('hidden');
                        updateSmartBills();
                    } else {
                        calc.classList.add('hidden');
                    }
                }
            }

            if (type === 'trip' && mode !== 'delete') {
                const radio = document.querySelector(`input[name="app-choice"][value="${item.app}"]`);
                if (radio) {
                    radio.checked = true;
                } else {
                    const otherRadio = document.querySelector('input[name="app-choice"][value="Outros"]');
                    if (otherRadio) otherRadio.checked = true;
                    const otherGroup = document.getElementById('other-app-group');
                    if (otherGroup) otherGroup.classList.remove('hidden');
                    const otherName = document.getElementById('other-app-name');
                    if (otherName) otherName.value = item.app || '';
                }
            }
        }
    }

    const overlay = document.getElementById('modal-overlay');
    const standardModal = document.getElementById('modal-standard-entry');
    if (overlay) overlay.classList.remove('hidden');
    if (standardModal) standardModal.classList.remove('hidden');

    // Estimation: Reset and Load
    if (type === 'trip') {
        if (typeof resetEstimationSection === 'function') resetEstimationSection();
    }

    if (mode !== 'delete') {
        const valInputEl = document.getElementById('entry-value');
        if (valInputEl) setTimeout(() => valInputEl.focus(), 100);
    } else {
        const justificationInputEl = document.getElementById('entry-justification');
        if (justificationInputEl) setTimeout(() => justificationInputEl.focus(), 100);
    }
}

function closeModal() {
    // Helper for safe DOM manipulation
    const safeAddClass = (id, cls) => { const el = document.getElementById(id); if (el) el.classList.add(cls); };
    const safeRemoveClass = (id, cls) => { const el = document.getElementById(id); if (el) el.classList.remove(cls); };
    const safeSetValue = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };

    safeAddClass('modal-overlay', 'hidden');
    safeAddClass('modal-standard-entry', 'hidden');
    safeAddClass('modal-shift-start', 'hidden');
    safeAddClass('modal-shift-end', 'hidden');
    safeAddClass('modal-new-client', 'hidden');
    safeAddClass('modal-new-receivable', 'hidden');
    safeAddClass('modal-import', 'hidden');

    state.editingClientId = null; // Reset editing state
    document.getElementById('entry-form')?.reset();

    safeAddClass('other-app-group', 'hidden');
    safeAddClass('pix-received-group', 'hidden');

    const pixToggle = document.getElementById('pix-received-toggle');
    if (pixToggle) pixToggle.checked = true;

    safeAddClass('sangria-only-fields', 'hidden');
    safeAddClass('value-shortcuts', 'hidden'); // Renamed
    safeSetValue('sangria-type', '');

    safeAddClass('shift-only-fields', 'hidden');
    safeAddClass('shift-start-group', 'hidden');
    safeAddClass('shift-end-group', 'hidden');

    safeRemoveClass('value-group', 'hidden');
    safeRemoveClass('desc-group', 'hidden');

    const sangriaRadios = document.getElementsByName('sangria-pay-method');
    if (sangriaRadios.length > 0) sangriaRadios[0].checked = true;

    // Reset Calculator & Payments
    safeRemoveClass('payment-calc-block', 'hidden');
    // safeRemoveClass('change-calculator', 'hidden'); // Old ID removed

    // Reset Change Calculator Toggle
    safeAddClass('change-calculator-content', 'hidden');
    const chgIcon = document.getElementById('change-calc-toggle-icon');
    if (chgIcon) chgIcon.style.transform = 'rotate(0deg)';

    // Reset Modal Styles
    const modalEntry = document.getElementById('modal-standard-entry');
    const modalEl = modalEntry ? modalEntry.querySelector('.modal') : null;
    if (modalEl) modalEl.style.maxWidth = ''; // Reset to CSS default

    const moneyRadio = document.querySelector('input[name="pay-method"][value="Dinheiro"]');
    if (moneyRadio) moneyRadio.checked = true;

    safeSetValue('received-value', '');

    const calcDisplay = document.getElementById('calc-change-display');
    if (calcDisplay) calcDisplay.textContent = 'R$ 0,00';

    // Safely call updateSmartBills if it exists
    if (typeof updateSmartBills === 'function') updateSmartBills();

    // Reset field visibilities and requirements
    const valInput = document.getElementById('entry-value');
    if (valInput) {
        if (valInput.parentElement) valInput.parentElement.style.display = 'block';
        valInput.required = true;
    }

    const descInput = document.getElementById('entry-desc');
    if (descInput && descInput.parentElement) {
        descInput.parentElement.style.display = 'block';
    }

    const justificationGroup = document.getElementById('justification-group');
    if (justificationGroup) justificationGroup.style.display = 'none';

    const justificationInput = document.getElementById('entry-justification');
    if (justificationInput) justificationInput.required = false;

    const odoEnd = document.getElementById('odometer-end');
    if (odoEnd) odoEnd.required = false;

    state.editingId = null;
    state.modalMode = 'new';
    state.modalType = null;
}

// === IMPORT HISTORY LOGIC ===
window.openImportModal = function () {
    state.modalType = 'import';
    // Removed generic overlay to prevent conflict/transparency issue
    // document.getElementById('modal-overlay').classList.remove('hidden'); 
    document.getElementById('modal-import').classList.remove('hidden');
    resetImportModal();
};

function resetImportModal() {
    document.getElementById('import-manual-form').reset();
    document.getElementById('import-file').value = '';
    document.getElementById('import-preview-container').classList.add('hidden');
    document.getElementById('import-confirm-btn').disabled = true;
}

window.handleManualImport = function (e) {
    e.preventDefault();
    const date = document.getElementById('import-date').value;
    const income = parseCurrency(document.getElementById('import-income').value);
    const expenses = parseCurrency(document.getElementById('import-expenses').value);
    const hours = parseFloat(document.getElementById('import-hours').value) || 0;

    if (!date || income === 0) {
        alert('Por favor, informe ao menos a data e os ganhos.');
        return;
    }

    const previewData = [{
        date,
        income,
        expenses,
        hours
    }];

    renderImportPreview(previewData);
};

window.handleFileSelect = function (e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (event) {
        const text = event.target.result;
        parseCSVImport(text);
    };
    reader.readAsText(file);
};

function parseCSVImport(text) {
    const lines = text.split('\n').filter(line => line.trim() !== '');
    const data = [];

    // Skip header and parse lines
    // Expected: Date, Income, Expenses, Hours
    for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(/[;,]/);
        if (cols.length >= 2) {
            data.push({
                date: cols[0].trim(),
                income: parseDecimal(cols[1]),
                expenses: parseDecimal(cols[2] || '0'),
                hours: parseDecimal(cols[3] || '0')
            });
        }
    }

    if (data.length > 0) {
        renderImportPreview(data);
    } else {
        alert('Não foi possível ler dados do arquivo. Verifique o formato CSV.');
    }
}

let pendingImportData = [];

function renderImportPreview(data) {
    pendingImportData = data;
    const body = document.getElementById('import-preview-body');
    body.innerHTML = '';

    data.forEach((item, index) => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${item.date}</td>
            <td class="success">R$ ${formatDecimal(item.income, 2)}</td>
            <td class="danger">R$ ${formatDecimal(item.expenses, 2)}</td>
            <td>${item.hours}h</td>
        `;
        body.appendChild(row);
    });

    document.getElementById('import-preview-container').classList.remove('hidden');
    document.getElementById('import-confirm-btn').disabled = false;
}

window.confirmImport = function () {
    if (pendingImportData.length === 0) return;

    pendingImportData.forEach(item => {
        const sessionId = 'import_' + Date.now() + Math.random().toString(36).substr(2, 5);
        const startTime = `${item.date}T08:00:00.000Z`;
        const endTime = `${item.date}T${Math.floor(8 + (item.hours || 0))}:00:00.000Z`;

        // Create a pseudo-session
        const session = {
            id: sessionId,
            startTime: startTime,
            endTime: endTime,
            status: 'closed',
            odometerStart: 0,
            odometerEnd: 0,
            kmRodados: 0,
            income: item.income,
            expenses: item.expenses,
            observation: 'Importado',
            isImported: true
        };

        // Create a summary trip
        const trip = {
            id: 'trip_' + sessionId,
            sessionId: sessionId,
            date: startTime,
            value: item.income,
            desc: 'Ganhos Importados',
            payMethod: 'Dinheiro',
            received: true,
            isImported: true
        };

        // Create a summary expense if any
        if (item.expenses > 0) {
            const sangria = {
                id: 'exp_' + sessionId,
                sessionId: sessionId,
                date: startTime,
                value: item.expenses,
                desc: 'Despesas Importadas',
                isImported: true
            };
            state.sangrias.push(sangria);
        }

        state.sessions.unshift(session);
        state.trips.push(trip);
    });

    saveData();
    closeModal();
    updateUI();
    showSuccessMessage('Sucesso!', `${pendingImportData.length} registros importados.`, '📥');
};

// Listen for App Choice Changes
document.querySelectorAll('input[name="app-choice"]').forEach(input => {
    input.addEventListener('change', (e) => {
        const otherGroup = document.getElementById('other-app-group');
        if (e.target.value === 'Outros') {
            otherGroup.classList.remove('hidden');
            document.getElementById('other-app-name').focus();
        } else {
            otherGroup.classList.add('hidden');
        }
    });
});

// Event listener for the input mask
document.getElementById('entry-value').addEventListener('input', (e) => {
    e.target.value = maskCurrency(e.target.value);
    updateChangeResult();
    updateSmartBills();
});

document.getElementById('received-value').addEventListener('input', (e) => {
    e.target.value = maskCurrency(e.target.value);
    updateChangeResult();
});

document.getElementById('receivable-value').addEventListener('input', (e) => {
    e.target.value = maskCurrency(e.target.value);
});



// Payment Method Auto-Calculator & UI Logic
document.querySelectorAll('input[name="pay-method"]').forEach(input => {
    input.addEventListener('change', (e) => {
        const changeCalc = document.getElementById('trip-change-calculator');
        const pixGroup = document.getElementById('pix-received-group');
        const pixInfo = document.getElementById('pix-info-msg');
        const appInfo = document.getElementById('app-info-msg');

        // Reset visibility
        if (changeCalc) changeCalc.classList.add('hidden');
        if (pixGroup) pixGroup.classList.add('hidden'); // Force hide legacy toggle
        if (pixInfo) pixInfo.classList.add('hidden');
        if (appInfo) appInfo.classList.add('hidden');

        if (e.target.value === 'Dinheiro') {
            if (changeCalc) changeCalc.classList.remove('hidden');
            updateChangeResult();
            if (typeof updateSmartBills === 'function') updateSmartBills();

            // Focus
            const recVal = document.getElementById('received-value');
            if (recVal) setTimeout(() => recVal.focus(), 100);

        } else if (e.target.value === 'PIX') {
            if (pixInfo) pixInfo.classList.remove('hidden');

            // Implicitly treated as received in save logic
        } else if (e.target.value === 'App') {
            if (appInfo) appInfo.classList.remove('hidden');
        } else {
            // Cartão: minimal interface
        }
    });
});

// Sangria Type Change Listener
document.getElementById('sangria-type').addEventListener('change', (e) => {
    const otherGroup = document.getElementById('sangria-other-group');
    if (e.target.value === 'Outros') {
        otherGroup.classList.remove('hidden');
        document.getElementById('sangria-other-desc').required = true;
        setTimeout(() => document.getElementById('sangria-other-desc').focus(), 100);
    } else {
        otherGroup.classList.add('hidden');
        document.getElementById('sangria-other-desc').required = false;
        document.getElementById('sangria-other-desc').value = '';
    }
});

// Calculator Logic
function addValueToEntry(amount) {
    const input = document.getElementById('entry-value');
    const currentVal = parseBRL(input.value);
    const newVal = currentVal + amount;
    input.value = maskCurrency(newVal * 100);
}

function addValueToReceived(amount) {
    const input = document.getElementById('received-value');
    const currentVal = parseBRL(input.value);
    const newVal = currentVal + amount;
    input.value = maskCurrency(newVal * 100);
    updateChangeResult();
}

function parseBRL(value) {
    if (!value) return 0;
    // Remove "R$", spaces, and dots (thousands). Keep comma and minus.
    const clean = String(value).replace(/[^\d,-]/g, '').replace(/\./g, '').replace(',', '.');
    return parseFloat(clean) || 0;
}

function updateSmartBills() {
    // Buttons are now static additive shortcuts (+5, +10, etc.)
}

function updateChangeResult() {
    const valInput = document.getElementById('entry-value').value;
    const recInput = document.getElementById('received-value').value;

    const entryValue = parseBRL(valInput);
    const receivedValue = parseBRL(recInput);

    const change = Math.max(0, receivedValue - entryValue);

    // Update Display Elements
    document.getElementById('calc-change-display').textContent = formatCurrency(change);
}

// Main Form Submission
// Main Form Submission
document.getElementById('entry-form').addEventListener('submit', (e) => {
    e.preventDefault();

    // === START DAY LOGIC REMOVED FROM FORM SUBMISSION (Now handled directly in startShift) ===

    if (state.modalType === 'end-day') {
        if (!state.currentShift) return;

        const odoEnd = document.getElementById('odometer-end').value;
        const obs = document.getElementById('shift-observation').value;
        const endVal = odoEnd ? parseCurrency(odoEnd) : 0;

        // Validation: End Odometer must be > Start Odometer (Must be different)
        if (state.currentShift.odometerStart && state.currentShift.odometerStart > 0) {
            if (endVal <= state.currentShift.odometerStart) {
                alert("A quilometragem final deve ser maior que a inicial.");
                return; // Stop submission
            }
        }

        // Calculate KM
        let km = 0;
        if (state.currentShift.odometerStart && endVal >= state.currentShift.odometerStart) {
            km = endVal - state.currentShift.odometerStart;
        }

        // Close Shift
        const closingShift = {
            ...state.currentShift,
            endTime: new Date().toISOString(),
            status: 'closed',
            odometerEnd: endVal,
            kmRodados: km,
            observation: obs,
            // Calculate final totals for storage
            income: getTodayStats().income,
            expenses: getTodayStats().expenses
        };

        // Add to history
        state.sessions.unshift(closingShift);
        state.currentShift = null; // Reset active shift

        saveData();
        closeModal();
        updateUI();

        showSuccessMessage('Descanso merecido!', 'Dia encerrado com sucesso!', '🌙');

        // Show summary of closed day
        // state.summaryTimeout = setTimeout(() => openModal('summary', closingShift.id), 2200); // Removed
        return;
    }

    // ... Standard (Trip/Sangria) Logic ...
    // ... Standard (Trip/Sangria) Logic ...
    const amountVal = document.getElementById('entry-value').value;
    const value = parseCurrency(amountVal); // Use helper
    let desc = document.getElementById('entry-desc').value;
    let payMethod = document.querySelector('input[name="pay-method"]:checked')?.value || 'Dinheiro';
    let justification = document.getElementById('entry-justification').value;

    if (state.modalMode === 'delete') {
        if (state.modalType === 'trip') {
            state.trips = state.trips.filter(t => String(t.id) !== String(state.editingId));
            // Also remove from receivableTrips if it matches (edge case if we link them later)
        } else {
            state.sangrias = state.sangrias.filter(s => String(s.id) !== String(state.editingId));
        }
        closeModal();
        saveData();
        updateUI();

        // Auto refresh summary if active
        if (typeof refreshDailySummary === 'function') refreshDailySummary();

        // Re-render Daily Details if open
        const dailyModal = document.getElementById('modal-daily-details');
        if (dailyModal && !dailyModal.classList.contains('hidden')) {
            openDailyDetailsModal(state.viewingSessionId || (state.currentShift ? state.currentShift.id : null));
        }
        return;
    }

    const now = new Date();
    const isoString = now.toISOString();
    const dateKey = window.toDateKey(isoString);

    // New or Edit
    const entryData = {
        id: state.editingId || String(Date.now()),
        value: value,
        desc: desc,
        date: state.editingId ? undefined : isoString, // Original ISO
        dateKey: state.editingId ? undefined : dateKey, // Standardized key
        createdAt: state.editingId ? undefined : isoString,
        sessionId: state.currentShift ? state.currentShift.id : (state.sessions[0]?.id || 'legacy'),
        payMethod: payMethod,
        received: payMethod !== 'App', // Details: App payments are pending
        justification: justification
    };

    // Preserve original dates on edit
    if (state.editingId) {
        const originalList = state.modalType === 'trip' ? state.trips : state.sangrias;
        const original = originalList.find(i => String(i.id) === String(state.editingId));
        if (original) {
            entryData.date = original.date;
            entryData.dateKey = original.dateKey || window.toDateKey(original.date);
            entryData.createdAt = original.createdAt || original.date;
        }
    }

    // App Choice logic for Trips
    if (state.modalType === 'trip') {
        const appChoice = document.querySelector('input[name="app-choice"]:checked')?.value;
        if (appChoice === 'Outros') {
            entryData.app = document.getElementById('other-app-name').value || 'Outros';
        } else {
            entryData.app = appChoice;
        }

        // Estimation Data (Optional storage)
        const estDist = document.getElementById('est-distance').value;
        const estFixed = document.getElementById('est-fixed-fee') ? document.getElementById('est-fixed-fee').value : '';

        if (estDist || estFixed) {
            entryData.estimation = {
                distance: parseFloat(estDist) || 0,
                extraCosts: parseFloat(estFixed) || 0,
                costPerKm: parseFloat(document.getElementById('est-rate-km').value) || 0,
                estimatedValue: parseCurrency(document.getElementById('est-total-value').textContent.replace(/[^0-9,.-]/g, ''))
            };
            // Update text of user preference rates
            localStorage.setItem('driverApp_rates', JSON.stringify({
                km: document.getElementById('est-rate-km').value,
                fixed: estFixed || '0,00'
            }));
        }
    }

    // Sangria Type Logic
    if (state.modalType === 'sangria') {
        const sangriaType = document.getElementById('sangria-type').value;

        // Validation: Require Type Selection
        if (!sangriaType && state.modalMode !== 'delete') {
            alert('Por favor, selecione o Tipo de Despesa.');
            return; // Stop submission
        }

        if (sangriaType === 'Outros') {
            entryData.desc = document.getElementById('sangria-other-desc').value || 'Outros';
        } else {
            entryData.desc = sangriaType;
        }
        // Override payMethod for sangria
        entryData.payMethod = document.querySelector('input[name="sangria-pay-method"]:checked')?.value || 'Dinheiro';
    }


    if (state.modalMode === 'edit') {
        if (state.modalType === 'trip') {
            const idx = state.trips.findIndex(t => String(t.id) === String(state.editingId));
            if (idx !== -1) state.trips[idx] = { ...state.trips[idx], ...entryData };
        } else {
            const idx = state.sangrias.findIndex(s => String(s.id) === String(state.editingId));
            if (idx !== -1) state.sangrias[idx] = { ...state.sangrias[idx], ...entryData };
        }
    } else {
        // New
        // Prevent adding trips/sangrias if no active session
        if ((state.modalType === 'trip' || state.modalType === 'sangria') &&
            (!state.currentShift || state.currentShift.status !== 'active')) {
            // Auto-create a legacy/fallback session if none exists, or just allow it.
            // For now, we will simply allow it and assign to a generic/legacy session id in logic above.
            // check line 767: sessionId: state.currentShift ? state.currentShift.id : (state.sessions[0]?.id || 'legacy'),
            // This logic already handles missing shift. So we just remove the blocker.
        }

        if (state.modalType === 'trip') {
            state.trips.unshift(entryData);

            // AUTO-REGISTRATION FOR APP RECEIVABLES
            if (entryData.payMethod === 'App') {
                const appRec = {
                    id: 'app_' + entryData.id,
                    tripId: entryData.id,
                    app: entryData.app,
                    date: entryData.date,
                    value: entryData.value,
                    status: 'pending',
                    receivedAt: null
                };
                if (!state.appReceivables) state.appReceivables = [];
                state.appReceivables.unshift(appRec);
            }
        } else if (state.modalType === 'sangria') {
            state.sangrias.unshift(entryData);
        }
    }

    // Capture state before closing modal (which resets these values)
    const currentModalType = state.modalType;
    const currentModalMode = state.modalMode;

    saveData();
    updateUI();
    closeModal();

    // Auto refresh summary if active
    if (typeof refreshDailySummary === 'function') refreshDailySummary();

    // Simple Toast Notification
    if (currentModalMode === 'new') {
        if (currentModalType === 'trip') {
            const valStr = formatCurrency(entryData.value);
            let methodStr = entryData.payMethod;

            if (methodStr === 'App') {
                methodStr = 'Pelo App (Pendente)';
            }

            showCenterAnimation('trip', 'Corrida Registrada!', `+ ${valStr} • ${methodStr}`);
        } else if (currentModalType === 'sangria') {
            showToast('Despesa salva', '💸');
        }
    } else if (currentModalMode === 'edit') {
        showToast('Alteração salva', '✏️');
    }
});

// History Actions
function deleteEntry(id, type) {
    // Open modal in delete mode to ask for justification
    openModal(type, id, 'delete');
}

// Formatting Helpers
function formatCurrency(val) {
    const formatted = Math.abs(val).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    return val < 0 ? formatted.replace('R$', 'R$ -') : formatted;
}

function formatDate(iso) {
    if (!iso) return '--:--';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '--:--';
    return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

// Helper to calculate stats for a specific session ID
function calculateSessionStats(sessionId) {
    if (!sessionId) return { income: 0, expenses: 0, net: 0, count: 0 };

    // Filter items linked to this session
    const sessionTrips = state.trips.filter(t => t.sessionId === sessionId);
    const sessionSangrias = state.sangrias.filter(s => s.sessionId === sessionId);

    const income = sessionTrips.reduce((acc, t) => acc + t.value, 0);
    const expenses = sessionSangrias.reduce((acc, s) => acc + s.value, 0);

    return {
        income,
        expenses,
        net: income - expenses,
        tripCount: sessionTrips.length,
        sangriaCount: sessionSangrias.length
    };
}

// Helper to calculate total received receivables for a date or range
// Helper to get total received receivables in a date range (Inclusive)
function getReceivablesTotal(startDateStr, endDateStr) {
    if (!startDateStr || !endDateStr) return 0;

    // Robust Date Parsing to Local Time to avoid UTC offset issues
    // startDateStr is YYYY-MM-DD
    const [sY, sM, sD] = startDateStr.split('-').map(Number);
    const [eY, eM, eD] = endDateStr.split('-').map(Number);

    const start = new Date(sY, sM - 1, sD, 0, 0, 0, 0).getTime(); // Local Start of Day
    const end = new Date(eY, eM - 1, eD, 23, 59, 59, 999).getTime(); // Local End of Day

    return state.receivableTrips
        .filter(t => {
            if (t.status !== 'received' || !t.receivedAt) return false;
            const receivedDate = new Date(t.receivedAt).getTime(); // Timestamp of reception
            return receivedDate >= start && receivedDate <= end;
        })
        .reduce((acc, t) => acc + t.value, 0);
}

// Helper to get Today's Total Stats (Active Session Scope for Dashboard)
function getTodayStats() {
    let income = 0;
    let expenses = 0;

    // Only calculate if there is an ACTIVE session
    if (state.currentShift && state.currentShift.status === 'active') {
        // 1. Driving Income (Trips)
        const activeTrips = state.trips.filter(t => t.sessionId === state.currentShift.id);
        const activeSangrias = state.sangrias.filter(s => s.sessionId === state.currentShift.id);

        income += activeTrips.filter(t => t.received !== false && t.payMethod !== 'App').reduce((acc, t) => acc + t.value, 0);
        expenses += activeSangrias.reduce((acc, s) => acc + s.value, 0);

        // 2. Receivables Received DURING this session
        // Filter receivables where receivedAt >= session.startTime
        const sessionStart = new Date(state.currentShift.startTime).getTime();

        if (!state.receivableTrips) state.receivableTrips = []; // Safeguard
        if (!state.appReceivables) state.appReceivables = [];

        const sessionReceivables = state.receivableTrips
            .filter(t => {
                if (t.status !== 'received' || !t.receivedAt) return false;
                const rTime = new Date(t.receivedAt).getTime();
                return rTime >= sessionStart;
            })
            .reduce((acc, t) => acc + t.value, 0);

        const sessionAppReceivables = state.appReceivables
            .filter(t => {
                if (t.status !== 'received' || !t.receivedAt) return false;
                const rTime = new Date(t.receivedAt).getTime();
                return rTime >= sessionStart;
            })
            .reduce((acc, t) => acc + t.value, 0);

        income += sessionReceivables + sessionAppReceivables;
    }

    return { income, expenses, net: income - expenses };
}

// Update UI
function updateUI() {
    // 1. Dashboard: Active Session Totals
    // If we have an active session, calculating its totals dynamically
    let activeIncome = 0;
    let activeExpense = 0;
    let activeBalance = 0;
    let activeTrips = [];
    let activeSangrias = [];

    const currentShift = state.currentShift;
    const isSessionActive = currentShift && currentShift.status === 'active';

    if (isSessionActive) {
        activeTrips = state.trips.filter(t => t.sessionId === currentShift.id);
        activeSangrias = state.sangrias.filter(s => s.sessionId === currentShift.id);

        activeIncome = activeTrips.filter(t => t.received !== false && t.payMethod !== 'App').reduce((acc, t) => acc + t.value, 0);
        activeExpense = activeSangrias.reduce((acc, s) => acc + s.value, 0);
        activeBalance = activeIncome - activeExpense;
    }

    // Add Receivables Received Today to Active Balance for Dashboard Display?
    // User requested: "Somar no Saldo do Dia do dia do recebimento ... Somar no Faturamento DiÃ¡rio"
    // So Dashboard "Ganhos Hoje" should include this even if session is not active?
    // Usually "Ganhos Hoje" comes from getTodayStats().

    // Let's override activeIncome display logic or rely on getTodayStats() for Dashboard cards?
    // Currently Dashboard uses element IDs: 'today-earnings', 'today-expenses', 'today-balance'
    // We should check where these are updated. They are typically updated further down in updateUI using getTodayStats!

    // Wait, let's look at lines 753+ to see how dashboard is populated.
    // If lines 718-736 are just prep for something else, we might not need to touch them if we touched getTodayStats.
    // However, if there is a separate "Current Session" card, maybe.

    // Let's rely on getTodayStats() update which I already did above.
    // But if "activeBalance" is used for "Dinheiro em MÃ£os" (Cash in Hand), receivables might be PIX/Bank/Cash.
    // Receivables usually don't affect "Cash in Hand" of the current shift unless specified as Cash.
    // For now, let's leave Session Logic pure (Trip+Sangria) and let "Today's Total" include receivables.

    // 2. Refresh active tab content if needed
    if (state.currentTab === 'goals') {
        renderGoalsTab();
    } else if (state.currentTab === 'receivables') {
        renderReceivablesTab();
    }




    // Update Shift Button State
    const shiftCard = document.getElementById('btnStartDay');
    const shiftIcon = document.getElementById('shift-icon');
    const shiftTitle = document.getElementById('shift-title');
    const shiftDesc = document.getElementById('shift-desc');

    // Check if handled today (Workflow Polish)
    const now = new Date();
    const todayStr = now.toLocaleDateString('pt-BR');
    const hasClosedSessionToday = state.sessions.some(s => {
        if (!s.endTime) return false;
        const sEnd = new Date(s.endTime);
        return sEnd.toLocaleDateString('pt-BR') === todayStr;
    });

    if (shiftCard) {
        if (isSessionActive) {
            // Day Active State - RED BUTTON (End Day)
            shiftCard.className = 'menu-card shift-end';
            if (shiftIcon) shiftIcon.textContent = '⏹️';
            if (shiftTitle) shiftTitle.textContent = 'Encerrar Dia';
            if (shiftDesc) shiftDesc.textContent = 'Toque para finalizar';

            // Bind to End Day Modal - REMOVED (Handled by handleShiftClick)
            // shiftCard.onclick = window.openEndDayModal;
        } else {
            // Inactive State - GREEN BUTTON (Start Day)
            shiftCard.className = 'menu-card shift-start';
            if (shiftIcon) shiftIcon.textContent = '▶';
            if (shiftTitle) shiftTitle.textContent = 'Iniciar Dia';
            if (shiftDesc) shiftDesc.textContent = 'Toque para iniciar';

            if (!hasClosedSessionToday) {
                shiftCard.classList.add('highlight-action');
            }

            // Bind to Start Day Modal - REMOVED (Handled by handleShiftClick)
            // shiftCard.onclick = window.openStartDayModal;
        }
        shiftCard.style.display = 'flex';
    }

    // Update Dashboard DOM
    const todayStats = getTodayStats();
    const balanceEl = document.getElementById('today-balance');
    const incomeEl = document.getElementById('today-income');
    const expensesEl = document.getElementById('today-expenses');

    if (balanceEl) balanceEl.textContent = formatCurrency(todayStats.net);
    if (incomeEl) incomeEl.textContent = formatCurrency(todayStats.income);
    if (expensesEl) expensesEl.textContent = formatCurrency(-todayStats.expenses);

    // Update History Lists (Dashboard Tab - Show Active Only or default to empty?)
    // Keep showing active session items for quick access
    renderList('trips-list', activeTrips, 'positive');
    renderList('sangrias-list', activeSangrias, 'negative');


    updateMiniGoalBar();
}

function updateMiniGoalBar() {
    const bar = document.getElementById('mini-goal-bar');
    const badge = document.getElementById('badge-goals');
    const container = document.querySelector('#btn-goals-card .mini-progress-container');

    // Parse goal safely
    let goal = parseFloat(state.dailyGoal);
    if (isNaN(goal)) goal = 0;

    // Reset State if no goal
    if (goal <= 0) {
        if (container) container.style.display = 'none';
        if (badge) badge.style.display = 'none';
        return;
    }

    // Show Check
    if (container) container.style.display = 'block';

    const stats = getTodayStats();
    const income = stats.income || 0;
    const expense = stats.expenses || 0;

    // Net Goal Logic Adjustment
    let effectiveGoal = goal;
    if (state.goalMode === 'net' && expense > 0) {
        effectiveGoal += expense;
    }

    let p = (income / effectiveGoal) * 100;
    // Clamp
    p = Math.max(0, p); // Allow going over 100 visually in badge, but bar caps at 100

    const barWidth = Math.min(100, p);

    if (bar) {
        bar.style.width = `${barWidth}%`;
        // Color Change on completion
        if (p >= 100) {
            bar.style.background = 'var(--success)';
        } else {
            bar.style.background = 'var(--accent)';
        }
    }

    if (badge) {
        badge.style.display = 'block';
        badge.textContent = `${Math.floor(p)}%`;

        // Dynamic Badge Styling
        if (p >= 100) {
            badge.style.background = 'var(--success)';
            badge.style.color = 'white';
        } else {
            // Reset to default css styles (controlled by class but we can force if needed, 
            // though .card-badge default is usually absolute. Let's leave it to CSS unless we want dynamic colors)
            badge.style.background = ''; // Revert to CSS default
            badge.style.color = '';
        }
    }

    // Toggle Green Card Style
    const goalCard = document.getElementById('btn-goals-card');
    if (goalCard) {
        if (p >= 100) {
            goalCard.classList.add('goal-completed');
        } else {
            goalCard.classList.remove('goal-completed');
        }
    }

    // Check for goal completion animation
    checkGoalCompletion(income, effectiveGoal);
}



function checkGoalCompletion(income, goal) {
    if (goal <= 0 || income < goal) return;

    const todayKey = window.getLocalDayKey();
    const storedKey = 'goalAchieved_' + todayKey;

    // Check if already shown today
    if (localStorage.getItem(storedKey)) return;

    // Show Goal Animation
    showCenterAnimation('goal', 'Meta Concluída!', `Você bateu ${formatCurrency(income)} hoje!`);

    // Mark as shown
    localStorage.setItem(storedKey, 'true');
}





// Open Daily Details Modal
function openDailyDetailsModal(sessionId) {
    const modal = document.getElementById('modal-daily-details');
    if (!modal) return;

    // Find Session
    // Use String comparison for safety
    let session = state.sessions.find(s => String(s.id) === String(sessionId));

    // Check active
    if (!session && state.currentShift && String(state.currentShift.id) === String(sessionId)) {
        session = state.currentShift;
    }

    // Check Virtual (Receivables Only)
    if (!session && String(sessionId).startsWith('virtual-')) {
        const datePart = sessionId.replace('virtual-', ''); // YYYY-MM-DD
        const [y, m, d] = datePart.split('-');
        session = {
            id: sessionId,
            date: `${d}/${m}/${y}`, // DD/MM/YYYY
            income: 0,
            expenses: 0,
            status: 'virtual'
        };
    }

    if (!session) return; // Should not happen

    // Populate Data
    // Header
    const d = parseDateStr(session.date) || new Date();
    // If parseDateStr is defined in renderMonthly scope, we need to move it out or re-define. 
    // It was locally scoped in previous steps. I should make it global or dup logic.
    // Let's use standard Date if session.date matches locale or just display string
    document.getElementById('daily-details-date').textContent = session.date;

    // Stats
    let inc = session.income || 0;
    let exp = session.expenses || 0;

    // If active, recalculate properly to be sure
    if (session.status === 'active') {
        const stats = getTodayStats();
        inc = stats.income;
        exp = stats.expenses;
    } else {
        // For closed sessions, add receivables to displayed income
        // (Active session already includes them via getTodayStats -> getReceivablesTotal)
        const dateISO = d.toISOString().split('T')[0];
        const rcvTotal = getReceivablesTotal(dateISO, dateISO);
        inc += rcvTotal;
    }
    const net = inc - exp;

    document.getElementById('detail-income').textContent = formatCurrency(inc);
    document.getElementById('detail-expenses').textContent = formatCurrency(Math.abs(exp));
    document.getElementById('detail-net').textContent = formatCurrency(net);
    const netEl = document.getElementById('detail-net');
    netEl.style.color = net >= 0 ? 'var(--success)' : 'var(--danger)';

    // Lists logic
    const tripsList = document.getElementById('detail-trips-list');
    const sangriaList = document.getElementById('detail-sangrias-list');
    tripsList.innerHTML = '';
    sangriaList.innerHTML = '';

    // Find trips/sangrias for this session
    // Filter from global arrays `state.trips` and `state.sangrias` by sessionId
    const trips = state.trips.filter(t => String(t.sessionId) === String(session.id));
    const sangrias = state.sangrias.filter(s => String(s.sessionId) === String(session.id));

    // Also find Receivables received on this date
    // Also find Receivables received on this date
    // Robust parsing of session.date (DD/MM/YYYY) to avoid UTC issues
    const [sDay, sMonth, sYear] = session.date.split('/').map(Number);
    const sessionStart = new Date(sYear, sMonth - 1, sDay, 0, 0, 0, 0).getTime();
    const sessionEnd = new Date(sYear, sMonth - 1, sDay, 23, 59, 59, 999).getTime();

    const receivables = state.receivableTrips.filter(t => {
        if (t.status !== 'received' || !t.receivedAt) return false;
        const rDate = new Date(t.receivedAt).getTime();
        return rDate >= sessionStart && rDate <= sessionEnd;
    });

    // Render Trips (Standard + Receivables)
    if (trips.length === 0 && receivables.length === 0) {
        tripsList.innerHTML = '<div style="color: var(--text-muted); font-size: 0.85rem; font-style: italic;">Nenhuma corrida ou recebimento.</div>';
    } else {
        // Render Standard Trips
        trips.forEach(t => {
            const item = document.createElement('div');
            item.className = 'list-item'; // Reuse generic list item style
            item.style.padding = '10px';
            item.innerHTML = `
                <div style="flex: 1;">
                    <div style="font-weight: 600; font-size: 0.9rem;">${t.app || 'App'}</div>
                    <div style="font-size: 0.75rem; color: var(--text-muted);">${formatDate(t.date)}</div>
                </div>
                <div style="text-align: right;">
                    <div style="color: var(--success); font-weight: 700;">+ ${formatCurrency(t.value)}</div>
                    <div style="font-size: 0.75rem; color: var(--text-muted);">${t.payMethod}</div>
                </div>
            `;
            tripsList.appendChild(item);
        });

        // Render Receivables
        receivables.forEach(t => {
            const client = state.clients.find(c => c.id === t.clientId);
            const clientName = client ? client.name : 'Cliente desconhecido';

            const item = document.createElement('div');
            item.className = 'list-item';
            item.style.padding = '10px';
            item.innerHTML = `
                    <div style="flex: 1;">
                        <div style="font-weight: 600; font-size: 0.9rem; color: #a78bfa;">Recebido de ${clientName}</div>
                        <div style="font-size: 0.75rem; color: var(--text-muted);">${formatDate(t.receivedAt)}</div>
                    </div>
                    <div style="text-align: right;">
                        <div style="color: var(--success); font-weight: 700;">+ ${formatCurrency(t.value)}</div>
                        <div style="font-size: 0.75rem; color: var(--text-muted);">Recebível</div>
                    </div>
                `;
            tripsList.appendChild(item);
        });
    }

    // Render Expenses
    if (sangrias.length === 0) {
        sangriaList.innerHTML = '<div style="color: var(--text-muted); font-size: 0.85rem; font-style: italic;">Nenhuma despesa.</div>';
    } else {
        sangrias.forEach(s => {
            const item = document.createElement('div');
            item.className = 'list-item';
            item.style.padding = '10px';
            item.innerHTML = `
                <div style="flex: 1;">
                    <div style="font-weight: 600; font-size: 0.9rem;">${s.desc || 'Despesa'}</div>
                    <div style="font-size: 0.75rem; color: var(--text-muted);">${formatDate(s.date)}</div>
                </div>
                <div style="text-align: right;">
                    <div style="color: var(--danger); font-weight: 700;">- ${formatCurrency(Math.abs(s.value))}</div>
                     <div style="font-size: 0.75rem; color: var(--text-muted);">${s.payMethod}</div>
                </div>
            `;
            sangriaList.appendChild(item);
        });
    }

    modal.classList.remove('hidden');
}

function closeDailyDetailsModal() {
    const modal = document.getElementById('modal-daily-details');
    if (modal) modal.classList.add('hidden');
}

// Reset App Data (Dev Tool)
function resetApp() {
    if (confirm('ATENÇÃO: Isso apagará TODOS os dados para iniciar os testes do zero. Tem certeza?')) {
        localStorage.removeItem('driverAppData');
        location.reload();
    }
}

// View Specific Session in Daily Tab (Legacy / Optional link inside modal?)
function viewSession(sessionId) {
    // state.viewingSessionId = sessionId;
    // switchSubTab('daily');

    // NEW BEHAVIOR: Open logic modal
    openDailyDetailsModal(sessionId);
}

// --- Goals Tab Logic ---
const goalInput = document.getElementById('goal-input');
if (goalInput) {
    goalInput.addEventListener('input', (e) => {
        const val = e.target.value;
        const formatted = maskCurrency(val);
        e.target.value = formatted;

        if (!formatted) {
            state.dailyGoal = 0;
        } else {
            let clean = String(formatted).replace(/\D/g, "");
            let num = (parseInt(clean) || 0) / 100;
            state.dailyGoal = num;
        }

        saveData();
        renderGoalsTab();
        updateMiniGoalBar();
    });
}

function renderGoalsTab() {
    const input = document.getElementById('goal-input');
    const currentEl = document.getElementById('goal-current');
    const remainingEl = document.getElementById('goal-remaining');
    const percentEl = document.getElementById('goal-percent');
    const bar = document.getElementById('goal-progress-bar');
    const congrats = document.getElementById('goal-congrats');

    if (!input) return;

    // 1. Get Today's Income
    // We can reuse calculateSessionStats logic or just sum up trips for 'active' + closed today?
    // Actually, "Day" usually means the current shift or the calendar day.
    // Let's use the same logic as the "Saldo do Dia" (today-income).
    // Assuming 'today-income' element logic is robust:
    // It sums active session + closed sessions of TODAY.

    // 1. Get Today's Stats (Gross Income for Goals)
    const todayStats = getTodayStats();
    const totalIncome = todayStats.income;
    const totalExpenses = todayStats.expenses;

    // 2. Display Current
    currentEl.textContent = formatCurrency(totalIncome);

    // 3. Goal Logic
    const goal = state.dailyGoal || 0;

    // Only set input value if it's not focused (to allow typing) OR if it's empty/zero init
    // And only if the value is actually different to avoid cursor jumps on some browsers
    if (document.activeElement !== input) {
        // Strip R$ for input display
        const formattedGoal = goal > 0 ? formatCurrency(goal).replace('R$', '').trim() : '';
        if (input.value !== formattedGoal) {
            input.value = formattedGoal;
        }
    }

    if (goal <= 0) {
        remainingEl.textContent = 'Defina uma meta';
        percentEl.textContent = '0%';
        bar.style.width = '0%';
        congrats.classList.add('hidden');
        return;
    }

    let effectiveGoal = goal;
    const notice = document.getElementById('goal-adjustment-notice');

    if (state.goalMode === 'net' && totalExpenses > 0) {
        effectiveGoal += totalExpenses;
        if (notice) notice.classList.remove('hidden');
    } else {
        if (notice) notice.classList.add('hidden');
    }

    const remaining = Math.max(0, effectiveGoal - totalIncome);
    const percent = Math.min(100, (totalIncome / effectiveGoal) * 100);

    // Display Remaining
    remainingEl.textContent = remaining > 0 ? formatCurrency(remaining) : 'Meta atingida!';

    // Update Bar
    percentEl.textContent = Math.floor(percent) + '%';
    bar.style.width = percent + '%';

    // Congratulate
    if (percent >= 100) {
        congrats.classList.remove('hidden');
        bar.style.background = 'var(--success)';
    } else {
        congrats.classList.add('hidden');
        bar.style.background = 'linear-gradient(90deg, var(--accent), #fbbf24)';
    }
}

window.updateGoalValue = function (valStr) {
    // 1. Clean input
    const numerics = valStr.replace(/[^0-9,]/g, '');
    const val = parsePtNumber(numerics);

    // 2. Update State
    state.dailyGoal = val;

    // 3. Save
    saveData();

    // 4. Re-render (to update bar/remaining)
    renderGoalsTab();
};

function renderList(containerId, data, valClass) {
    const container = document.getElementById(containerId);
    if (!container) return;

    if (data.length === 0) {
        container.innerHTML = `<p class="empty-msg">Nenhum registro encontrado hoje.</p>`;
        return;
    }

    container.innerHTML = data.map(item => {
        const logo = appLogos[item.app];
        const svg = appSvgs[item.app];
        const icon = appIcons[item.app] || 'ðŸš—';

        let mediaHtml = '';
        if (svg) {
            mediaHtml = svg;
        } else if (logo) {
            mediaHtml = `<img src="${logo}" class="badge-logo" alt="${item.app}">`;
        } else {
            mediaHtml = `<i>${icon}</i>`;
        }

        return `
            <div class="list-item">
                <div class="item-main" style="flex-grow: 1;">
                    <div class="item-info">
                        <div class="title-row">
                            ${(item.app && valClass !== 'negative') ? `<span class="app-badge app-${item.app.toLowerCase().split(' ')[0]}">${mediaHtml} ${item.app}</span>` : ''}
                            <span class="title">${item.desc}</span>
                        </div>
                        <span class="time">${formatDate(item.date)}</span>
                        ${item.justification ? `<span class="item-justification">${item.justification}</span>` : ''}
                    </div>
                </div>
                <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 6px;">
                    <span class="pay-badge badge-${item.payMethod ? item.payMethod.toLowerCase() : 'none'}">${item.payMethod || '---'}</span>
                    <div class="item-value ${valClass}">
                        ${valClass === 'negative' ? '-' : '+'} ${formatCurrency(item.value)}
                    </div>
                    <div style="display: flex; gap: 8px; margin-top: 5px;">
                        <button class="btn" onclick="event.stopPropagation(); openModal('${item.type}', '${item.id}', 'edit')" 
                            style="padding: 0; background: var(--primary); color: white; border-radius: 8px; width: 38px; height: 38px; display: flex; align-items: center; justify-content: center; font-size: 1.1rem; box-shadow: 0 2px 5px rgba(0,0,0,0.2); border: none;">
                            ✏️
                        </button>
                        <button class="btn" onclick="event.stopPropagation(); deleteEntry('${item.id}', '${item.type}')" 
                            style="padding: 0; background: var(--danger); color: white; border-radius: 8px; width: 38px; height: 38px; display: flex; align-items: center; justify-content: center; font-size: 1.1rem; box-shadow: 0 2px 5px rgba(0,0,0,0.2); border: none;">
                            🗑️
                        </button>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

// Set Date
const options = { weekday: 'long', day: 'numeric', month: 'long' };
document.getElementById('current-date').textContent = new Date().toLocaleDateString('pt-BR', options);



// Init
// Init
document.addEventListener('DOMContentLoaded', loadData);



// Event Listeners for Period Inputs





// --- RECEIVABLES LOGIC ---
function renderReceivablesTab() {
    if (!state.clients) state.clients = [];
    if (!state.receivableTrips) state.receivableTrips = [];

    // Summary Stats
    const totalReceivable = state.receivableTrips
        .filter(t => t.status === 'pending')
        .reduce((acc, t) => acc + t.value, 0);

    const totalReceived = state.receivableTrips
        .filter(t => t.status === 'received')
        .reduce((acc, t) => acc + t.value, 0);

    // Calculate unique clients with pending debts
    const clientsWithDebt = state.clients.filter(c => {
        const pending = state.receivableTrips
            .filter(t => String(t.clientId) === String(c.id) && t.status === 'pending')
            .reduce((acc, t) => acc + t.value, 0);
        return pending > 0;
    }).length;

    const totalDisplay = document.getElementById('total-receivable-amount');
    if (totalDisplay) totalDisplay.textContent = formatCurrency(totalReceivable);

    const receivedDisplay = document.getElementById('total-received-amount');
    if (receivedDisplay) receivedDisplay.textContent = formatCurrency(totalReceived);

    const countDisplay = document.getElementById('pending-clients-count');
    if (countDisplay) countDisplay.textContent = clientsWithDebt;

    // Render Client List
    const listContainer = document.getElementById('clients-list');
    if (!listContainer) return;
    listContainer.innerHTML = '';

    if (state.clients.length === 0) {
        listContainer.innerHTML = '<div class="empty-state">Nenhum cliente cadastrado.</div>';
        return;
    }

    const showOnlyPending = document.getElementById('filter-pending-clients').checked;

    let hasVisibleClients = false;

    state.clients.forEach(client => {
        // Calculate pending for this client
        const clientTrips = state.receivableTrips.filter(t => String(t.clientId) === String(client.id) && t.status === 'pending');
        const pending = clientTrips.reduce((acc, t) => acc + t.value, 0);
        const pendingCount = clientTrips.length;

        if (showOnlyPending && pending <= 0) return;

        hasVisibleClients = true;
        const hasPending = pending > 0;

        const item = document.createElement('div');
        item.className = 'client-card';
        item.onclick = () => openClientDetails(client.id);

        item.innerHTML = `
            <div class="client-card-info">
                <span class="client-card-name">${client.name}</span>
                <span class="client-card-sub">
                    ${client.phone ? (client.phone.length > 15 ? client.phone.substring(0, 15) + '...' : client.phone) : 'Sem telefone'}
                </span>
            </div>
            
            <div class="client-card-value-group">
                 <div class="client-card-value" style="color: ${hasPending ? 'var(--warning)' : 'var(--text-muted)'};">
                    ${formatCurrency(pending)}
                 </div>
                 ${hasPending ? `<div class="client-card-count">${pendingCount} ${pendingCount === 1 ? 'corrida' : 'corridas'}</div>` : ''}
                 
                 <div class="client-card-actions">
                    <button class="client-action-btn edit" 
                        onclick="event.stopPropagation(); openNewClientModal('${client.id}')">
                        ✏️
                    </button>
                    <button class="client-action-btn delete" 
                        onclick="event.stopPropagation(); deleteClient('${client.id}')">
                        🗑️
                    </button>
                 </div>
            </div>
        `;
        listContainer.appendChild(item);
    });

    if (!hasVisibleClients) {
        listContainer.innerHTML = '<div class="empty-state">Nenhum cliente encontrado com este filtro.</div>';
    }
}

function maskPhoneNumber(input) {
    let value = input.value.replace(/\D/g, '');
    if (value.length > 11) value = value.slice(0, 11);

    if (value.length > 10) {
        // (XX) XXXXX-XXXX
        value = value.replace(/^(\d{2})(\d{5})(\d{4}).*/, '($1) $2-$3');
    } else if (value.length > 6) {
        // (XX) XXXX-XXXX
        value = value.replace(/^(\d{2})(\d{4})(\d{0,4}).*/, '($1) $2-$3');
    } else if (value.length > 2) {
        // (XX) XXXX...
        value = value.replace(/^(\d{2})(\d{0,5})/, '($1) $2');
    } else if (value.length > 0) {
        // (XX...
        value = value.replace(/^(\d{0,2})/, '($1');
    }

    input.value = value;
}

function openNewClientModal(clientId = null) {
    state.editingClientId = clientId;
    const modalTitle = document.querySelector('#modal-new-client h3');
    const nameInput = document.getElementById('client-name');
    const phoneInput = document.getElementById('client-phone');
    const notesInput = document.getElementById('client-notes');

    if (clientId) {
        // Edit Mode
        const client = state.clients.find(c => c.id === clientId);
        if (client) {
            modalTitle.textContent = 'Editar Cliente';
            nameInput.value = client.name;
            phoneInput.value = client.phone || '';
            notesInput.value = client.notes || '';
        }
    } else {
        // New Mode
        modalTitle.textContent = 'Novo Cliente';
        nameInput.value = '';
        phoneInput.value = '';
        notesInput.value = '';
    }

    // Reset Initial Debt Section (For both New and Edit modes)
    // In edit mode, this allows adding a NEW debt/trip if desired.
    document.querySelectorAll('input[name="initial-debt-status"]').forEach(el => el.parentElement.parentElement.parentElement.classList.remove('hidden'));
    document.querySelector('input[name="initial-debt-status"][value="none"]').checked = true;
    toggleInitialDebtFields();
    document.getElementById('client-initial-value').value = '';
    document.getElementById('client-initial-reason').value = '';

    document.getElementById('modal-overlay').classList.remove('hidden');
    document.getElementById('modal-new-client').classList.remove('hidden');
    nameInput.focus();
}

function toggleInitialDebtFields() {
    const status = document.querySelector('input[name="initial-debt-status"]:checked').value;
    const fields = document.getElementById('initial-debt-fields');
    if (status === 'debt') {
        fields.classList.remove('hidden');
    } else {
        fields.classList.add('hidden');
    }
}

function openEditClientModal() {
    if (currentViewingClientId) {
        openNewClientModal(currentViewingClientId);
    }
}

function deleteClient(clientId = currentViewingClientId) {
    if (!clientId) return;

    if (confirm('Tem certeza que deseja excluir este cliente? Todas as corridas associadas a ele também serão excluídas.')) {
        // Remove client
        state.clients = state.clients.filter(c => c.id !== clientId);

        // Remove associated receivable trips
        state.receivableTrips = state.receivableTrips.filter(t => t.clientId !== clientId);

        saveData();

        // If we were viewing details of this client, close them
        if (currentViewingClientId === clientId) {
            closeClientDetails();
        }

        renderReceivablesTab();
    }
}


function saveClient() {
    const name = document.getElementById('client-name').value.trim();
    const phone = document.getElementById('client-phone').value.trim();
    const notes = document.getElementById('client-notes').value.trim();

    if (!name) {
        alert('Nome é obrigatório.');
        return;
    }

    if (state.editingClientId) {
        // Update existing client
        const index = state.clients.findIndex(c => c.id === state.editingClientId);
        if (index !== -1) {
            state.clients[index] = {
                ...state.clients[index],
                name,
                phone,
                notes
            };

            // If we are currently viewing this client, update the details view
            if (String(currentViewingClientId) === String(state.editingClientId)) {
                openClientDetails(state.editingClientId);
            }
        }
    } else {
        // Create new client
        const newClient = {
            id: String(Date.now()), // String ID
            name,
            phone,
            notes,
            createdAt: new Date().toISOString()
        };
        state.clients.push(newClient);

        // Handle Initial Debt
        const initialStatus = document.querySelector('input[name="initial-debt-status"]:checked').value;
        if (initialStatus === 'debt') {
            const initialValueStr = document.getElementById('client-initial-value').value;
            const initialReason = document.getElementById('client-initial-reason').value.trim();
            const initialValue = parseCurrency(initialValueStr);

            // New fields
            const initialDate = document.getElementById('client-initial-date').value;
            const initialTime = document.getElementById('client-initial-time').value;
            const initialOrigin = document.getElementById('client-initial-origin').value.trim();
            const initialDestination = document.getElementById('client-initial-destination').value.trim();

            if (initialValue > 0) {
                const receivableTrip = {
                    id: String(Date.now() + 1), // Distinct ID
                    type: 'receivable',
                    clientId: newClient.id,
                    value: initialValue,
                    description: initialReason || 'Corrida a Receber',
                    date: initialDate || new Date().toISOString().split('T')[0],
                    time: initialTime || new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
                    origin: initialOrigin || '',
                    destination: initialDestination || '',
                    createdAt: new Date().toISOString(),
                    status: 'pending' // Important: Pending
                };
                state.receivableTrips.push(receivableTrip);
            }
        }
    }

    saveData();

    // Reset form
    document.getElementById('client-name').value = '';
    document.getElementById('client-phone').value = '';
    document.getElementById('client-notes').value = '';

    // Reset new Initial Debt fields
    document.getElementById('client-initial-value').value = '';
    document.getElementById('client-initial-reason').value = '';
    document.getElementById('client-initial-date').value = '';
    document.getElementById('client-initial-time').value = '';
    document.getElementById('client-initial-origin').value = '';
    document.getElementById('client-initial-destination').value = '';

    // Reset radio to 'none'
    const noneRadio = document.querySelector('input[name="initial-debt-status"][value="none"]');
    if (noneRadio) {
        noneRadio.checked = true;
        toggleInitialDebtFields();
    }

    closeModal();
    renderReceivablesTab();
}

function saveClientAndOpenTrip() {
    const name = document.getElementById('client-name').value.trim();
    if (!name) {
        alert('Nome é obrigatório.');
        return;
    }

    // Save Client Logic (Duplicate partial logic or refactor, here simplifying by calling similar logic)
    // To avoid duplication, we'll manually trigger the save part or refactor. 
    // For safety and speed, we will implement a focused save here that returns the ID.

    // 1. Create Client
    const newClient = {
        id: String(Date.now()),
        name,
        phone: document.getElementById('client-phone').value.trim(),
        notes: document.getElementById('client-notes').value.trim(),
        createdAt: new Date().toISOString()
    };
    state.clients.push(newClient);
    saveData();

    // 2. Close Client Modal
    closeModal();
    renderReceivablesTab();

    // 3. Open Receivable Modal for this client
    currentViewingClientId = newClient.id; // Hack to make next function pick it up or we pass it
    openNewReceivableModal();

    // reset currentViewingClientId if needed, but openNewReceivableModal uses it to set dropdown
    // So we are good.
}

// Client Details
let currentViewingClientId = null;

function openClientDetails(clientId) {
    currentViewingClientId = clientId;
    const client = state.clients.find(c => c.id === clientId);
    if (!client) return;

    // Show Details View, Hide Main View
    document.getElementById('receivables-main-view').classList.add('hidden');
    document.getElementById('receivables-client-view').classList.remove('hidden');
    document.getElementById('receivables-title').textContent = 'Detalhes do Cliente';

    // Populate Info
    document.getElementById('client-detail-name').textContent = client.name;

    // Update Phone Link
    const phoneElement = document.getElementById('client-detail-phone');
    if (client.phone) {
        phoneElement.innerHTML = `
            <svg viewBox="0 0 24 24" style="width: 20px; height: 20px; fill: #25D366; margin-right: 5px;">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
            </svg>
            ${client.phone}
        `;
        const rawPhone = client.phone.replace(/\D/g, '');
        phoneElement.href = `https://wa.me/55${rawPhone}`;
        phoneElement.style.pointerEvents = 'auto';
        phoneElement.style.opacity = '1';
    } else {
        phoneElement.textContent = 'Sem telefone';
        phoneElement.href = '#';
        phoneElement.style.pointerEvents = 'none';
        phoneElement.style.opacity = '0.5';
    }

    document.getElementById('client-detail-notes').textContent = client.notes || 'Nenhuma observação.';

    // Reset filter to 'all' when opening
    filterClientHistory('all');
}

function closeClientDetails() {
    currentViewingClientId = null;
    document.getElementById('receivables-main-view').classList.remove('hidden');
    document.getElementById('receivables-client-view').classList.add('hidden');
    document.getElementById('receivables-title').textContent = 'Clientes a Receber';
    renderReceivablesTab(); // Refresh totals
}

function filterClientHistory(mode) {
    state.clientHistoryFilter = mode;

    // Update buttons
    document.getElementById('filter-all').classList.toggle('active', mode === 'all');
    document.getElementById('filter-pending').classList.toggle('active', mode === 'pending');
    document.getElementById('filter-received').classList.toggle('active', mode === 'received');

    renderClientHistory(currentViewingClientId);
}

function renderClientHistory(clientId) {
    if (!clientId) return;
    const list = document.getElementById('client-history-list');
    list.innerHTML = '';

    // Calculate Total Pending for Header (Always total pending, regardless of filter?)
    // Usually header shows current debt.
    const clientTrips = state.receivableTrips
        .filter(t => String(t.clientId) === String(clientId))
        .sort((a, b) => new Date(b.date) - new Date(a.date)); // Newest first

    const pending = clientTrips
        .filter(t => t.status === 'pending')
        .reduce((acc, t) => acc + t.value, 0);

    document.getElementById('client-detail-total').textContent = formatCurrency(pending);

    // Filter list based on mode
    const mode = state.clientHistoryFilter || 'all';
    const filteredTrips = clientTrips.filter(t => {
        if (mode === 'pending') return t.status === 'pending';
        if (mode === 'received') return t.status === 'received';
        return true;
    });

    if (filteredTrips.length === 0) {
        list.innerHTML = '<div class="empty-state">Nenhum registro encontrado.</div>';
        return;
    }

    filteredTrips.forEach(trip => {
        const item = document.createElement('div');
        item.className = 'list-item';
        item.style.padding = '12px';

        let detailsHtml = '';
        if (trip.origin && trip.destination) {
            detailsHtml = `
                <div style="font-size: 0.85rem; color: white; margin-bottom: 2px;">
                    ${trip.time ? `<strong>${trip.time}</strong> - ` : ''} ${trip.origin} → ${trip.destination}
                </div>
            `;
        }

        item.innerHTML = `
            <div style="flex: 1;">
                <div style="font-weight: 600;">
                    ${(() => {
                let timeStr = trip.time;
                if (!timeStr) {
                    const fmt = formatDate(trip.createdAt);
                    if (fmt !== '--:--') timeStr = fmt;
                }
                return timeStr ? `${timeStr} - ` : '';
            })()}R$ ${formatCurrency(trip.value).replace('R$', '')}
                </div>
                ${detailsHtml}
                <div style="font-size: 0.8rem; color: var(--text-muted);">
                    ${trip.date ? trip.date.split('-').reverse().join('/') : ''} • ${trip.description || 'Sem descrição'}
                </div>
            </div>
            <div style="text-align: right; display: flex; flex-direction: column; align-items: flex-end;">
                ${trip.status === 'pending'
                ? `
                <div style="display: flex; align-items: center; gap: 8px;">
                    <button class="action-btn" onclick="markReceivableAsPaid('${trip.id}')" style="padding: 4px 8px; font-size: 0.75rem; background: var(--success); width: auto;">Receber</button>
                    <button onclick="deleteReceivableTrip('${trip.id}')" style="background: none; border: none; color: var(--danger); font-weight: bold; cursor: pointer; padding: 2px 6px;">✕</button>
                </div>
                `
                : `
                <div style="display: flex; align-items: center; gap: 5px;">
                    <span style="color: var(--success); font-weight: 700; font-size: 0.8rem;">✓ Recebido</span>
                    <button onclick="deleteReceivableTrip('${trip.id}')" style="background: none; border: none; color: var(--danger); font-weight: bold; cursor: pointer; padding: 2px 6px;">✕</button>
                </div>
                `
            }
            </div>
        `;
        list.appendChild(item);
    });
}

// Add Receivable Trip logic
// Add Receivable Trip logic
function openNewReceivableModal() {
    const select = document.getElementById('receivable-client-select');
    select.innerHTML = '<option value="">Selecione um cliente...</option>';

    state.clients.forEach(client => {
        const option = document.createElement('option');
        option.value = client.id;
        option.textContent = client.name;
        select.appendChild(option);
    });

    if (currentViewingClientId) {
        select.value = currentViewingClientId;
    }

    document.getElementById('modal-overlay').classList.remove('hidden');
    document.getElementById('modal-new-receivable').classList.remove('hidden');
    // Set default date to today
    document.getElementById('receivable-date').valueAsDate = new Date();

    // Reset new fields
    document.getElementById('receivable-time').value = '';
    document.getElementById('receivable-origin').value = '';
    document.getElementById('receivable-destination').value = '';
    document.getElementById('receivable-value').value = '';

    document.getElementById('receivable-origin').focus();
}

function saveReceivableTrip() {
    const clientId = document.getElementById('receivable-client-select').value;
    if (!clientId) {
        alert('Selecione um cliente.');
        return;
    }

    const valueInput = document.getElementById('receivable-value').value;
    const value = parseCurrency(valueInput);
    const date = document.getElementById('receivable-date').value;
    const desc = document.getElementById('receivable-desc').value.trim();

    const time = document.getElementById('receivable-time').value;
    const origin = document.getElementById('receivable-origin').value.trim();
    const destination = document.getElementById('receivable-destination').value.trim();

    if (value <= 0) {
        alert('Valor deve ser maior que zero.');
        return;
    }
    if (!origin || !destination) {
        alert('EndereÃ§o de partida e destino sÃ£o obrigatÃ³rios.');
        return;
    }
    if (!date) {
        alert('Data Ã© obrigatÃ³ria.');
        return;
    }

    const newTrip = {
        id: String(Date.now()), // String ID
        clientId: clientId,
        value,
        date,
        time,
        origin,
        destination,
        description: desc,
        status: 'pending',
        createdAt: new Date().toISOString() // for sorting/display
    };

    state.receivableTrips.push(newTrip);
    saveData();

    // Reset
    document.getElementById('receivable-value').value = '';
    document.getElementById('receivable-desc').value = '';

    closeModal();
    renderReceivablesTab(); // Update main list

    // If we are viewing the client we just added a trip for, refresh details
    if (currentViewingClientId && String(currentViewingClientId) === String(clientId)) {
        renderClientHistory(clientId);

        const clientTrips = state.receivableTrips.filter(t => t.clientId === clientId);
        const pending = clientTrips.filter(t => t.status === 'pending').reduce((acc, t) => acc + t.value, 0);
        const totalEl = document.getElementById('client-detail-total');
        if (totalEl) totalEl.textContent = formatCurrency(pending);
    }
}

function markReceivableAsPaid(tripId) {
    // Ensure string comparison
    const trip = state.receivableTrips.find(t => String(t.id) === String(tripId));
    if (trip) {
        trip.status = 'received';
        trip.receivedAt = new Date().toISOString();
        saveData();
        renderClientHistory(currentViewingClientId);
        updateUI(); // Updates global Dashboard/Stats
    }
}

function deleteReceivableTrip(tripId) {
    if (confirm('Tem certeza que deseja excluir este registro do histÃ³rico?')) {
        state.receivableTrips = state.receivableTrips.filter(t => String(t.id) !== String(tripId));
        saveData();
        renderClientHistory(currentViewingClientId);
        updateUI(); // Updates global Dashboard/Stats
    }
}

// Trip Details Modal Logic
function openTripDetailsModal(item) {
    state.viewingTrip = item;
    const isTrip = item.type === 'trip';

    // Title
    document.getElementById('trip-detail-title').textContent = isTrip ? 'Detalhes da Viagem' : 'Detalhes da Despesa';

    // App/Icon
    const iconEl = document.getElementById('trip-detail-icon');
    const appEl = document.getElementById('trip-detail-app');

    if (isTrip) {
        iconEl.textContent = '🚗';
        appEl.textContent = item.app || 'App Desconhecido';
    } else {
        iconEl.textContent = '💸';
        appEl.textContent = item.description || 'Despesa';
    }

    // Time
    const timeStr = formatDate(item.date); // HH:MM
    const datePart = item.date instanceof Date ? item.date.toLocaleDateString() : new Date(item.date).toLocaleDateString();
    document.getElementById('trip-detail-time').textContent = `${timeStr} - ${datePart}`;

    // Value
    const valEl = document.getElementById('trip-detail-value');
    valEl.textContent = formatCurrency(item.value);
    valEl.style.color = isTrip ? 'var(--success)' : 'var(--danger)';

    // Method
    const methodEl = document.getElementById('trip-detail-method');
    let methodIcon = '💵';
    let payMethod = item.payMethod || 'Dinheiro';
    if (payMethod === 'PIX') methodIcon = '💠';
    if (payMethod === 'Cartão') methodIcon = '💳';
    methodEl.innerHTML = `<span>${methodIcon}</span> ${payMethod}`;

    // Desc
    document.getElementById('trip-detail-desc').textContent = item.description || (isTrip ? '' : 'Sem descrição');

    // Buttons bindings
    const btnEdit = document.getElementById('btn-edit-trip');
    const btnDelete = document.getElementById('btn-delete-trip');

    // Force Portuguese Text (Fix for "Other Language" report)
    if (btnEdit) btnEdit.textContent = 'Editar';
    if (btnDelete) btnDelete.textContent = 'Excluir';

    if (btnEdit) {
        btnEdit.onclick = () => {
            closeTripDetailsModal();
            openModal(isTrip ? 'trip' : 'sangria', item.id, 'edit');
        };
    }

    if (btnDelete) {
        btnDelete.onclick = () => {
            closeTripDetailsModal();
            openModal(isTrip ? 'trip' : 'sangria', item.id, 'delete');
        };
    }

    // Show
    document.getElementById('modal-trip-details').classList.remove('hidden');
}

function closeTripDetailsModal() {
    document.getElementById('modal-trip-details').classList.add('hidden');
}

// Estimation Logic

// Toggle Change Calculator
function toggleChangeCalculator() {
    const content = document.getElementById('change-calculator-content');
    const icon = document.getElementById('change-calc-toggle-icon');

    const isHidden = content.classList.contains('hidden');
    if (isHidden) {
        content.classList.remove('hidden');
        icon.style.transform = 'rotate(90deg)';
        const recInput = document.getElementById('received-value');
        if (recInput) setTimeout(() => recInput.focus(), 100);
    } else {
        content.classList.add('hidden');
        icon.style.transform = 'rotate(0deg)';
    }
}

// Estimation Logic
function toggleEstimationSection() {
    const section = document.getElementById('estimation-section');
    const icon = document.getElementById('estimation-toggle-icon');

    // Toggle hidden class
    const isHidden = section.classList.contains('hidden');
    if (isHidden) {
        section.classList.remove('hidden');
        icon.style.transform = 'rotate(90deg)';

        // Auto-focus distance if empty
        const distInput = document.getElementById('est-distance');
        if (!distInput.value) setTimeout(() => distInput.focus(), 100);
    } else {
        section.classList.add('hidden');
        icon.style.transform = 'rotate(0deg)';
    }
}

function resetEstimationSection() {
    const section = document.getElementById('estimation-section');
    const icon = document.getElementById('estimation-toggle-icon');

    // Default Hidden
    section.classList.add('hidden');
    icon.style.transform = 'rotate(0deg)';

    // Clear inputs
    document.getElementById('est-distance').value = '';
    const fixedFeeInput = document.getElementById('est-fixed-fee');
    if (fixedFeeInput) fixedFeeInput.value = '';

    // Load Rates from Preference or Use Defaults
    let rates = { km: 1.60, fixed: 0.00 }; // Default suggestions
    const savedRates = localStorage.getItem('driverApp_rates');

    if (savedRates) {
        try {
            const parsed = JSON.parse(savedRates);
            if (parseFloat(parsed.km) > 0) rates.km = parsed.km;
            if (parseFloat(parsed.fixed) >= 0) rates.fixed = parsed.fixed;
        } catch (e) {
            console.error('Error loading rates', e);
        }
    }

    // Pre-fill
    if (typeof formatDecimal === 'function') {
        document.getElementById('est-rate-km').value = formatDecimal(rates.km, 2, '');
        if (fixedFeeInput) fixedFeeInput.value = formatDecimal(rates.fixed, 2, '');
    } else {
        document.getElementById('est-rate-km').value = rates.km;
        if (fixedFeeInput) fixedFeeInput.value = rates.fixed;
    }

    // Reset Result
    document.getElementById('estimation-result-box').classList.add('hidden');
    document.getElementById('est-total-value').textContent = 'R$ 0,00';
    document.getElementById('est-diff-value').textContent = 'R$ 0,00';
}

function calculateEstimation() {
    let dist, costKm, extraCosts;

    if (typeof parseDecimal === 'function') {
        dist = parseDecimal(document.getElementById('est-distance').value);
        costKm = parseDecimal(document.getElementById('est-rate-km').value);
        extraCosts = parseDecimal(document.getElementById('est-fixed-fee').value);
    } else {
        dist = parseFloat(document.getElementById('est-distance').value) || 0;
        costKm = parseFloat(document.getElementById('est-rate-km').value) || 0;
        extraCosts = parseFloat(document.getElementById('est-fixed-fee') ? document.getElementById('est-fixed-fee').value : 0) || 0;
    }

    // Limit absurd values (Safety cap)
    if (costKm > 50) costKm = 50;
    if (extraCosts > 1000) extraCosts = 1000;

    if (dist === 0 && extraCosts === 0) {
        document.getElementById('estimation-result-box').classList.add('hidden');
        return;
    }

    const totalCost = (dist * costKm) + extraCosts;

    // Show Result
    document.getElementById('estimation-result-box').classList.remove('hidden');
    document.getElementById('est-total-value').textContent = formatCurrency(totalCost);

    // Get real value from entry input
    const realValInput = document.getElementById('entry-value').value;
    const realVal = typeof parseBRL === 'function' ? parseBRL(realValInput) : (parseCurrency ? parseCurrency(realValInput) : 0);

    // Calculate Profit: Income - Cost
    const estProfit = realVal - totalCost;
    const diffEl = document.getElementById('est-diff-value');
    if (diffEl) {
        diffEl.textContent = formatCurrency(estProfit);
        diffEl.style.color = estProfit >= 0 ? 'var(--success)' : 'var(--danger)';
    }

    // Calculate Received per KM
    const rateReceivedEl = document.getElementById('est-rate-received');
    if (rateReceivedEl) {
        if (dist > 0) {
            const rate = realVal / dist;
            rateReceivedEl.textContent = formatCurrency(rate) + '/km';
        } else {
            rateReceivedEl.textContent = '—';
        }
    }
}

// Estimation Event Listeners
['est-distance', 'est-rate-km', 'est-fixed-fee'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
        el.addEventListener('input', calculateEstimation);

        if (typeof formatDecimal === 'function') {
            el.addEventListener('blur', (e) => {
                const val = parseDecimal(e.target.value);
                if (val >= 0) {
                    if (id === 'est-distance') {
                        e.target.value = formatDecimal(val, 1, '');
                    } else {
                        e.target.value = formatDecimal(val, 2, '');
                    }
                }
            });

            el.addEventListener('focus', (e) => {
                const val = parseDecimal(e.target.value);
                if (val > 0) e.target.value = formatDecimal(val, id === 'est-distance' ? 1 : 2, '').trim();
            });
        }
    }
});

// Also trigger on main value change to update diff
const entryValEl = document.getElementById('entry-value');
if (entryValEl) entryValEl.addEventListener('input', calculateEstimation);

// Payment Method Listener for Calculator
document.querySelectorAll('input[name="pay-method"]').forEach(radio => {
    radio.addEventListener('change', (e) => {
        const calc = document.getElementById('trip-change-calculator');
        if (calc) {
            if (e.target.value === 'Dinheiro') {
                calc.classList.remove('hidden');
                calc.style.display = 'block';
            } else {
                calc.classList.add('hidden');
            }
        }
    });
});


// Show Success Toast/Overlay
function showSuccessMessage(title, message, icon = '🎉') {
    const overlay = document.getElementById('success-overlay');
    if (!overlay) return;

    // Emotional UX: Randomize titles for trips
    if (title === 'Sucesso!' && message.includes('Corrida')) {
        const titles = ['Boa!', 'Isso aí!', 'Mandou bem!', 'Mais uma!', 'Sucesso!'];
        const icons = ['🚀', '💸', '🔥', '🚗', '✨'];
        title = titles[Math.floor(Math.random() * titles.length)];
        icon = icons[Math.floor(Math.random() * icons.length)];
    }

    // Reset animation classes
    const content = overlay.firstElementChild;
    if (content) {
        content.classList.remove('slide-out-up');
    }

    document.getElementById('success-title').textContent = title;
    document.getElementById('success-message').textContent = message;
    document.getElementById('success-icon').textContent = icon;

    overlay.classList.remove('hidden');

    // Auto hide after 1.5s (slightly longer for reading)
    setTimeout(() => {
        if (content) content.classList.add('slide-out-up');
        setTimeout(() => {
            overlay.classList.add('hidden');
            if (content) content.classList.remove('slide-out-up');
        }, 500);
    }, 1500);
}

// Toast Notification
function showToast(message, icon) {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<span style="font-size: 1.2rem;">${icon}</span><span>${message}</span>`;
    container.appendChild(el);

    // Trigger reflow
    void el.offsetWidth;
    el.classList.add('show');

    setTimeout(() => {
        el.classList.remove('show');
        setTimeout(() => el.remove(), 300);
    }, 2500);
}

// --- APP RECEIVABLES RENDERING ---
function renderAppReceivablesTab(filter = 'pending') {
    if (!state.appReceivables) state.appReceivables = [];

    // Filter by status
    const list = state.appReceivables.filter(r => r.status === filter);

    // Totals
    const totalPending = state.appReceivables
        .filter(r => r.status === 'pending')
        .reduce((acc, r) => acc + r.value, 0);

    const now = new Date();
    const currentMonth = now.toISOString().substring(0, 7); // YYYY-MM
    const totalReceivedMonth = state.appReceivables
        .filter(r => r.status === 'received' && r.receivedAt && r.receivedAt.startsWith(currentMonth))
        .reduce((acc, r) => acc + r.value, 0);

    const pendingCount = state.appReceivables.filter(r => r.status === 'pending').length;

    // Update Headers
    document.getElementById('app-total-pending').textContent = formatCurrency(totalPending);
    document.getElementById('app-total-received-month').textContent = formatCurrency(totalReceivedMonth);
    document.getElementById('app-pending-count').textContent = pendingCount;

    // Filter Buttons
    document.getElementById('app-filter-pending').classList.toggle('active', filter === 'pending');
    document.getElementById('app-filter-received').classList.toggle('active', filter === 'received');

    // List Rendering
    const listContainer = document.getElementById('app-receivables-list');
    listContainer.innerHTML = '';

    if (list.length === 0) {
        listContainer.innerHTML = `
            <div class="empty-state" style="padding: 40px 20px; text-align: center;">
                <div style="font-size: 2rem; margin-bottom: 10px; opacity: 0.5;">📋</div>
                <p style="color: var(--text-muted); font-size: 0.9rem; margin: 0;">Nenhum recebível ${filter === 'pending' ? 'pendente' : 'recebido'} encontrado.</p>
                <p style="color: var(--text-muted); font-size: 0.75rem; margin-top: 5px; opacity: 0.7;">
                    ${filter === 'pending' ? 'As corridas marcadas como "Pelo App" aparecerão aqui.' : 'Seu histórico de recebimentos confirmados ficará aqui.'}
                </p>
            </div>
        `;
        return;
    }

    list.forEach(item => {
        const card = document.createElement('div');
        card.className = 'monthly-card';
        card.style.marginBottom = '12px';
        card.style.padding = '15px';
        card.style.display = 'flex';
        card.style.justifyContent = 'space-between';
        card.style.alignItems = 'center';

        const appIcon = getAppIcon(item.app);
        const dateStr = new Date(item.date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

        card.innerHTML = `
            <div style="display: flex; align-items: center; gap: 12px;">
                <div style="width: 32px; height: 32px; flex-shrink: 0;">${appIcon}</div>
                <div>
                    <span style="display: block; font-weight: 600; font-size: 0.95rem;">${item.app}</span>
                    <span style="display: block; font-size: 0.8rem; color: var(--text-muted);">${dateStr}</span>
                </div>
            </div>
            <div style="text-align: right; display: flex; flex-direction: column; align-items: flex-end; gap: 4px;">
                <div style="font-weight: 700; color: ${item.status === 'pending' ? 'var(--warning)' : 'var(--success)'}; font-size: 1rem;">
                    ${formatCurrency(item.value)}
                </div>
                <div style="display: flex; align-items: center; gap: 8px;">
                    ${item.status === 'pending' ? `
                        <button class="btn btn-primary" onclick="confirmAppReceivable('${item.id}')" 
                            style="padding: 5px 12px; font-size: 0.8rem; height: auto; border-radius: 8px;">
                            Confirmar
                        </button>
                    ` : `
                        <span style="font-size: 0.75rem; color: var(--text-muted);">Em ${new Date(item.receivedAt).toLocaleDateString('pt-BR')}</span>
                    `}
                    <button onclick="deleteAppReceivable('${item.id}')" 
                        style="background: rgba(239, 68, 68, 0.1); border: 1px solid rgba(239, 68, 68, 0.2); color: var(--danger); cursor: pointer; padding: 4px 6px; border-radius: 6px; font-size: 0.9rem;" 
                        title="Excluir">
                        🗑️
                    </button>
                </div>
            </div>
        `;
        listContainer.appendChild(card);
    });
}

function deleteAppReceivable(id) {
    if (confirm('Deseja excluir este registro de recebível?')) {
        const item = state.appReceivables.find(r => r.id === id);
        if (item) {
            // Remove from list
            state.appReceivables = state.appReceivables.filter(r => r.id !== id);

            // If it was linked to a trip and was NOT yet received, or even if received, 
            // the user might want to reset the trip's status.
            // But usually, deleting the tracker item means they just don't want to track it here.
            // To be safe and consistent with reports, if it was 'received', we should 
            // probably mark the trip as NOT received so it doesn't linger in reports as received 
            // without a corresponding receivable record if that's how they track it.
            // However, trips are the primary record.

            // Let's at least ensure that if they delete it, and it was received, we reset the trip status.
            if (item.status === 'received' && item.tripId) {
                const tripIdx = state.trips.findIndex(t => t.id === item.tripId);
                if (tripIdx !== -1) {
                    state.trips[tripIdx].received = false;
                    state.trips[tripIdx].receivedAt = null;
                }
            }

            saveData();
            updateUI();

            // Determine which filter to render
            const isPendingActive = document.getElementById('app-filter-pending').classList.contains('active');
            renderAppReceivablesTab(isPendingActive ? 'pending' : 'received');

            showToast('Registro excluído', '🗑️');
        }
    }
}

function getAppIcon(appName) {
    if (appName === 'Uber') return appSvgs['Uber'];
    if (appName === '99') return `<img src="${appLogos['99']}" style="width: 100%; height: 100%; object-fit: contain;">`;
    if (appName === 'InDrive') return `<img src="${appLogos['InDrive']}" style="width: 100%; height: 100%; object-fit: contain;">`;
    if (appName === 'Garupa') return appSvgs['Garupa'];
    if (appName === 'Buski') return appSvgs['Buski'];
    return `<div style="width: 100%; height: 100%; background: rgba(255,255,255,0.1); border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 0.8rem;">📱</div>`;
}

function confirmAppReceivable(id) {
    const idx = state.appReceivables.findIndex(r => r.id === id);
    if (idx === -1) return;

    state.appReceivables[idx].status = 'received';
    state.appReceivables[idx].receivedAt = new Date().toISOString();

    // Link back to original trip if needed for UI consistency (optional but good)
    const tripId = state.appReceivables[idx].tripId;
    const tripIdx = state.trips.findIndex(t => t.id === tripId);
    if (tripIdx !== -1) {
        state.trips[tripIdx].received = true;
        state.trips[tripIdx].receivedAt = state.appReceivables[idx].receivedAt;
    }

    saveData();
    updateUI();
    renderAppReceivablesTab('pending');
    showToast('Recebimento confirmado!', '💰');

    // Visual feedback
    if (typeof playSuccessSound === 'function') playSuccessSound();
}

// Ensure global access
window.renderAppReceivablesTab = renderAppReceivablesTab;
window.confirmAppReceivable = confirmAppReceivable;
window.deleteAppReceivable = deleteAppReceivable;

// --- CLIENT RECEIVE AMOUNT LOGIC ---

window.openReceiveAmountModal = function () {
    if (!currentViewingClientId) {
        alert('Erro: Nenhum cliente selecionado.');
        return;
    }

    // Check shift status for warning
    const warning = document.getElementById('receive-amount-shift-warning');
    if (warning) {
        if (!state.currentShift || state.currentShift.status !== 'active') {
            warning.style.display = 'flex';
        } else {
            warning.style.display = 'none';
        }
    }

    // Set defaults
    document.getElementById('receive-amount-value').value = '';

    // Date/Time defaults
    const now = new Date();
    document.getElementById('receive-amount-date').value = window.getLocalDayKey(now);
    document.getElementById('receive-amount-time').value = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

    document.getElementById('modal-overlay').classList.remove('hidden');
    document.getElementById('modal-receive-amount').classList.remove('hidden');

    setTimeout(() => document.getElementById('receive-amount-value').focus(), 100);
};

window.closeReceiveAmountModal = function () {
    document.getElementById('modal-receive-amount').classList.add('hidden');
    document.getElementById('modal-overlay').classList.add('hidden');
};

window.confirmReceiveAmount = function () {
    if (!currentViewingClientId) return;

    const valStr = document.getElementById('receive-amount-value').value;
    const value = parseCurrency(valStr);

    if (value <= 0) {
        alert('Valor deve ser maior que zero.');
        return;
    }

    const dateStr = document.getElementById('receive-amount-date').value;
    const timeStr = document.getElementById('receive-amount-time').value;

    if (!dateStr || !timeStr) {
        alert('Data e Hora são obrigatórias.');
        return;
    }

    const receivedAtISO = `${dateStr}T${timeStr}:00`; // Approximate ISO for sorting/storing

    // 1. Get Pending Trips for Client (Oldest First)
    const pendingTrips = state.receivableTrips
        .filter(t => String(t.clientId) === String(currentViewingClientId) && t.status === 'pending')
        .sort((a, b) => new Date(a.date) - new Date(b.date));

    let remainingAmount = value;

    // 2. Distribute Logic
    pendingTrips.forEach(trip => {
        if (remainingAmount <= 0) return;

        if (remainingAmount >= trip.value) {
            // Pay fully
            trip.status = 'received';
            trip.receivedAt = receivedAtISO;
            trip.type = 'recebimento_avulso'; // Mark source
            remainingAmount -= trip.value;
        } else {
            // Partial Pay - Split
            // 1. Create new "Pending" trip with remainder
            const pendingValue = trip.value - remainingAmount;

            const newPendingTrip = {
                ...trip,
                id: String(Date.now() + Math.random()), // New ID
                value: pendingValue,
                description: (trip.description || '') + ' (Restante)',
                status: 'pending'
            };
            // Insert after current trip
            state.receivableTrips.push(newPendingTrip);

            // 2. Convert current trip to "Received" with paid amount
            trip.value = remainingAmount;
            trip.status = 'received';
            trip.receivedAt = receivedAtISO;
            trip.description = (trip.description || '') + ' (Parcial)';
            trip.type = 'recebimento_avulso';

            remainingAmount = 0;
        }
    });

    // 3. Surplus (Credit) Logic
    if (remainingAmount > 0) {
        // Create a credit entry (Received without debt)
        const creditTrip = {
            id: String(Date.now()),
            clientId: currentViewingClientId,
            value: remainingAmount,
            date: dateStr,
            time: timeStr,
            origin: 'Crédito',
            destination: 'Avulso',
            description: 'Recebimento Avulso (Crédito)',
            status: 'received',
            createdAt: new Date().toISOString(),
            receivedAt: receivedAtISO,
            type: 'recebimento_avulso'
        };
        state.receivableTrips.push(creditTrip);
    }

    saveData();
    closeReceiveAmountModal();
    renderClientHistory(currentViewingClientId);

    // Update Summaries just in case
    // If date is today, update today stats.
    if (typeof refreshDailySummary === 'function') refreshDailySummary();
    updateUI();

    showToast(`Recebido ${formatCurrency(value)}`, '💰');
};




// 3. Navigation


// ==========================================
// CENTRALIZED INITIALIZATION
// ==========================================

function initApp() {
    console.log("App Initializing...");
    loadData(); // Restore state from localStorage

    // Ensure standard event listeners are bound
    const shiftCard = document.getElementById('card-shift');
    if (shiftCard) {
        shiftCard.onclick = handleShiftAction;
    }

    // Global Modal Close Listeners
    document.querySelectorAll('.close-modal, .btn-cancel').forEach(btn => {
        btn.onclick = closeModal;
    });

    updateUI();
    console.log("App Ready.");
}

// Single entry point
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
} else {
    initApp();
}

// --- Center Animation Logic ---
function showCenterAnimation(type, customTitle, customSubtitle, variant = '') {
    // 1. Check/Create Container
    let container = document.getElementById('center-animation-overlay');
    if (!container) {
        container = document.createElement('div');
        container.id = 'center-animation-overlay';
        document.body.appendChild(container); // Append to body
    }

    // 2. Define Content based on Type
    let icon = '';
    let title = customTitle || '';
    let subtitle = customSubtitle || '';
    let animClass = 'anim-pop-in'; // Default animation
    let variantClass = variant;

    if (type === 'start') {
        icon = '▶️';
        if (!title) title = 'Dia Iniciado!';
        if (!subtitle) subtitle = 'Boa corrida 🚗';
        animClass = 'anim-pop-in';
    } else if (type === 'end') {
        icon = '🏁';
        if (!title) title = 'Dia Encerrado!';
        if (!subtitle) subtitle = 'Resumo salvo com sucesso';
        animClass = 'anim-slide-up';
    } else if (type === 'trip') {
        icon = '🚗';
        // Title/Subtitle handled by args
        animClass = 'anim-pop-in';
    } else if (type === 'goal') {
        icon = '🏆';
        if (!title) title = 'Meta Concluída!';
        variantClass = 'goal'; // Force goal variant
        animClass = 'anim-pop-in';
    }

    // 3. Inject HTML
    container.innerHTML = `
        <div class='center-anim-card ${animClass} ${variantClass}'>
            <span class='center-anim-icon'>${icon}</span>
            <span class='center-anim-title'>${title}</span>
            <span class='center-anim-subtitle'>${subtitle}</span>
        </div>
    `;

    // 4. Show
    container.classList.remove('hidden');
    // Force reflow
    void container.offsetWidth;
    container.classList.add('visible');

    // 5. Auto Hide
    setTimeout(() => {
        container.classList.remove('visible');
        setTimeout(() => {
            container.innerHTML = ''; // Clean up
            container.classList.add('hidden');
        }, 300); // Wait for fade out transition
    }, 1500); // 1.5s duration
}

// ==========================================
// NEW HISTORY TAB MODULE (UNIFIED TIMELINE)
// ==========================================

let historyState = {
    filter: 'all', // all, trip, expense, session
    data: []
};

function renderHistoryTab() {
    console.log("Rendering History Tab...");

    // 1. Unified Data Gathering
    const unifiedData = getUnifiedHistoryData();
    historyState.data = unifiedData; // Store for filtering

    // 2. Render
    renderHistoryFeed(unifiedData);
}

function getUnifiedHistoryData() {
    let allItems = [];

    // Process Trips (Active Only)
    const trips = Array.isArray(state.trips) ? state.trips : [];
    trips.forEach(trip => {
        allItems.push({
            type: 'trip',
            id: trip.id,
            dateObj: new Date(trip.date),
            sortTime: new Date(trip.date).getTime(),
            raw: trip
        });
    });

    // Process Expenses (Active Only)
    const expenses = Array.isArray(state.sangrias) ? state.sangrias : [];
    expenses.forEach(exp => {
        allItems.push({
            type: 'expense',
            id: exp.id,
            dateObj: new Date(exp.date),
            sortTime: new Date(exp.date).getTime(),
            raw: exp
        });
    });

    // Process Sessions (Shifts) - Only most recent session
    const sessions = Array.isArray(state.sessions) ? state.sessions : [];
    const currentShift = state.currentShift;

    // Determine the most recent session to show markers for
    let latestSessionToShow = null;
    if (currentShift) {
        latestSessionToShow = currentShift;
    } else if (sessions.length > 0) {
        // sessions is unshifted, so most recent is at index 0
        latestSessionToShow = sessions[0];
    }

    // Only process the latest session if it exists
    if (latestSessionToShow) {
        const session = latestSessionToShow;
        // Entry for start
        allItems.push({
            type: 'session',
            subtype: 'start',
            id: session.id + '_start',
            dateObj: new Date(session.startTime),
            sortTime: new Date(session.startTime).getTime(),
            raw: session
        });

        // Entry for end (if closed)
        if (session.endTime) {
            allItems.push({
                type: 'session',
                subtype: 'end',
                id: session.id + '_end',
                dateObj: new Date(session.endTime),
                sortTime: new Date(session.endTime).getTime(),
                raw: session
            });
        }
    }

    // Process Received Receivables
    const receivables = Array.isArray(state.receivableTrips) ? state.receivableTrips : [];
    receivables.filter(r => r.status === 'received').forEach(r => {
        allItems.push({
            type: 'receivable',
            id: r.id,
            dateObj: new Date(r.receivedAt || r.date),
            sortTime: new Date(r.receivedAt || r.date).getTime(),
            raw: r
        });
    });

    // Sort Descending (Newest first)
    return allItems.sort((a, b) => b.sortTime - a.sortTime);
}

function filterHistory(type, btnElement) {
    historyState.filter = type;

    // Update Chips UI
    document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
    if (btnElement) btnElement.classList.add('active');

    // Filter Data
    let filtered = historyState.data;
    if (type !== 'all') {
        if (type === 'trip') {
            filtered = filtered.filter(item => item.type === 'trip' || item.type === 'receivable');
        } else {
            filtered = filtered.filter(item => item.type === type);
        }
    }

    renderHistoryFeed(filtered);
}

function renderHistoryFeed(list) {
    const container = document.getElementById('history-feed');
    if (!container) return;

    container.innerHTML = '';

    if (list.length === 0) {
        container.innerHTML = `
            <div class="history-empty-state">
                <div class="history-empty-icon">📂</div>
                <h3>Nenhum registro encontrado</h3>
                <p>Tente mudar o filtro.</p>
            </div>
        `;
        return;
    }

    // Group by Date
    let lastDateKey = '';

    list.forEach(item => {
        // Safe Date Check
        if (!item.dateObj || isNaN(item.dateObj.getTime())) return;

        const dateKey = item.dateObj.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }); // "Seg, 20/01/2025"

        if (dateKey !== lastDateKey) {
            // Render Date Header
            const header = document.createElement('div');
            header.className = 'date-group-header';
            header.innerHTML = `
                <span class="date-text">${dateKey}</span>
                <div class="line"></div>
            `;
            container.appendChild(header);
            lastDateKey = dateKey;
        }

        // Render Card
        const card = createHistoryCard(item);
        container.appendChild(card);
    });
}

function createHistoryCard(item) {
    const div = document.createElement('div');
    div.className = `history-card ${item.type}`;
    div.onclick = () => openHistoryDetails(item);

    let icon = '';
    let title = '';
    let desc = '';
    let time = item.dateObj.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    let valueHtml = '';

    if (item.type === 'trip') {
        icon = '🚗';
        const platform = item.raw.app || item.raw.platform || (item.raw.clientId ? 'Particular' : 'Uber');
        title = `${platform} • ${item.raw.payMethod || 'Dinheiro'}`;
        desc = item.raw.details || 'Sem mais detalhes';
        const val = parseFloat(item.raw.value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

        valueHtml = `<span class="history-value val-green">+ ${val}</span>`;

    } else if (item.type === 'expense') {
        icon = '💸';
        title = item.raw.description || 'Despesa';
        desc = item.raw.category || 'Outros';
        const val = parseFloat(item.raw.value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
        valueHtml = `<span class="history-value val-red">- ${val}</span>`;

    } else if (item.type === 'session') {
        icon = item.subtype === 'start' ? '▶' : '🏁';
        title = item.subtype === 'start' ? 'Início de Dia' : 'Fim de Dia';

        if (item.subtype === 'start') {
            desc = `KM Inicial: ${item.raw.odometerStart || 0}`;
        } else {
            const profit = (parseFloat(item.raw.income || 0) - parseFloat(item.raw.expenses || 0));
            const profitFmt = profit.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
            desc = `Lucro: ${profitFmt} • ${item.raw.kmRodados || 0} km`;
        }

        valueHtml = `<span class="history-value val-gray">${time}</span>`;
        // Hide time in top row since it is the value here for visual balance, or keep both
        time = '';
    } else if (item.type === 'receivable') {
        icon = '💲';
        const client = state.clients.find(c => String(c.id) === String(item.raw.clientId));
        const clientName = client ? client.name : (item.raw.clientName || 'Cliente');
        title = `Recebimento: ${clientName}`;
        desc = `Entrada de Caixa • Cliente Particular`;
        const val = parseFloat(item.raw.value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
        valueHtml = `<span class="history-value val-green">+ ${val}</span>`;
    }

    div.innerHTML = `
        <div class="history-icon-box">${icon}</div>
        <div class="history-info">
            <div class="history-top-row">
                <div class="history-title-text">${title}</div>
                <div class="history-time">${time}</div>
            </div>
            <div class="history-sub-row">
                <div class="history-desc">${desc}</div>
                ${valueHtml}
            </div>
        </div>
    `;

    return div;
}

// --- Details Modal Logic ---

let currentHistoryItem = null;

function openHistoryDetails(item) {
    currentHistoryItem = item;
    const modal = document.getElementById('history-details-modal');
    const sheetContent = document.getElementById('sheet-content');
    const btnDelete = document.getElementById('btn-delete-history');

    if (!modal) return;

    // Set Header Info
    const iconEl = document.getElementById('sheet-icon');
    const titleEl = document.getElementById('sheet-title');
    const subEl = document.getElementById('sheet-subtitle');

    let rowsHtml = '';

    if (item.type === 'trip') {
        iconEl.textContent = '🚗';
        titleEl.textContent = 'Detalhes da Corrida';
        subEl.textContent = item.dateObj.toLocaleString('pt-BR');

        const val = parseFloat(item.raw.value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

        rowsHtml += renderSheetRow('Plataforma', item.raw.platform || item.raw.app || 'Particular');
        rowsHtml += renderSheetRow('Pagamento', item.raw.payMethod || '--');
        rowsHtml += renderSheetRow('Valor', val, 'val-green');
        rowsHtml += renderSheetRow('Observação', item.raw.details || 'Nenhuma');
        let estDisplay = '--';
        if (item.raw.estimation && item.raw.estimation.estimatedValue) {
            estDisplay = parseFloat(item.raw.estimation.estimatedValue).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
        } else if (item.raw.estimatedValue) {
            estDisplay = parseFloat(item.raw.estimatedValue).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
        } else if (item.raw.distance) {
            estDisplay = item.raw.distance;
        }

        rowsHtml += renderSheetRow('Valor Estimado', estDisplay);

        btnDelete.style.display = 'block';
        btnDelete.onclick = () => deleteHistoryItem(item);

    } else if (item.type === 'expense') {
        iconEl.textContent = '💸';
        titleEl.textContent = 'Detalhes da Despesa';
        subEl.textContent = item.dateObj.toLocaleString('pt-BR');

        const val = parseFloat(item.raw.value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

        rowsHtml += renderSheetRow('Categoria', item.raw.desc || '--');
        rowsHtml += renderSheetRow('Pagamento', item.raw.payMethod || '--');
        rowsHtml += renderSheetRow('Valor', val, 'val-red');
        rowsHtml += renderSheetRow('Motivo', item.raw.justification || '--');

        btnDelete.style.display = 'block';
        btnDelete.onclick = () => deleteHistoryItem(item);

    } else if (item.type === 'session') {
        iconEl.textContent = item.subtype === 'start' ? '▶' : '🏁';
        titleEl.textContent = item.subtype === 'start' ? 'Registro de Início' : 'Registro de Encerramento';
        subEl.textContent = item.dateObj.toLocaleString('pt-BR');

        if (item.subtype === 'start') {
            rowsHtml += renderSheetRow('KM Inicial', item.raw.odometerStart || '--');
        } else {
            const inc = parseFloat(item.raw.income || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
            const exp = parseFloat(item.raw.expenses || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

            rowsHtml += renderSheetRow('KM Final', item.raw.odometerEnd || '--');
            rowsHtml += renderSheetRow('KM Rodados', item.raw.kmRodados || '--');
            rowsHtml += renderSheetRow('Faturamento', inc, 'val-green');
            rowsHtml += renderSheetRow('Despesas', exp, 'val-red');
            rowsHtml += renderSheetRow('Observações', item.raw.observation || '--');
        }

        // Prevent deletion of sessions for now to avoid complexity in consistent state
        btnDelete.style.display = 'none';
        btnDelete.onclick = null;
    }

    sheetContent.innerHTML = rowsHtml;
    modal.classList.add('active');
}

function renderSheetRow(label, value, valueClass = '') {
    return `
        <div class="sheet-row">
            <span class="sheet-label">${label}</span>
            <span class="sheet-value ${valueClass}">${value}</span>
        </div>
    `;
}

function closeHistoryModal() {
    const modal = document.getElementById('history-details-modal');
    if (modal) modal.classList.remove('active');
    currentHistoryItem = null;
}

function deleteHistoryItem(item) {
    if (!confirm('Tem certeza que deseja excluir este registro? Essa ação não pode ser desfeita.')) return;

    if (item.type === 'trip') {
        state.trips = state.trips.filter(t => t.id !== item.id);
    } else if (item.type === 'expense') {
        state.sangrias = state.sangrias.filter(s => s.id !== item.id);
    }

    saveData();
    closeHistoryModal();
    renderHistoryTab(); // Refresh list
    updateUI(); // Refresh headers/stats

    // Simple alert
    alert('Registro excluído.');
}

// --- DAILY SUMMARY LOGIC (REFACTORED FOR REAL DATA) ---

window.switchSummarySubTab = function (subTab) {
    summaryState.currentSubTab = subTab;

    // Update Pills
    document.querySelectorAll('.pill-btn').forEach(btn => {
        btn.classList.toggle('active', btn.id === `summary-sub-tab-${subTab}`);
    });

    // Update Views
    document.querySelectorAll('.summary-sub-view').forEach(view => {
        view.classList.toggle('hidden', view.id !== `summary-view-${subTab}`);
    });

    // Initial render if needed
    if (subTab === 'monthly') {
        const monthKey = `${summaryState.monthlyYear}-${String(summaryState.monthlyMonth + 1).padStart(2, '0')}`;
        renderMonthlySummary(monthKey);
    } else if (subTab === 'period') {
        renderPeriodSummary();
    }
};

window.setQuickPeriod = function (type) {
    const today = new Date();
    let start = new Date();
    let end = new Date();

    if (type === 'today') {
        // start and end are already today
    } else if (type === '7d') {
        start.setDate(today.getDate() - 6);
    } else if (type === '15d') {
        start.setDate(today.getDate() - 14);
    } else if (type === 'month') {
        start = new Date(today.getFullYear(), today.getMonth(), 1);
    }

    summaryState.periodStart = window.toDateKey ? window.toDateKey(start) : start.toISOString().split('T')[0];
    summaryState.periodEnd = window.toDateKey ? window.toDateKey(end) : end.toISOString().split('T')[0];

    renderPeriodSummary();
};

window.togglePeriodDetails = function () {
    const checkbox = document.getElementById('period-details-toggle');
    summaryState.periodDetailVisible = checkbox ? checkbox.checked : false;
    const container = document.getElementById('period-details-container');
    if (container) {
        container.classList.toggle('hidden', !summaryState.periodDetailVisible);
    }
};

window.getPeriodData = function (startDate, endDate) {
    // Aggregates all data for a custom range [startDate, endDate]
    const start = new Date(startDate + 'T00:00:00');
    const end = new Date(endDate + 'T23:59:59');

    // 1. Filter raw data by cash accounting rules
    const trips = state.trips.filter(t => {
        let dateToUse;
        if (t.payMethod === 'App') {
            if (!t.received || !t.receivedAt) return false;
            dateToUse = new Date(t.receivedAt);
        } else {
            dateToUse = new Date((t.dateKey || window.toDateKey(t.date)) + 'T12:00:00');
        }
        return dateToUse >= start && dateToUse <= end;
    });

    const expenses = state.sangrias.filter(s => {
        const dateToUse = new Date((s.dateKey || window.toDateKey(s.date)) + 'T12:00:00');
        return dateToUse >= start && dateToUse <= end;
    });

    const sessions = (state.sessions || []).filter(s => {
        const dateToUse = new Date((s.dateKey || window.toDateKey(s.startTime)) + 'T12:00:00');
        return dateToUse >= start && dateToUse <= end;
    });

    const clientReceivables = state.receivableTrips.filter(t => {
        if (t.status !== 'received' || !t.receivedAt) return false;
        const dateToUse = new Date(t.receivedAt);
        return dateToUse >= start && dateToUse <= end;
    });

    // 2. Aggregate into daily map
    const dailyMap = {};
    const processItem = (dk, val, type) => {
        if (!dailyMap[dk]) dailyMap[dk] = { income: 0, expenses: 0, profit: 0, km: 0 };
        if (type === 'income') dailyMap[dk].income += val;
        else if (type === 'expense') dailyMap[dk].expenses += val;
        dailyMap[dk].profit = dailyMap[dk].income - dailyMap[dk].expenses;
    };

    trips.forEach(t => {
        const dk = t.payMethod === 'App' ? window.toDateKey(t.receivedAt) : (t.dateKey || window.toDateKey(t.date));
        processItem(dk, t.value, 'income');
    });

    expenses.forEach(s => {
        const dk = s.dateKey || window.toDateKey(s.date);
        processItem(dk, s.value, 'expense');
    });

    clientReceivables.forEach(r => {
        const dk = window.toDateKey(r.receivedAt);
        processItem(dk, r.value, 'income');
    });

    // 3. Mileage & Worked Days
    let totalKm = 0;
    sessions.forEach(s => {
        const dk = s.dateKey || window.toDateKey(s.startTime);
        const km = (s.kmRodados || 0);
        if (!dailyMap[dk]) dailyMap[dk] = { income: 0, expenses: 0, profit: 0, km: 0 };
        dailyMap[dk].km += km;
        totalKm += km;
    });

    const workedDays = Object.keys(dailyMap).length;
    let totalIncome = 0;
    let totalExpenses = 0;
    Object.values(dailyMap).forEach(d => {
        totalIncome += d.income;
        totalExpenses += d.expenses;
    });

    return {
        totalIncome,
        totalExpenses,
        netProfit: totalIncome - totalExpenses,
        workedDays,
        totalKm,
        avgPerDay: workedDays > 0 ? ((totalIncome - totalExpenses) / workedDays) : 0,
        avgPerKm: totalKm > 0 ? (totalIncome / totalKm) : 0,
        dailyMap
    };
};

window.renderPeriodSummary = function () {
    const start = summaryState.periodStart;
    const end = summaryState.periodEnd;

    // Update Inputs
    document.getElementById('period-start-date').value = start;
    document.getElementById('period-end-date').value = end;

    // Update Range Text
    document.getElementById('period-display-range').textContent =
        `${window.formatBRDate(start)} a ${window.formatBRDate(end)}`;

    const data = window.getPeriodData(start, end);

    // Primary Stats
    const netEl = document.getElementById('period-net-profit');
    netEl.textContent = formatCurrency(data.netProfit);
    netEl.style.color = data.netProfit >= 0 ? 'var(--success)' : 'var(--danger)';

    document.getElementById('period-total-income').textContent = formatCurrency(data.totalIncome);
    document.getElementById('period-total-expenses').textContent = formatCurrency(-data.totalExpenses);

    // Metrics Grid
    document.getElementById('period-worked-days').textContent = data.workedDays;
    document.getElementById('period-avg-day').textContent = formatCurrency(data.avgPerDay);
    document.getElementById('period-total-km').textContent = (data.totalKm || 0) + ' km';
    document.getElementById('period-avg-km').textContent = data.avgPerKm > 0 ? formatCurrency(data.avgPerKm) + '/km' : '—';

    // Breakdown List
    const listContainer = document.getElementById('period-breakdown-list');
    if (listContainer) {
        listContainer.innerHTML = '';
        const sortedDays = Object.keys(data.dailyMap).sort().reverse();

        if (sortedDays.length === 0) {
            listContainer.innerHTML = '<div class="empty-state" style="padding: 20px;">Sem registros no período selecionado.</div>';
        } else {
            sortedDays.forEach(dk => {
                const dayData = data.dailyMap[dk];
                const item = document.createElement('div');
                item.className = 'month-day-item';
                item.onclick = () => {
                    switchSummarySubTab('daily');
                    renderDailySummary(dk);
                };

                const brDate = window.formatBRDate(dk).split('/')[0] + '/' + window.formatBRDate(dk).split('/')[1];

                item.innerHTML = `
                    <div class="day-info">${brDate}${dayData.km > 0 ? ' • ' + dayData.km + 'km' : ''}</div>
                    <div class="day-profit ${dayData.profit >= 0 ? 'text-success' : 'text-danger'}">
                        ${dayData.profit >= 0 ? '+' : ''}${formatCurrency(dayData.profit)}
                    </div>
                `;
                listContainer.appendChild(item);
            });
        }
    }
};

window.toggleMonthlyDetails = function () {
    const checkbox = document.getElementById('monthly-details-toggle');
    summaryState.monthlyDetailVisible = checkbox ? checkbox.checked : false;
    const container = document.getElementById('monthly-details-container');
    if (container) {
        container.classList.toggle('hidden', !summaryState.monthlyDetailVisible);
    }
};

window.getMonthlyData = function (monthKey) {
    // Aggregates all data for a specific YYYY-MM
    const trips = state.trips.filter(t => (t.dateKey || window.toDateKey(t.date)).startsWith(monthKey));
    const expenses = state.sangrias.filter(s => (s.dateKey || window.toDateKey(s.date)).startsWith(monthKey));
    const sessions = (state.sessions || []).filter(s => (s.dateKey || window.toDateKey(s.startTime)).startsWith(monthKey));

    const totalIncome = trips.filter(t => t.payMethod !== 'App').reduce((acc, t) => acc + t.value, 0);
    const totalExpenses = expenses.reduce((acc, s) => acc + s.value, 0);
    const totalKm = sessions.reduce((acc, s) => acc + (s.kmRodados || 0), 0);

    // Calculate daily breakdown for the list
    const dailyMap = {};
    const processItem = (dk, val, type) => {
        if (!dailyMap[dk]) dailyMap[dk] = { income: 0, expenses: 0, profit: 0 };
        if (type === 'income') dailyMap[dk].income += val;
        else dailyMap[dk].expenses += val;
        dailyMap[dk].profit = dailyMap[dk].income - dailyMap[dk].expenses;
    };

    trips.forEach(t => processItem(t.dateKey || window.toDateKey(t.date), t.value, 'income'));
    expenses.forEach(s => processItem(s.dateKey || window.toDateKey(s.date), s.value, 'expense'));

    // INCLUDE RECEIVABLES IN MONTHLY DATA
    const receivables = state.receivableTrips.filter(t => {
        if (t.status !== 'received' || !t.receivedAt) return false;
        // Check if receivedAt falls in this month
        return window.toDateKey(t.receivedAt).startsWith(monthKey);
    });

    receivables.forEach(r => {
        processItem(window.toDateKey(r.receivedAt), r.value, 'income');
    });

    // INCLUDE APP RECEIVABLES IN MONTHLY DATA
    const appReceivables = (state.appReceivables || []).filter(item => {
        if (item.status !== 'received' || !item.receivedAt) return false;
        return window.toDateKey(item.receivedAt).startsWith(monthKey);
    });

    appReceivables.forEach(item => {
        processItem(window.toDateKey(item.receivedAt), item.value, 'income');
    });

    // Calculate Totals including receivables
    let finalIncome = 0;
    let finalExpenses = 0;

    Object.values(dailyMap).forEach(d => {
        finalIncome += d.income;
        finalExpenses += d.expenses;
    });

    // Also consider sessions that might have no transactions but have KM
    sessions.forEach(s => {
        const dk = s.dateKey || window.toDateKey(s.startTime);
        if (!dailyMap[dk]) dailyMap[dk] = { income: (s.income || 0), expenses: (s.expenses || 0), profit: (s.income || 0) - (s.expenses || 0) };
    });

    const workedDays = Object.keys(dailyMap).length;

    return {
        totalIncome: finalIncome,
        totalExpenses: finalExpenses,
        netProfit: finalIncome - finalExpenses,
        workedDays,
        totalKm,
        avgPerDay: workedDays > 0 ? ((finalIncome - finalExpenses) / workedDays) : 0,
        avgPerKm: totalKm > 0 ? (finalIncome / totalKm) : 0,
        dailyMap
    };
};

window.renderMonthlySummary = function (monthKey) {
    const data = window.getMonthlyData(monthKey);
    const months = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

    const [year, month] = monthKey.split('-');
    const monthName = months[parseInt(month) - 1];

    document.getElementById('monthly-display-date').textContent = `${monthName} ${year}`;

    document.getElementById('monthly-net-profit').textContent = formatCurrency(data.netProfit);
    document.getElementById('monthly-net-profit').style.color = data.netProfit >= 0 ? 'var(--success)' : 'var(--danger)';

    document.getElementById('monthly-total-income').textContent = formatCurrency(data.totalIncome);
    document.getElementById('monthly-total-expenses').textContent = formatCurrency(-data.totalExpenses);

    document.getElementById('monthly-worked-days').textContent = data.workedDays;
    document.getElementById('monthly-avg-day').textContent = formatCurrency(data.avgPerDay);
    document.getElementById('monthly-total-km').textContent = (data.totalKm || 0) + ' km';
    document.getElementById('monthly-avg-km').textContent = data.avgPerKm > 0 ? formatCurrency(data.avgPerKm) + '/km' : '—';

    // Render Daily List Breakdown
    const listContainer = document.getElementById('monthly-days-list');
    if (listContainer) {
        listContainer.innerHTML = '';
        const sortedDays = Object.keys(data.dailyMap).sort().reverse();

        if (sortedDays.length === 0) {
            listContainer.innerHTML = '<div class="empty-state" style="padding: 20px;">Sem registros neste mês.</div>';
        } else {
            sortedDays.forEach(dk => {
                const dayData = data.dailyMap[dk];
                const item = document.createElement('div');
                item.className = 'month-day-item';
                item.onclick = () => {
                    switchSummarySubTab('daily');
                    renderDailySummary(dk);
                };

                const brDate = window.formatBRDate(dk).split('/')[0] + '/' + window.formatBRDate(dk).split('/')[1];

                item.innerHTML = `
                    <div class="day-info">${brDate}</div>
                    <div class="day-profit ${dayData.profit >= 0 ? 'text-success' : 'text-danger'}">
                        ${dayData.profit >= 0 ? '+' : ''}${formatCurrency(dayData.profit)}
                    </div>
                `;
                listContainer.appendChild(item);
            });
        }
    }
};


/**
 * Aggregates all data for a specific day
 */
window.getDailyData = function (dateKey) {
    if (!dateKey) dateKey = window.toDateKey();

    // 1. Calculate Income & Expenses
    // Trips: Match by dateKey (new) OR date (legacy split)
    const dayTrips = state.trips.filter(t => {
        const itemDateKey = t.dateKey || window.toDateKey(t.date);

        // App trips check received dateKey
        if (t.payMethod === 'App') {
            return t.received === true && (t.receivedDateKey === dateKey || window.toDateKey(t.receivedAt) === dateKey);
        }
        return itemDateKey === dateKey;
    });

    const dayExpenses = state.sangrias.filter(s => {
        const itemDateKey = s.dateKey || window.toDateKey(s.date);
        return itemDateKey === dateKey;
    });

    // 2. Calculated Totals
    const totalExpenses = dayExpenses.reduce((acc, s) => acc + s.value, 0);

    // INCLUDE RECEIVABLES IN DAILY DATA
    const dayReceivables = state.receivableTrips.filter(t => {
        if (t.status !== 'received' || !t.receivedAt) return false;
        return window.toDateKey(t.receivedAt) === dateKey;
    });

    // Merge into a combined list for rendering, while keeping totals separate
    // We add 'type' to distinguish them in the renderer if not already present
    const combinedTrips = [...dayTrips];
    dayReceivables.forEach(r => {
        combinedTrips.push({
            ...r,
            isReceivableReceipt: true,
            type: 'recebimento_avulso' // For backward compatibility in renderer
        });
    });

    const totalIncome = combinedTrips.reduce((acc, t) => acc + t.value, 0);
    const netProfit = totalIncome - totalExpenses;

    // 3. Productivity & Mileage (Sessions)
    let kmStart = null;
    let kmEnd = null;
    let totalMs = 0;
    let isActive = false;

    // ... (rest of the logic remains same for sessions)
    const daySessions = state.sessions.filter(s => {
        const sDateKey = s.dateKey || window.toDateKey(s.startTime);
        return sDateKey === dateKey;
    });

    if (state.currentShift && (state.currentShift.dateKey === dateKey || window.toDateKey(state.currentShift.startTime) === dateKey)) {
        isActive = true;
        totalMs += new Date() - new Date(state.currentShift.startTime);
        kmStart = state.currentShift.odometerStart || null;
    }

    if (daySessions.length > 0) {
        const sorted = daySessions.sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
        if (kmStart === null) {
            for (let s of sorted) {
                if (s.odometerStart) { kmStart = s.odometerStart; break; }
            }
        }
        for (let i = sorted.length - 1; i >= 0; i--) {
            if (sorted[i].odometerEnd) { kmEnd = sorted[i].odometerEnd; break; }
        }
        daySessions.forEach(s => {
            if (s.endTime) totalMs += new Date(s.endTime) - new Date(s.startTime);
        });
    }

    const totalHours = totalMs / (1000 * 60 * 60);

    return {
        dateKey,
        trips: combinedTrips, // Now includes receivables
        expenses: dayExpenses,
        totalIncome,
        totalExpenses,
        netProfit,
        kmStart,
        kmEnd,
        kmTotal: (kmStart && kmEnd) ? (kmEnd - kmStart) : null,
        totalHours,
        isActive
    };
};

/**
 * Renders the daily summary for a specific date
 */
window.renderDailySummary = function (dateKey) {
    if (!dateKey) dateKey = window.toDateKey();

    // Fetch aggregated data
    const data = window.getDailyData(dateKey);

    // 1. Update Header / State
    const picker = document.getElementById('summary-date-picker');
    if (picker) picker.value = dateKey;

    const displayDate = window.formatBRDate(dateKey);
    document.getElementById('summary-display-date').textContent = displayDate === window.formatBRDate(window.toDateKey()) ? 'Hoje' : displayDate;

    // Creative Calendar Trigger format
    const dateObj = new Date(dateKey + 'T12:00:00');
    const monthsShort = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const weekdaysShort = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    document.getElementById('summary-display-date').textContent = `${weekdaysShort[dateObj.getDay()]}, ${dateObj.getDate()} de ${monthsShort[dateObj.getMonth()]}`;

    // 2. Status Badge
    const statusEl = document.getElementById('summary-status-badge');
    statusEl.textContent = data.isActive ? 'Em andamento' : (data.trips.length > 0 || data.expenses.length > 0 ? 'Encerrado' : 'Sem registros');
    statusEl.className = `badge ${data.isActive ? 'badge-success' : 'badge-secondary'}`;

    // 3. Totals
    document.getElementById('summary-total-income').textContent = formatCurrency(data.totalIncome);
    document.getElementById('summary-total-expenses').textContent = formatCurrency(-data.totalExpenses);

    const netEl = document.getElementById('summary-net-profit');
    netEl.textContent = formatCurrency(data.netProfit);
    netEl.style.color = data.netProfit >= 0 ? 'var(--success)' : 'var(--danger)';

    // 4. Productivity
    const totalHours = Number(data.totalHours) || 0;
    const netProfit = Number(data.netProfit) || 0;
    const totalMinutes = totalHours * 60;

    const h = Math.floor(totalHours);
    const m = Math.round((totalHours % 1) * 60);
    document.getElementById('summary-worked-time').textContent = totalMinutes >= 1 ? `${h}h ${m}m` : '—';

    let hourlyRateDisplay = '—';
    if (totalMinutes > 0) {
        if (totalMinutes >= 15) {
            try {
                const hourlyRate = netProfit / totalHours;
                if (!isNaN(hourlyRate) && isFinite(hourlyRate)) {
                    hourlyRateDisplay = formatCurrency(hourlyRate) + '/h';
                }
            } catch (e) {
                console.error("Erro ao calcular R$/hora:", e);
            }
        } else {
            hourlyRateDisplay = 'Tempo insuficiente';
        }
    }
    document.getElementById('summary-hourly-rate').textContent = hourlyRateDisplay;

    // 5. Mileage
    document.getElementById('summary-km-start').textContent = data.kmStart ? data.kmStart + ' km' : '—';
    document.getElementById('summary-km-end').textContent = data.kmEnd ? data.kmEnd + ' km' : '—';
    const totalKmStr = data.kmTotal !== null ? data.kmTotal + ' km' : '—';
    document.getElementById('summary-km-total').textContent = totalKmStr;
    document.getElementById('summary-km-preview').textContent = totalKmStr;

    // 6. Details if visible
    if (state.summaryDetailVisible) {
        renderDetailsList(dateKey);
    }
};

/**
 * Automagically refreshes the summary if the user is on that tab
 */
window.refreshDailySummary = function () {
    if (state.currentTab === 'summary') {
        const picker = document.getElementById('summary-date-picker');
        const dateKey = picker ? picker.value : window.toDateKey();
        renderDailySummary(dateKey);
    }
};

/**
 * Toggles accordion sections
 */
window.toggleAccordion = function (id) {
    const el = document.getElementById(id);
    if (el) {
        el.classList.toggle('expanded');
    }
};

/**
 * Toggles the visibility of daily details (triggered by checkbox change)
 */
window.toggleSummaryDetails = function () {
    const checkbox = document.getElementById('details-toggle-input');
    if (!checkbox) return;

    state.summaryDetailVisible = checkbox.checked;
    const dateKey = document.getElementById('summary-date-picker').value;
    const container = document.getElementById('summary-details-container');

    if (state.summaryDetailVisible) {
        container.classList.remove('hidden');
        if (!state.currentDetailTab) state.currentDetailTab = 'trips';
        renderDetailsList(dateKey);
    } else {
        container.classList.add('hidden');
    }
};

/**
 * Switches between detail tabs (Corridas / Despesas)
 */
window.switchDetailTab = function (tab) {
    state.currentDetailTab = tab;

    // Update active button
    document.querySelectorAll('.det-tab').forEach(btn => {
        const isActive = (tab === 'trips' && btn.textContent.includes('Corridas')) ||
            (tab === 'expenses' && btn.textContent.includes('Despesas'));
        btn.classList.toggle('active', isActive);
    });

    const dateKey = document.getElementById('summary-date-picker').value;
    renderDetailsList(dateKey);
};

/**
 * Renders the list of items for the selected detail tab
 */
function renderDetailsList(dateKey) {
    const listEl = document.getElementById('summary-details-list');
    if (!listEl) return;

    listEl.innerHTML = '';

    // Use the same data aggregation logic
    const data = window.getDailyData(dateKey);

    if (state.currentDetailTab === 'trips') {
        if (data.trips.length === 0) {
            listEl.innerHTML = '<div style="text-align:center; padding: 20px; color: var(--text-muted); font-size: 0.9rem;">Nenhuma corrida neste dia.</div>';
            return;
        }

        data.trips.forEach(t => {
            const item = document.createElement('div');
            item.className = 'history-item';
            item.style.padding = '10px';
            item.style.marginBottom = '5px';

            // Safe time extraction
            const timeVal = t.createdAt || t.date;
            const timeStr = timeVal ? new Date(timeVal).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '--:--';

            // CUSTOM UI FOR CLIENT RECEIVABLES OR APP RECEIPTS
            const isAppReceipt = t.payMethod === 'App' && (t.receivedAt && (t.receivedDateKey === dateKey || window.toDateKey(t.receivedAt) === dateKey));
            const isClientReceipt = t.isReceivableReceipt || t.type === 'recebimento_avulso';

            if (isClientReceipt) {
                // Find Client Name
                const client = state.clients.find(c => String(c.id) === String(t.clientId));
                const clientName = client ? client.name : (t.clientName || 'Cliente');

                item.innerHTML = `
                    <div style="flex: 1; display: flex; align-items: center; gap: 8px;">
                        <div style="width: 24px; height: 24px; background: rgba(34, 197, 94, 0.1); border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 0.8rem; color: var(--success);">
                            $
                        </div>
                        <div>
                            <div style="font-weight: 600; font-size: 0.9rem;">Recebimento: ${clientName}</div>
                            <div style="font-size: 0.75rem; color: var(--text-muted);">
                                Entrada de Caixa • ${timeStr}
                            </div>
                        </div>
                    </div>
                    <div style="text-align: right;">
                        <div style="font-weight: 700; color: var(--success);">${formatCurrency(t.value)}</div>
                    </div>
                `;
            } else if (isAppReceipt) {
                item.innerHTML = `
                    <div style="flex: 1; display: flex; align-items: center; gap: 8px;">
                        <div style="width: 24px; height: 24px; background: rgba(59, 130, 246, 0.1); border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 0.8rem; color: var(--accent);">
                            📱
                        </div>
                        <div>
                            <div style="font-weight: 600; font-size: 0.9rem;">Recebimento App: ${t.app || 'Aplicativo'}</div>
                            <div style="font-size: 0.75rem; color: var(--text-muted);">
                                Confirmado em ${timeStr} • ${t.payMethod}
                            </div>
                        </div>
                    </div>
                    <div style="text-align: right;">
                        <div style="font-weight: 700; color: var(--success);">${formatCurrency(t.value)}</div>
                    </div>
                `;
            } else {
                // STANDARD TRIP UI
                item.innerHTML = `
                    <div style="flex: 1;">
                        <div style="font-weight: 600; font-size: 0.9rem;">${t.desc || 'Corrida'}</div>
                        <div style="font-size: 0.75rem; color: var(--text-muted);">${timeStr} • ${t.payMethod} ${t.app ? '(' + t.app + ')' : ''}</div>
                    </div>
                    <div style="text-align: right;">
                        <div style="font-weight: 700; color: var(--success);">${formatCurrency(t.value)}</div>
                    </div>
                `;
            }
            listEl.appendChild(item);
        });
    } else {
        if (data.expenses.length === 0) {
            listEl.innerHTML = '<div style="text-align:center; padding: 20px; color: var(--text-muted); font-size: 0.9rem;">Nenhuma despesa neste dia.</div>';
            return;
        }

        data.expenses.forEach(s => {
            const item = document.createElement('div');
            item.className = 'history-item';
            item.style.padding = '10px';
            item.style.marginBottom = '5px';

            const timeVal = s.createdAt || s.date;
            const timeStr = timeVal ? new Date(timeVal).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '--:--';

            item.innerHTML = `
                <div style="flex: 1;">
                    <div style="font-weight: 600; font-size: 0.9rem;">${s.desc || 'Despesa'}</div>
                    <div style="font-size: 0.75rem; color: var(--text-muted);">${timeStr} • ${s.payMethod || 'Dinheiro'}</div>
                </div>
                <div style="text-align: right;">
                    <div style="font-weight: 700; color: var(--danger);">${formatCurrency(-s.value)}</div>
                </div>
            `;
            listEl.appendChild(item);
        });
    }
}

/**
 * Day navigation for summary
 */
/**
 * Day navigation for summary
 */
window.changeSummaryDate = function (offset) {
    const picker = document.getElementById('summary-date-picker');
    if (!picker) return;

    const current = new Date(picker.value + 'T12:00:00');
    current.setDate(current.getDate() + offset);

    const newDate = current.toISOString().split('T')[0];
    picker.value = newDate;
    renderDailySummary(newDate);
};

/* --- CALENDAR PICKER LOGIC --- */

window.openCalendarPicker = function () {
    const overlay = document.getElementById('calendar-picker-overlay');
    overlay.classList.add('active');

    // Default to the currently selected date in the summary
    const picker = document.getElementById('summary-date-picker');
    const baseDate = picker.value ? new Date(picker.value + 'T12:00:00') : new Date();

    state.calViewMonth = baseDate.getMonth();
    state.calViewYear = baseDate.getFullYear();

    renderCalendarGrid();
};

window.closeCalendarPicker = function () {
    document.getElementById('calendar-picker-overlay').classList.remove('active');
};

window.renderCalendarGrid = function () {
    const month = state.calViewMonth;
    const year = state.calViewYear;
    const grid = document.getElementById('calendar-grid');
    const header = document.getElementById('cal-month-year');

    const monthNames = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
    header.textContent = `${monthNames[month]} ${year}`;

    grid.innerHTML = '';

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    // Add empty slots for the first week
    for (let i = 0; i < firstDay; i++) {
        const span = document.createElement('div');
        span.className = 'cal-day empty';
        grid.appendChild(span);
    }

    const todayKey = window.getLocalDayKey(new Date());
    const selectedKey = document.getElementById('summary-date-picker').value;

    for (let day = 1; day <= daysInMonth; day++) {
        const span = document.createElement('div');
        span.className = 'cal-day';
        span.textContent = day;

        const currentKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

        if (currentKey === todayKey) span.classList.add('today');
        if (currentKey === selectedKey) span.classList.add('selected');

        span.onclick = () => {
            document.getElementById('summary-date-picker').value = currentKey;
            renderDailySummary(currentKey);
            closeCalendarPicker();
        };

        grid.appendChild(span);
    }
};

window.navCalendarMonth = function (offset) {
    state.calViewMonth += offset;
    if (state.calViewMonth < 0) {
        state.calViewMonth = 11;
        state.calViewYear--;
    } else if (state.calViewMonth > 11) {
        state.calViewMonth = 0;
        state.calViewYear++;
    }
    renderCalendarGrid();
};


window.goToToday = function () {
    const today = window.getLocalDayKey();
    document.getElementById('summary-date-picker').value = today;
    renderDailySummary(today);
    closeCalendarPicker();
};

/* --- MONTH PICKER LOGIC --- */

window.openMonthPicker = function () {
    const overlay = document.getElementById('month-picker-overlay');
    overlay.classList.add('active');

    // Use current summary year/month as base
    state.monthPickerYear = summaryState.monthlyYear || new Date().getFullYear();
    renderMonthPickerGrid();
};

window.closeMonthPicker = function () {
    document.getElementById('month-picker-overlay').classList.remove('active');
};

window.renderMonthPickerGrid = function () {
    const year = state.monthPickerYear;
    const grid = document.getElementById('month-picker-grid');
    const yearHeader = document.getElementById('month-picker-year');

    yearHeader.textContent = year;
    grid.innerHTML = '';

    const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    // Selected state from summaryState
    const selectedMonth = summaryState.monthlyMonth;
    const selectedYear = summaryState.monthlyYear;

    months.forEach((m, index) => {
        const div = document.createElement('div');
        div.className = 'month-item';
        div.textContent = m;

        if (year === currentYear && index === currentMonth) div.classList.add('current');
        if (year === selectedYear && index === selectedMonth) div.classList.add('selected');

        div.onclick = () => {
            summaryState.monthlyMonth = index;
            summaryState.monthlyYear = year;
            const monthKey = `${year}-${String(index + 1).padStart(2, '0')}`;
            renderMonthlySummary(monthKey);
            closeMonthPicker();
        };

        grid.appendChild(div);
    });
};

window.navMonthPickerYear = function (offset) {
    state.monthPickerYear += offset;
    renderMonthPickerGrid();
};

