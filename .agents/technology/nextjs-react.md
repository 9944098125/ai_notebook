# Next.js 16 & React 19 Rules

- **App Router**: Use `src/app/` for routes, layouts, loading, error, and not-found boundaries.
- **Dynamic Server APIs**: In Next.js 16, `cookies()` and `headers()` in Server Components are asynchronous (`await cookies()`, `await headers()`).
- **Proxy (`src/proxy.ts`)**: Keep `proxy.ts` fast and edge-safe; skip cookie-presence redirects when `NEXT_PUBLIC_API_URL` is cross-origin.
- **React 19**: Keep state updates pure, avoid mutating refs during render, and clean up `AbortController`, timers, `MediaStream`, and object URLs (`URL.revokeObjectURL`) in `useEffect` cleanup.
- **Styling**: Use Tailwind CSS v4 tokens and `cn()` (`clsx` + `tailwind-merge`), `lucide-react` icons, `motion` for restrained transitions, and `next-themes` for theme switching.
