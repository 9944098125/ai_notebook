# Cloudinary & Asset Management Rules

1. **Centralized pipeline**: All image uploads (avatars, notebook covers, inline/page images) MUST use `AssetsService` + `CloudinaryService` (`apps/backend/src/modules/assets/` and `integrations/cloudinary/`).
2. **Validation & deduplication**: Enforce size limits, MIME checks, magic-byte validation, and owner-scoped SHA-256 deduplication.
3. **Reference counting**: Increment/decrement `refCount` when avatars, covers, or page/canvas image references are attached, replaced, or deleted; never delete an asset still referenced elsewhere (`refCount > 0`).
4. **Orphan cleanup**: Let `AssetsCleanupJob` handle orphaned Cloudinary deletions safely without blocking user requests.
5. **Security**: Never expose `CLOUDINARY_API_KEY` or `CLOUDINARY_SECRET` to frontend code.
