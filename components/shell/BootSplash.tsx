"use client";

import { SplashScreen } from "@capacitor/splash-screen";
import { useEffect, useState } from "react";

/**
 * The app's loading screen: the launch image's NR wordmark, drawn at the same size and place, with the
 * orange stop breathing. It is in the server HTML, so it paints with the first frame, and it fades out
 * once the app has loaded the account. Shown only in the installed app (see BOOT_SCRIPT).
 */
export function BootSplash({ mark }: { mark: string }) {
  const [state, setState] = useState<"on" | "done" | "gone">("on");

  useEffect(() => {
    void SplashScreen.hide({ fadeOutDuration: 150 }).catch(() => undefined); // in case the early hide missed
    // Hidden in a browser tab, so there's no fade to wait for.
    if (!document.documentElement.classList.contains("boot-on")) return setState("gone");
    // Stay up until the account has loaded, so the only thing seen at launch is this animation.
    const done = () => setState("done");
    if (document.documentElement.hasAttribute("data-app-ready")) { const frame = requestAnimationFrame(done); return () => cancelAnimationFrame(frame); }
    window.addEventListener("notrude-ready", done, { once: true });
    return () => window.removeEventListener("notrude-ready", done);
  }, []);

  if (state === "gone") return null;
  return (
    <div className="boot" data-done={state === "done" ? "" : undefined} onTransitionEnd={() => setState("gone")} aria-hidden="true">
      <div className="boot-mark" dangerouslySetInnerHTML={{ __html: mark }} />
    </div>
  );
}

// Runs as the HTML parses, before the first paint: restore the last coach's colors, turn the loader on only inside the iOS app or a
// home-screen install, then let the native launch image go, since the loader now shows the same wordmark.
export const BOOT_SCRIPT = `(function(){try{var t=JSON.parse(localStorage.getItem("notrude-theme")||"null");var d=document.documentElement.dataset;if(t&&/^[a-z]+$/.test(t.coachId))d.coach=t.coachId;if(t&&/^(system|light|dark)$/.test(t.appearance))d.appearance=t.appearance}catch(e){}var C=window.Capacitor;var app=(C&&C.isNativePlatform&&C.isNativePlatform())||(window.matchMedia&&matchMedia("(display-mode: standalone)").matches)||navigator.standalone===true;if(!app)return;document.documentElement.classList.add("boot-on");try{C&&C.nativePromise&&C.nativePromise("SplashScreen","hide",{fadeOutDuration:150}).catch(function(){})}catch(e){}})();`;
