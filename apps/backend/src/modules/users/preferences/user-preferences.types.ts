export const THEME_MODES = ['light', 'dark', 'system'] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

export const ACCENT_PRESETS = ['sage', 'indigo', 'amber', 'rose', 'slate'] as const;
export type AccentPreset = (typeof ACCENT_PRESETS)[number];

export const SUPPORTED_LANGUAGES = ['en'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const DATE_FORMATS = ['YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY', 'DD MMM YYYY'] as const;
export type DateFormatOption = (typeof DATE_FORMATS)[number];

export const TIME_FORMATS = ['12h', '24h'] as const;
export type TimeFormatOption = (typeof TIME_FORMATS)[number];

export const PAGE_BACKGROUNDS = ['blank', 'lined', 'grid', 'dotted'] as const;
export type PageBackgroundOption = (typeof PAGE_BACKGROUNDS)[number];

export const PAGE_SIZES = ['a4', 'letter', 'a5'] as const;
export type PageSizeOption = (typeof PAGE_SIZES)[number];

export const PAGE_ORIENTATIONS = ['portrait', 'landscape'] as const;
export type PageOrientationOption = (typeof PAGE_ORIENTATIONS)[number];

export const EDITOR_THEMES = ['match-app', 'paper', 'sepia', 'night'] as const;
export type EditorThemeOption = (typeof EDITOR_THEMES)[number];

export const TEXT_SIZES = ['small', 'medium', 'large'] as const;
export type TextSizeOption = (typeof TEXT_SIZES)[number];

export const TOOLBAR_BEHAVIORS = ['fixed', 'floating', 'minimal'] as const;
export type ToolbarBehaviorOption = (typeof TOOLBAR_BEHAVIORS)[number];

export const DASHBOARD_SECTION_IDS = [
  'overview',
  'recent_notebooks',
  'topic_progress',
  'quick_actions',
  'getting_started',
] as const;
export type DashboardSectionId = (typeof DASHBOARD_SECTION_IDS)[number];

export const ONBOARDING_STATUSES = ['not_started', 'in_progress', 'completed', 'skipped'] as const;
export type OnboardingStatus = (typeof ONBOARDING_STATUSES)[number];

export const ONBOARDING_MAX_STEP = 5;

export interface AppearancePreferences {
  theme: ThemeMode;
  accentColor: AccentPreset;
}

export interface RegionalPreferences {
  timezone: string;
  language: SupportedLanguage;
  dateFormat: DateFormatOption;
  timeFormat: TimeFormatOption;
}

export interface EditorPreferences {
  defaultPageBackground: PageBackgroundOption;
  defaultPageSize: PageSizeOption;
  defaultOrientation: PageOrientationOption;
  preferredEditorTheme: EditorThemeOption;
  thumbnailSidebarVisible: boolean;
  preferredTextSize: TextSizeOption;
  preferredToolbarBehavior: ToolbarBehaviorOption;
}

export interface NotificationPreferences {
  inAppEnabled: boolean;
  emailEnabled: boolean;
  accountSecurityEnabled: boolean;
  productivityRemindersEnabled: boolean;
  studyRemindersEnabled: boolean;
}

export interface DashboardPreferences {
  sectionOrder: DashboardSectionId[];
  hiddenSections: DashboardSectionId[];
}

export interface OnboardingPreferences {
  status: OnboardingStatus;
  currentStep: number;
  completedAt: string | null;
}

export interface PrivacyPreferences {
  aiEnabled: boolean;
}

export interface UserPreferences {
  appearance: AppearancePreferences;
  regional: RegionalPreferences;
  editor: EditorPreferences;
  notifications: NotificationPreferences;
  dashboard: DashboardPreferences;
  onboarding: OnboardingPreferences;
  privacy: PrivacyPreferences;
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  appearance: {
    theme: 'system',
    accentColor: 'sage',
  },
  regional: {
    timezone: 'UTC',
    language: 'en',
    dateFormat: 'DD MMM YYYY',
    timeFormat: '12h',
  },
  editor: {
    defaultPageBackground: 'lined',
    defaultPageSize: 'a4',
    defaultOrientation: 'portrait',
    preferredEditorTheme: 'match-app',
    thumbnailSidebarVisible: true,
    preferredTextSize: 'medium',
    preferredToolbarBehavior: 'fixed',
  },
  notifications: {
    inAppEnabled: true,
    emailEnabled: true,
    accountSecurityEnabled: true,
    productivityRemindersEnabled: true,
    studyRemindersEnabled: false,
  },
  dashboard: {
    sectionOrder: [...DASHBOARD_SECTION_IDS],
    hiddenSections: [],
  },
  onboarding: {
    status: 'not_started',
    currentStep: 0,
    completedAt: null,
  },
  privacy: {
    aiEnabled: true,
  },
};

export function isValidIanaTimezone(timezone: string): boolean {
  const trimmed = timezone.trim();
  if (!trimmed || trimmed.length > 64) {
    return false;
  }
  try {
    Intl.DateTimeFormat(undefined, { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

export function isValidDashboardSectionOrder(order: string[]): order is DashboardSectionId[] {
  if (order.length !== DASHBOARD_SECTION_IDS.length) {
    return false;
  }
  const unique = new Set(order);
  if (unique.size !== DASHBOARD_SECTION_IDS.length) {
    return false;
  }
  return DASHBOARD_SECTION_IDS.every((id) => unique.has(id));
}

export function isValidHiddenDashboardSections(hidden: string[]): hidden is DashboardSectionId[] {
  const allowed = new Set<string>(DASHBOARD_SECTION_IDS);
  const unique = new Set(hidden);
  if (unique.size !== hidden.length) {
    return false;
  }
  return hidden.every((id) => allowed.has(id));
}

/**
 * Merges stored user preferences with defaults so existing users always receive
 * complete, backward-compatible, type-safe preference objects.
 */
export function resolveUserPreferences(
  stored?: Partial<{
    appearance?: Partial<AppearancePreferences>;
    regional?: Partial<RegionalPreferences>;
    editor?: Partial<EditorPreferences>;
    notifications?: Partial<NotificationPreferences>;
    dashboard?: Partial<DashboardPreferences>;
    onboarding?: Partial<OnboardingPreferences>;
    privacy?: Partial<PrivacyPreferences>;
  }> | null,
): UserPreferences {
  const storedOrder = stored?.dashboard?.sectionOrder;
  const sectionOrder: DashboardSectionId[] =
    Array.isArray(storedOrder) && isValidDashboardSectionOrder(storedOrder)
      ? [...storedOrder]
      : [...DEFAULT_USER_PREFERENCES.dashboard.sectionOrder];

  const storedHidden = stored?.dashboard?.hiddenSections;
  const hiddenSections: DashboardSectionId[] =
    Array.isArray(storedHidden) && isValidHiddenDashboardSections(storedHidden)
      ? [...storedHidden]
      : [...DEFAULT_USER_PREFERENCES.dashboard.hiddenSections];

  const rawStep = stored?.onboarding?.currentStep;
  const currentStep =
    typeof rawStep === 'number' &&
    Number.isInteger(rawStep) &&
    rawStep >= 0 &&
    rawStep <= ONBOARDING_MAX_STEP
      ? rawStep
      : DEFAULT_USER_PREFERENCES.onboarding.currentStep;

  return {
    appearance: {
      theme: stored?.appearance?.theme ?? DEFAULT_USER_PREFERENCES.appearance.theme,
      accentColor:
        stored?.appearance?.accentColor ?? DEFAULT_USER_PREFERENCES.appearance.accentColor,
    },
    regional: {
      timezone: stored?.regional?.timezone ?? DEFAULT_USER_PREFERENCES.regional.timezone,
      language: stored?.regional?.language ?? DEFAULT_USER_PREFERENCES.regional.language,
      dateFormat: stored?.regional?.dateFormat ?? DEFAULT_USER_PREFERENCES.regional.dateFormat,
      timeFormat: stored?.regional?.timeFormat ?? DEFAULT_USER_PREFERENCES.regional.timeFormat,
    },
    editor: {
      defaultPageBackground:
        stored?.editor?.defaultPageBackground ??
        DEFAULT_USER_PREFERENCES.editor.defaultPageBackground,
      defaultPageSize:
        stored?.editor?.defaultPageSize ?? DEFAULT_USER_PREFERENCES.editor.defaultPageSize,
      defaultOrientation:
        stored?.editor?.defaultOrientation ?? DEFAULT_USER_PREFERENCES.editor.defaultOrientation,
      preferredEditorTheme:
        stored?.editor?.preferredEditorTheme ??
        DEFAULT_USER_PREFERENCES.editor.preferredEditorTheme,
      thumbnailSidebarVisible:
        stored?.editor?.thumbnailSidebarVisible ??
        DEFAULT_USER_PREFERENCES.editor.thumbnailSidebarVisible,
      preferredTextSize:
        stored?.editor?.preferredTextSize ?? DEFAULT_USER_PREFERENCES.editor.preferredTextSize,
      preferredToolbarBehavior:
        stored?.editor?.preferredToolbarBehavior ??
        DEFAULT_USER_PREFERENCES.editor.preferredToolbarBehavior,
    },
    notifications: {
      inAppEnabled:
        stored?.notifications?.inAppEnabled ?? DEFAULT_USER_PREFERENCES.notifications.inAppEnabled,
      emailEnabled:
        stored?.notifications?.emailEnabled ?? DEFAULT_USER_PREFERENCES.notifications.emailEnabled,
      accountSecurityEnabled:
        stored?.notifications?.accountSecurityEnabled ??
        DEFAULT_USER_PREFERENCES.notifications.accountSecurityEnabled,
      productivityRemindersEnabled:
        stored?.notifications?.productivityRemindersEnabled ??
        DEFAULT_USER_PREFERENCES.notifications.productivityRemindersEnabled,
      studyRemindersEnabled:
        stored?.notifications?.studyRemindersEnabled ??
        DEFAULT_USER_PREFERENCES.notifications.studyRemindersEnabled,
    },
    dashboard: {
      sectionOrder,
      hiddenSections,
    },
    onboarding: {
      status: stored?.onboarding?.status ?? DEFAULT_USER_PREFERENCES.onboarding.status,
      currentStep,
      completedAt: stored?.onboarding?.completedAt ?? null,
    },
    privacy: {
      aiEnabled: stored?.privacy?.aiEnabled ?? DEFAULT_USER_PREFERENCES.privacy.aiEnabled,
    },
  };
}
