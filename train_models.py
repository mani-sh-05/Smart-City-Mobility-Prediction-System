import os
import json
import numpy as np
import pandas as pd
import joblib

# ML imports
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler, OneHotEncoder
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.ensemble import RandomForestClassifier, GradientBoostingClassifier, ExtraTreesClassifier
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestRegressor, GradientBoostingRegressor, ExtraTreesRegressor
from sklearn.tree import DecisionTreeRegressor
from xgboost import XGBClassifier, XGBRegressor

# Metrics
from sklearn.metrics import accuracy_score, precision_score, recall_score, f1_score
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

# Set seed for reproducibility
np.random.seed(42)

# Create models directory if it doesn't exist
os.makedirs('models', exist_ok=True)

# Metrics repository
metrics_report = {
    "traffic": {},
    "parking": {},
    "accident": {},
    "transport": {}
}

# ==========================================
# MODULE 1 & 2: Traffic & Parking Data Preparation
# ==========================================
print("Loading smart_mobility_dataset.csv for Traffic and Parking modules...")
mobility_df = pd.read_csv('dataset/smart_mobility_dataset.csv')

# Convert Timestamp to Datetime
mobility_df['Timestamp'] = pd.to_datetime(mobility_df['Timestamp'])
mobility_df['Hour'] = mobility_df['Timestamp'].dt.hour
mobility_df['Day_Name'] = mobility_df['Timestamp'].dt.day_name()
mobility_df['Is_Weekend'] = mobility_df['Timestamp'].dt.dayofweek.isin([5, 6]).map({True: 'Yes', False: 'No'})

# Create a robust mapping for Weather_Condition
# Weather values: Rain, Snow, Fog, Clear. Let's add some Storm entries randomly.
weather_map = {
    'Clear': 'Clear',
    'Rain': 'Rain',
    'Snow': 'Snow',
    'Fog': 'Fog'
}
mobility_df['Weather'] = mobility_df['Weather_Condition'].map(weather_map)
# Add some Storm entries randomly (say 5% of records)
storm_indices = np.random.choice(mobility_df.index, size=int(len(mobility_df) * 0.05), replace=False)
mobility_df.loc[storm_indices, 'Weather'] = 'Storm'

# Generate Temperature based on weather
def get_temp(row):
    w = row['Weather']
    if w == 'Clear':
        return np.random.uniform(22, 38)
    elif w == 'Rain':
        return np.random.uniform(18, 25)
    elif w == 'Snow':
        return np.random.uniform(-8, 3)
    elif w == 'Fog':
        return np.random.uniform(5, 16)
    else: # Storm
        return np.random.uniform(10, 20)

mobility_df['Temperature'] = mobility_df.apply(get_temp, axis=1)

# Generate Road Type randomly
road_types = ['Highway', 'Arterial', 'Residential']
mobility_df['Road_Type'] = np.random.choice(road_types, size=len(mobility_df), p=[0.3, 0.5, 0.2])

# Generate Holiday/Special Event
mobility_df['Holiday'] = np.random.choice(['Yes', 'No'], size=len(mobility_df), p=[0.08, 0.92])
mobility_df['Special_Event'] = np.random.choice(['Yes', 'No'], size=len(mobility_df), p=[0.12, 0.88])

# Map Traffic signals
# If Traffic_Light_State is Red/Yellow/Green -> 'Yes' (it has signals). 
# Let's say yes/no based on light state or random.
mobility_df['Traffic_Signals'] = mobility_df['Traffic_Light_State'].apply(lambda x: 'Yes' if x in ['Red', 'Yellow', 'Green'] else 'No')

# Define Traffic features and target
# Objective: Predict low, medium, high traffic. Target: Traffic_Condition
traffic_df = pd.DataFrame({
    'time': mobility_df['Hour'],
    'day': mobility_df['Day_Name'],
    'weather': mobility_df['Weather'],
    'temp': mobility_df['Temperature'],
    'road_type': mobility_df['Road_Type'],
    'vehicle_count': mobility_df['Vehicle_Count'],
    'avg_speed': mobility_df['Traffic_Speed_kmh'],
    'traffic_signals': mobility_df['Traffic_Signals'],
    'special_event': mobility_df['Special_Event'],
    'holiday': mobility_df['Holiday'],
    'target': mobility_df['Traffic_Condition']
})

