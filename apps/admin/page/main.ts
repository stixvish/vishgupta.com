import { cropBox, type GalleryEdits, objectPosition, type PhotoEdit } from "@vishgupta/shared";
import type { EditorGallery, EditorPhoto } from "../src/gallery/editor-types.ts";

// long enough to finish a word, short enough that closing the tab rarely loses anything
const SAVE_DELAY_MS = 800;
const CENTER = { x: 50, y: 50 };
// arrow keys move the focus point this far, in percent; with shift, further
const NUDGE = 2;
const NUDGE_FAR = 10;
// screen readers handle longer alt text, but it reads best under this
const ALT_COMFORTABLE = 125;
const SHAPE_KEY = "gallery:shape";

type State = "live" | "missing" | "hidden";
const STATE_LABELS: Record<State, string> = {
  live: "on the site",
  missing: "needs alt text",
  hidden: "hidden",
};

function required<T>(element: T | null): T {
  if (element === null) {
    throw new Error("the page is missing an element");
  }
  return element;
}

function find<T extends Element>(selector: string): T {
  return required(document.querySelector<T>(selector));
}

const tally = find<HTMLElement>("#tally");
const status = find<HTMLElement>("#status");
const desk = find<HTMLElement>("#desk");
const queue = find<HTMLOListElement>("#queue");
const queueTemplate = find<HTMLTemplateElement>("#queue-item");
const filter = find<HTMLInputElement>("#filter");
const filterLabel = find<HTMLElement>("#filter-label");
const position = find<HTMLElement>("#position");
const photoButton = find<HTMLButtonElement>("#photo");
const image = find<HTMLImageElement>("#image");
const cropFrame = find<HTMLElement>("#crop-frame");
const mark = find<SVGSVGElement>(".mark");
const markStroke = find<SVGPathElement>("#mark-stroke");
const shape = find<HTMLInputElement>("#shape");
const preview = find<HTMLImageElement>("#preview");
const alt = find<HTMLTextAreaElement>("#alt");
const length = find<HTMLElement>("#length");
const hidden = find<HTMLInputElement>("#hidden");
const centerButton = find<HTMLButtonElement>("#center");
const previousButton = find<HTMLButtonElement>("#previous");
const nextButton = find<HTMLButtonElement>("#next");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
// the same width the stylesheet switches to the phone layout at
const narrow = window.matchMedia("(width < 60rem)");

let photos: EditorPhoto[] = [];
let edits: GalleryEdits = {};
let queueItems: HTMLButtonElement[] = [];
let index = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
// dirty: there are changes the server hasn't got; saving: a request is in flight
let dirty = false;
let saving = false;
// the last crop shape that could be read, so half-typed input doesn't flicker the preview
let ratio = 1;

function setStatus(text: string, tone: "error" | "" = ""): void {
  status.textContent = text;
  status.dataset.tone = tone;
}

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)));
}

function editOf(photo: EditorPhoto): PhotoEdit {
  return edits[photo.id] ?? {};
}

function stateOf(edit: PhotoEdit): State {
  if (edit.hidden) {
    return "hidden";
  }
  return edit.alt ? "live" : "missing";
}

// reads a crop shape like "4:5", "16/9" or "1.91"; anything else isn't a shape yet
function parseRatio(text: string): number | undefined {
  const match = /^\s*(\d+(?:\.\d+)?)\s*(?:[:/x×]\s*(\d+(?:\.\d+)?))?\s*$/.exec(text);
  const width = Number(match?.[1]);
  const height = match?.[2] === undefined ? 1 : Number(match[2]);
  const value = width / height;
  // between a 1:10 sliver and a 10:1 banner; nothing outside that is a useful crop
  return Number.isFinite(value) && value >= 0.1 && value <= 10 ? value : undefined;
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

// changes the photo in view, then redraws it and saves
function setField<K extends keyof PhotoEdit>(key: K, value: PhotoEdit[K] | undefined): void {
  const photo = photos[index];
  if (photo === undefined) {
    return;
  }
  const next = withField(editOf(photo), key, value);
  // an edit with nothing left in it isn't stored at all
  if (Object.keys(next).length === 0) {
    delete edits[photo.id];
  } else {
    edits[photo.id] = next;
  }
  render();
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

// the grease-pencil circle draws itself where the focus point lands
function drawMark(): void {
  if (reducedMotion.matches) {
    return;
  }
  markStroke.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
    duration: 380,
    easing: "cubic-bezier(0.3, 0.7, 0.4, 1)",
  });
}

