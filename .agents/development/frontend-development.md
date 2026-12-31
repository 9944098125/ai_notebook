# Frontend Development Rules

1. **App Router boundaries**: Keep `src/app/` files thin; place domain components, hooks, schemas, and API clients in `src/features/<name>/`.
2. **Server vs. Client Components**: Default to Server Components; add `'use client'` only when hooks, browser APIs, event handlers, or Tiptap/Zustand are required.
3. **Prevent hydration mismatches**: Guard browser-only reads (`window`, `localStorage`, `matchMedia`, `useTheme`) behind `useEffect` or `useMounted()`.
4. **Forms & validation**: Use React Hook Form + `@hookform/resolvers/zod` with shared feature Zod schemas. Phone inputs MUST use `PhoneField` (`react-phone-input-2`) capturing both `countryCode` and `phone`.
5. **UI consistency**:
   - Interactive buttons/links MUST use `cursor-pointer` (already styled on `Button`).
   - Dropdown `Select` controls MUST use the custom themed `Select` component with vertically centered text.
   - Dates displayed in the UI MUST use `formatWithPreferences` (e.g., `21st Jun 2026`, `3rd Sep 2026`).
6. **Async safety**: Support `AbortController` cancellation on streaming/fetch requests, ignore stale responses, and render explicit loading, empty, success, and error states.
7. **Layout & responsiveness**: Use full available outlet width and verify Desktop (`1280px+`), Tablet (`768px`), and Mobile (`390px`) have zero horizontal overflow (`scrollWidth <= innerWidth`).
8. **XSS prevention**: MUST NOT use `dangerouslySetInnerHTML` without an explicitly reviewed sanitization strategy.
9. **Env access**: Read `NEXT_PUBLIC_*` variables exclusively through `src/config/env.ts`.