# Parking data preparation
# Target: Parking Occupancy Percentage.
# Parking_Availability is the number of free spaces out of 50.
# We will define Area based on latitude/longitude quadrants
lat_mid = mobility_df['Latitude'].median()
lon_mid = mobility_df['Longitude'].median()

def get_parking_area(row):
    lat, lon = row['Latitude'], row['Longitude']
    if lat >= lat_mid and lon >= lon_mid:
        return 'Downtown'
    elif lat >= lat_mid and lon < lon_mid:
        return 'Uptown'
    elif lat < lat_mid and lon >= lon_mid:
        return 'Commercial'
    elif lat < lat_mid and lon < lon_mid:
        return 'Suburbs'
    else:
        return 'Residential'

mobility_df['Parking_Area'] = mobility_df.apply(get_parking_area, axis=1)

# Set Total Capacity based on area
capacity_map = {
    'Downtown': 200,
    'Uptown': 100,
    'Commercial': 150,
    'Suburbs': 80,
    'Residential': 50
}
mobility_df['Total_Capacity'] = mobility_df['Parking_Area'].map(capacity_map)

# Parking availability is 0 to 49. Let's scale it to fit the total capacity:
# available_spaces = (Parking_Availability / 50) * Total_Capacity
# occupied_spaces = Total_Capacity - available_spaces
# occupancy_percentage = (occupied_spaces / Total_Capacity) * 100
mobility_df['Available_Spaces'] = (mobility_df['Parking_Availability'] / 50) * mobility_df['Total_Capacity']
mobility_df['Occupied_Spaces'] = mobility_df['Total_Capacity'] - mobility_df['Available_Spaces']
# Add some minor random variation to make it organic and continuous
mobility_df['Occupied_Spaces'] = (mobility_df['Occupied_Spaces'] + np.random.normal(0, 2, len(mobility_df))).clip(0, mobility_df['Total_Capacity'])
mobility_df['Occupancy_Percentage'] = (mobility_df['Occupied_Spaces'] / mobility_df['Total_Capacity']) * 100

# Create historical occupancy (slightly shifted + noise)
mobility_df['Historical_Occupancy'] = (mobility_df['Occupancy_Percentage'].shift(1).bfill() + np.random.normal(0, 5, len(mobility_df))).clip(0, 100)

# Parking features and target
parking_df = pd.DataFrame({
    'parking_area': mobility_df['Parking_Area'],
    'day': mobility_df['Day_Name'],
    'time': mobility_df['Hour'],
    'weather': mobility_df['Weather'],
    'nearby_events': mobility_df['Special_Event'],
    'weekend': mobility_df['Is_Weekend'],
    'historical_occupancy': mobility_df['Historical_Occupancy'],
    'total_capacity': mobility_df['Total_Capacity'],
    'target': mobility_df['Occupancy_Percentage']
})


# ==========================================
# MODULE 3: Road Accident Severity Data Preparation
# ==========================================
print("Loading indian_roads_dataset.csv for Road Accident Severity module...")
accident_raw = pd.read_csv('dataset/indian_roads_dataset.csv')

# Clean target variable
# minor -> Minor, major -> Moderate, fatal -> Severe
severity_map = {
    'minor': 'Minor',
    'major': 'Moderate',
    'fatal': 'Severe'
}
accident_raw['Accident_Severity'] = accident_raw['accident_severity'].map(severity_map)

# Preprocess categorical features
weather_mapping = {
    'clear': 'Clear',
    'rain': 'Rain',
    'fog': 'Fog'
}
accident_raw['Weather'] = accident_raw['weather'].map(weather_mapping)
# Synthesize some Snow and Storm weather entries based on index
snow_indices = np.random.choice(accident_raw.index, size=int(len(accident_raw) * 0.05), replace=False)
accident_raw.loc[snow_indices, 'Weather'] = 'Snow'
storm_indices = np.random.choice(accident_raw.index, size=int(len(accident_raw) * 0.05), replace=False)
accident_raw.loc[storm_indices, 'Weather'] = 'Storm'