// with the filter on, the queue shows what still needs alt text, plus the photo in view
function isListed(i: number): boolean {
  const photo = photos[i];
  if (photo === undefined) {
    return false;
  }
  return !filter.checked || i === index || stateOf(editOf(photo)) === "missing";
}

function renderQueueItem(i: number): void {
  const photo = photos[i];
  const item = queueItems[i];
  if (photo === undefined || item === undefined) {
    return;
  }
  const edit = editOf(photo);
  const state = stateOf(edit);
  const thumb = required(item.querySelector("img"));
  thumb.style.objectPosition = objectPosition(
    cropBox(edit.focus ?? CENTER, photo.width, photo.height, 1),
  );
  required(item.querySelector(".queue-text")).textContent =
    state === "live" ? (edit.alt ?? "") : STATE_LABELS[state];
  item.dataset.state = state;
  required(item.parentElement).hidden = !isListed(i);
}

function renderQueue(): void {
  queueItems.forEach((_, i) => {
    renderQueueItem(i);
  });
  const missing = photos.filter((photo) => stateOf(editOf(photo)) === "missing").length;
  filterLabel.textContent = `only photos needing alt text (${missing})`;
}

// redraws everything that depends on the photo in view, its edit and the chosen crop
function render(): void {
  const photo = photos[index];
  if (photo === undefined) {
    return;
  }
  const edit = editOf(photo);
  const focus = edit.focus ?? CENTER;
  const state = stateOf(edit);
  const box = cropBox(focus, photo.width, photo.height, ratio);

  mark.style.left = `${focus.x}%`;
  mark.style.top = `${focus.y}%`;
  cropFrame.style.left = `${box.left * 100}%`;
  cropFrame.style.top = `${box.top * 100}%`;
  cropFrame.style.width = `${box.width * 100}%`;
  cropFrame.style.height = `${box.height * 100}%`;
  preview.style.setProperty("--ratio", String(ratio));
  preview.style.objectPosition = objectPosition(box);

  image.alt = edit.alt ?? "";
  photoButton.setAttribute(
    "aria-label",
    `focus point, ${focus.x}% across and ${focus.y}% down. the arrow keys move it.`,
  );
  position.textContent = `photo ${index + 1} of ${photos.length}`;
  desk.dataset.state = state;
  const characters = edit.alt?.length ?? 0;
  length.textContent =
    characters > ALT_COMFORTABLE
      ? `${characters} characters, aim for ${ALT_COMFORTABLE}`
      : `${characters} characters`;
  length.dataset.long = String(characters > ALT_COMFORTABLE);
  previousButton.disabled = neighbour(-1) === undefined;
  nextButton.disabled = neighbour(1) === undefined;
  renderQueueItem(index);
  const live = photos.filter((each) => stateOf(editOf(each)) === "live").length;
  tally.textContent = `${live} of ${photos.length} on the site`;
}

function select(i: number): void {
  const photo = photos[i];
  if (photo === undefined) {
    return;
  }
  const before = index;
  index = i;
  image.src = photo.original;
  image.width = photo.width;
  image.height = photo.height;
  preview.src = photo.thumbnail;
  const edit = editOf(photo);
  alt.value = edit.alt ?? "";
  hidden.checked = edit.hidden === true;
  queueItems.forEach((item, each) => {
    item.setAttribute("aria-current", String(each === i));
  });
  // the photo left behind may drop out of a filtered queue
  renderQueueItem(before);
  queueItems[i]?.scrollIntoView({ block: "nearest", inline: "nearest" });
  // the address remembers the photo, so a reload comes back to it
  history.replaceState(null, "", `#${photo.id}`);
  render();
}

// the next or previous photo the queue is showing
function neighbour(direction: 1 | -1): number | undefined {
  for (let i = index + direction; i >= 0 && i < photos.length; i += direction) {
    if (isListed(i)) {
      return i;
    }
  }
  return undefined;
}

function step(direction: 1 | -1): void {
  const next = neighbour(direction);
  if (next !== undefined) {
    select(next);
  }
}

function focusAt(event: PointerEvent): void {
  const box = image.getBoundingClientRect();
  setField("focus", {
    x: clampPercent(((event.clientX - box.left) / box.width) * 100),
    y: clampPercent(((event.clientY - box.top) / box.height) * 100),
  });
}

