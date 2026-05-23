// ==========================================
// 1. STATO GLOBALE OTTIMIZZATO
// ==========================================
let state = {
    currentUser: null, currentRole: 'guest', hasCompletedOnboarding: false,
    pts: [{ name: 'Marco Silva', user: 'marco', pass: 'pt123' }],
    clients: [{ name: 'Alessandro Rossi', user: 'ale', pass: 'fit99', ptOwner: 'marco' }],
    
    workouts: {
        'ale': [
            {
                schedaName: 'Giorno A - Spinta',
                exercises: [
                    { 
                        name: 'Panca Piana', 
                        notes: 'Riscaldamento articolare prima di iniziare. Recuperi standard.',
                        sets: [{ targetReps: 8, targetWeight: 80, targetRest: 90, doneReps: null, doneWeight: null, pastLogs: [] }] 
                    }
                ]
            },
            {
                schedaName: 'Giorno B - Trazione',
                exercises: [
                    { 
                        name: 'Stacco da Terra', 
                        notes: 'Focus sul controllo eccentrico della schiena.',
                        sets: [{ targetReps: 5, targetWeight: 100, targetRest: 120, doneReps: null, doneWeight: null, pastLogs: [] }] 
                    }
                ]
            }
        ]
    },
    history: { 'ale': [] },
    nutrition: { budgetKcal: 2200, consumedKcal: 0, targetP: 150, consumedP: 0, targetC: 250, consumedC: 0, targetF: 70, consumedF: 0 },
    session: { isActive: false, startTime: null, selectedRPE: null, activeSchedaIdx: null }
};

let progressionChartInstance = null;
let restInterval = null; 

// ==========================================
// 2. FUNZIONI DI BASE E TEMA
// ==========================================
function toggleTheme() {
    const html = document.documentElement;
    html.classList.toggle('dark-theme');
    document.getElementById('theme-toggle').innerHTML = html.classList.contains('dark-theme') ? '☀️' : '🌙';
    if(state.currentRole === 'pt') {
        refreshPTChart();
    }
}

function switchTab(viewId) {
    document.querySelectorAll('.view-section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.tab-item').forEach(t => t.classList.remove('active'));
    document.getElementById(`view-${viewId}`).classList.add('active');
    
    if(['login', 'owner', 'pt'].includes(viewId)) document.getElementById('tab-home').classList.add('active');
    if(viewId === 'client') document.getElementById('tab-workout').classList.add('active');
    if(viewId === 'macro') document.getElementById('tab-macro').classList.add('active');
}

function toggleAccordion(id) {
    document.getElementById(id).classList.toggle('active');
}

// ==========================================
// 3. AUTENTICAZIONE
// ==========================================
function processLogin() {
    const role = document.getElementById('login-role').value;
    const user = document.getElementById('login-user').value.trim();
    const pass = document.getElementById('login-pass').value.trim();

    if (role === 'owner' && user === 'Jack' && pass === 'GOHARD') {
        state.currentUser = {name: 'Jack', user: 'Jack'}; state.currentRole = 'owner';
        setupOwnerPanel(); switchTab('owner'); showLogoutAndTabs(true, false);
    } else if (role === 'pt') {
        const pt = state.pts.find(p => p.user === user && p.pass === pass);
        if (pt) {
            state.currentUser = pt; state.currentRole = 'pt';
            setupPTPanel(); switchTab('pt'); showLogoutAndTabs(true, false);
        } else alert('Credenziali PT Errate.');
    } else if (role === 'client') {
        const client = state.clients.find(c => c.user === user && c.pass === pass);
        if (client) {
            state.currentUser = client; state.currentRole = 'client';
            setupClientPanel(); switchTab('client'); showLogoutAndTabs(true, true);
            refreshMacroUI();
        } else alert('Credenziali Cliente Errate.');
    }
}

