import os
import json
import datetime
import pandas as pd
import joblib
from flask import Flask, render_template, jsonify, request

app = Flask(__name__)

# Cache for models and metrics
models_cache = {}
model_metrics = None
accident_label_encoder = None

def get_metrics():
    global model_metrics
    if model_metrics is None:
        metrics_path = 'models/model_metrics.json'
        if os.path.exists(metrics_path):
            with open(metrics_path, 'r') as f:
                model_metrics = json.load(f)
        else:
            model_metrics = {}
    return model_metrics

def get_accident_encoder():
    global accident_label_encoder
    if accident_label_encoder is None:
        encoder_path = 'models/accident_label_encoder.pkl'
        if os.path.exists(encoder_path):
            accident_label_encoder = joblib.load(encoder_path)
    return accident_label_encoder

def load_model(module, model_name):
    """
    Loads and caches model pipeline.
    """
    cache_key = f"{module}_{model_name}"
    if cache_key in models_cache:
        return models_cache[cache_key]
    
    # Map friendly model name to filename
    file_friendly_name = model_name.lower().replace(' ', '_')
    model_path = f"models/{module}_{file_friendly_name}.pkl"
    
    if os.path.exists(model_path):
        model = joblib.load(model_path)
        models_cache[cache_key] = model
        return model
    else:
        return None

# ==========================================
# BUSINESS RECOMMENDATION ENGINE
# ==========================================
def generate_recommendation(module, prediction, inputs):
    """
    Generates tailored, actionable recommendations for city authorities based on predictions and input contexts.
    """
    if module == "traffic":
        if prediction == "Low":
            return "Traffic flow is optimal. Suggest maintaining standard signal timers. Excellent window for scheduled roadside maintenance or street sweeping."
        elif prediction == "Medium":
            return f"Moderate traffic congestion detected. Recommend adjusting traffic light cycles by +15 seconds in peak directions. Weather is {inputs.get('weather', 'Clear')}, so advise drivers to watch for lane reductions."
        else: # High or Very High
            rec = "CRITICAL: Severe congestion predicted! "
            if inputs.get('special_event') == 'Yes':
                rec += "Special event congestion active. Deploy transit police at main junctions and activate variable message signs (VMS) to reroute traffic. "
            if inputs.get('holiday') == 'Yes':
                rec += "Holiday peak travel in effect. Recommend temporary speed restriction enforcement. "
            rec += "Recommend commuters switch to public transport. Alert local dispatch to hold bus schedules on Arterial links and prioritize Metro frequencies."
            return rec
            
    elif module == "parking":
        # Prediction here is occupancy percentage
        occ_pct = float(prediction)
        total_capacity = int(inputs.get('total_capacity', 100))
        occupied_spaces = int(round(total_capacity * (occ_pct / 100.0)))
        free_spaces = max(0, total_capacity - occupied_spaces)
        
        area = inputs.get('parking_area', 'Downtown')
        
        if occ_pct >= 85.0:
            return f"WARNING: Parking occupancy in {area} is critical ({occ_pct:.1f}% - only {free_spaces} slots free). Trigger dynamic signage redirecting drivers to alternative parking hubs. Recommend activating peak parking rates to encourage turnover."
        elif occ_pct >= 50.0:
            return f"Parking occupancy in {area} is moderate ({occ_pct:.1f}% - {free_spaces} slots free). Recommended to guide vehicles towards under-utilized sectors (e.g. Suburbs/Residential perimeter lots)."
        else:
            return f"Parking occupancy in {area} is low ({occ_pct:.1f}% - {free_spaces} slots free). Ample parking is available. Normal parking enforcement and off-peak rates apply."
            
    elif module == "accident":
        speed = int(inputs.get('speed', 50))
        weather = inputs.get('weather', 'Clear')
        road_cond = inputs.get('road_condition', 'Dry')
        
        if prediction == "Minor":
            return "Minor accident severity potential. Standard roadside assistance dispatch is sufficient. Ensure digital warnings alert oncoming drivers to minimize lane obstruction."
        elif prediction == "Moderate":
            return f"Moderate accident severity predicted. Alert traffic police patrols in the sector. Dispatch towing units immediately. Display electronic caution messages due to {weather} weather and {road_cond} road condition."
        else: # Severe
            rec = "ALERT: High potential for severe/fatal accident! "
            if speed > 80:
                rec += f"High-speed environment ({speed} km/h) dramatically increases crash impact. "
            if road_cond in ['Slippery', 'Wet']:
                rec += "Adverse road conditions detected. "
            rec += "Pre-position Emergency Medical Services (EMS) near high-risk nodes. Put local trauma center on standby and prepare rapid response diversion routes."
            return rec
            
    elif module == "transport":
        delay = float(prediction)
        vehicle = inputs.get('vehicle_type', 'Bus')
        route = inputs.get('route', 'Route 101')
        traffic = inputs.get('traffic_level', 'Low')
        
        if delay >= 20.0:
            rec = f"SEVERE DELAY: {vehicle} on {route} is delayed by {delay:.1f} mins. "
            if traffic == 'High' and vehicle in ['Bus', 'Tram']:
                rec += "Heavy road congestion is blocking public transit. Reroute backup buses via express corridors. "
            rec += "Send automated mobile alerts to delayed passengers advising alternative route/rail options. Adjust headway schedules."
            return rec
        elif delay >= 5.0:
            return f"Moderate delay of {delay:.1f} mins predicted for {vehicle} ({route}). Monitor route spacing and adjust next departure frequency slightly (+2-4 mins) to prevent bus bunching."
        else:
            return f"On-schedule transit operations predicted for {vehicle} ({route}) (Delay: {delay:.1f} mins). Suggest standard boarding procedures."
            
    return "No recommendation available for current inputs."

