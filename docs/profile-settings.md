# Souvenir Profile, Account Settings & Preferences

This guide covers the profile, security, avatar storage, and user-preferences architecture added in **Prompt 4**.

## 1. Endpoints (`/api/users/me`)

All endpoints require `AuthGuard`; all mutations require `CsrfGuard`.

| Method   | Path                        | Purpose                                                                                                       |
| -------- | --------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `GET`    | `/api/users/me`             | Retrieve safe user profile + resolved preferences                                                             |
| `PATCH`  | `/api/users/me`             | Update `firstName`, `lastName`, `bio`, `profession` (forbids `email`/`phone`/`avatar`)                        |
| `PATCH`  | `/api/users/me/email`       | Change email (requires `currentPassword`, unique index, revokes other sessions)                               |
| `PATCH`  | `/api/users/me/phone`       | Change phone (`countryCode`, `phone`, requires `currentPassword`, unique E.164 index, revokes other sessions) |
| `PATCH`  | `/api/users/me/password`    | Change password (requires `currentPassword`, rejects reuse, revokes other sessions)                           |
| `GET`    | `/api/users/me/preferences` | Retrieve merged preferences (safe defaults for existing users)                                                |
| `PATCH`  | `/api/users/me/preferences` | Partial dot-notation update for `appearance`, `regional`, `editor`, `notifications`                           |
| `POST`   | `/api/users/me/avatar`      | Multipart avatar upload (`avatar` field, JPEG/PNG/WebP, max 5 MB, magic-byte check)                           |
| `DELETE` | `/api/users/me/avatar`      | Remove avatar record and delete Cloudinary asset                                                              |

## 2. Contact-Detail & Password Change Security

- `PATCH /api/users/me` strictly rejects `email`, `phone`, `avatar`, or security fields via global `ValidationPipe` (`forbidNonWhitelisted: true`).
- Changing email, phone, or password requires verifying the user's current password via `PasswordService`.
- After a successful email, phone, or password change, **all other active sessions are revoked** (`exceptSessionId: currentSessionId`). The current session stays active and is explicitly documented in Swagger and the UI.
- **Limitation**: Because OTP and email verification are out of scope for this phase, changing email or phone does not send a confirmation challenge to the new address or number. Adding verification is recommended before public production launch.

## 3. Avatar Storage (Cloudinary)

- Implemented in `apps/backend/src/integrations/cloudinary/cloudinary.service.ts` via Cloudinary's signed REST upload/destroy API (`MEDIA_STORAGE` DI token for unit-test mocking).
- Credentials remain strictly server-side (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_SECRET`).
- Upload validates MIME type (`image/jpeg`, `image/png`, `image/webp`), file size (`<= 5 MB`), and file header magic bytes.
- Old Cloudinary assets are deleted only **after** the new asset URL and `avatarPublicId` persist in MongoDB, so failed uploads never lose the existing avatar.
- `avatarPublicId` is marked `select: false` and omitted from all DTOs and JSON transforms.

## 4. User Preferences Design

Preferences are stored as a nested subdocument on the `users` collection (single source of truth; zero extra joins or collections). `resolveUserPreferences()` merges defaults for any missing keys so Prompt 3 users remain 100% compatible.

- **Appearance**: `theme` (`light` | `dark` | `system`), `accentColor` curated presets (`sage` | `indigo` | `amber` | `rose` | `slate`) applied via `data-accent` CSS custom properties in light and dark modes.
- **Regional**: `timezone` (validated IANA identifier), `language` (`en` — extensible for future Telugu support), `dateFormat` (`YYYY-MM-DD`, `DD/MM/YYYY`, `MM/DD/YYYY`, `DD MMM YYYY`), `timeFormat` (`12h` | `24h`).
- **Editor** (defaults prepared for future editor phase): `defaultPageBackground`, `defaultPageSize`, `defaultOrientation`, `preferredEditorTheme`, `thumbnailSidebarVisible`, `preferredTextSize`, `preferredToolbarBehavior`.
- **Notifications** (delivery deferred to Prompt 16): `inAppEnabled`, `emailEnabled`, `accountSecurityEnabled`, `productivityRemindersEnabled`, `studyRemindersEnabled`.

## 5. Frontend Settings Interface (`/account`)

Modularized under `apps/frontend/src/features/settings/`:

- `settings-shell.tsx` (responsive sidebar/tab navigation across 7 sections)
- `profile-section.tsx`
- `account-section.tsx`
- `security-section.tsx` (hides raw IP addresses by default; confirmation dialogs on session revocation)
- `appearance-section.tsx` (live theme + accent preview with Save/Reset)
- `regional-section.tsx` (browser timezone detection + live formatted preview)
- `editor-section.tsx`
- `notifications-section.tsx`