function showLogoutAndTabs(isLogged, isClient) {
    document.getElementById('logout-btn').style.display = isLogged ? 'flex' : 'none';
    document.getElementById('tab-workout').style.display = isClient ? 'flex' : 'none';
    document.getElementById('tab-macro').style.display = isClient ? 'flex' : 'none';
}

function logout() {
    state.currentUser = null; state.currentRole = 'guest';
    showLogoutAndTabs(false, false); switchTab('login');
}

// ==========================================
// 4. PANNELLO OWNER E PT
// ==========================================
function setupOwnerPanel() { document.getElementById('pt-list-container').innerHTML = state.pts.map(pt => `<div style="margin-bottom:10px;"><strong>${pt.name}</strong> (${pt.user})</div>`).join(''); }
function createPT() { state.pts.push({ name: document.getElementById('new-pt-name').value, user: document.getElementById('new-pt-user').value, pass: document.getElementById('new-pt-pass').value }); alert('PT Creato'); setupOwnerPanel(); }

function setupPTPanel() { document.getElementById('pt-client-selector').innerHTML = '<option value="">-- Seleziona un Cliente --</option>' + state.clients.filter(c => c.ptOwner === state.currentUser.user).map(c => `<option value="${c.user}">${c.name}</option>`).join(''); }
function createClient() { state.clients.push({ name: document.getElementById('new-client-name').value, user: document.getElementById('new-client-user').value, pass: document.getElementById('new-client-pass').value, ptOwner: state.currentUser.user }); alert('Cliente Creato'); setupPTPanel(); }

function loadClientDataForPT() {
    const clientUser = document.getElementById('pt-client-selector').value;
    if(!clientUser) { document.getElementById('pt-workout-builder').style.display = 'none'; return; }
    document.getElementById('pt-workout-builder').style.display = 'block';
    
    if(!state.workouts[clientUser]) state.workouts[clientUser] = [];
    if(!state.history[clientUser]) state.history[clientUser] = [];

    renderPTSchede(clientUser);
    renderPTHistory(clientUser);
    buildProgressionChart(clientUser);
}

