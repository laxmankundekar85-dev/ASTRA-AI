export type DataMode = "LIVE" | "HISTORICAL" | "DEMO" | "AI_PREDICTION" | "SIMULATED";

export interface ProviderStatus {
  code: string;
  name: string;
  agency: string;
  credentials_configured: boolean;
  status: string;
  attribution: string;
}

export interface DashboardOverview {
  generated_at: string;
  data_sources: ProviderStatus[];
  summary: {
    air_quality_records: Array<{
      location: string;
      latitude: number;
      longitude: number;
      estimated_pm25: number;
      estimated_aqi: number;
      data_mode: DataMode;
    }>;
    active_disasters: Array<{
      id: number;
      type: string;
      title: string;
      severity: string;
      latitude: number;
      longitude: number;
      affected_area_km2: number;
      data_mode: DataMode;
    }>;
    agriculture_zones: Array<{
      zone_name: string;
      ndvi: number;
      health_status: string;
      soil_moisture_pct: number;
      data_mode: DataMode;
    }>;
    solar_plants: Array<{
      id: number;
      name: string;
      region: string;
      capacity_mw: number;
      latitude: number;
      longitude: number;
    }>;
    space_weather: Array<{
      event_type: string;
      title: string;
      severity: string;
      details: Record<string, unknown>;
      data_mode: DataMode;
    }>;
  };
  alerts: Array<{
    id: number;
    module: string;
    severity: string;
    title: string;
    message: string;
    data_mode: DataMode;
    created_at?: string;
  }>;
}

export interface ModelPredictionResponse<T = Record<string, unknown>> {
  module: string;
  model_name: string;
  model_version: string;
  task_type: string;
  prediction: T;
  confidence: number;
  uncertainty: Record<string, unknown>;
  feature_importance: Record<string, number>;
  evaluation_metrics: Record<string, number>;
  limitations: string;
  data_mode: DataMode;
}
