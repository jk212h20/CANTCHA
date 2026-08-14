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
    ? "Human enough. You saw the intended sentence."
    : "Not quite. Watch again and type the wrong word from the original line.";
  if (ok) guess.setAttribute("readonly", "readonly");
});

clip.addEventListener("loadeddata", () => {
  clip.play().catch(() => {});
});