// --- RENDERING SCHEDE PT (CON FIX ACCORDION E NOTE PER ESERCIZIO) ---
function renderPTSchede(clientUser) {
    const list = document.getElementById('pt-schede-list');
    const schede = state.workouts[clientUser];
    
    // 1. Salviamo lo stato aperto/chiuso delle tendine (Quality of Life Fix)
    let openAccordions = [];
    document.querySelectorAll('.scheda-body.active, .exercise-details.active').forEach(el => openAccordions.push(el.id));

    if (schede.length === 0) { list.innerHTML = '<p style="color:var(--text-secondary); font-size:14px;">Nessuna scheda creata.</p>'; return; }

    const html = schede.map((scheda, sIdx) => {
        const exercisesHtml = scheda.exercises.map((ex, exIdx) => {
            const setsHtml = ex.sets.map((set, setIdx) => {
                // Generiamo lo storico delle ultime 3 volte per questo set
                const pastHistory = (set.pastLogs || []).slice(-3);
                let pastLogsHtml = pastHistory.length > 0 
                    ? pastHistory.map(l => `${l.date}: ${l.reps}x${l.weight}kg`).join('<br>') 
                    : '- / -';

                return `
                    <div class="set-row">
                        <div class="set-info"><span>Set ${setIdx + 1} Target</span>
                            <div class="set-inputs">
                                <input type="number" placeholder="Reps" value="${set.targetReps}" onchange="updateSetVal('${clientUser}', ${sIdx}, ${exIdx}, ${setIdx}, 'targetReps', this.value)">
                                <input type="number" placeholder="Kg" value="${set.targetWeight}" onchange="updateSetVal('${clientUser}', ${sIdx}, ${exIdx}, ${setIdx}, 'targetWeight', this.value)">
                                <input type="number" placeholder="Rest(s)" value="${set.targetRest || 90}" onchange="updateSetVal('${clientUser}', ${sIdx}, ${exIdx}, ${setIdx}, 'targetRest', this.value)">
                            </div>
                        </div>
                        <div class="set-info" style="align-items: flex-end;">
                            <div style="display:flex; justify-content:space-between; width:100%;">
                                <span>Storico</span>
                                <button class="btn-del" onclick="deleteSet('${clientUser}', ${sIdx}, ${exIdx}, ${setIdx})">🗑️</button>
                            </div>
                            <div class="past-logs">${pastLogsHtml}</div>
                        </div>
                    </div>
                `;
            }).join('');

            return `
                <div class="exercise-header" onclick="toggleAccordion('pt-ex-${sIdx}-${exIdx}')">
                    <input type="text" value="${ex.name}" onclick="event.stopPropagation()" onchange="updateDataStr('${clientUser}', ${sIdx}, ${exIdx}, 'name', this.value)">
                    <div class="exercise-summary">
                        ${ex.sets.length} Set 
                        <button class="btn-del" onclick="deleteExercise(event, '${clientUser}', ${sIdx}, ${exIdx})">🗑️</button>
                    </div>
                </div>
                <div class="exercise-details" id="pt-ex-${sIdx}-${exIdx}">
                    <textarea class="exercise-notes-textarea" placeholder="Note per questo esercizio (es: 3 sec eccentrica)..." onchange="updateDataStr('${clientUser}', ${sIdx}, ${exIdx}, 'notes', this.value)">${ex.notes || ''}</textarea>
                    ${setsHtml}
                    <button class="btn-secondary" style="font-size:12px; padding:5px;" onclick="addSetToExercise('${clientUser}', ${sIdx}, ${exIdx})">+ Aggiungi Set</button>
                </div>
            `;
        }).join('');

        return `
            <div class="scheda-header" onclick="toggleAccordion('pt-sch-${sIdx}')">
                <input type="text" value="${scheda.schedaName}" onclick="event.stopPropagation()" onchange="updateSchedaData('${clientUser}', ${sIdx}, 'schedaName', this.value)">
                <div>
                    <button class="btn-del" style="color:white; margin-right: 10px;" onclick="deleteScheda(event, '${clientUser}', ${sIdx})">🗑️</button>
                    <span style="font-size:20px;">▾</span>
                </div>
            </div>
            <div class="scheda-body" id="pt-sch-${sIdx}">
                ${exercisesHtml}
                <button class="btn-secondary" onclick="addExerciseToScheda('${clientUser}', ${sIdx})">+ Esercizio</button>
            </div>
        `;
    }).join('');
    
    list.innerHTML = html;

    // 2. Ripristiniamo le tendine aperte
    openAccordions.forEach(id => {
        const el = document.getElementById(id);
        if(el) el.classList.add('active');
    });
}

// Funzioni Eliminazione
function deleteScheda(event, user, sIdx) {
    event.stopPropagation();
    if(confirm("Vuoi davvero eliminare questa intera scheda?")) { state.workouts[user].splice(sIdx, 1); renderPTSchede(user); }
}
function deleteExercise(event, user, sIdx, exIdx) {
    event.stopPropagation();
    if(confirm("Vuoi eliminare questo esercizio?")) { state.workouts[user][sIdx].exercises.splice(exIdx, 1); renderPTSchede(user); }
}
function deleteSet(user, sIdx, exIdx, setIdx) {
    if(confirm("Vuoi eliminare questo set?")) { state.workouts[user][sIdx].exercises[exIdx].sets.splice(setIdx, 1); renderPTSchede(user); }
}

// Funzioni Aggiornamento Dati in Background
function updateSchedaData(user, sIdx, field, val) { state.workouts[user][sIdx][field] = val; }
function updateDataStr(user, sIdx, exIdx, field, val) { state.workouts[user][sIdx].exercises[exIdx][field] = val; }
function updateSetVal(user, sIdx, exIdx, setIdx, field, val) { state.workouts[user][sIdx].exercises[exIdx].sets[setIdx][field] = Number(val); }

