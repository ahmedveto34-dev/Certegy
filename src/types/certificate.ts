export type TemplatePresetId = 'egcpr' | 'aha-bls' | 'sadat' | 'sadat-quality';

export type FieldKey =
  | 'englishName'
  | 'arabicName'
  | 'date'
  | 'serial'
  | 'expirationDate'
  | 'instructorName'
  | 'instructorId'
  | 'ecardCode'
  | 'qrCode'
  | 'periodFrom'
  | 'periodTo'
  | 'certNumber';

export type TextAlignOption = 'left' | 'center' | 'right';

export interface FieldCalibration {
  x: number; // Percentage of canvas width (0 - 100)
  y: number; // Percentage of canvas height (0 - 100)
  fontSize: number; // Percentage of canvas width (0.5 - 14; for qrCode, square width %)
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
  // AHA BLS Provider fields
  expirationDate: string;
  instructorName: string;
  instructorId: string;
  ecardCode: string;
  // Sadat Academy fields
  honorificTitle: string;
  periodFrom: string;
  periodTo: string;
  certNumber: string;
}

export interface TemplateConfig {
  presetId: TemplatePresetId;
  src: string;
  name: string;
  isDefault: boolean;
  width: number;
  height: number;
}

export interface BuiltInTemplatePreset {
  id: TemplatePresetId;
  shortName: string;
  arabicName: string;
  fullName: string;
  src: string;
  width: number;
  height: number;
  orientation: 'landscape' | 'portrait';
}

export interface ImageEnhancement {
  enabled: boolean;
  contrast: number;
  saturate: number;
  brightness: number;
}

export const DEFAULT_ENHANCEMENT: ImageEnhancement = {
  enabled: false,
  contrast: 108,
  saturate: 115,
  brightness: 102,
};

export const DEFAULT_TEMPLATE_URL =
  '/src/assets/images/egcpr_clean_template_1796034937930.jpg';

export const AHA_BLS_TEMPLATE_URL = '/assets/aha-bls-template-hd.jpg';

export const SADAT_TEMPLATE_URL = '/assets/sadat-template-hd.jpg?v=10';

export const SADAT_QUALITY_TEMPLATE_URL = '/assets/sadat-quality-template-hd.jpg?v=7';

export const BUILT_IN_PRESETS: Record<TemplatePresetId, BuiltInTemplatePreset> = {
  egcpr: {
    id: 'egcpr',
    shortName: 'EgCPR BLS',
    arabicName: 'شهادة EgCPR',
    fullName: 'EgCPR Official BLS Certificate',
    src: DEFAULT_TEMPLATE_URL,
    width: 1200,
    height: 896,
    orientation: 'landscape',
  },
  'aha-bls': {
    id: 'aha-bls',
    shortName: 'AHA BLS',
    arabicName: 'شهادة AHA الأمريكية',
    fullName: 'AHA Basic Life Support (BLS Provider)',
    src: AHA_BLS_TEMPLATE_URL,
    width: 2409,
    height: 3437,
    orientation: 'portrait',
  },
  sadat: {
    id: 'sadat',
    shortName: 'Sadat Infection',
    arabicName: 'مكافحة العدوى',
    fullName: 'Sadat Academy — Infection Control Diploma',
    src: SADAT_TEMPLATE_URL,
    width: 3437,
    height: 2409,
    orientation: 'landscape',
  },
  'sadat-quality': {
    id: 'sadat-quality',
    shortName: 'Sadat Quality',
    arabicName: 'شهادة الجودة',
    fullName: 'Sadat Academy — Total Quality Management Diploma',
    src: SADAT_QUALITY_TEMPLATE_URL,
    width: 3437,
    height: 2409,
    orientation: 'landscape',
  },
};

export const PRESET_FIELDS: Record<TemplatePresetId, FieldKey[]> = {
  egcpr: ['englishName', 'arabicName', 'date', 'serial'],
  'aha-bls': [
    'englishName',
    'date',
    'expirationDate',
    'instructorName',
    'instructorId',
    'ecardCode',
    'qrCode',
  ],
  sadat: ['arabicName', 'periodFrom', 'periodTo', 'date', 'certNumber'],
  'sadat-quality': ['arabicName', 'periodFrom', 'periodTo', 'date', 'certNumber'],
};

