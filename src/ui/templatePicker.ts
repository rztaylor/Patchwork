// Thumbnail grid of collage templates, rendered with the same CSS grid data as the real collage.
// Reusable: the insert modal uses it now, and the "change layout" action will later.
import type { Template } from "../core/templates";

export interface PickerOptions {
  /** Currently selected template id, or null for Auto. */
  selectedId: string | null;
  /** Offer an "Auto" tile that lets the plugin pick the best fit. */
  showAuto: boolean;
  onPick: (id: string | null) => void;
}

const LETTERS = "abcdefghi";

export function renderTemplateGrid(parent: HTMLElement, templates: Template[], o: PickerOptions): void {
  parent.empty?.();
  parent.replaceChildren();
  parent.classList.add("pthwk-picker");

  const tile = (label: string, selected: boolean, onClick: () => void, thumb: HTMLElement, title?: string) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "pthwk-tile" + (selected ? " is-selected" : "");
    b.setAttribute("aria-pressed", String(selected));
    b.setAttribute("aria-label", title ?? label);
    b.title = title ?? label;
    b.append(thumb);
    b.addEventListener("click", onClick);
    return b;
  };

  // Auto is a tile the size of the others, drawn as a button (filled while on) rather than a layout.
  if (o.showAuto) {
    const on = o.selectedId === null;
    const label = document.createElement("span");
    label.textContent = on ? "✓ Auto" : "Auto";
    const auto = tile("Auto", on, () => o.onPick(null), label, "Auto: pick the best layout for the images");
    auto.classList.add("pthwk-auto");
    parent.append(auto);
  }

  for (const t of templates) {
    const thumb = document.createElement("div");
    thumb.className = "pthwk-thumb";
    thumb.style.aspectRatio = t.aspect;
    thumb.style.gridTemplateColumns = t.columns;
    thumb.style.gridTemplateRows = t.rows;
    thumb.style.gridTemplateAreas = t.areas.map((a) => `'${a}'`).join(" ");
    for (let i = 0; i < t.count; i++) {
      const cell = document.createElement("div");
      cell.className = "pthwk-thumb-cell";
      cell.style.gridArea = LETTERS[i];
      cell.textContent = String(i + 1);
      thumb.append(cell);
    }
    parent.append(tile(t.id, o.selectedId === t.id, () => o.onPick(t.id), thumb, `${t.id}: ${t.name}`));
  }
}