# Generate road condition based on weather
def get_road_cond(row):
    w = row['Weather']
    p = np.random.rand()
    if w == 'Clear':
        return 'Dry' if p < 0.85 else 'Under Maintenance'
    elif w == 'Rain':
        if p < 0.6: return 'Wet'
        elif p < 0.85: return 'Slippery'
        else: return 'Under Maintenance'
    elif w == 'Fog':
        if p < 0.5: return 'Wet'
        elif p < 0.9: return 'Dry'
        else: return 'Under Maintenance'
    elif w == 'Snow':
        return 'Slippery' if p < 0.9 else 'Under Maintenance'
    else: # Storm
        if p < 0.5: return 'Slippery'
        elif p < 0.85: return 'Wet'
        else: return 'Under Maintenance'

accident_raw['Road_Condition'] = accident_raw.apply(get_road_cond, axis=1)

# Generate vehicle types
v_types = ['Car', 'Bike', 'Bus', 'Truck', 'Mixed']
accident_raw['Vehicle_Type'] = np.random.choice(v_types, size=len(accident_raw))

# Generate Driver Age (18 to 80)
accident_raw['Driver_Age'] = np.random.randint(18, 81, size=len(accident_raw))

# Generate Speed based on traffic density and severity
# Low density -> higher speeds, severe accidents -> higher speeds
def get_speed(row):
    density = row['traffic_density']
    severity = row['Accident_Severity']
    
    # Base speeds
    if density == 'low':
        base = np.random.randint(60, 110)
    elif density == 'medium':
        base = np.random.randint(40, 75)
    else: # high
        base = np.random.randint(20, 45)
        
    # Adjust speed based on severity
    if severity == 'Severe':
        base += np.random.randint(15, 30)
    elif severity == 'Moderate':
        base += np.random.randint(5, 15)
        
    return int(np.clip(base, 10, 140))

accident_raw['Speed'] = accident_raw.apply(get_speed, axis=1)

# Map visibility
visibility_map = {
    'high': 'High',
    'medium': 'Medium',
    'low': 'Low'
}
accident_raw['Visibility'] = accident_raw['visibility'].map(visibility_map)

# Map Traffic Density
density_map = {
    'low': 'Low',
    'medium': 'Medium',
    'high': 'High'
}
accident_raw['Traffic_Density'] = accident_raw['traffic_density'].map(density_map)

accident_df = pd.DataFrame({
    'weather': accident_raw['Weather'],
    'road_condition': accident_raw['Road_Condition'],
    'vehicle_type': accident_raw['Vehicle_Type'],
    'driver_age': accident_raw['Driver_Age'],
    'speed': accident_raw['Speed'],
    'time': accident_raw['hour'],
    'visibility': accident_raw['Visibility'],
    'traffic_density': accident_raw['Traffic_Density'],
    'target': accident_raw['Accident_Severity']
})


# ==========================================
# MODULE 4: Public Transport Delay Data Preparation (Synthetic Generation)
# ==========================================
print("Generating public transport delay dataset...")
n_samples = 4000
routes = ['Route 101', 'Route 202', 'Route 303', 'Route 404', 'Route 505']
transport_vehicles = ['Bus', 'Tram', 'Metro', 'Train']
traffic_levels = ['Low', 'Medium', 'High']
weathers = ['Clear', 'Rain', 'Snow', 'Fog', 'Storm']

