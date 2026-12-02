
"use client";

import { useEffect, useState } from "react";
import {
  Download,
  Share,
  X,
  Smartphone,
  MoreVertical,
  Plus,
} from "lucide-react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
};

export function InstallPrompt() {
  const [ready, setReady] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<InstallPromptEvent | null>(null);

  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & {
        standalone?: boolean;
      }).standalone === true;

    const ua = navigator.userAgent;

    const ios =
      /iPhone|iPad|iPod/i.test(ua) ||
      (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);

    const android = /Android/i.test(ua);

    setIsIOS(ios);
    setIsAndroid(android);
    setInstalled(standalone);
    setReady(true);

    if (standalone) return;

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as InstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setShowHelp(false);
    };

    window.addEventListener(
      "beforeinstallprompt",
      handleBeforeInstallPrompt
    );

    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );

      window.removeEventListener(
        "appinstalled",
        handleAppInstalled
      );
    };
  }, []);

  async function installApp() {
    if (!deferredPrompt) {
      setShowHelp(true);
      return;
    }

    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;

      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
      } else {
        setDeferredPrompt(null);
      }
    } catch (error) {
      console.error("BarupTime installation failed:", error);
      setShowHelp(true);
    }
  }

  if (!ready || installed || dismissed) return null;

  return (
    <>
      {/* Installation banner */}
      <aside className="fixed left-3 right-3 top-3 z-[100] mx-auto max-w-md rounded-2xl border border-white/10 bg-[#151515] p-4 text-white shadow-2xl">

        <div className="flex items-start gap-3">

          <img
            src="/icons/icon-192.png"
            alt="BarupTime"
            className="h-12 w-12 shrink-0 rounded-xl"
          />

          <div className="min-w-0 flex-1">

            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">
                Install BarupTime
              </h2>

              <button
                type="button"
                aria-label="Dismiss installation prompt"
                onClick={() => setDismissed(true)}
                className="rounded-full p-1 text-white/50 hover:bg-white/10 hover:text-white"
              >
                <X size={17} />
              </button>
            </div>

            <p className="mt-1 text-xs leading-5 text-white/65">
              Get quick access to your clock, countdowns,
              calendar and alarms. Add BarupTime to your
              phone like a regular app.
            </p>

            <div className="mt-3 flex gap-2">

              <button
                type="button"
                onClick={installApp}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#ff7900] px-3 py-3 text-xs font-bold text-black transition hover:brightness-110 active:scale-[0.98]"
              >
                <Download size={15} />
                Install app
              </button>

              <button
                type="button"
                onClick={() => setShowHelp(true)}
                aria-label="Installation instructions"
                className="rounded-xl border border-white/15 px-3 py-3 text-white/80 hover:bg-white/10"
              >
                <Smartphone size={17} />
              </button>

            </div>

            <p className="mt-2 text-center text-[10px] text-white/40">
              Free installation · No account required
            </p>

          </div>
        </div>
      </aside>

      {/* Installation instructions */}
      {showHelp && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setShowHelp(false);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-help-title"
            className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#151515] p-5 text-white shadow-2xl"
          >

            <div className="flex items-center justify-between">
              <h2 id="install-help-title" className="text-base font-bold">
                Install BarupTime
              </h2>

              <button
                type="button"
                onClick={() => setShowHelp(false)}
                aria-label="Close"
                className="rounded-full p-2 text-white/60 hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            {isIOS ? (
              <>
                <p className="mt-3 text-xs leading-5 text-white/65">
                  Follow these steps in Safari to install BarupTime
                  on your iPhone or iPad.
                </p>

                <ol className="mt-5 space-y-4 text-sm">

                  <li className="flex gap-3">
                    <Share className="shrink-0 text-[#ff7900]" size={20} />
                    <span>
                      Open Safari and tap the Share button.
                    </span>
                  </li>

                  <li className="flex gap-3">
                    <Plus className="shrink-0 text-[#ff7900]" size={20} />
                    <span>
                      Select <strong>Add to Home Screen</strong>.
                    </span>
                  </li>

                  <li className="flex gap-3">
                    <Smartphone className="shrink-0 text-[#ff7900]" size={20} />
                    <span>
                      Tap <strong>Add</strong> to finish.
                    </span>
                  </li>

                </ol>
              </>
            ) : (
              <>
                <p className="mt-3 text-xs leading-5 text-white/65">
                  {isAndroid
                    ? "If the automatic installation button is unavailable, follow these steps in Chrome."
                    : "Use your browser's installation menu to add BarupTime to your device."}
                </p>

                <ol className="mt-5 space-y-4 text-sm">

                  <li className="flex gap-3">
                    <MoreVertical className="shrink-0 text-[#ff7900]" size={20} />
                    <span>
                      Open your browser menu using the three dots.
                    </span>
                  </li>

                  <li className="flex gap-3">
                    <Download className="shrink-0 text-[#ff7900]" size={20} />
                    <span>
                      Choose <strong>Install app</strong> or
                      <strong> Add to Home screen</strong>, if available.
                    </span>
                  </li>

                  <li className="flex gap-3">
                    <Smartphone className="shrink-0 text-[#ff7900]" size={20} />
                    <span>
                      Confirm the installation.
                    </span>
                  </li>

                </ol>
              </>
            )}

            <button
              type="button"
              onClick={() => setShowHelp(false)}
              className="mt-6 w-full rounded-xl bg-[#ff7900] px-4 py-3 text-xs font-bold text-black"
            >
              Got it
            </button>

          </section>
        </div>
      )}
    </>
  );
}
