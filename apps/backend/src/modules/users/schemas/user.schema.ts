import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

import {
  ACCENT_PRESETS,
  DASHBOARD_SECTION_IDS,
  DATE_FORMATS,
  DEFAULT_USER_PREFERENCES,
  EDITOR_THEMES,
  ONBOARDING_MAX_STEP,
  ONBOARDING_STATUSES,
  PAGE_BACKGROUNDS,
  PAGE_ORIENTATIONS,
  PAGE_SIZES,
  SUPPORTED_LANGUAGES,
  TEXT_SIZES,
  THEME_MODES,
  TIME_FORMATS,
  TOOLBAR_BEHAVIORS,
  type UserPreferences,
} from '../preferences/user-preferences.types';

export type UserStatus = 'active' | 'disabled';

@Schema({ _id: false })
class AppearancePreferencesSubdoc {
  @Prop({ type: String, enum: THEME_MODES, default: DEFAULT_USER_PREFERENCES.appearance.theme })
  theme!: UserPreferences['appearance']['theme'];

  @Prop({
    type: String,
    enum: ACCENT_PRESETS,
    default: DEFAULT_USER_PREFERENCES.appearance.accentColor,
  })
  accentColor!: UserPreferences['appearance']['accentColor'];
}

@Schema({ _id: false })
class RegionalPreferencesSubdoc {
  @Prop({ type: String, default: DEFAULT_USER_PREFERENCES.regional.timezone, maxlength: 64 })
  timezone!: string;

  @Prop({
    type: String,
    enum: SUPPORTED_LANGUAGES,
    default: DEFAULT_USER_PREFERENCES.regional.language,
  })
  language!: UserPreferences['regional']['language'];

  @Prop({ type: String, enum: DATE_FORMATS, default: DEFAULT_USER_PREFERENCES.regional.dateFormat })
  dateFormat!: UserPreferences['regional']['dateFormat'];

  @Prop({ type: String, enum: TIME_FORMATS, default: DEFAULT_USER_PREFERENCES.regional.timeFormat })
  timeFormat!: UserPreferences['regional']['timeFormat'];
}

@Schema({ _id: false })
class EditorPreferencesSubdoc {
  @Prop({
    type: String,
    enum: PAGE_BACKGROUNDS,
    default: DEFAULT_USER_PREFERENCES.editor.defaultPageBackground,
  })
  defaultPageBackground!: UserPreferences['editor']['defaultPageBackground'];

  @Prop({
    type: String,
    enum: PAGE_SIZES,
    default: DEFAULT_USER_PREFERENCES.editor.defaultPageSize,
  })
  defaultPageSize!: UserPreferences['editor']['defaultPageSize'];

  @Prop({
    type: String,
    enum: PAGE_ORIENTATIONS,
    default: DEFAULT_USER_PREFERENCES.editor.defaultOrientation,
  })
  defaultOrientation!: UserPreferences['editor']['defaultOrientation'];

  @Prop({
    type: String,
    enum: EDITOR_THEMES,
    default: DEFAULT_USER_PREFERENCES.editor.preferredEditorTheme,
  })
  preferredEditorTheme!: UserPreferences['editor']['preferredEditorTheme'];

  @Prop({ type: Boolean, default: DEFAULT_USER_PREFERENCES.editor.thumbnailSidebarVisible })
  thumbnailSidebarVisible!: boolean;

  @Prop({
    type: String,
    enum: TEXT_SIZES,
    default: DEFAULT_USER_PREFERENCES.editor.preferredTextSize,
  })
  preferredTextSize!: UserPreferences['editor']['preferredTextSize'];

  @Prop({
    type: String,
    enum: TOOLBAR_BEHAVIORS,
    default: DEFAULT_USER_PREFERENCES.editor.preferredToolbarBehavior,
  })
  preferredToolbarBehavior!: UserPreferences['editor']['preferredToolbarBehavior'];
}

@Schema({ _id: false })
class NotificationPreferencesSubdoc {
  @Prop({ type: Boolean, default: DEFAULT_USER_PREFERENCES.notifications.inAppEnabled })
  inAppEnabled!: boolean;

  @Prop({ type: Boolean, default: DEFAULT_USER_PREFERENCES.notifications.emailEnabled })
  emailEnabled!: boolean;

  @Prop({ type: Boolean, default: DEFAULT_USER_PREFERENCES.notifications.accountSecurityEnabled })
  accountSecurityEnabled!: boolean;

  @Prop({
    type: Boolean,
    default: DEFAULT_USER_PREFERENCES.notifications.productivityRemindersEnabled,
  })
  productivityRemindersEnabled!: boolean;

  @Prop({ type: Boolean, default: DEFAULT_USER_PREFERENCES.notifications.studyRemindersEnabled })
  studyRemindersEnabled!: boolean;
}

@Schema({ _id: false })
class DashboardPreferencesSubdoc {
  @Prop({
    type: [String],
    enum: DASHBOARD_SECTION_IDS,
    default: () => [...DEFAULT_USER_PREFERENCES.dashboard.sectionOrder],
  })
  sectionOrder!: UserPreferences['dashboard']['sectionOrder'];

  @Prop({
    type: [String],
    enum: DASHBOARD_SECTION_IDS,
    default: () => [...DEFAULT_USER_PREFERENCES.dashboard.hiddenSections],
  })
  hiddenSections!: UserPreferences['dashboard']['hiddenSections'];
}

