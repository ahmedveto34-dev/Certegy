export type FieldKey = 'englishName' | 'arabicName' | 'date' | 'serial';

export type TextAlignOption = 'left' | 'center' | 'right';

export interface FieldCalibration {
  x: number; // Percentage of canvas width (0 - 100)
  y: number; // Percentage of canvas height (0 - 100)
  fontSize: number; // Percentage of canvas width (0.5 - 10)
  color: string; // Hex color
  align: TextAlignOption;
  fontWeight: number;
}

export type CalibrationSettings = Record<FieldKey, FieldCalibration>;

export interface CertificateRecord {
  id: string;
  englishName: string;
  arabicName: string;
  date: string;
  serial: string;
}

export interface TemplateConfig {
  src: string;
  name: string;
  isDefault: boolean;
  width: number;
  height: number;
}

export interface ImageEnhancement {
  enabled: boolean;
  contrast: number; // percentage, default 105
  saturate: number; // percentage, default 112
  brightness: number; // percentage, default 101
}

export const DEFAULT_ENHANCEMENT: ImageEnhancement = {
  enabled: false, // Built-in HD template is already studio-enhanced; toggle boosts any custom template or adds extra punch
  contrast: 108,
  saturate: 115,
  brightness: 102,
};

export const DEFAULT_TEMPLATE_URL =
  '/src/assets/images/egcpr_clean_template_1796034937930.jpg';

/**
 * Pre-calibrated percentage coordinates measured directly on the clean
 * official blank EgCPR Basic Life Support Certificate (1200x896 Landscape).
 * Pure deep ink (#0A0A0A) and crisp bold weights ensure maximum print legibility.
 */
export const DEFAULT_CALIBRATION: CalibrationSettings = {
  englishName: {
    x: 50.0,
    y: 46.2,
    fontSize: 3.1,
    color: '#0A0A0A',
    align: 'center',
    fontWeight: 700,
  },
  arabicName: {
    x: 50.0,
    y: 50.8,
    fontSize: 3.0,
    color: '#0A0A0A',
    align: 'center',
    fontWeight: 800,
  },
  date: {
    x: 50.0,
    y: 72.3,
    fontSize: 1.95,
    color: '#0A0A0A',
    align: 'right',
    fontWeight: 700,
  },
  serial: {
    x: 88.0,
    y: 92.0,
    fontSize: 1.3,
    color: '#444444',
    align: 'right',
    fontWeight: 600,
  },
};

/**
 * Standard preset matching the generic coordinates requested in the spec
 * (available in one click if the user uploads a different custom template).
 */
export const STANDARD_PRESET_CALIBRATION: CalibrationSettings = {
  englishName: {
    x: 50.0,
    y: 46.5,
    fontSize: 3.2,
    color: '#0A0A0A',
    align: 'center',
    fontWeight: 700,
  },
  arabicName: {
    x: 50.0,
    y: 52.0,
    fontSize: 3.0,
    color: '#0A0A0A',
    align: 'center',
    fontWeight: 800,
  },
  date: {
    x: 39.5,
    y: 69.0,
    fontSize: 2.0,
    color: '#0A0A0A',
    align: 'right',
    fontWeight: 700,
  },
  serial: {
    x: 88.0,
    y: 92.0,
    fontSize: 1.3,
    color: '#444444',
    align: 'right',
    fontWeight: 600,
  },
};

export const FIELD_LABELS: Record<FieldKey, { label: string; arabicLabel: string }> = {
  englishName: { label: 'English Name', arabicLabel: 'الاسم بالإنجليزية' },
  arabicName: { label: 'Arabic Name', arabicLabel: 'الاسم بالعربية' },
  date: { label: 'Issue Date', arabicLabel: 'تاريخ الإصدار' },
  serial: { label: 'Serial Number', arabicLabel: 'الرقم التسلسلي' },
};

export const STORAGE_KEYS = {
  TEMPLATE_DATA: 'certcraft_template_data_v2',
  TEMPLATE_NAME: 'certcraft_template_name_v2',
  CALIBRATION: 'certcraft_calibration_v5',
  ENHANCEMENT: 'certcraft_enhancement_v1',
  SERIAL_ENABLED: 'certcraft_serial_enabled_v1',
  SERIAL_COUNTER: 'certcraft_serial_counter_v1',
};
