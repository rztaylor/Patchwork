// The small toolbar shown on each gallery and collage in Live Preview: Edit and Source (Settings
// is added with the settings popover). Hidden until hover, always visible on touch devices.
import { setIcon } from "obsidian";

export interface ToolbarActions {
  onEdit: () => void;
  onSource: () => void;
  /** Opens the settings popover, anchored to the button that was clicked. */
  onSettings: (anchor: HTMLElement) => void;
}

export function createToolbar(actions: ToolbarActions): HTMLElement {
  const bar = document.createElement("div");
  bar.className = "pthwk-toolbar";
  const add = (icon: string, label: string, fn: (button: HTMLElement) => void) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "pthwk-tb-btn";
    b.setAttribute("aria-label", label);
    b.title = label;
    setIcon(b, icon);
    // mousedown, not click: stop the editor moving its cursor (which would reveal the source).
    b.addEventListener("mousedown", (e) => { e.preventDefault(); e.stopPropagation(); });
    b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); fn(b); });
    bar.append(b);
  };
  add("pencil", "Edit layout", () => actions.onEdit());
  add("code-2", "Edit source", () => actions.onSource());
  add("settings", "Settings", actions.onSettings);
  return bar;
}