const SADAT_BASE_FIELDS = {
  periodFrom: {
    x: 67.3,
    y: 63.5,
    fontSize: 2.15,
    color: '#1C1E21',
    align: 'center' as TextAlignOption,
    fontWeight: 400,
  },
  periodTo: {
    x: 54.6,
    y: 63.5,
    fontSize: 2.15,
    color: '#1C1E21',
    align: 'center' as TextAlignOption,
    fontWeight: 400,
  },
  certNumber: {
    x: 19.1,
    y: 18.2,
    fontSize: 2.3,
    color: '#3A3E44',
    align: 'center' as TextAlignOption,
    fontWeight: 500,
  },
};

/**
 * Pre-calibrated percentage coordinates measured directly on the clean
 * official blank EgCPR Basic Life Support Certificate (1200x896 Landscape).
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
  expirationDate: {
    x: 74.4,
    y: 43.7,
    fontSize: 1.35,
    color: '#2B2F3A',
    align: 'center',
    fontWeight: 500,
  },
  instructorName: {
    x: 74.3,
    y: 48.3,
    fontSize: 1.35,
    color: '#2B2F3A',
    align: 'center',
    fontWeight: 500,
  },
  instructorId: {
    x: 74.5,
    y: 53.1,
    fontSize: 1.35,
    color: '#2B2F3A',
    align: 'center',
    fontWeight: 500,
  },
  ecardCode: {
    x: 74.5,
    y: 57.5,
    fontSize: 1.35,
    color: '#2B2F3A',
    align: 'center',
    fontWeight: 500,
  },
  qrCode: {
    x: 74.3,
    y: 64.4,
    fontSize: 7.4,
    color: '#1A1D24',
    align: 'center',
    fontWeight: 500,
  },
  ...SADAT_BASE_FIELDS,
};

/**
 * Pixel-measured coordinates for the American Heart Association
 * Basic Life Support (BLS Provider) eCard Certificate (2409x3437 Portrait).
 */
export const AHA_BLS_CALIBRATION: CalibrationSettings = {
  englishName: {
    x: 52.9,
    y: 31.0,
    fontSize: 3.1,
    color: '#282C36',
    align: 'center',
    fontWeight: 500,
  },
  arabicName: {
    x: 52.9,
    y: 34.0,
    fontSize: 2.6,
    color: '#282C36',
    align: 'center',
    fontWeight: 700,
  },
  date: {
    x: 31.3,
    y: 43.8,
    fontSize: 1.35,
    color: '#282C36',
    align: 'center',
    fontWeight: 500,
  },
  serial: {
    x: 88.0,
    y: 92.0,
    fontSize: 1.2,
    color: '#444444',
    align: 'right',
    fontWeight: 600,
  },
  expirationDate: {
    x: 74.4,
    y: 43.7,
    fontSize: 1.35,
    color: '#282C36',
    align: 'center',
    fontWeight: 500,
  },
  instructorName: {
    x: 74.3,
    y: 48.3,
    fontSize: 1.35,
    color: '#282C36',
    align: 'center',
    fontWeight: 500,
  },
  instructorId: {
    x: 74.5,
    y: 53.1,
    fontSize: 1.35,
    color: '#282C36',
    align: 'center',
    fontWeight: 500,
  },
  ecardCode: {
    x: 74.5,
    y: 57.5,
    fontSize: 1.35,
    color: '#282C36',
    align: 'center',
    fontWeight: 500,
  },
  qrCode: {
    x: 74.3,
    y: 64.4,
    fontSize: 7.4,
    color: '#1A1D24',
    align: 'center',
    fontWeight: 500,
  },
  ...SADAT_BASE_FIELDS,
};

/**
 * Pixel-measured coordinates for Sadat Academy for Management Sciences
 * Training Diploma Certificate (3437x2409 Landscape).
 */
export const SADAT_CALIBRATION: CalibrationSettings = {
  ...DEFAULT_CALIBRATION,
  arabicName: {
    x: 59.7,
    y: 49.9,
    fontSize: 2.85,
    color: '#1C1E21',
    align: 'right',
    fontWeight: 800,
  },
  periodFrom: {
    x: 67.3,
    y: 63.5,
    fontSize: 2.15,
    color: '#1C1E21',
    align: 'center',
    fontWeight: 400,
  },
  periodTo: {
    x: 54.6,
    y: 63.5,
    fontSize: 2.15,
    color: '#1C1E21',
    align: 'center',
    fontWeight: 400,
  },
  date: {
    x: 82.9,
    y: 83.4,
    fontSize: 1.7,
    color: '#1C1E21',
    align: 'right',
    fontWeight: 700,
  },
  certNumber: {
    x: 19.1,
    y: 18.2,
    fontSize: 2.3,
    color: '#3A3E44',
    align: 'center',
    fontWeight: 500,
  },
};

