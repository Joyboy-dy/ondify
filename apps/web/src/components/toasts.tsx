import { Toast, ToastRegion, ToastTitle } from "@ui-sdk/react/toast";

/** Short confirmations ("Ajouté à Route de nuit"), above the player and the tab bar. */
export function Toasts() {
  return (
    <ToastRegion side="bottom" align="center" className="toast-region">
      {() => (
        <Toast className="glass rounded-xl px-4 py-3 shadow-[0_16px_48px_rgb(0_0_0/0.35)]">
          <ToastTitle className="text-sm leading-5 font-medium" />
        </Toast>
      )}
    </ToastRegion>
  );
}
