// The "a song is playing" warning. Sonner is a React library, so this is the one React
// corner of the app; main.js imports it only once a track starts playing.
import { createElement, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Toaster, toast } from "sonner";

const ID = "replace-track";
const host = document.body.appendChild(document.createElement("div"));
let opener = null;

// Toasts sent before the toaster is listening are lost, so wait for it to mount.
const ready = new Promise((resolve) => {
  function Mounted() {
    useEffect(resolve, []);
    return null;
  }
  createRoot(host).render(
    createElement(
      "div",
      null,
      createElement(Toaster, { position: "top-center", toastOptions: { classNames: { toast: "replace-toast" } } }),
      createElement(Mounted),
    ),
  );
});

/** Puts keyboard focus back where it was, if it was on a control and is now lost or in the toast. */
function restoreFocus() {
  if (opener?.isConnected && (host.contains(document.activeElement) || document.activeElement === document.body)) opener.focus();
  opener = null;
}

/** Moves focus to the safe choice once the toast is on screen. */
function focusCancel(tries = 30) {
  const button = host.querySelector("[data-sonner-toast]:not([data-removed='true']) [data-cancel]");
  if (button) button.focus({ preventScroll: true });
  else if (tries) requestAnimationFrame(() => focusCancel(tries - 1));
}

/** Calls onConfirm only if the person chooses to replace the track. */
export async function askToReplace(onConfirm) {
  await ready;
  if (!host.contains(document.activeElement)) opener = document.activeElement === document.body ? null : document.activeElement;
  toast.warning("A song is playing", {
    id: ID, // asking twice updates the one warning instead of stacking another
    description: "Replace it with another track?",
    duration: Infinity,
    cancel: { label: "Keep playing", onClick: restoreFocus },
    action: {
      label: "Replace",
      onClick: () => {
        restoreFocus();
        onConfirm(); // still inside the click, so the file picker is allowed to open
      },
    },
  });
  focusCancel();
}

host.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  toast.dismiss(ID);
  restoreFocus();
});