@Schema({ _id: false })
class OnboardingPreferencesSubdoc {
  @Prop({
    type: String,
    enum: ONBOARDING_STATUSES,
    default: DEFAULT_USER_PREFERENCES.onboarding.status,
  })
  status!: UserPreferences['onboarding']['status'];

  @Prop({
    type: Number,
    min: 0,
    max: ONBOARDING_MAX_STEP,
    default: DEFAULT_USER_PREFERENCES.onboarding.currentStep,
  })
  currentStep!: number;

  @Prop({ type: String, default: null })
  completedAt!: string | null;
}

@Schema({ _id: false })
class PrivacyPreferencesSubdoc {
  @Prop({ type: Boolean, default: DEFAULT_USER_PREFERENCES.privacy.aiEnabled })
  aiEnabled!: boolean;
}

@Schema({ _id: false })
class UserPreferencesSubdoc {
  @Prop({
    type: AppearancePreferencesSubdoc,
    default: () => ({ ...DEFAULT_USER_PREFERENCES.appearance }),
  })
  appearance!: AppearancePreferencesSubdoc;

  @Prop({
    type: RegionalPreferencesSubdoc,
    default: () => ({ ...DEFAULT_USER_PREFERENCES.regional }),
  })
  regional!: RegionalPreferencesSubdoc;

  @Prop({
    type: EditorPreferencesSubdoc,
    default: () => ({ ...DEFAULT_USER_PREFERENCES.editor }),
  })
  editor!: EditorPreferencesSubdoc;

  @Prop({
    type: NotificationPreferencesSubdoc,
    default: () => ({ ...DEFAULT_USER_PREFERENCES.notifications }),
  })
  notifications!: NotificationPreferencesSubdoc;

  @Prop({
    type: DashboardPreferencesSubdoc,
    default: () => ({
      sectionOrder: [...DEFAULT_USER_PREFERENCES.dashboard.sectionOrder],
      hiddenSections: [...DEFAULT_USER_PREFERENCES.dashboard.hiddenSections],
    }),
  })
  dashboard!: DashboardPreferencesSubdoc;

  @Prop({
    type: OnboardingPreferencesSubdoc,
    default: () => ({ ...DEFAULT_USER_PREFERENCES.onboarding }),
  })
  onboarding!: OnboardingPreferencesSubdoc;

  @Prop({
    type: PrivacyPreferencesSubdoc,
    default: () => ({ ...DEFAULT_USER_PREFERENCES.privacy }),
  })
  privacy!: PrivacyPreferencesSubdoc;
}

@Schema({
  timestamps: true,
  collection: 'users',
  toJSON: {
    transform: (_doc, ret: Record<string, unknown>) => {
      delete ret.passwordHash;
      delete ret.avatarPublicId;
      delete ret.avatarAssetId;
      delete ret.__v;
      return ret;
    },
  },
  toObject: {
    transform: (_doc, ret: Record<string, unknown>) => {
      delete ret.passwordHash;
      delete ret.avatarPublicId;
      delete ret.avatarAssetId;
      delete ret.__v;
      return ret;
    },
  },
})
export class User {
  @Prop({ required: true, trim: true, maxlength: 80 })
  firstName!: string;

  @Prop({ required: true, trim: true, maxlength: 80 })
  lastName!: string;

  @Prop({ required: true, trim: true, maxlength: 254 })
  email!: string;

  @Prop({ required: true, trim: true, lowercase: true, unique: true, index: true })
  normalizedEmail!: string;

  @Prop({ trim: true, maxlength: 8 })
  countryCode?: string;

  @Prop({ required: true, trim: true, maxlength: 32 })
  phone!: string;

  @Prop({ required: true, trim: true, unique: true, index: true })
  normalizedPhone!: string;

  @Prop({ required: true, select: false })
  passwordHash!: string;

  @Prop({ trim: true, maxlength: 300 })
  bio?: string;

  @Prop({ trim: true, maxlength: 100 })
  profession?: string;

  @Prop({ trim: true, maxlength: 512 })
  avatar?: string;

  @Prop({ trim: true, maxlength: 256, select: false })
  avatarPublicId?: string;

  @Prop({ type: Types.ObjectId, ref: 'Asset', default: null, select: false })
  avatarAssetId?: Types.ObjectId | null;

  @Prop({
    type: UserPreferencesSubdoc,
    default: () => ({
      appearance: { ...DEFAULT_USER_PREFERENCES.appearance },
      regional: { ...DEFAULT_USER_PREFERENCES.regional },
      editor: { ...DEFAULT_USER_PREFERENCES.editor },
      notifications: { ...DEFAULT_USER_PREFERENCES.notifications },
      dashboard: {
        sectionOrder: [...DEFAULT_USER_PREFERENCES.dashboard.sectionOrder],
        hiddenSections: [...DEFAULT_USER_PREFERENCES.dashboard.hiddenSections],
      },
      onboarding: { ...DEFAULT_USER_PREFERENCES.onboarding },
    }),
  })
  preferences?: UserPreferencesSubdoc;

  @Prop({ type: String, enum: ['active', 'disabled'], default: 'active', index: true })
  status!: UserStatus;

  @Prop({ type: Date })
  lastLoginAt?: Date;

  createdAt!: Date;
  updatedAt!: Date;
}

export type UserDocument = HydratedDocument<User>;
export const UserSchema = SchemaFactory.createForClass(User);
