import type { GalleryEdits, PhotoEdit } from "@vishgupta/shared";
import type { EditorGallery, EditorPhoto } from "../src/gallery/editor-types.ts";

// long enough to finish a word, short enough that closing the tab rarely loses anything
const SAVE_DELAY_MS = 800;
const CENTER = { x: 50, y: 50 };

const grid = required(document.querySelector<HTMLElement>("#grid"));
const status = required(document.querySelector<HTMLElement>("#status"));
const template = required(document.querySelector<HTMLTemplateElement>("#card"));

let edits: GalleryEdits = {};
let timer: ReturnType<typeof setTimeout> | undefined;
// dirty: there are changes the server hasn't got; saving: a request is in flight
let dirty = false;
let saving = false;

function required<T>(element: T | null): T {
  if (element === null) {
    throw new Error("the page is missing an element");
  }
  return element;
}

function setStatus(text: string, tone: "error" | "" = ""): void {
  status.textContent = text;
  status.dataset.tone = tone;
}

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)));
}

// a copy of one photo's edit with a field set, or removed when the value is undefined
function withField<K extends keyof PhotoEdit>(
  edit: PhotoEdit,
  key: K,
  value: PhotoEdit[K] | undefined,
): PhotoEdit {
  const next = { ...edit };
  if (value === undefined) {
    delete next[key];
  } else {
    next[key] = value;
  }
  return next;
}

function setField<K extends keyof PhotoEdit>(
  id: string,
  key: K,
  value: PhotoEdit[K] | undefined,
): void {
  const next = withField(edits[id] ?? {}, key, value);
  // an edit with nothing left in it isn't stored at all
  if (Object.keys(next).length === 0) {
    delete edits[id];
  } else {
    edits[id] = next;
  }
  scheduleSave();
}

function scheduleSave(): void {
  dirty = true;
  setStatus("unsaved changes");
  clearTimeout(timer);
  timer = setTimeout(save, SAVE_DELAY_MS);
}

// one request at a time; changes made while it runs go out in the next pass of the loop
async function save(): Promise<void> {
  if (saving) {
    return;
  }
  saving = true;
  while (dirty) {
    dirty = false;
    setStatus("saving…");
    try {
      const response = await fetch("/api/gallery/edits", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(edits),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `the api returned ${response.status}`);
      }
    } catch (err) {
      // keep the changes marked unsaved; the next edit tries again
      dirty = true;
      saving = false;
      setStatus(`not saved: ${err instanceof Error ? err.message : String(err)}`, "error");
      return;
    }
  }
  saving = false;
  setStatus("saved");
}

function card(photo: EditorPhoto): HTMLElement {
  const fragment = template.content.cloneNode(true) as DocumentFragment;
  const article = required(fragment.querySelector<HTMLElement>(".card"));
  const image = required(article.querySelector("img"));
  const dot = required(article.querySelector<HTMLElement>(".dot"));
  const alt = required(article.querySelector("textarea"));
  const hidden = required(article.querySelector<HTMLInputElement>("input[type=checkbox]"));
  const state = required(article.querySelector<HTMLElement>(".state"));

  const current = (): PhotoEdit => edits[photo.id] ?? {};

  image.src = photo.thumbnail;
  image.width = photo.width;
  image.height = photo.height;
  image.loading = "lazy";
  alt.value = current().alt ?? "";
  hidden.checked = current().hidden === true;

  // redraws everything that depends on the edit
  function show(): void {
    const edit = current();
    const focus = edit.focus ?? CENTER;
    dot.style.left = `${focus.x}%`;
    dot.style.top = `${focus.y}%`;
    image.alt = edit.alt ?? "";
    const label = edit.hidden ? "hidden" : edit.alt ? "on the site" : "needs alt text";
    state.textContent = label;
    article.dataset.state = label;
  }

  image.addEventListener("click", (event) => {
    const box = image.getBoundingClientRect();
    setField(photo.id, "focus", {
      x: clampPercent(((event.clientX - box.left) / box.width) * 100),
      y: clampPercent(((event.clientY - box.top) / box.height) * 100),
    });
    show();
  });
  alt.addEventListener("input", () => {
    setField(photo.id, "alt", alt.value.trim() || undefined);
    show();
  });
  hidden.addEventListener("change", () => {
    setField(photo.id, "hidden", hidden.checked || undefined);
    show();
  });

  show();
  return article;
}

async function load(): Promise<void> {
  setStatus("loading…");
  try {
    const response = await fetch("/api/gallery");
    if (!response.ok) {
      throw new Error(`the api returned ${response.status}`);
    }
    // our own api, checked on the server; the page trusts its shape
    const gallery = (await response.json()) as EditorGallery;
    edits = gallery.edits;
    grid.replaceChildren(...gallery.photos.map(card));
    setStatus(`${gallery.photos.length} photos`);
  } catch (err) {
    setStatus(
      `couldn't load the gallery: ${err instanceof Error ? err.message : String(err)}`,
      "error",
    );
  }
}

window.addEventListener("beforeunload", (event) => {
  if (dirty || saving) {
    event.preventDefault();
  }
});

await load();
