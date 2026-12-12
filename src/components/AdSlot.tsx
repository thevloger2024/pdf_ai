import { useEffect, useRef } from 'react';
import { ADSENSE_CLIENT_ID, ADSENSE_SLOT_IDS } from '../lib/adsense';

type AdPlacement = keyof typeof ADSENSE_SLOT_IDS;

interface AdSlotProps {
  placement: AdPlacement;
}

/**
 * A clearly-labelled AdSense container.
 *
 * With no verified publisher/slot IDs, it renders a neutral placeholder.
 * Once configured, it loads Google's official AdSense script and renders
 * the matching responsive ad unit. This component is only mounted on the
 * homepage and is kept away from file upload, editing and download controls.
 */
export default function AdSlot({ placement }: AdSlotProps) {
  const adRef = useRef<HTMLModElement | null>(null);
  const slotId = ADSENSE_SLOT_IDS[placement];
  const isConfigured =
    /^ca-pub-\d{16}$/.test(ADSENSE_CLIENT_ID) &&
    /^\d+$/.test(slotId);

  useEffect(() => {
    if (!isConfigured || !adRef.current) return;

    const scriptId = 'pdf-ai-google-adsense';
    if (!document.getElementById(scriptId)) {
      const script = document.createElement('script');
      script.id = scriptId;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT_ID}`;
      document.head.appendChild(script);
    }

    try {
      const adsWindow = window as Window & { adsbygoogle?: unknown[] };
      adsWindow.adsbygoogle = adsWindow.adsbygoogle || [];
      adsWindow.adsbygoogle.push({});
    } catch (error) {
      console.warn('AdSense ad unit could not be initialized:', error);
    }
  }, [isConfigured, slotId]);

  if (!isConfigured) {
    return (
      <section
        aria-label="Advertisement placement"
        className="my-8 mx-auto flex min-h-[104px] w-full max-w-5xl flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white/70 px-4 py-5 text-center dark:border-slate-700 dark:bg-slate-900/50"
      >
        <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
          Advertisement
        </span>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          Ad space reserved — AdSense will appear here after the publisher and ad-unit IDs are configured.
        </p>
      </section>
    );
  }

  return (
    <section aria-label="Advertisement" className="my-8 mx-auto w-full max-w-5xl">
      <p className="mb-2 text-center text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500">
        Advertisement
      </p>
      <ins
        ref={adRef}
        className="adsbygoogle"
        style={{ display: 'block' }}
        data-ad-client={ADSENSE_CLIENT_ID}
        data-ad-slot={slotId}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </section>
  );
}