function addSchedaToClient() {
    const user = document.getElementById('pt-client-selector').value;
    state.workouts[user].push({ schedaName: 'Nuova Scheda', exercises: [] });
    renderPTSchede(user);
}
function addExerciseToScheda(user, sIdx) {
    state.workouts[user][sIdx].exercises.push({ name: 'Nuovo Esercizio', notes: '', sets: [{ targetReps: 0, targetWeight: 0, targetRest: 90, doneReps: null, doneWeight: null, pastLogs: [] }] });
    renderPTSchede(user);
}
function addSetToExercise(user, sIdx, exIdx) {
    if(!state.workouts[user][sIdx].exercises[exIdx].sets) state.workouts[user][sIdx].exercises[exIdx].sets = [];
    state.workouts[user][sIdx].exercises[exIdx].sets.push({ targetReps: 0, targetWeight: 0, targetRest: 90, doneReps: null, doneWeight: null, pastLogs: [] });
    renderPTSchede(user);
}

function renderPTHistory(clientUser) {
    const histDiv = document.getElementById('pt-client-history');
    const history = state.history[clientUser];
    if (history.length === 0) { histDiv.innerHTML = '<p style="font-size:12px; color:var(--text-secondary);">Nessun allenamento registrato.</p>'; return; }
    // Aggiunto visualizzazione RPE reale salvato
    histDiv.innerHTML = history.map(h => `<div class="history-item"><b>Data:</b> ${h.date} | <b>Durata:</b> ${h.duration} <br><span>RPE: ${h.rpe || '-'}/5 | Vol Fatto: ${h.volume} kg | Target: ${h.targetVolume || 0} kg</span></div>`).join('');
}

// --- GRAFICO AVANZATO CON DOPPIA LINEA (TARGET VERDE FLUO VS REALE BLU) E FILTRO ---
function refreshPTChart() {
    const clientSelector = document.getElementById('pt-client-selector');
    if(clientSelector && clientSelector.value) {
        buildProgressionChart(clientSelector.value);
    }
}

