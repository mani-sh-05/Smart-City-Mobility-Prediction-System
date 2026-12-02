// ==========================================================================
// SMART CITY ANALYTICS FRONTEND CONTROLLER (app.js)
// ==========================================================================

// Global state
let activeModule = 'traffic';
let activeComparisonTab = 'traffic';
let systemMetrics = null;
let currentPredictionResult = null;
let dashboardCharts = {};

// Model list config for forms
const moduleModels = {
    traffic: ['Random Forest', 'Gradient Boosting', 'Extra Trees', 'Decision Tree'],
    parking: ['Gradient Boosting', 'Random Forest', 'Extra Trees', 'Decision Tree'],
    accident: ['Random Forest', 'XGBoost', 'Gradient Boosting', 'Decision Tree'],
    transport: ['XGBoost', 'Random Forest', 'Gradient Boosting', 'Extra Trees']
};

// Form fields configurations
const fieldsConfig = {
    traffic: [
        { id: 'time', label: 'Hour of Day (0-23)', type: 'range', min: 0, max: 23, default: 8 },
        { id: 'day', label: 'Day of Week', type: 'select', options: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], default: 'Monday' },
        { id: 'weather', label: 'Weather Condition', type: 'select', options: ['Clear', 'Rain', 'Snow', 'Fog', 'Storm'], default: 'Clear' },
        { id: 'temp', label: 'Temperature (°C)', type: 'number', min: -10, max: 45, default: 28 },
        { id: 'road_type', label: 'Road Type', type: 'select', options: ['Highway', 'Arterial', 'Residential'], default: 'Arterial' },
        { id: 'vehicle_count', label: 'Vehicle Count', type: 'number', min: 0, max: 500, default: 140 },
        { id: 'avg_speed', label: 'Average Speed (km/h)', type: 'number', min: 10, max: 120, default: 45 },
        { id: 'traffic_signals', label: 'Traffic Signal Present', type: 'select', options: ['Yes', 'No'], default: 'Yes' },
        { id: 'special_event', label: 'Special Event Active', type: 'select', options: ['Yes', 'No'], default: 'No' },
        { id: 'holiday', label: 'Is Public Holiday', type: 'select', options: ['Yes', 'No'], default: 'No' }
    ],
    parking: [
        { id: 'parking_area', label: 'Parking Zone/District', type: 'select', options: ['Downtown', 'Uptown', 'Commercial', 'Suburbs', 'Residential'], default: 'Downtown' },
        { id: 'day', label: 'Day of Week', type: 'select', options: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], default: 'Monday' },
        { id: 'time', label: 'Hour of Day (0-23)', type: 'range', min: 0, max: 23, default: 12 },
        { id: 'weather', label: 'Weather Condition', type: 'select', options: ['Clear', 'Rain', 'Snow', 'Fog'], default: 'Clear' },
        { id: 'nearby_events', label: 'Nearby Event Active', type: 'select', options: ['Yes', 'No'], default: 'No' },
        { id: 'weekend', label: 'Is Weekend', type: 'select', options: ['Yes', 'No'], default: 'No' },
        { id: 'historical_occupancy', label: 'Historical Occupancy (%)', type: 'range', min: 0, max: 100, default: 55 },
        { id: 'total_capacity', label: 'Total Lot Capacity', type: 'number', min: 10, max: 500, default: 150 }
    ],
    accident: [
        { id: 'weather', label: 'Weather Condition', type: 'select', options: ['Clear', 'Rain', 'Snow', 'Fog', 'Storm'], default: 'Clear' },
        { id: 'road_condition', label: 'Road Surface Condition', type: 'select', options: ['Dry', 'Wet', 'Slippery', 'Under Maintenance'], default: 'Dry' },
        { id: 'vehicle_type', label: 'Primary Vehicle Involved', type: 'select', options: ['Car', 'Bike', 'Bus', 'Truck', 'Mixed'], default: 'Car' },
        { id: 'driver_age', label: 'Driver Age (Years)', type: 'number', min: 18, max: 80, default: 35 },
        { id: 'speed', label: 'Estimated Speed (km/h)', type: 'number', min: 10, max: 140, default: 60 },
        { id: 'time', label: 'Hour of Day (0-23)', type: 'range', min: 0, max: 23, default: 15 },
        { id: 'visibility', label: 'Visibility Rating', type: 'select', options: ['High', 'Medium', 'Low'], default: 'High' },
        { id: 'traffic_density', label: 'Traffic Density at Node', type: 'select', options: ['Low', 'Medium', 'High'], default: 'Medium' }
    ],
    transport: [
        { id: 'route', label: 'Transit Route', type: 'select', options: ['Route 101', 'Route 202', 'Route 303', 'Route 404', 'Route 505'], default: 'Route 101' },
        { id: 'vehicle_type', label: 'Vehicle Type', type: 'select', options: ['Bus', 'Tram', 'Metro', 'Train'], default: 'Bus' },
        { id: 'distance', label: 'Route Distance (km)', type: 'number', min: 1, max: 50, default: 15 },
        { id: 'traffic_level', label: 'Road Traffic Level', type: 'select', options: ['Low', 'Medium', 'High'], default: 'Medium' },
        { id: 'weather', label: 'Weather Condition', type: 'select', options: ['Clear', 'Rain', 'Snow', 'Fog', 'Storm'], default: 'Clear' },
        { id: 'time', label: 'Hour of Departure (0-23)', type: 'range', min: 0, max: 23, default: 8 },
        { id: 'stops', label: 'Number of Stops', type: 'number', min: 2, max: 40, default: 12 },
        { id: 'passenger_count', label: 'Passenger Load Factor', type: 'number', min: 0, max: 200, default: 45 }
    ]
};

