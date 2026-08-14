const form = document.getElementById("form");
const guess = document.getElementById("guess");
const status = document.getElementById("status");
const clip = document.getElementById("clip");
const race = document.getElementById("race");
const player = document.getElementById("player");
const submit = form.querySelector("button");

const PLAYER_KEY = "cantcha.player.v1";
const playerId = getPlayerId();
let current = null;
let pollTimer = null;

function getPlayerId() {
  let id = localStorage.getItem(PLAYER_KEY);
  if (!id) {
    const bytes = new Uint8Array(18);
    crypto.getRandomValues(bytes);
    id = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(PLAYER_KEY, id);
  }
  return id;
}

async function request(url, options) {
  const response = await fetch(url, { cache: "no-store", ...options });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error || "Request failed"), { data, status: response.status });
  return data;
}

function showMessage(text, kind = "") {
  status.className = `status ${kind}`.trim();
  status.textContent = text;
}

function render(data) {
  const previousId = current?.challenge?.id;
  current = data;

  if (!data.challenge) {
    player.textContent = "Waiting for a challenge";
    race.textContent = "A new video will appear here when it is published.";
    clip.removeAttribute("src");
    form.hidden = true;
    return;
  }

  form.hidden = false;
  player.textContent = data.player.slot ? `You are ${data.player.label}` : "You are spectating";
  if (data.player.slot == null) {
    race.textContent = "Two players have already joined this round.";
    guess.disabled = true;
    submit.disabled = true;
  } else if (data.status === "won") {
    const won = data.winner.slot === data.player.slot;
    race.textContent = won ? "You got it first." : `${data.winner.label} got it first.`;
    showMessage(won ? "You win this round." : "The other player won this round.", won ? "ok" : "no");
    guess.disabled = true;
    submit.disabled = true;
  } else {
    race.textContent = data.playersConnected < 2
      ? "Waiting for Player 2. You can still submit."
      : "Both players are here. First correct answer wins.";
    guess.disabled = false;
    submit.disabled = false;
  }

  if (previousId !== data.challenge.id) {
    clip.src = data.challenge.videoUrl;
    clip.load();
    clip.play().catch(() => {});
    guess.value = "";
    showMessage("");
  }
}

async function refresh() {
  try {
    const data = await request(`/api/challenge?player=${encodeURIComponent(playerId)}`);
    render(data);
  } catch {
    race.textContent = "Connection lost. Retrying…";
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!current?.challenge || !guess.value.trim()) return;
  submit.disabled = true;
  try {
    const result = await request("/api/guess", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        challengeId: current.challenge.id,
        playerId,
        guess: guess.value,
      }),
    });
    render(result.state);
    if (!result.correct && !result.finished) {
      showMessage("Not the intended word. Watch again and try another repair.", "no");
      guess.select();
      submit.disabled = false;
    }
  } catch (error) {
    if (error.data?.code === "stale") await refresh();
    else showMessage(error.message, "no");
    submit.disabled = false;
  }
});

clip.addEventListener("loadeddata", () => clip.play().catch(() => {}));

refresh();
pollTimer = setInterval(refresh, 1500);
window.addEventListener("pagehide", () => clearInterval(pollTimer));