function buildProgressionChart(clientUser) {
    const canvas = document.getElementById('progressionChart');
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    let history = state.history[clientUser] || [];
    
    // Gestione Filtro Temporale (Settimana, Mese, Anno)
    const timeframe = document.getElementById('chart-timeframe').value;
    const now = Date.now();
    history = history.filter(h => {
        if(!h.timestamp) return true; 
        const diff = now - h.timestamp;
        if(timeframe === 'week') return diff <= 7 * 24 * 60 * 60 * 1000;
        if(timeframe === 'month') return diff <= 30 * 24 * 60 * 60 * 1000;
        if(timeframe === 'year') return diff <= 365 * 24 * 60 * 60 * 1000;
        return true;
    });

    const labels = history.length ? history.map(h => h.date) : ['Nessun Dato'];
    const volumesDone = history.length ? history.map(h => h.volume) : [0];
    const volumesTarget = history.length ? history.map(h => h.targetVolume || 0) : [0];

    const isDark = document.documentElement.classList.contains('dark-theme');
    const colorDoneLine = isDark ? '#0a84ff' : '#007aff';
    const colorDoneBg = isDark ? 'rgba(10, 132, 255, 0.2)' : 'rgba(0, 122, 255, 0.2)';
    
    // Verde Fluo per l'obiettivo
    const colorTargetLine = '#39ff14';
    const colorTargetBg = 'rgba(57, 255, 20, 0.1)';

    if (progressionChartInstance) {
        progressionChartInstance.data.labels = labels;
        
        progressionChartInstance.data.datasets[0].data = volumesTarget; // Dataset 0 = Obiettivo PT
        progressionChartInstance.data.datasets[1].data = volumesDone;   // Dataset 1 = Reale Eseguito
        
        progressionChartInstance.data.datasets[1].borderColor = colorDoneLine;
        progressionChartInstance.data.datasets[1].backgroundColor = colorDoneBg;
        progressionChartInstance.options.scales.y.grid.color = isDark ? '#2c2c2e' : '#e5e5ea';
        
        progressionChartInstance.update();
    } else {
        progressionChartInstance = new Chart(ctx, {
            type: 'line', 
            data: { 
                labels: labels, 
                datasets: [
                    { 
                        label: 'Obiettivo PT (Kg)', 
                        data: volumesTarget, 
                        backgroundColor: colorTargetBg, 
                        borderColor: colorTargetLine, 
                        borderWidth: 2, 
                        borderDash: [5, 5], // Linea tratteggiata per far capire che è un target
                        tension: 0.4, 
                        fill: false,
                        pointBackgroundColor: colorTargetLine,
                        pointRadius: 3
                    },
                    { 
                        label: 'Fatto (Kg)', 
                        data: volumesDone, 
                        backgroundColor: colorDoneBg, 
                        borderColor: colorDoneLine, 
                        borderWidth: 3, 
                        tension: 0.4, 
                        fill: true,   
                        pointBackgroundColor: colorDoneLine,
                        pointRadius: 4
                    }
                ] 
            },
            options: { 
                responsive: true, 
                maintainAspectRatio: false, 
                plugins: { 
                    legend: { display: true, labels: { color: '#8e8e93', font: {size: 10} } } 
                }, 
                scales: { 
                    y: { 
                        beginAtZero: true,
                        grid: { color: isDark ? '#2c2c2e' : '#e5e5ea' }, 
                        ticks: { color: '#8e8e93' } 
                    }, 
                    x: { 
                        grid: { display: false }, 
                        ticks: { color: '#8e8e93' } 
                    } 
                } 
            }
        });
    }
}

// ==========================================
// 5. AREA CLIENTE (WORKOUT INTERATTIVO E REST TIMER)
// ==========================================
function setupClientPanel() {
    const user = state.currentUser.user;
    document.getElementById('client-welcome-title').textContent = `Ciao, ${state.currentUser.name}`;
    document.getElementById('client-pre-workout').style.display = 'block';
    document.getElementById('client-active-workout').style.display = 'none';
    document.getElementById('client-rpe-modal').style.display = 'none';
    document.getElementById('floating-timer').style.display = 'none';
    state.session.isActive = false;
    
    const schedeDiv = document.getElementById('client-schede-list');
    const schede = state.workouts[user] || [];
    if(schede.length === 0) { schedeDiv.innerHTML = '<p>Nessuna scheda assegnata.</p>'; return; }
    
    schedeDiv.innerHTML = schede.map((sch, sIdx) => `
        <div class="card" style="padding:15px; cursor:pointer; border-left: 4px solid var(--accent-color);" onclick="startClientWorkout(${sIdx})">
            <h3 style="margin:0;">${sch.schedaName}</h3>
            <p style="font-size:13px; color:var(--text-secondary); margin-top:5px;">${sch.exercises.length} Esercizi ▶️ Tocca per Iniziare</p>
        </div>
    `).join('');
}

function startClientWorkout(sIdx) {
    const user = state.currentUser.user;
    state.session.activeSchedaIdx = sIdx;
    state.session.isActive = true;
    state.session.startTime = Date.now(); 
    
    // Azzera i dati temporanei della sessione precedente
    state.workouts[user][sIdx].exercises.forEach(ex => { ex.sets.forEach(set => { set.doneReps = null; set.doneWeight = null; }); });

    document.getElementById('client-pre-workout').style.display = 'none';
    document.getElementById('client-active-workout').style.display = 'block';
    document.getElementById('floating-timer').style.display = 'none'; 
    
    document.getElementById('active-scheda-title').textContent = state.workouts[user][sIdx].schedaName;

    renderClientActiveWorkout();
}