// ==========================================
// SYSTEM INITIALIZATION
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    // Initial clock update
    startClock();
    
    // Set up Sidebar Nav
    document.querySelectorAll('.menu-item').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const target = item.getAttribute('data-target');
            switchTab(target);
        });
    });
    
    // Load API metrics
    loadMetrics();
    
    // Load prediction history logs
    updateHistoryStats();
    
    // Draw initial dashboard charts
    initDashboardCharts();
});

// Real-time Clock Widget
function startClock() {
    setInterval(() => {
        const now = new Date();
        document.getElementById('current-time').innerText = now.toTimeString().split(' ')[0];
    }, 1000);
}

// Dynamic Tab Router
function switchTab(tabId) {
    // Update menu highlight
    document.querySelectorAll('.menu-item').forEach(item => {
        if (item.getAttribute('data-target') === tabId || 
            (tabId === 'predict' && item.getAttribute('data-target') === 'modules')) {
            item.classList.add('active');
        } else {
            item.classList.remove('active');
        }
    });
    
    // Update headers
    const headerTitle = document.getElementById('page-title');
    const headerSubtitle = document.getElementById('page-subtitle');
    
    if (tabId === 'home') {
        headerTitle.innerText = "Home Overview";
        headerSubtitle.innerText = "Welcome to the AI-powered Smart City Analytics Hub";
    } else if (tabId === 'dashboard') {
        headerTitle.innerText = "Dashboard Charts";
        headerSubtitle.innerText = "Real-time municipal performance graphs & stats";
        // Refresh charts
        setTimeout(initDashboardCharts, 50);
    } else if (tabId === 'modules') {
        headerTitle.innerText = "Machine Learning Modules";
        headerSubtitle.innerText = "Select predictive AI models for urban analytics";
    } else if (tabId === 'predict') {
        headerTitle.innerText = "AI Prediction Panel";
        headerSubtitle.innerText = `Define features for ${activeModule.toUpperCase()} modeling`;
    } else if (tabId === 'comparison') {
        headerTitle.innerText = "Model Evaluation Matrix";
        headerSubtitle.innerText = "Compare model accuracy, precision, recall, and error values";
        // Render comparison tab content
        setTimeout(() => switchComparisonTab(activeComparisonTab), 50);
    } else if (tabId === 'history') {
        headerTitle.innerText = "Prediction Logs";
        headerSubtitle.innerText = "Review and filter saved local prediction reports";
        setTimeout(renderHistory, 50);
    }
    
    // Toggle active section
    document.querySelectorAll('.content-section').forEach(section => {
        section.classList.remove('active');
    });
    
    const targetSection = document.getElementById(`section-${tabId}`);
    if (targetSection) {
        targetSection.classList.add('active');
    }
}

