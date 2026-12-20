import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, X } from 'lucide-react';

interface PushToastPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
}

/**
 * Listens for service worker messages:
 * - FAMILY_PLANNER_PUSH: displays a calm Scandi Botanical in-app toast when the app is open
 * - FAMILY_PLANNER_NAVIGATE: deep-links to the target route when user taps an Android notification
 */
export function NotificationToast() {
  const navigate = useNavigate();
  const [toast, setToast] = useState<PushToastPayload | null>(null);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;

    let timer: number | undefined;

    const handleMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;

      if (data.type === 'FAMILY_PLANNER_NAVIGATE' && typeof data.url === 'string') {
        navigate(data.url);
        return;
      }

      if (data.type === 'FAMILY_PLANNER_PUSH' && data.payload) {
        const p = data.payload as Partial<PushToastPayload>;
        setToast({
          title: p.title || 'Family Planner',
          body: p.body || '',
          url: typeof p.url === 'string' && p.url.startsWith('/') ? p.url : '/',
          tag: p.tag || 'toast',
        });
        window.clearTimeout(timer);
        timer = window.setTimeout(() => setToast(null), 6500);
      }
    };

    navigator.serviceWorker.addEventListener('message', handleMessage);
    return () => {
      window.clearTimeout(timer);
      navigator.serviceWorker.removeEventListener('message', handleMessage);
    };
  }, [navigate]);

  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="animate-in fixed top-4 right-4 left-4 z-50 mx-auto max-w-sm lg:left-auto"
    >
      <div className="surface-card flex items-start gap-3 p-4 shadow-lg ring-1 ring-accent/25">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
          <Bell className="h-4 w-4" />
        </span>

        <button
          type="button"
          onClick={() => {
            const target = toast.url;
            setToast(null);
            navigate(target);
          }}
          className="min-w-0 flex-1 text-left"
        >
          <p className="truncate text-sm font-bold text-ink">{toast.title}</p>
          {toast.body && (
            <p className="mt-0.5 line-clamp-2 text-xs text-muted">{toast.body}</p>
          )}
        </button>

        <button
          type="button"
          onClick={() => setToast(null)}
          className="btn-ghost -mt-1 -mr-1 shrink-0 p-1 text-muted"
          aria-label="Hinweis schließen"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