// --- RENDER WORKOUT CLIENTE (CON NOTE PER ESERCIZIO) ---
function renderClientActiveWorkout() {
    const user = state.currentUser.user;
    const sIdx = state.session.activeSchedaIdx;
    const scheda = state.workouts[user][sIdx];
    const list = document.getElementById('client-exercises-list');

    list.innerHTML = scheda.exercises.map((ex, exIdx) => {
        let setsHtml = ex.sets.map((set, setIdx) => `
            <div class="set-row">
                <div class="set-info">
                    <span>Target PT</span>
                    <div style="font-size:13px; padding:6px 0; font-weight: 500;">
                        ${set.targetReps} r / ${set.targetWeight} kg<br>
                        <span style="color:var(--accent-color); font-size:11px;">⏱️ Rec: ${set.targetRest || 90}s</span>
                    </div>
                </div>
                <div class="set-info" style="align-items: flex-end;">
                    <span>Fatto</span>
                    <div class="set-inputs">
                        <input type="number" placeholder="Reps" onchange="updateSetVal('${user}', ${sIdx}, ${exIdx}, ${setIdx}, 'doneReps', this.value)">
                        <input type="number" placeholder="Kg" onchange="updateSetVal('${user}', ${sIdx}, ${exIdx}, ${setIdx}, 'doneWeight', this.value)">
                        <button class="btn-primary" style="margin:0; padding:6px 12px; width:auto; border-radius:8px;" onclick="startRestTimer(${set.targetRest || 90})">⏳</button>
                    </div>
                </div>
            </div>
        `).join('');
        
        let noteHtml = ex.notes ? `<p class="pt-notes-small"><b>Note:</b> ${ex.notes}</p>` : '';

        return `
            <div class="exercise-header" onclick="toggleAccordion('cli-ex-${exIdx}')"><h4>${ex.name}</h4><div class="exercise-summary">${ex.sets.length} Set</div></div>
            <div class="exercise-details active" id="cli-ex-${exIdx}">
                ${noteHtml}
                ${setsHtml}
            </div>
        `;
    }).join('');
}

// LOGICA DEL TIMER DI RECUPERO
function startRestTimer(seconds) {
    if (restInterval) clearInterval(restInterval);
    let remaining = seconds;
    const timerEl = document.getElementById('floating-timer');
    const timerText = document.getElementById('workout-timer-display');
    
    timerEl.style.display = 'flex';
    timerEl.style.backgroundColor = '#ffcc00'; 
    timerEl.style.color = '#000';
    
    const updateUI = () => {
        const m = Math.floor(remaining / 60).toString().padStart(2, '0');
        const s = (remaining % 60).toString().padStart(2, '0');
        timerText.innerHTML = `⏱️ Recupero: <b>${m}:${s}</b> <span onclick="stopRestTimer()" style="margin-left:15px; cursor:pointer; font-size:16px;">✖️</span>`;
    };
    
    updateUI();
    
    restInterval = setInterval(() => {
        remaining--;
        if (remaining <= 0) {
            clearInterval(restInterval);
            timerEl.style.backgroundColor = 'var(--macro-f)'; 
            timerEl.style.color = '#fff';
            timerText.innerHTML = `✅ Recupero Finito!`;
            
            if (navigator.vibrate) navigator.vibrate([200, 100, 200]); 
            
            setTimeout(() => { timerEl.style.display = 'none'; }, 4000);
        } else {
            updateUI();
        }
    }, 1000);
}

function stopRestTimer() {
    if (restInterval) clearInterval(restInterval);
    document.getElementById('floating-timer').style.display = 'none';
}