# ==========================================
# FLASK WEB INTERFACE ENDPOINTS
# ==========================================
@app.route('/')
def home():
    return render_template('index.html')

@app.route('/api/metrics', methods=['GET'])
def get_metrics_api():
    metrics = get_metrics()
    if not metrics:
        return jsonify({"error": "Metrics not found. Models may not be trained yet."}), 404
    return jsonify(metrics)

@app.route('/api/predict/<module>', methods=['POST'])
def predict(module):
    if module not in ['traffic', 'parking', 'accident', 'transport']:
        return jsonify({"error": "Invalid module name"}), 400
        
    data = request.get_json()
    if not data:
        return jsonify({"error": "No data provided"}), 400
        
    model_name = data.get('model_name')
    if not model_name:
        return jsonify({"error": "No model name selected"}), 400
        
    # Load model
    model = load_model(module, model_name)
    if model is None:
        return jsonify({"error": f"Model '{model_name}' for module '{module}' not found. Please train models first."}), 404
        
    try:
        # Extract features and compile DataFrame for the pipeline
        inputs = data.get('features', {})
        df_input = pd.DataFrame([inputs])
        
        # Make prediction
        pred = model.predict(df_input)[0]
        
        confidence = None
        # Compute confidence score for classification modules
        if module in ['traffic', 'accident']:
            try:
                probs = model.predict_proba(df_input)
                confidence = float(probs.max()) # Max probability [0.0, 1.0]
            except Exception:
                # Fallback if model doesn't support probability
                confidence = 1.0
                
        # Resolve class names for Accident
        prediction_value = pred
        if module == 'accident':
            le = get_accident_encoder()
            if le is not None:
                prediction_value = le.inverse_transform([int(pred)])[0]
            else:
                # Hardcoded fallback if encoder file is missing
                classes = ['Minor', 'Moderate', 'Severe']
                prediction_value = classes[int(pred)] if 0 <= int(pred) < len(classes) else str(pred)
        
        # Calculate business recommendation
        recommendation = generate_recommendation(module, prediction_value, inputs)
        
        # Formatting output response
        result = {
            "module": module,
            "model_name": model_name,
            "prediction": prediction_value if isinstance(prediction_value, str) else float(prediction_value),
            "confidence": confidence,
            "recommendation": recommendation,
            "timestamp": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        }
        
        # For Parking, also calculate free/occupied spaces based on inputs
        if module == 'parking':
            occ_pct = float(prediction_value)
            total_capacity = int(inputs.get('total_capacity', 100))
            occupied_spaces = int(round(total_capacity * (occ_pct / 100.0)))
            free_spaces = max(0, total_capacity - occupied_spaces)
            result.update({
                "occupied_spaces": occupied_spaces,
                "free_spaces": free_spaces,
                "occupancy_percentage": round(occ_pct, 1)
            })
            
        return jsonify(result)
        
    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({"error": f"Prediction failed: {str(e)}"}), 500

if __name__ == '__main__':
    app.run(debug=True, port=5000)
