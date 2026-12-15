import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, ExternalLink, Monitor, Smartphone, X } from 'lucide-react';
import QRCode from 'qrcode';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'header';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'sidebar' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const sharedUrl = useMemo(() => {
    if (!origin) return '/';
    if (origin.includes('ais-dev-')) {
      return origin.replace('ais-dev-', 'ais-pre-');
    }
    return origin;
  }, [origin]);
  const hasSeparateSharedUrl = Boolean(origin && origin.includes('ais-dev-') && sharedUrl !== origin);
  const [urlMode, setUrlMode] = useState<'shared' | 'dev'>(hasSeparateSharedUrl ? 'shared' : 'dev');

  const activePhoneUrl = urlMode === 'shared' ? sharedUrl : origin || '/';

  useEffect(() => {
    if (!showGuide) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showGuide]);

  useEffect(() => {
    if (!showGuide || !activePhoneUrl || activePhoneUrl === '/') return;
    let cancelled = false;
    QRCode.toDataURL(activePhoneUrl, {
      width: 176,
      margin: 1,
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [showGuide, activePhoneUrl]);

  // Hide install CTA once running inside the installed standalone desktop/mobile window
  if (isInstalled) {
    return null;
  }

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;

  const handleClick = async () => {
    if (isInstallable && !isInIframe) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuide(true);
  };

  const handleCopyUrl = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const buttonClass =
    variant === 'sidebar'
      ? 'w-full inline-flex items-center justify-center gap-2 px-3 py-2 min-h-[40px] text-xs font-medium bg-emerald-600/10 text-emerald-700 dark:text-emerald-400 border border-emerald-600/25 dark:border-emerald-500/30 rounded-lg hover:bg-emerald-600/15 transition-colors whitespace-nowrap shrink-0'
      : 'inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium border border-slate-200 dark:border-[#1F2735] bg-white/80 dark:bg-[#10141B] text-slate-700 dark:text-slate-200 rounded-lg hover:bg-white dark:hover:bg-[#161C26] transition-colors whitespace-nowrap shrink-0';

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={buttonClass}
      >
        {isInstallable && !isInIframe ? (
          <Download className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
        )}
        <span className="lg:hidden">
          {isInstallable && !isInIframe ? 'Install App' : 'Phone App'}
        </span>
        <span className="hidden lg:inline">
          {isInstallable && !isInIframe ? 'Install App' : 'Use on Phone & Desktop'}
        </span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white dark:bg-[#10141B] border border-slate-200 dark:border-[#1F2735] rounded-xl shadow-2xl overflow-hidden max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1F2735] flex items-center justify-between gap-4">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {isIOS ? 'Add Ledger 2027 to Home Screen' : 'Open on Phone & Install App'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="p-2 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-md hover:bg-slate-100 dark:hover:bg-[#171D28]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {/* Scannable Phone Link & QR Code */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-[#1F2735] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    Scan or Copy Phone Link
                  </span>
                  {hasSeparateSharedUrl && (
                    <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 dark:bg-[#161C26] rounded-md">
                      <button
                        type="button"
                        onClick={() => setUrlMode('shared')}
                        className={`px-2 py-1 text-[11px] font-medium rounded transition-colors ${
                          urlMode === 'shared'
                            ? 'bg-white dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100 shadow-sm'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Shared URL
                      </button>
                      <button
                        type="button"
                        onClick={() => setUrlMode('dev')}
                        className={`px-2 py-1 text-[11px] font-medium rounded transition-colors ${
                          urlMode === 'dev'
                            ? 'bg-white dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100 shadow-sm'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Dev URL
                      </button>
                    </div>
                  )}
                </div>

                {qrDataUrl && (
                  <div className="flex items-center gap-4">
                    <div className="p-2 bg-white rounded-lg border border-slate-200 shrink-0">
                      <img
                        src={qrDataUrl}
                        alt="QR code to open Ledger 2027 on a phone"
                        className="w-28 h-28 block"
                      />
                    </div>
                    <div className="space-y-1.5 min-w-0">
                      <p className="text-slate-600 dark:text-slate-300">
                        Point your phone camera at this QR code to open Ledger 2027 directly on mobile.
                      </p>
                      {urlMode === 'shared' && hasSeparateSharedUrl ? (
                        <p className="text-[11px] text-amber-700 dark:text-amber-400">
                          Click <strong>Share</strong> in AI Studio once so the public Shared URL stays active on any phone.
                        </p>
                      ) : (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Sign in with <span className="font-mono">blessedkapuya@gmail.com</span> on your phone browser if prompted.
                        </p>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyUrl(activePhoneUrl)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-[#161C26] border border-slate-200 dark:border-[#263042] text-slate-800 dark:text-slate-100 rounded-lg hover:bg-slate-100 dark:hover:bg-[#1D2533] transition-colors whitespace-nowrap shrink-0"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied Link' : 'Copy Phone Link'}
                  </button>

                  {isInIframe && (
                    <a
                      href={`${origin}/?install=1`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open Standalone Tab
                    </a>
                  )}
                </div>
              </div>

              {isIOS ? (
                <ol className="space-y-2 list-decimal list-inside">
                  <li>
                    Tap the <span className="font-semibold text-slate-900 dark:text-slate-100">Share</span> button in Safari.
                  </li>
                  <li>
                    Scroll down and tap{' '}
                    <span className="font-semibold text-slate-900 dark:text-slate-100">Add to Home Screen</span> so Ledger 2027 runs like a full-screen phone app.
                  </li>
                </ol>
              ) : (
                <div className="space-y-2">
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      Android (Chrome):
                    </span>{' '}
                    Tap menu <span className="font-mono">⋮</span> →{' '}
                    <span className="font-semibold text-slate-900 dark:text-slate-100">Add to Home screen</span> →{' '}
                    <span className="font-semibold text-slate-900 dark:text-slate-100">Install</span>.
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      Desktop (Chrome / Edge):
                    </span>{' '}
                    Open the standalone tab and click the Install icon in the address bar.
                  </div>
                </div>
              )}

              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="px-4 py-2 text-xs font-medium bg-slate-100 dark:bg-[#161C26] text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#1E2634] rounded-lg transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const PWAInstallBanner: React.FC = () => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState(false);

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
  if (isInstalled || isInIframe || dismissed || !isInstallable) {
    return null;
  }

  return (
    <div className="bg-emerald-950/90 border-b border-emerald-800/70 text-emerald-50 px-4 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs print:hidden">
      <div className="flex items-center gap-2">
        <Monitor className="w-4 h-4 text-emerald-400 shrink-0" />
        <span>
          Install <span className="font-semibold">Ledger 2027</span> on this device for instant home-screen launch.
        </span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => void install()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400 rounded-md transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Install Now
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss install banner"
          className="p-1 text-emerald-300 hover:text-white rounded"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white shadow-lg print:hidden">
      <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
      Offline Mode — Cached app &amp; local data active.
    </div>
  );
};