function buildQueue(): void {
  queueItems = photos.map((photo, i) => {
    const fragment = queueTemplate.content.cloneNode(true) as DocumentFragment;
    const item = required(fragment.querySelector<HTMLButtonElement>(".queue-item"));
    const thumb = required(item.querySelector("img"));
    thumb.src = photo.thumbnail;
    thumb.loading = "lazy";
    item.addEventListener("click", () => select(i));
    return item;
  });
  queue.replaceChildren(
    ...queueItems.map((item) => {
      const entry = document.createElement("li");
      entry.append(item);
      return entry;
    }),
  );
}

// press, then drag: the circle follows until the pointer is released
photoButton.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) {
    return;
  }
  photoButton.setPointerCapture(event.pointerId);
  photoButton.dataset.dragging = "";
  focusAt(event);
  drawMark();
});
photoButton.addEventListener("pointermove", (event) => {
  if (photoButton.dataset.dragging !== undefined) {
    focusAt(event);
  }
});
for (const type of ["pointerup", "pointercancel"]) {
  photoButton.addEventListener(type, () => {
    delete photoButton.dataset.dragging;
  });
}

// the keyboard, unless a field is being typed in: arrows nudge the focus point, j and k move up and down the queue
document.addEventListener("keydown", (event) => {
  const typing =
    event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement;
  if (typing || event.metaKey || event.ctrlKey || event.altKey) {
    return;
  }
  if (event.key === "j") {
    step(-1);
    return;
  }
  if (event.key === "k") {
    step(1);
    return;
  }
  const distance = event.shiftKey ? NUDGE_FAR : NUDGE;
  const moves: Record<string, [number, number]> = {
    ArrowLeft: [-distance, 0],
    ArrowRight: [distance, 0],
    ArrowUp: [0, -distance],
    ArrowDown: [0, distance],
  };
  const move = moves[event.key];
  const photo = photos[index];
  if (move === undefined || photo === undefined) {
    return;
  }
  // the arrows belong to the focus point here, not to scrolling the queue
  event.preventDefault();
  const focus = editOf(photo).focus ?? CENTER;
  setField("focus", { x: clampPercent(focus.x + move[0]), y: clampPercent(focus.y + move[1]) });
});

alt.addEventListener("input", () => {
  setField("alt", alt.value.trim() || undefined);
  renderQueue();
});
hidden.addEventListener("change", () => {
  setField("hidden", hidden.checked || undefined);
  renderQueue();
});
centerButton.addEventListener("click", () => {
  setField("focus", undefined);
  drawMark();
});
// on a phone the buttons sit below the photo, so moving on scrolls back up to it
function stepAndShow(direction: 1 | -1): void {
  step(direction);
  if (narrow.matches) {
    window.scrollTo({ top: 0, behavior: reducedMotion.matches ? "auto" : "smooth" });
  }
}
previousButton.addEventListener("click", () => stepAndShow(-1));
nextButton.addEventListener("click", () => stepAndShow(1));
filter.addEventListener("change", () => {
  renderQueue();
  render();
});

// the crop shape is remembered in this browser; storage can be unavailable, so it's optional
shape.addEventListener("input", () => {
  const next = parseRatio(shape.value);
  shape.setAttribute("aria-invalid", String(next === undefined));
  if (next === undefined) {
    return;
  }
  ratio = next;
  try {
    localStorage.setItem(SHAPE_KEY, shape.value.trim());
  } catch {}
  render();
});
try {
  const saved = localStorage.getItem(SHAPE_KEY);
  const savedRatio = saved === null ? undefined : parseRatio(saved);
  if (saved !== null && savedRatio !== undefined) {
    shape.value = saved;
    ratio = savedRatio;
  }
} catch {}

window.addEventListener("beforeunload", (event) => {
  if (dirty || saving) {
    event.preventDefault();
  }
});

function showEmpty(): void {
  const note = document.createElement("p");
  note.className = "empty";
  note.textContent =
    "no photos yet. add some to the shared album, and they'll show up here within ten minutes.";
  desk.replaceChildren(note);
}

// opens the photo in the address, or else the first one still waiting for alt text
function firstPhoto(): number {
  const linked = photos.findIndex((photo) => `#${photo.id}` === location.hash);
  if (linked !== -1) {
    return linked;
  }
  return Math.max(
    0,
    photos.findIndex((photo) => stateOf(editOf(photo)) === "missing"),
  );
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
    photos = gallery.photos;
    edits = gallery.edits;
    if (photos.length === 0) {
      showEmpty();
    } else {
      buildQueue();
      index = firstPhoto();
      renderQueue();
      select(index);
    }
    setStatus("");
  } catch (err) {
    setStatus(
      `couldn't load the gallery: ${err instanceof Error ? err.message : String(err)}`,
      "error",
    );
  }
}

await load();