function showEndWorkoutModal() {
    stopRestTimer(); 
    
    const diffSeconds = Math.floor((Date.now() - state.session.startTime) / 1000);
    const m = Math.floor(diffSeconds / 60).toString().padStart(2, '0');
    const s = (diffSeconds % 60).toString().padStart(2, '0');

    document.getElementById('client-active-workout').style.display = 'none';
    document.getElementById('client-rpe-modal').style.display = 'block';
    document.getElementById('final-time-display').textContent = `${m}:${s}`;
    
    // Reset pulsanti difficoltà
    document.querySelectorAll('.rpe-btn').forEach(b => b.classList.remove('selected'));
    state.session.selectedRPE = null;
}

function selectRPE(val, btnElement) {
    state.session.selectedRPE = val; // Memorizza la difficoltà
    document.querySelectorAll('.rpe-btn').forEach(b => b.classList.remove('selected'));
    btnElement.classList.add('selected');
}

// --- FIX SALVATAGGIO STORICO SET E DIFFICOLTÀ ---
function submitWorkoutLog() {
    if(!state.session.selectedRPE) return alert("Seleziona la difficoltà."); // Assicura che l'RPE venga salvato
    
    const user = state.currentUser.user;
    const sIdx = state.session.activeSchedaIdx;
    let totalVolume = 0;
    let targetVolume = 0;
    const todayDate = new Date().toLocaleDateString('it-IT');
    
    // Per ogni esercizio e set, calcoliamo i volumi e pushiamo i dati nello storico dei set per il PT
    state.workouts[user][sIdx].exercises.forEach(ex => { 
        ex.sets.forEach(set => { 
            const rDone = set.doneReps || 0;
            const wDone = set.doneWeight || 0;
            totalVolume += (rDone * wDone); 
            
            const rTarget = set.targetReps || 0;
            const wTarget = set.targetWeight || 0;
            targetVolume += (rTarget * wTarget);
            
            // Salviamo questo log nello storico specifico di questo set! (Quality fix - / -)
            if(!set.pastLogs) set.pastLogs = [];
            if(rDone > 0 || wDone > 0) {
                set.pastLogs.push({ date: todayDate, reps: rDone, weight: wDone });
            }
        }); 
    });

    if(!state.history[user]) state.history[user] = [];
    
    // Salviamo l'intero allenamento nello storico globale
    state.history[user].push({ 
        date: todayDate, 
        timestamp: Date.now(), // Serve per i filtri del grafico (Settimana, Mese, Anno)
        duration: document.getElementById('final-time-display').textContent, 
        rpe: state.session.selectedRPE, // Assicura il salvataggio
        volume: totalVolume,
        targetVolume: targetVolume 
    });
    
    alert("Allenamento salvato con successo!");
    
    if(state.currentRole === 'pt') {
        refreshPTChart();
    }
    
    setupClientPanel(); 
}

// ==========================================
// 6. AI MACRO COACH
// ==========================================
function submitOnboarding() {
    const h = parseFloat(document.getElementById('q-height').value) || 170;
    const w = parseFloat(document.getElementById('q-weight').value) || 70;
    const age = parseInt(document.getElementById('q-age').value) || 25;
    const gender = document.getElementById('q-gender').value;
    const freq = parseInt(document.getElementById('q-freq').value) || 4;
    const duration = parseInt(document.getElementById('q-duration').value) || 60;
    const goal = document.getElementById('q-goal').value;

    let bmr = (10 * w) + (6.25 * h) - (5 * age);
    bmr = (gender === 'M') ? bmr + 5 : bmr - 161;
    let calculatedTdee = bmr * (1.2 + ((freq * duration) / 1800));
    if (goal === 'loose') calculatedTdee -= 450;
    if (goal === 'gain') calculatedTdee += 350;

    const finalKcal = Math.round(calculatedTdee);
    let p = Math.round(w * 2.1); 
    let f = Math.round(w * 0.9);  
    let c = Math.round((finalKcal - (p * 4) - (f * 9)) / 4); 

    state.nutrition.budgetKcal = finalKcal; state.nutrition.consumedKcal = 0;
    state.nutrition.targetP = p; state.nutrition.consumedP = 0;
    state.nutrition.targetC = c; state.nutrition.consumedC = 0;
    state.nutrition.targetF = f; state.nutrition.consumedF = 0;
    
    state.hasCompletedOnboarding = true; refreshMacroUI();
}

