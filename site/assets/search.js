import { rank } from "./searchRank.js";

const INDEX_URL = "search-index.json";
const NO_RESULTS_TEXT = "No matches";

const input = document.getElementById("search-input");
const list = document.getElementById("search-results");
let indexPromise = null;
let results = [];
let selected = -1;

function loadIndex() {
  if (!indexPromise) indexPromise = fetch(INDEX_URL).then((response) => response.json());
  return indexPromise;
}

function hide() {
  list.hidden = true;
  selected = -1;
}

function paint() {
  list.replaceChildren();
  if (results.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = NO_RESULTS_TEXT;
    list.append(empty);
    return;
  }
  results.forEach((entry, position) => {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = entry.url;
    link.textContent = entry.heading;
    link.setAttribute("aria-selected", String(position === selected));
    const where = document.createElement("small");
    where.textContent = entry.page;
    link.append(where);
    item.append(link);
    list.append(item);
  });
}

async function update() {
  const query = input.value;
  if (!query.trim()) {
    hide();
    return;
  }
  results = rank(await loadIndex(), query);
  selected = results.length > 0 ? 0 : -1;
  paint();
  list.hidden = false;
}

function move(step) {
  if (results.length === 0) return;
  selected = (selected + step + results.length) % results.length;
  paint();
}

input.addEventListener("input", update);
input.addEventListener("focus", loadIndex);
input.addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown") {
    event.preventDefault();
    move(1);
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    move(-1);
  } else if (event.key === "Enter" && selected >= 0) {
    window.location.href = results[selected].url;
  } else if (event.key === "Escape") {
    hide();
    input.blur();
  }
});
document.addEventListener("click", (event) => {
  if (!event.target.closest(".search")) hide();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "/" && document.activeElement !== input) {
    event.preventDefault();
    input.focus();
  }
});
