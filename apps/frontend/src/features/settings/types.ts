export type ThemePreference = 'light' | 'dark' | 'system';
export type AccentPreset = 'sage' | 'indigo' | 'amber' | 'rose' | 'slate';
export type SupportedLanguage = 'en';
export type DateFormatOption = 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'DD MMM YYYY';
export type TimeFormatOption = '12h' | '24h';
export type PageBackgroundOption = 'blank' | 'lined' | 'grid' | 'dotted';
export type PageSizeOption = 'a4' | 'letter' | 'a5';
export type PageOrientationOption = 'portrait' | 'landscape';
export type EditorThemeOption = 'match-app' | 'paper' | 'sepia' | 'night';
export type TextSizeOption = 'small' | 'medium' | 'large';
export type ToolbarBehaviorOption = 'fixed' | 'floating' | 'minimal';
export type DashboardSectionId =
  'overview' | 'recent_notebooks' | 'topic_progress' | 'quick_actions' | 'getting_started';
export type OnboardingStatus = 'not_started' | 'in_progress' | 'completed' | 'skipped';

export interface DashboardPreferences {
  sectionOrder: DashboardSectionId[];
  hiddenSections: DashboardSectionId[];
}

export interface OnboardingPreferences {
  status: OnboardingStatus;
  currentStep: number;
  completedAt: string | null;
}

export interface UserPreferences {
  appearance: {
    theme: ThemePreference;
    accentColor: AccentPreset;
  };
  regional: {
    timezone: string;
    language: SupportedLanguage;
    dateFormat: DateFormatOption;
    timeFormat: TimeFormatOption;
  };
  editor: {
    defaultPageBackground: PageBackgroundOption;
    defaultPageSize: PageSizeOption;
    defaultOrientation: PageOrientationOption;
    preferredEditorTheme: EditorThemeOption;
    thumbnailSidebarVisible: boolean;
    preferredTextSize: TextSizeOption;
    preferredToolbarBehavior: ToolbarBehaviorOption;
  };
  notifications: {
    inAppEnabled: boolean;
    emailEnabled: boolean;
    accountSecurityEnabled: boolean;
    productivityRemindersEnabled: boolean;
    studyRemindersEnabled: boolean;
  };
  dashboard: DashboardPreferences;
  onboarding: OnboardingPreferences;
  privacy?: {
    aiEnabled: boolean;
  };
}

export interface ContactUpdateResponse {
  message: string;
  revokedOtherSessions: number;
  user?: import('@/features/auth/types').SafeUser;
}
