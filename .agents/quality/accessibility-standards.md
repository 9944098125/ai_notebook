# Accessibility Standards

1. **Semantic HTML**: Use `<header>`, `<nav>`, `<main>`, `<aside>`, `<button>`, and `<label>` appropriately rather than clickable `<div>`/`<span>` elements.
2. **Keyboard navigation**: All interactive controls, sidebar links, dropdowns, editor toolbars, page reordering, and dialogs MUST be operable via keyboard (`Tab`, `Enter`, `Space`, `Escape`, arrow keys where expected).
3. **Labels & announcements**:
   - Icon-only buttons MUST have `aria-label` (and `Tooltip` where appropriate).
   - Form fields MUST have associated `<label htmlFor="...">` and `aria-invalid`.
   - Dynamic errors and save status updates MUST use `role="alert"` or `role="status"`.
4. **Dialogs & focus**: Modals and drawers MUST use accessible `role="dialog"` / Radix primitives with visible focus rings and Escape handling.
5. **Responsive & motion**: Support desktop (`1280px+`), tablet (`768px`), and mobile (`390px`) without horizontal overflow, and respect reduced-motion preferences.
