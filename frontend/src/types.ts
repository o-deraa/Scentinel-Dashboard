export type ChannelStatus = "ok" | "warming_up" | "missing" | "invalid" | "unverified";
export type Source = "physically_verified" | "reference_derived" | "proposed" | "unconfigured";

export interface ChannelRegister {
  adc: string; address: number; address_hex: string; channel: string;
  channel_index: number; sensor: string | null; sensor_source: Source;
  socket?: string | null; socket_source?: string | null;
  mapped: boolean; raw: number | null; mv: number | null; status: ChannelStatus;
  age_ms: number | null; sample_age_s: number | null; stale: boolean;
}

export interface ChannelInspectorData {
  device_id: string; profile_id: string; verified: boolean;
  adc: { model: string | null; gain: string | null; fsr_mv: number | null;
         data_rate_sps: number | null; averaging: number | null;
         vdd_mv: number | null; source: string };
  devices: { name: string; address: number; source: string }[];
  mapped_count: number; register_count: number;
  sample: { source: string; received_at: string; boot_id: string; seq: number; stale: boolean } | null;
  channels: ChannelRegister[];
  sockets?: Record<string, string>;
  reserved_sockets?: { socket: string; sensor: string }[];
}

export interface LiveData {
  device_id: string; sample_age_s: number; stale: boolean; source: string;
  readings: Record<string, number | null>;
  quality: Record<string, { status: ChannelStatus; age_ms: number | null; raw?: number | null }>;
  adc: { model?: string; gain?: string; fsr_mv?: number; vdd_mv?: number | null } | null;
  session: { id: number; label: string; phase: string } | null;
  active_model: { id: number; name: string; labels: string[] } | null;
  prediction: { status: string; label: string | null; model_id: number | null };
  decision: "ALARM" | "QUIET" | null;
  buffered?: boolean;
  alarm: { state: "QUIET" | "ALARM" | "UNKNOWN"; since: string | null;
           alarm_streak: number; quiet_streak: number; last_label: string | null;
           acked_at: string | null; acked_by: string | null;
           policy: { version: number; name: string }; actuation_enabled: boolean };
  actuator_command: null;
}

export interface ResponsePoint { t_ms: number; mv: number | null; raw: number | null; status: string }

export interface ResponseTestData {
  id: number; device_id: string; sensor: string; status: string;
  baseline_ms: number; duration_ms: number; elapsed_ms: number;
  points: ResponsePoint[];
  analysis: {
    baseline: { n: number; min: number | null; max: number | null; mean: number | null; std: number | null };
    baseline_band_mv?: number; band_low_mv?: number; band_high_mv?: number;
    exposure?: { n: number; min: number | null; max: number | null; mean: number | null; std: number | null };
    response?: { t_ms: number; mv: number; delta_mv: number; latency_ms: number } | null;
    peak?: { t_ms: number; mv: number; delta_mv: number } | null;
    trough?: { t_ms: number; mv: number; delta_mv: number } | null;
    recovery?: { t_ms: number; recovery_ms: number } | null;
    recovered?: boolean; detail: string; n_usable?: number;
  };
}

export interface SessionRow {
  id: number; device_id: string; label: string; phase: string; scenario: string;
  operator: string; status: string; started_at: string; stopped_at: string | null;
  hardware_profile: string; samples: number;
}

export interface DatasetRow {
  session_id: number; label: string; phase: string; status: string;
  samples: number; labelled: number; sources: string[];
  hardware_profile: string; immutable_hash: string;
  excluded_reason: string | null;
  profile_snapshot: { profile_id: string; verified: boolean };
}

export interface ModelRow {
  id: number; name: string; active: boolean; created_at: string; profile_id: string;
  dataset_source: string; dataset_hash: string; labels: string[];
  metrics: { accuracy: number | null; macro_f1: number | null; n_train: number; n_test: number;
             holdout: string; confusion_matrix: number[][]; labels: string[] };
}

export interface ProfileInspect {
  profile_id: string; schema_version: number; verified: boolean;
  sources: Record<string, string[]>;
  counts: Record<string, number>;
  cards: { registers: number; mapped_sensors: number; mapped: string[] };
  warnings: string[];
}