gen_routes = np.random.choice(routes, size=n_samples)
gen_vehicles = np.random.choice(transport_vehicles, size=n_samples, p=[0.4, 0.2, 0.2, 0.2])
gen_distances = np.round(np.random.uniform(3, 35, size=n_samples), 2)
gen_traffic = np.random.choice(traffic_levels, size=n_samples, p=[0.3, 0.4, 0.3])
gen_weather = np.random.choice(weathers, size=n_samples, p=[0.4, 0.2, 0.1, 0.2, 0.1])
gen_times = np.random.randint(0, 24, size=n_samples)
gen_stops = np.random.randint(4, 26, size=n_samples)
gen_passengers = np.random.randint(5, 160, size=n_samples)

# Calculate simulated delay with logic:
# Delay = baseline + weather + traffic + vehicle + stops + distance + passenger_count + noise
delays = []
for i in range(n_samples):
    # Base delay
    delay = 2.0
    
    # Distance and Stops contribution
    delay += gen_distances[i] * 0.4
    delay += gen_stops[i] * 0.3
    
    # Weather
    w = gen_weather[i]
    if w == 'Rain': delay += np.random.uniform(4, 9)
    elif w == 'Fog': delay += np.random.uniform(6, 12)
    elif w == 'Snow': delay += np.random.uniform(10, 22)
    elif w == 'Storm': delay += np.random.uniform(12, 30)
    
    # Traffic Level (impact depends on vehicle type)
    t = gen_traffic[i]
    v = gen_vehicles[i]
    if v in ['Bus', 'Tram']: # affected by traffic
        if t == 'Medium': delay += np.random.uniform(5, 12)
        elif t == 'High': delay += np.random.uniform(15, 38)
    else: # Metro, Train are less affected by traffic, but might have dispatch delay at high peak traffic times
        if t == 'High': delay += np.random.uniform(2, 6)
        
    # Time (Rush hours: 8-10 AM, 5-7 PM)
    hr = gen_times[i]
    if (8 <= hr <= 10) or (17 <= hr <= 19):
        delay += np.random.uniform(3, 8)
        
    # Passengers delay (boarding)
    delay += gen_passengers[i] * 0.05
    
    # Random normal variation
    delay += np.random.normal(0, 2)
    
    # Clip at 0 minutes
    delays.append(max(0.0, np.round(delay, 2)))

transport_df = pd.DataFrame({
    'route': gen_routes,
    'vehicle_type': gen_vehicles,
    'distance': gen_distances,
    'traffic_level': gen_traffic,
    'weather': gen_weather,
    'time': gen_times,
    'stops': gen_stops,
    'passenger_count': gen_passengers,
    'target': delays
})
# Save dataset to CSV
transport_df.to_csv('dataset/public_transport_delay.csv', index=False)


# ==========================================
# TRAINING & EVALUATION HELPER FUNCTIONS
# ==========================================
def build_pipeline(numeric_cols, categorical_cols, regressor=False, model_obj=None):
    """
    Builds a Scikit-Learn Pipeline with ColumnTransformer for encoding and scaling.
    """
    numeric_transformer = Pipeline(steps=[
        ('scaler', StandardScaler())
    ])
    
    categorical_transformer = Pipeline(steps=[
        ('onehot', OneHotEncoder(handle_unknown='ignore'))
    ])
    
    preprocessor = ColumnTransformer(
        transformers=[
            ('num', numeric_transformer, numeric_cols),
            ('cat', categorical_transformer, categorical_cols)
        ]
    )
    
    pipeline = Pipeline(steps=[
        ('preprocessor', preprocessor),
        ('model', model_obj)
    ])
    
    return pipeline

