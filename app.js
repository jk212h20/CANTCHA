const EXPECTED = "kicking";

const form = document.getElementById("form");
const guess = document.getElementById("guess");
const status = document.getElementById("status");
const clip = document.getElementById("clip");

function normalize(value) {
  return value.trim().toLowerCase().replace(/[^a-z]/g, "");
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const ok = normalize(guess.value) === EXPECTED;
  status.className = "status " + (ok ? "ok" : "no");
  status.textContent = ok
    ? "Human enough. You supplied the intended word."
    : "Not quite. Do not copy the incorrect word in the video—type the word that should be there instead.";
  if (ok) guess.setAttribute("readonly", "readonly");
});

clip.addEventListener("loadeddata", () => {
  clip.play().catch(() => {});
});
