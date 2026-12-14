// File errors, as toasts. Sonner is a React library, so main.js imports this only once it has
// something to say.
import { createElement, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Toaster, toast } from "sonner";

const host = document.body.appendChild(document.createElement("div"));
let errorId = null; // the error on screen, if any
let errorCount = 0;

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
      createElement(Toaster, { position: "top-center", toastOptions: { classNames: { toast: "app-toast" } } }),
      createElement(Mounted),
    ),
  );
});

/** Shows a file error until it is dismissed; an empty message clears it. */
export async function showError(message, onDismiss) {
  await ready;
  if (!message) {
    if (errorId) toast.dismiss(errorId);
    errorId = null;
    return;
  }
  // One error at a time. A dismissed id is never reused, as Sonner may still be removing it.
  errorId ??= `file-error-${(errorCount += 1)}`;
  const id = errorId;
  toast.error(message, {
    id,
    duration: Infinity,
    closeButton: true,
    onDismiss: () => {
      if (errorId === id) errorId = null; // a late call must not forget a newer error
      if (host.contains(document.activeElement)) onDismiss(); // don't drop keyboard focus
    },
  });
}

// Escape closes a focused toast.
host.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  event.target.closest("[data-sonner-toast]")?.querySelector("[data-close-button]")?.click();
});