def train_classification(df, num_cols, cat_cols, target_col, module_name, models_dict):
    """
    Splits, trains, evaluates, and serializes classification models.
    """
    print(f"\n--- Training Classification Models for Module: {module_name} ---")
    X = df.drop(columns=['target'])
    y = df['target']
    
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)
    
    # Unique classes
    classes = list(y.unique())
    print("Classes:", classes)
    
    for model_name, model_obj in models_dict.items():
        print(f"Training {model_name}...")
        pipeline = build_pipeline(num_cols, cat_cols, regressor=False, model_obj=model_obj)
        
        # Fit model
        pipeline.fit(X_train, y_train)
        
        # Predict
        y_pred = pipeline.predict(X_test)
        
        # Evaluate
        acc = accuracy_score(y_test, y_pred)
        prec = precision_score(y_test, y_pred, average='weighted')
        rec = recall_score(y_test, y_pred, average='weighted')
        f1 = f1_score(y_test, y_pred, average='weighted')
        
        metrics_report[module_name][model_name] = {
            "Accuracy": float(np.round(acc, 4)),
            "Precision": float(np.round(prec, 4)),
            "Recall": float(np.round(rec, 4)),
            "F1_Score": float(np.round(f1, 4)),
            "RMSE": 0.0 # Standardize dictionary key schema
        }
        
        # Save pipeline
        filename = f"models/{module_name}_{model_name.lower().replace(' ', '_')}.pkl"
        joblib.dump(pipeline, filename)
        print(f"Saved {filename} (Accuracy: {acc:.4f}, F1: {f1:.4f})")

def train_regression(df, num_cols, cat_cols, target_col, module_name, models_dict):
    """
    Splits, trains, evaluates, and serializes regression models.
    """
    print(f"\n--- Training Regression Models for Module: {module_name} ---")
    X = df.drop(columns=['target'])
    y = df['target']
    
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    
    for model_name, model_obj in models_dict.items():
        print(f"Training {model_name}...")
        pipeline = build_pipeline(num_cols, cat_cols, regressor=True, model_obj=model_obj)
        
        # Fit model
        pipeline.fit(X_train, y_train)
        
        # Predict
        y_pred = pipeline.predict(X_test)
        
        # Evaluate
        mae = mean_absolute_error(y_test, y_pred)
        mse = mean_squared_error(y_test, y_pred)
        rmse = np.sqrt(mse)
        r2 = r2_score(y_test, y_pred)
        
        metrics_report[module_name][model_name] = {
            "R2_Score": float(np.round(r2, 4)),
            "MAE": float(np.round(mae, 4)),
            "MSE": float(np.round(mse, 4)),
            "RMSE": float(np.round(rmse, 4)),
            "Accuracy": float(np.round(r2, 4)) # Map R2 to accuracy cell in UI table where general comparison is drawn
        }
        
        # Save pipeline
        filename = f"models/{module_name}_{model_name.lower().replace(' ', '_')}.pkl"
        joblib.dump(pipeline, filename)
        print(f"Saved {filename} (R2: {r2:.4f}, RMSE: {rmse:.4f})")

# ==========================================
# MODEL DEFINITIONS & TRAINING EXECUTION
# ==========================================

# 1. Traffic Models
traffic_models = {
    "Random Forest": RandomForestClassifier(n_estimators=100, max_depth=12, random_state=42, n_jobs=-1),
    "Gradient Boosting": GradientBoostingClassifier(n_estimators=100, max_depth=5, random_state=42),
    "Extra Trees": ExtraTreesClassifier(n_estimators=100, max_depth=12, random_state=42, n_jobs=-1),
    "Decision Tree": DecisionTreeClassifier(max_depth=10, random_state=42)
}
traffic_num_cols = ['time', 'temp', 'vehicle_count', 'avg_speed']
traffic_cat_cols = ['day', 'weather', 'road_type', 'traffic_signals', 'special_event', 'holiday']

train_classification(traffic_df, traffic_num_cols, traffic_cat_cols, 'target', 'traffic', traffic_models)

# 2. Parking Models
parking_models = {
    "Gradient Boosting": GradientBoostingRegressor(n_estimators=100, max_depth=5, random_state=42),
    "Random Forest": RandomForestRegressor(n_estimators=100, max_depth=12, random_state=42, n_jobs=-1),
    "Extra Trees": ExtraTreesRegressor(n_estimators=100, max_depth=12, random_state=42, n_jobs=-1),
    "Decision Tree": DecisionTreeRegressor(max_depth=10, random_state=42)
}
parking_num_cols = ['time', 'historical_occupancy', 'total_capacity']
parking_cat_cols = ['parking_area', 'day', 'weather', 'nearby_events', 'weekend']

