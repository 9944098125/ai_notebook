# MongoDB & Mongoose 9 Rules

- **Schema subdocuments**: Every nested preference or settings object written via `$set` (e.g., `UserPreferencesSubdoc.privacy`) MUST be explicitly declared in the Mongoose schema; otherwise Mongoose strict mode silently strips updates.
- **Subdocument serialization**: Before hashing or canonicalizing Mongoose documents (`computePageSnapshotHash`), unwrap subdocuments with `.toObject()` or extract plain fields to avoid circular `$__parent` `RangeError`s.
- **ObjectId validation**: Validate all ID strings with `Types.ObjectId.isValid` before constructing `new Types.ObjectId(id)`.
- **Indexes & projections**: Keep compound indexes aligned with query filters/sorts, and use `.lean()` + `.select(...)` on read-only and list queries.
- **Backward compatibility**: Handle legacy documents missing newly added optional fields (e.g., `AiConversation` without `scope` treated as `'global'`) without destructive migrations.