// ==========================================
// DYNAMIC FORMS GENERATOR
// ==========================================
function openModule(moduleId) {
    activeModule = moduleId;
    
    // Compile title/subtitle
    const titles = {
        traffic: "🚗 Traffic Congestion Prediction",
        parking: "🅿 Parking Space Occupancy",
        accident: "🚑 Road Accident Severity Prediction",
        transport: "🚌 Public Transport Delay Prediction"
    };
    const descs = {
        traffic: "Classify potential congestion level as Low, Medium, or High based on vehicle loads and weather details.",
        parking: "Regress and forecast target occupancy rate and free bay slot distribution.",
        accident: "Forecast road accident severity metrics (Minor, Moderate, or Severe) for EMS logistics.",
        transport: "Calculate public transit delays (minutes) depending on departure hour and weather profiles."
    };
    
    document.getElementById('form-module-title').innerText = titles[moduleId];
    document.getElementById('form-module-desc').innerText = descs[moduleId];
    
    // Inject form inputs
    const fields = fieldsConfig[moduleId];
    const formFieldsContainer = document.getElementById('dynamic-form-fields');
    formFieldsContainer.innerHTML = '';
    
    fields.forEach(field => {
        const group = document.createElement('div');
        group.className = 'form-group';
        
        const label = document.createElement('label');
        label.setAttribute('for', `input-${field.id}`);
        label.innerText = field.label;
        group.appendChild(label);
        
        if (field.type === 'select') {
            const select = document.createElement('select');
            select.id = `input-${field.id}`;
            select.className = 'form-control';
            select.required = true;
            
            field.options.forEach(opt => {
                const optEl = document.createElement('option');
                optEl.value = opt;
                optEl.innerText = opt;
                if (opt === field.default) optEl.selected = true;
                select.appendChild(optEl);
            });
            
            // For parking weekend sync
            if (field.id === 'weekend' && moduleId === 'parking') {
                select.addEventListener('change', (e) => {
                    const weekendVal = e.target.value;
                    const daySelect = document.getElementById('input-day');
                    if (daySelect) {
                        const isWeekendDay = ['Saturday', 'Sunday'].includes(daySelect.value);
                        if (weekendVal === 'Yes' && !isWeekendDay) {
                            daySelect.value = 'Saturday';
                        } else if (weekendVal === 'No' && isWeekendDay) {
                            daySelect.value = 'Monday';
                        }
                    }
                });
            }
            if (field.id === 'day' && moduleId === 'parking') {
                select.addEventListener('change', (e) => {
                    const dayVal = e.target.value;
                    const weekendSelect = document.getElementById('input-weekend');
                    if (weekendSelect) {
                        weekendSelect.value = ['Saturday', 'Sunday'].includes(dayVal) ? 'Yes' : 'No';
                    }
                });
            }
            
            group.appendChild(select);
            
        } else if (field.type === 'range') {
            const wrapper = document.createElement('div');
            wrapper.className = 'slider-wrapper';
            
            const range = document.createElement('input');
            range.type = 'range';
            range.id = `input-${field.id}`;
            range.min = field.min;
            range.max = field.max;
            range.value = field.default;
            range.className = 'form-range';
            
            const valSpan = document.createElement('span');
            valSpan.className = 'slider-val';
            valSpan.id = `val-${field.id}`;
            valSpan.innerText = field.default + (field.id === 'historical_occupancy' ? '%' : '');
            
            range.addEventListener('input', (e) => {
                valSpan.innerText = e.target.value + (field.id === 'historical_occupancy' ? '%' : '');
            });
            
            wrapper.appendChild(range);
            wrapper.appendChild(valSpan);
            group.appendChild(wrapper);
            
        } else if (field.type === 'number') {
            const input = document.createElement('input');
            input.type = 'number';
            input.id = `input-${field.id}`;
            input.className = 'form-control';
            input.min = field.min;
            input.max = field.max;
            input.value = field.default;
            input.required = true;
            group.appendChild(input);
        }
        
        formFieldsContainer.appendChild(group);
    });
    
    // Inject models dropdown
    const modelSelect = document.getElementById('select-ml-model');
    modelSelect.innerHTML = '';
    
    const models = moduleModels[moduleId];
    models.forEach(model => {
        const opt = document.createElement('option');
        opt.value = model;
        opt.innerText = model;
        modelSelect.appendChild(opt);
    });
    
    // Reset Results placeholder
    document.getElementById('result-placeholder').classList.remove('d-none');
    document.getElementById('result-content-box').classList.add('d-none');
    document.getElementById('result-loading').classList.add('d-none');
    
    switchTab('predict');
}