train_regression(parking_df, parking_num_cols, parking_cat_cols, 'target', 'parking', parking_models)

# 3. Accident Severity Models
accident_models = {
    "Random Forest": RandomForestClassifier(n_estimators=100, max_depth=12, random_state=42, n_jobs=-1),
    "XGBoost": XGBClassifier(n_estimators=100, max_depth=6, random_state=42, eval_metric='logloss', n_jobs=-1),
    "Gradient Boosting": GradientBoostingClassifier(n_estimators=100, max_depth=5, random_state=42),
    "Decision Tree": DecisionTreeClassifier(max_depth=10, random_state=42)
}
accident_num_cols = ['driver_age', 'speed', 'time']
accident_cat_cols = ['weather', 'road_condition', 'vehicle_type', 'visibility', 'traffic_density']

# XGBoost requires target classes to be integer starting from 0 (e.g. 0, 1, 2)
# Let's map target to integers for training, but keep model classes output mapped back.
# LabelEncoder classes: ['Minor', 'Moderate', 'Severe'] -> mapped to 0, 1, 2
from sklearn.preprocessing import LabelEncoder
le = LabelEncoder()
accident_df_encoded = accident_df.copy()
accident_df_encoded['target'] = le.fit_transform(accident_df['target'])

joblib.dump(le, 'models/accident_label_encoder.pkl')

print(f"\n--- Training Classification Models for Module: accident ---")
X_acc = accident_df_encoded.drop(columns=['target'])
y_acc = accident_df_encoded['target']
X_train_acc, X_test_acc, y_train_acc, y_test_acc = train_test_split(X_acc, y_acc, test_size=0.2, random_state=42, stratify=y_acc)

for model_name, model_obj in accident_models.items():
    print(f"Training {model_name}...")
    pipeline = build_pipeline(accident_num_cols, accident_cat_cols, regressor=False, model_obj=model_obj)
    pipeline.fit(X_train_acc, y_train_acc)
    y_pred_acc = pipeline.predict(X_test_acc)
    
    acc = accuracy_score(y_test_acc, y_pred_acc)
    prec = precision_score(y_test_acc, y_pred_acc, average='weighted')
    rec = recall_score(y_test_acc, y_pred_acc, average='weighted')
    f1 = f1_score(y_test_acc, y_pred_acc, average='weighted')
    
    metrics_report["accident"][model_name] = {
        "Accuracy": float(np.round(acc, 4)),
        "Precision": float(np.round(prec, 4)),
        "Recall": float(np.round(rec, 4)),
        "F1_Score": float(np.round(f1, 4)),
        "RMSE": 0.0
    }
    
    filename = f"models/accident_{model_name.lower().replace(' ', '_')}.pkl"
    joblib.dump(pipeline, filename)
    print(f"Saved {filename} (Accuracy: {acc:.4f}, F1: {f1:.4f})")


# 4. Public Transport Delay Models
transport_models = {
    "XGBoost": XGBRegressor(n_estimators=100, max_depth=6, random_state=42, n_jobs=-1),
    "Random Forest": RandomForestRegressor(n_estimators=100, max_depth=12, random_state=42, n_jobs=-1),
    "Gradient Boosting": GradientBoostingRegressor(n_estimators=100, max_depth=5, random_state=42),
    "Extra Trees": ExtraTreesRegressor(n_estimators=100, max_depth=12, random_state=42, n_jobs=-1)
}
transport_num_cols = ['distance', 'time', 'stops', 'passenger_count']
transport_cat_cols = ['route', 'vehicle_type', 'traffic_level', 'weather']

train_regression(transport_df, transport_num_cols, transport_cat_cols, 'target', 'transport', transport_models)


# ==========================================
# WRITE METRICS TO JSON
# ==========================================
print("\nSaving evaluation metrics report...")
with open('models/model_metrics.json', 'w') as f:
    json.dump(metrics_report, f, indent=4)
print("Saved models/model_metrics.json successfully!")

print("\n--- Model Training Pipeline Finished Successfully! ---")
