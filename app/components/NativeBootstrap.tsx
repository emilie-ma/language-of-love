"use client";

import { useEffect } from "react";
import { isNativeApp } from "@/lib/platform";

/**
 * One-time native shell setup: status bar style, splash hide, keyboard resize.
 */
export default function NativeBootstrap() {
  useEffect(() => {
    if (!isNativeApp()) return;

    void (async () => {
      try {
        const [{ SplashScreen }, { StatusBar, Style }, { Keyboard, KeyboardResize }] =
          await Promise.all([
            import("@capacitor/splash-screen"),
            import("@capacitor/status-bar"),
            import("@capacitor/keyboard"),
          ]);

        await StatusBar.setStyle({ style: Style.Light });
        await Keyboard.setResizeMode({ mode: KeyboardResize.Native });
        await SplashScreen.hide();
      } catch {
        // Plugins unavailable outside the native shell.
      }
    })();
  }, []);

  return null;
}