function resetOnboarding() { state.hasCompletedOnboarding = false; refreshMacroUI(); }

function refreshMacroUI() {
    document.getElementById('macro-questionnaire-card').style.display = state.hasCompletedOnboarding ? 'none' : 'block';
    document.getElementById('macro-dashboard').style.display = state.hasCompletedOnboarding ? 'block' : 'none';
    if(state.hasCompletedOnboarding) updateNutritionVisuals();
}

function updateNutritionVisuals() {
    const nutr = state.nutrition;
    const kcalLeft = nutr.budgetKcal - nutr.consumedKcal;
    const displayValue = document.getElementById('kcal-left-display');
    displayValue.textContent = kcalLeft;
    document.getElementById('kcal-budget-span').textContent = nutr.budgetKcal;

    if(kcalLeft < 0) displayValue.classList.add('negativo');
    else displayValue.classList.remove('negativo');

    let pctRemaining = Math.max(0, (kcalLeft / nutr.budgetKcal) * 100);
    let rotation = -135 + (pctRemaining * 1.8);
    
    const progressArch = document.getElementById('g-progress');
    progressArch.style.transform = `rotate(${rotation}deg)`;
    
    if (kcalLeft < 0) {
        progressArch.style.borderTopColor = '#ff3b30'; progressArch.style.borderLeftColor = '#ff3b30';
    } else {
        progressArch.style.borderTopColor = 'var(--accent-color)'; progressArch.style.borderLeftColor = 'var(--accent-color)';
    }

    document.getElementById('label-p').textContent = `${nutr.consumedP}g / ${nutr.targetP}g`; document.getElementById('bar-p').style.width = `${Math.min((nutr.consumedP / nutr.targetP) * 100, 100)}%`;
    document.getElementById('label-c').textContent = `${nutr.consumedC}g / ${nutr.targetC}g`; document.getElementById('bar-c').style.width = `${Math.min((nutr.consumedC / nutr.targetC) * 100, 100)}%`;
    document.getElementById('label-f').textContent = `${nutr.consumedF}g / ${nutr.targetF}g`; document.getElementById('bar-f').style.width = `${Math.min((nutr.consumedF / nutr.targetF) * 100, 100)}%`;
}

function simulateAICamera() {
    if(!state.hasCompletedOnboarding) return;
    const status = document.getElementById('ai-status'); const box = document.getElementById('photo-box-simulator');
    status.textContent = "Analisi AI in corso..."; box.style.opacity = "0.4";

    const piatti = [
        { name: "Filetto con patate", kcal: 580, p: 46, c: 45, f: 18, img: "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=500&auto=format&fit=crop&q=60" },
        { name: "Spaghetti al Tonno", kcal: 620, p: 35, c: 80, f: 14, img: "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=500&auto=format&fit=crop&q=60" }
    ];
    const pasto = piatti[Math.floor(Math.random() * piatti.length)];

    setTimeout(() => {
        box.style.opacity = "1"; box.style.backgroundImage = `url('${pasto.img}')`; box.innerHTML = "";
        status.innerHTML = `📸 <b>Riconosciuto:</b> ${pasto.name}<br><span style="font-size:12px;">+${pasto.kcal} kcal | P: ${pasto.p}g C: ${pasto.c}g F: ${pasto.f}g</span>`;
        
        state.nutrition.consumedKcal += pasto.kcal; state.nutrition.consumedP += pasto.p; state.nutrition.consumedC += pasto.c; state.nutrition.consumedF += pasto.f;
        updateNutritionVisuals();
    }, 1000);
}