// ==========================================
// PREDICTION ACTIONS
// ==========================================
function handlePredictionSubmit(event) {
    event.preventDefault();
    
    // Toggle Loading spinner
    document.getElementById('result-loading').classList.remove('d-none');
    document.getElementById('result-placeholder').classList.add('d-none');
    document.getElementById('result-content-box').classList.add('d-none');
    
    const selectedModel = document.getElementById('select-ml-model').value;
    const fields = fieldsConfig[activeModule];
    const features = {};
    
    fields.forEach(field => {
        const inputEl = document.getElementById(`input-${field.id}`);
        let val = inputEl.value;
        
        // Parse numerical columns
        if (field.type === 'number' || field.type === 'range') {
            val = Number(val);
        }
        features[field.id] = val;
    });
    
    // AJAX POST to backend
    fetch(`/api/predict/${activeModule}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            model_name: selectedModel,
            features: features
        })
    })
    .then(response => {
        if (!response.ok) {
            throw new Error(`Server returned status ${response.status}`);
        }
        return response.json();
    })
    .then(result => {
        currentPredictionResult = result;
        currentPredictionResult.inputs = features; // Store inputs for history
        
        // Populate Result Elements
        document.getElementById('result-badge-model').innerText = result.model_name;
        document.getElementById('result-timestamp').innerText = result.timestamp;
        
        const predValElement = document.getElementById('result-prediction-value');
        const confBox = document.getElementById('result-confidence-box');
        const parkingBox = document.getElementById('result-parking-details');
        
        if (activeModule === 'traffic') {
            predValElement.innerText = result.prediction + " Congestion";
            confBox.classList.remove('d-none');
            parkingBox.classList.add('d-none');
            
            const confPct = Math.round(result.confidence * 100);
            document.getElementById('result-confidence-pct').innerText = confPct + "%";
            document.getElementById('result-confidence-bar').className = 'confidence-bar-fill bg-blue';
            document.getElementById('result-confidence-bar').style.width = confPct + "%";
            
        } else if (activeModule === 'parking') {
            predValElement.innerText = result.prediction.toFixed(1) + "% Occupancy";
            confBox.classList.add('d-none');
            parkingBox.classList.remove('d-none');
            
            document.getElementById('result-parking-occupied').innerText = result.occupied_spaces;
            document.getElementById('result-parking-free').innerText = result.free_spaces;
            
        } else if (activeModule === 'accident') {
            predValElement.innerText = result.prediction + " Severity";
            confBox.classList.remove('d-none');
            parkingBox.classList.add('d-none');
            
            const confPct = Math.round(result.confidence * 100);
            document.getElementById('result-confidence-pct').innerText = confPct + "%";
            
            let colorClass = 'bg-blue';
            if (result.prediction === 'Severe') colorClass = 'bg-red';
            else if (result.prediction === 'Moderate') colorClass = 'bg-yellow';
            else colorClass = 'bg-green';
            
            document.getElementById('result-confidence-bar').className = 'confidence-bar-fill ' + colorClass;
            document.getElementById('result-confidence-bar').style.width = confPct + "%";
            
        } else if (activeModule === 'transport') {
            predValElement.innerText = result.prediction.toFixed(1) + " Minutes Delay";
            confBox.classList.add('d-none');
            parkingBox.classList.add('d-none');
        }
        
        document.getElementById('result-recommendation-text').innerText = result.recommendation;
        
        // Hide loader, show results card
        document.getElementById('result-loading').classList.add('d-none');
        document.getElementById('result-content-box').classList.remove('d-none');
    })
    .catch(error => {
        document.getElementById('result-loading').classList.add('d-none');
        document.getElementById('result-placeholder').classList.remove('d-none');
        alert("Prediction failed: " + error.message);
    });
}

// ==========================================
// LOCAL STORAGE HISTORY SERVICE
// ==========================================
function savePredictionToHistory() {
    if (!currentPredictionResult) return;
    
    // Retrieve logs from localStorage
    let history = [];
    const localLogs = localStorage.getItem('smart_city_predictions');
    if (localLogs) {
        history = JSON.parse(localLogs);
    }
    
    // Check for duplicates
    const isDuplicate = history.some(item => 
        item.timestamp === currentPredictionResult.timestamp &&
        item.module === currentPredictionResult.module &&
        item.model_name === currentPredictionResult.model_name
    );
    
    if (isDuplicate) {
        alert("Prediction record already saved in history log.");
        return;
    }
    
    // Prepend to array
    history.unshift(currentPredictionResult);
    localStorage.setItem('smart_city_predictions', JSON.stringify(history));
    
    updateHistoryStats();
    alert("Prediction successfully logged to local history repository!");
}

function updateHistoryStats() {
    let history = [];
    const localLogs = localStorage.getItem('smart_city_predictions');
    if (localLogs) {
        history = JSON.parse(localLogs);
    }
    document.getElementById('stat-total-predictions').innerText = history.length;
}

function renderHistory() {
    const listContainer = document.getElementById('history-list-container');
    listContainer.innerHTML = '';
    
    let history = [];
    const localLogs = localStorage.getItem('smart_city_predictions');
    if (localLogs) {
        history = JSON.parse(localLogs);
    }
    
    const filterModule = document.getElementById('history-filter-module').value;
    const query = document.getElementById('history-search').value.toLowerCase().trim();
    
    // Filter history
    const filtered = history.filter(item => {
        const matchesModule = (filterModule === 'all' || item.module === filterModule);
        
        let matchesSearch = true;
        if (query !== '') {
            const predText = String(item.prediction).toLowerCase();
            const modelText = item.model_name.toLowerCase();
            const inputsText = JSON.stringify(item.inputs).toLowerCase();
            matchesSearch = predText.includes(query) || modelText.includes(query) || inputsText.includes(query);
        }
        
        return matchesModule && matchesSearch;
    });
    
    if (filtered.length === 0) {
        listContainer.innerHTML = `
            <div class="card no-history-state">
                <i class="fa-solid fa-folder-open"></i>
                <h5>No saved logs discovered</h5>
                <p>Verify your filter criteria or execute and save predictions in the ML Modules tab.</p>
            </div>
        `;
        return;
    }
    
    const moduleIcons = {
        traffic: '<i class="fa-solid fa-car text-blue"></i>',
        parking: '<i class="fa-solid fa-square-parking text-green"></i>',
        accident: '<i class="fa-solid fa-triangle-exclamation text-danger"></i>',
        transport: '<i class="fa-solid fa-bus text-warning"></i>'
    };
    
    const moduleNames = {
        traffic: 'Traffic Congestion',
        parking: 'Parking Occupancy',
        accident: 'Accident Severity',
        transport: 'Transit Delay'
    };
    
    filtered.forEach((item, index) => {
        const card = document.createElement('div');
        card.className = 'history-item';
        
        // Format prediction display
        let predFormattedStr = "";
        if (item.module === 'traffic') predFormattedStr = item.prediction + " Congestion";
        else if (item.module === 'parking') predFormattedStr = item.prediction.toFixed(1) + "% Occupancy";
        else if (item.module === 'accident') predFormattedStr = item.prediction + " Severity";
        else if (item.module === 'transport') predFormattedStr = item.prediction.toFixed(1) + " Mins Delay";
        
        // Summarize key inputs
        let inputsStr = "";
        const inputs = item.inputs || {};
        if (item.module === 'traffic') {
            inputsStr = `Hour: <strong>${inputs.time}h</strong>, Weather: <strong>${inputs.weather}</strong>, Vehicles: <strong>${inputs.vehicle_count}</strong>`;
        } else if (item.module === 'parking') {
            inputsStr = `Area: <strong>${inputs.parking_area}</strong>, Hour: <strong>${inputs.time}h</strong>, Cap: <strong>${inputs.total_capacity} slots</strong>`;
        } else if (item.module === 'accident') {
            inputsStr = `Weather: <strong>${inputs.weather}</strong>, Vehicle: <strong>${inputs.vehicle_type}</strong>, Speed: <strong>${inputs.speed} km/h</strong>`;
        } else if (item.module === 'transport') {
            inputsStr = `Route: <strong>${inputs.route}</strong>, Type: <strong>${inputs.vehicle_type}</strong>, Dist: <strong>${inputs.distance} km</strong>`;
        }
        
        card.innerHTML = `
            <div class="history-item-details">
                <div class="history-item-header">
                    ${moduleIcons[item.module]}
                    <h5>${moduleNames[item.module]}</h5>
                    <span class="time-stamp">${item.timestamp}</span>
                </div>
                <div class="history-features-summary">${inputsStr}</div>
            </div>
            <div class="history-item-right">
                <div class="history-item-result">
                    <span class="res-val">${predFormattedStr}</span>
                    <span class="res-model">${item.model_name}</span>
                </div>
                <button class="btn-delete-history" onclick="deleteHistoryItem('${item.timestamp}')" title="Delete log">
                    <i class="fa-solid fa-trash-can"></i>
                </button>
            </div>
        `;
        listContainer.appendChild(card);
    });
}

function deleteHistoryItem(timestamp) {
    let history = [];
    const localLogs = localStorage.getItem('smart_city_predictions');
    if (localLogs) {
        history = JSON.parse(localLogs);
    }
    
    // Filter out item
    const updated = history.filter(item => item.timestamp !== timestamp);
    localStorage.setItem('smart_city_predictions', JSON.stringify(updated));
    
    updateHistoryStats();
    renderHistory();
}

function clearHistory() {
    if (confirm("Are you absolutely sure you want to clear all prediction history logs? This action is irreversible.")) {
        localStorage.removeItem('smart_city_predictions');
        updateHistoryStats();
        renderHistory();
    }
}

// ==========================================
// MODEL COMPARISON MATRIX & GRAPHS
// ==========================================
function loadMetrics() {
    fetch('/api/metrics')
        .then(response => {
            if (!response.ok) throw new Error("Could not retrieve system evaluation metrics");
            return response.json();
        })
        .then(data => {
            systemMetrics = data;
            // Setup default best model on Home page summary, etc.
            updateBestPerformingModel();
        })
        .catch(err => {
            console.error("Metrics load failure:", err.message);
        });
}

function updateBestPerformingModel() {
    if (!systemMetrics) return;
    // Find best traffic classification model (highest Accuracy)
    let bestModel = "Random Forest";
    let bestAcc = 0;
    const trafficMetrics = systemMetrics.traffic || {};
    
    Object.keys(trafficMetrics).forEach(model => {
        if (trafficMetrics[model].Accuracy > bestAcc) {
            bestAcc = trafficMetrics[model].Accuracy;
            bestModel = model;
        }
    });
}

function switchComparisonTab(tabId) {
    activeComparisonTab = tabId;
    
    // Toggle active comparison button
    document.querySelectorAll('.tabs-control .tab-btn').forEach(btn => {
        if (btn.getAttribute('onclick').includes(tabId)) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
    
    if (!systemMetrics || !systemMetrics[tabId]) {
        console.warn(`Metrics for ${tabId} not available yet.`);
        return;
    }
    
    const metrics = systemMetrics[tabId];
    const tableHead = document.getElementById('comparison-table-head');
    const tableBody = document.getElementById('comparison-table-body');
    const tabTitle = document.getElementById('comparison-tab-title');
    const bestBadge = document.getElementById('comparison-best-badge');
    
    tableBody.innerHTML = '';
    
    // Calculate best performing model dynamically
    let bestModelName = "";
    let bestScore = -999;
    
    // Classification vs Regression Headers
    const isClassification = ['traffic', 'accident'].includes(tabId);
    
    if (isClassification) {
        tabTitle.innerText = `${tabId.toUpperCase()} Congestion Models (Classification)`;
        tableHead.innerHTML = `
            <tr>
                <th>Model Algorithm</th>
                <th>Accuracy</th>
                <th>Precision</th>
                <th>Recall</th>
                <th>F1 Score</th>
            </tr>
        `;
        
        // Find best model by F1 Score
        Object.keys(metrics).forEach(model => {
            const score = metrics[model].F1_Score;
            if (score > bestScore) {
                bestScore = score;
                bestModelName = model;
            }
        });
        
        bestBadge.innerText = `Best Model: ${bestModelName} (F1: ${bestScore})`;
        
        // Render Rows
        Object.keys(metrics).forEach(model => {
            const tr = document.createElement('tr');
            if (model === bestModelName) tr.className = 'highlight-best';
            
            tr.innerHTML = `
                <td>${model}</td>
                <td>${(metrics[model].Accuracy * 100).toFixed(1)}%</td>
                <td>${(metrics[model].Precision * 100).toFixed(1)}%</td>
                <td>${(metrics[model].Recall * 100).toFixed(1)}%</td>
                <td>${(metrics[model].F1_Score * 100).toFixed(1)}%</td>
            `;
            tableBody.appendChild(tr);
        });
        
    } else {
        tabTitle.innerText = `${tabId.toUpperCase()} Prediction Models (Regression)`;
        tableHead.innerHTML = `
            <tr>
                <th>Model Algorithm</th>
                <th>R² Score</th>
                <th>MAE (Mean Abs Error)</th>
                <th>MSE (Mean Sq Error)</th>
                <th>RMSE (Root MSE)</th>
            </tr>
        `;
        
        // Find best model by R² Score
        Object.keys(metrics).forEach(model => {
            const score = metrics[model].R2_Score;
            if (score > bestScore) {
                bestScore = score;
                bestModelName = model;
            }
        });
        
        bestBadge.innerText = `Best Model: ${bestModelName} (R²: ${bestScore})`;
        
        // Render Rows
        Object.keys(metrics).forEach(model => {
            const tr = document.createElement('tr');
            if (model === bestModelName) tr.className = 'highlight-best';
            
            tr.innerHTML = `
                <td>${model}</td>
                <td>${metrics[model].R2_Score.toFixed(3)}</td>
                <td>${metrics[model].MAE.toFixed(3)}</td>
                <td>${metrics[model].MSE.toFixed(2)}</td>
                <td>${metrics[model].RMSE.toFixed(3)}</td>
            `;
            tableBody.appendChild(tr);
        });
    }
    
    // Draw Model Performance chart
    drawModelComparisonChart(tabId, metrics, isClassification ? "F1_Score" : "R2_Score");
}

function drawModelComparisonChart(moduleId, metrics, scoreKey) {
    const ctx = document.getElementById('chart-model-comparison').getContext('2d');
    
    // Destroy previous instance
    if (dashboardCharts['comparison']) {
        dashboardCharts['comparison'].destroy();
    }
    
    const labels = Object.keys(metrics);
    const dataValues = labels.map(model => metrics[model][scoreKey]);
    
    const labelTitle = scoreKey === "F1_Score" ? "F1 Score Accuracy" : "R² Coeff of Determination";
    const colors = labels.map((_, i) => `rgba(37, 99, 235, ${0.4 + i * 0.2})`);
    const borderColors = labels.map(() => '#2563eb');
    
    dashboardCharts['comparison'] = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: labelTitle,
                data: dataValues,
                backgroundColor: colors,
                borderColor: borderColors,
                borderWidth: 1,
                borderRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    max: scoreKey === "F1_Score" ? 1.0 : undefined,
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: { color: '#94a3b8' }
                },
                x: {
                    grid: { display: false },
                    ticks: { color: '#94a3b8' }
                }
            }
        }
    });
}

// ==========================================
// REAL-TIME CHARTS GRAPHICS (CHART.JS)
// ==========================================
function initDashboardCharts() {
    // Traffic Doughnut Chart
    const ctxTraffic = document.getElementById('chart-traffic');
    if (ctxTraffic) {
        if (dashboardCharts['traffic']) dashboardCharts['traffic'].destroy();
        dashboardCharts['traffic'] = new Chart(ctxTraffic.getContext('2d'), {
            type: 'doughnut',
            data: {
                labels: ['Low Congestion', 'Medium Congestion', 'High Congestion'],
                datasets: [{
                    data: [15, 62, 23],
                    backgroundColor: [
                        'rgba(34, 197, 94, 0.75)',
                        'rgba(245, 158, 11, 0.75)',
                        'rgba(239, 68, 68, 0.75)'
                    ],
                    borderColor: '#1e293b',
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'right',
                        labels: { color: '#f8fafc', font: { family: 'Inter', size: 11 } }
                    }
                }
            }
        });
    }
    
    // Parking Occupancy Bar Chart
    const ctxParking = document.getElementById('chart-parking');
    if (ctxParking) {
        if (dashboardCharts['parking']) dashboardCharts['parking'].destroy();
        dashboardCharts['parking'] = new Chart(ctxParking.getContext('2d'), {
            type: 'bar',
            data: {
                labels: ['Downtown', 'Uptown', 'Commercial', 'Suburbs', 'Residential'],
                datasets: [
                    {
                        label: 'Occupied slots',
                        data: [176, 52, 112, 28, 12],
                        backgroundColor: 'rgba(239, 68, 68, 0.7)',
                        borderRadius: 4
                    },
                    {
                        label: 'Free Slots',
                        data: [24, 48, 38, 52, 38],
                        backgroundColor: 'rgba(34, 197, 94, 0.7)',
                        borderRadius: 4
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { labels: { color: '#f8fafc', font: { family: 'Inter', size: 10 } } }
                },
                scales: {
                    x: { stacked: true, grid: { display: false }, ticks: { color: '#94a3b8' } },
                    y: { stacked: true, grid: { color: 'rgba(255, 255, 255, 0.05)' }, ticks: { color: '#94a3b8' } }
                }
            }
        });
    }
    
    // Accident Pie Chart
    const ctxAccident = document.getElementById('chart-accident');
    if (ctxAccident) {
        if (dashboardCharts['accident']) dashboardCharts['accident'].destroy();
        dashboardCharts['accident'] = new Chart(ctxAccident.getContext('2d'), {
            type: 'pie',
            data: {
                labels: ['Minor Severity', 'Moderate Severity', 'Severe Fatalities'],
                datasets: [{
                    data: [55, 30, 15],
                    backgroundColor: [
                        'rgba(34, 197, 94, 0.7)',
                        'rgba(245, 158, 11, 0.7)',
                        'rgba(239, 68, 68, 0.7)'
                    ],
                    borderColor: '#1e293b',
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'right',
                        labels: { color: '#f8fafc', font: { family: 'Inter', size: 11 } }
                    }
                }
            }
        });
    }
    
    // Transit Delay Trend (Line Chart)
    const ctxTransport = document.getElementById('chart-transport');
    if (ctxTransport) {
        if (dashboardCharts['transport']) dashboardCharts['transport'].destroy();
        dashboardCharts['transport'] = new Chart(ctxTransport.getContext('2d'), {
            type: 'line',
            data: {
                labels: ['Route 101', 'Route 202', 'Route 303', 'Route 404', 'Route 505'],
                datasets: [{
                    label: 'Delay in Minutes',
                    data: [12.4, 4.2, 19.8, 2.5, 9.6],
                    borderColor: '#fbbf24',
                    backgroundColor: 'rgba(245, 158, 11, 0.1)',
                    borderWidth: 3,
                    fill: true,
                    tension: 0.3,
                    pointRadius: 4,
                    pointBackgroundColor: '#fbbf24'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false }
                },
                scales: {
                    x: { grid: { display: false }, ticks: { color: '#94a3b8' } },
                    y: { grid: { color: 'rgba(255, 255, 255, 0.05)' }, ticks: { color: '#94a3b8' }, beginAtZero: true }
                }
            }
        });
    }
}
