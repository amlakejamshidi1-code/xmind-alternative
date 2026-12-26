import { lazy, Suspense } from 'react';

// The editor (React chrome + maxGraph canvas) is loaded on demand so the
// landing shell stays tiny and the heavy diagram engine is split out.
const Editor = lazy(() => import('./ui/Editor'));

export default function App() {
  return (
    <Suspense
      fallback={
        <div className="boot-screen" role="status">
          <span className="boot-dot" aria-hidden="true" />
          در حال آماده‌سازی ویرایشگر…
        </div>
      }
    >
      <Editor />
    </Suspense>
  );
}
