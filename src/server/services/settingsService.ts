import type Database from 'better-sqlite3';
import type { BusinessSettings, LanguageCode } from '../../shared/types.js';
import { AppError } from './errors.js';

interface SettingsRow {
  id: number;
  merchant_name: string;
  language: string;
  voice_enabled: number;
  onboarding_completed: number;
  currency: string;
  updated_at: string;
}

function mapSettings(row: SettingsRow): BusinessSettings {
  return {
    id: row.id,
    merchantName: row.merchant_name,
    language: row.language as LanguageCode,
    voiceEnabled: Boolean(row.voice_enabled),
    onboardingCompleted: Boolean(row.onboarding_completed),
    currency: row.currency,
    updatedAt: row.updated_at,
  };
}

export function getSettings(db: Database.Database): BusinessSettings {
  const row = db
    .prepare('SELECT * FROM business_settings WHERE id = 1')
    .get() as SettingsRow | undefined;

  if (!row) {
    throw new AppError('Business settings not initialized', 500, 'SETTINGS_MISSING');
  }
  return mapSettings(row);
}

export function updateSettings(
  db: Database.Database,
  patch: {
    merchantName?: string;
    language?: LanguageCode;
    voiceEnabled?: boolean;
    onboardingCompleted?: boolean;
  }
): BusinessSettings {
  const existing = getSettings(db);
  const nextName = patch.merchantName?.trim() || existing.merchantName;
  if (nextName.length < 2) {
    throw new AppError(
      'Merchant name must be at least 2 characters',
      400,
      'INVALID_MERCHANT_NAME'
    );
  }

  const nextLanguage = patch.language ?? existing.language;
  const nextVoice =
    patch.voiceEnabled !== undefined ? (patch.voiceEnabled ? 1 : 0) : existing.voiceEnabled ? 1 : 0;
  const nextOnboarding =
    patch.onboardingCompleted !== undefined
      ? patch.onboardingCompleted
        ? 1
        : 0
      : existing.onboardingCompleted
        ? 1
        : 0;
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE business_settings
     SET merchant_name = ?, language = ?, voice_enabled = ?, onboarding_completed = ?, updated_at = ?
     WHERE id = 1`
  ).run(nextName, nextLanguage, nextVoice, nextOnboarding, now);

  return getSettings(db);
}
