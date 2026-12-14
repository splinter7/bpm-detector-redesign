// The "a song is playing" question. Radix is a React library, like Sonner in toasts.js;
// main.js imports this only once a track starts playing.
import { createElement as h } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import * as Dialog from "@radix-ui/react-alert-dialog";

const root = createRoot(document.body.appendChild(document.createElement("div")));
let opener = null; // where keyboard focus was when the dialog opened
let confirm = null;
let open = false;

function render() {
  root.render(
    h(
      Dialog.Root,
      {
        open,
        onOpenChange: (next) => {
          open = next;
          render();
        },
      },
      h(
        Dialog.Portal,
        null,
        // A press on the backdrop does nothing, and must not take focus off the buttons.
        h(Dialog.Overlay, { className: "replace-overlay", onMouseDown: (event) => event.preventDefault() }),
        h(
          Dialog.Content,
          {
            className: "replace-dialog",
            // There is no Radix trigger to go back to, so focus is returned by hand.
            onCloseAutoFocus: (event) => {
              event.preventDefault();
              if (opener?.isConnected) opener.focus({ preventScroll: true });
              opener = null;
            },
          },
          h(Dialog.Title, { className: "replace-title" }, "A song is playing"),
          h(Dialog.Description, { className: "replace-text" }, "Replace it with another track?"),
          h(
            "div",
            { className: "replace-actions" },
            // Radix puts focus on Cancel, the safe choice.
            h(Dialog.Cancel, null, "Keep playing"),
            // Runs inside the click, so the file picker is allowed to open.
            h(Dialog.Action, { className: "primary", onClick: () => confirm() }, "Replace"),
          ),
        ),
      ),
    ),
  );
}

/** Calls onConfirm only if the person chooses to replace the track. */
export function askToReplace(onConfirm) {
  confirm = onConfirm; // asking again while open just updates what "Replace" does
  if (open) return;
  opener = document.activeElement === document.body ? null : document.activeElement;
  open = true;
  flushSync(render);
}