/**
 * Pixel-measured coordinates for Sadat Academy Total Quality Management
 * Diploma Certificate (3437x2409 Landscape).
 */
export const SADAT_QUALITY_CALIBRATION: CalibrationSettings = {
  ...SADAT_CALIBRATION,
  arabicName: {
    x: 50.0,
    y: 43.2,
    fontSize: 2.85,
    color: '#1C1E21',
    align: 'center',
    fontWeight: 700,
  },
  periodFrom: {
    x: 59.5,
    y: 58.1,
    fontSize: 2.2,
    color: '#1C1E21',
    align: 'center',
    fontWeight: 700,
  },
  periodTo: {
    x: 42.8,
    y: 58.1,
    fontSize: 2.2,
    color: '#1C1E21',
    align: 'center',
    fontWeight: 700,
  },
  date: {
    x: 78.0,
    y: 82.4,
    fontSize: 1.65,
    color: '#1C1E21',
    align: 'right',
    fontWeight: 700,
  },
  certNumber: {
    x: 19.1,
    y: 18.2,
    fontSize: 2.35,
    color: '#4B5056',
    align: 'center',
    fontWeight: 400,
  },
};

export const PRESET_DEFAULT_CALIBRATION: Record<TemplatePresetId, CalibrationSettings> = {
  egcpr: DEFAULT_CALIBRATION,
  'aha-bls': AHA_BLS_CALIBRATION,
  sadat: SADAT_CALIBRATION,
  'sadat-quality': SADAT_QUALITY_CALIBRATION,
};

/**
 * Standard preset matching generic landscape coordinates
 */
export const STANDARD_PRESET_CALIBRATION: CalibrationSettings = {
  ...DEFAULT_CALIBRATION,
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
};

export const FIELD_LABELS: Record<FieldKey, { label: string; arabicLabel: string }> = {
  englishName: { label: 'English Name', arabicLabel: 'الاسم بالإنجليزية' },
  arabicName: { label: 'Arabic Name', arabicLabel: 'الاسم بالعربية' },
  date: { label: 'Issue / Completion Date', arabicLabel: 'تاريخ الصدور' },
  serial: { label: 'Serial Number', arabicLabel: 'الرقم التسلسلي' },
  expirationDate: { label: 'Expiration Date', arabicLabel: 'تاريخ الانتهاء' },
  instructorName: { label: 'Instructor Name', arabicLabel: 'اسم المدرب' },
  instructorId: { label: 'Instructor ID', arabicLabel: 'رقم المدرب' },
  ecardCode: { label: 'eCard Code', arabicLabel: 'كود البطاقة' },
  qrCode: { label: 'QR Code', arabicLabel: 'رمز QR' },
  periodFrom: { label: 'Period From', arabicLabel: 'الفترة من' },
  periodTo: { label: 'Period To', arabicLabel: 'الفترة إلى' },
  certNumber: { label: 'Certificate Number', arabicLabel: 'رقم الشهادة' },
};

export const STORAGE_KEYS = {
  ACTIVE_PRESET: 'certcraft_active_preset_v1',
  TEMPLATE_DATA: 'certcraft_template_data_v2',
  TEMPLATE_NAME: 'certcraft_template_name_v2',
  CALIBRATION: 'certcraft_calibration_v5',
  CALIBRATION_AHA: 'certcraft_calibration_aha_v1',
  CALIBRATION_SADAT: 'certcraft_calibration_sadat_v4',
  CALIBRATION_SADAT_QUALITY: 'certcraft_calibration_sadat_quality_v2',
  ENHANCEMENT: 'certcraft_enhancement_v1',
  SERIAL_ENABLED: 'certcraft_serial_enabled_v1',
  SERIAL_COUNTER: 'certcraft_serial_counter_v1',
  SADAT_CERT_COUNTER: 'certcraft_sadat_cert_counter_v1',
  SADAT_QUALITY_CERT_COUNTER: 'certcraft_sadat_quality_cert_counter_v1',
};
