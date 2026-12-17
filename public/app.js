const socket = io();

// --- STATE ---
const STORAGE_KEY = "undercover_custom_pairs";
function loadCustomPairs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}
function saveCustomPairs(pairs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(pairs));
  } catch {}
}

let themesList = [];
let onlineState = {
  code: null,
  room: null,
  myRole: null,
  myWord: null,
  wordVisible: true,
  myVote: null,
  customPairs: loadCustomPairs(),
  customOnly: false
};

let localState = {
  players: [], // { name, alive, role, word }
  undercoverCount: 1,
  mrWhiteCount: 0,
  selectedThemes: ["nourriture", "animaux", "quotidien"],
  customPairs: loadCustomPairs(),
  customOnly: false,
  civilWord: "",
  undercoverWord: "",
  revealIndex: 0,
  round: 1,
  speakingOrder: [],
  lastEliminated: null
};

// --- DOM HELPERS ---
const $ = (id) => document.getElementById(id);

function showScreen(screenId) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  $(screenId).classList.add("active");
  $("btn-back-home").classList.toggle("hidden", screenId === "screen-home");
}

function showToast(msg, isError = true) {
  const toast = $("toast");
  toast.textContent = msg;
  toast.style.background = isError ? "#ef4444" : "#22c55e";
  toast.classList.remove("hidden");
  setTimeout(() => toast.classList.add("hidden"), 3000);
}

function roleLabel(role) {
  if (role === "civil") return "Civil";
  if (role === "undercover") return "Undercover";
  if (role === "mrwhite") return "Mr. White";
  return "";
}

// --- INIT & NAVIGATION ---
async function init() {
  try {
    const res = await fetch("/api/themes");
    themesList = await res.json();
    renderThemeChips("online-themes", ["nourriture", "animaux", "quotidien"], (themes) => {
      if (onlineState.room) {
        socket.emit("update_settings", {
          code: onlineState.code,
          undercoverCount: onlineState.room.settings.undercoverCount,
          mrWhiteCount: onlineState.room.settings.mrWhiteCount,
          themes,
          customPairs: onlineState.customPairs
        });
      }
    });
    renderThemeChips("local-themes", localState.selectedThemes, (themes) => {
      localState.selectedThemes = themes;
    });
    renderCustomList("online-custom-list", onlineState.customPairs, syncOnlineCustom);
    renderCustomList("local-custom-list", localState.customPairs, () => saveCustomPairs(localState.customPairs));
  } catch (e) {
    console.error("Erreur chargement thèmes", e);
  }

  // Check URL ?code=XXXX
  const params = new URLSearchParams(window.location.search);
  const urlCode = params.get("code");
  if (urlCode) {
    $("online-code").value = urlCode.toUpperCase();
    showScreen("screen-online-auth");
  }
}

$("btn-home-logo").addEventListener("click", () => {
  if (confirm("Retourner à l'accueil ?")) {
    window.location.href = "/";
  }
});

$("btn-back-home").addEventListener("click", () => {
  if (confirm("Quitter la partie en cours et retourner à l'accueil ?")) {
    window.location.href = "/";
  }
});

$("btn-mode-online").addEventListener("click", () => showScreen("screen-online-auth"));
$("btn-mode-local").addEventListener("click", () => showScreen("screen-local-setup"));

function renderThemeChips(containerId, initialSelected, onChange) {
  const container = $(containerId);
  container.innerHTML = "";
  const selected = new Set(initialSelected);

  themesList.forEach((t) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip" + (selected.has(t.id) ? " selected" : "");
    chip.textContent = t.label;
    chip.addEventListener("click", () => {
      if (selected.has(t.id)) {
        if (selected.size > 1) selected.delete(t.id);
      } else {
        selected.add(t.id);
      }
      chip.classList.toggle("selected", selected.has(t.id));
      onChange(Array.from(selected));
    });
    container.appendChild(chip);
  });
}

// --- STEPPERS ---
document.querySelectorAll(".btn-step").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.target;
    const delta = Number(btn.dataset.delta);

    if (target === "local-uc") {
      localState.undercoverCount = Math.max(0, localState.undercoverCount + delta);
      $("local-uc-val").textContent = localState.undercoverCount;
    } else if (target === "local-mw") {
      localState.mrWhiteCount = Math.max(0, localState.mrWhiteCount + delta);
      $("local-mw-val").textContent = localState.mrWhiteCount;
    } else if (target === "online-uc" && onlineState.room) {
      const next = Math.max(0, onlineState.room.settings.undercoverCount + delta);
      socket.emit("update_settings", {
        code: onlineState.code,
        undercoverCount: next,
        mrWhiteCount: onlineState.room.settings.mrWhiteCount,
        themes: onlineState.room.settings.themes,
        customPairs: onlineState.customPairs
      });
    } else if (target === "online-mw" && onlineState.room) {
      const next = Math.max(0, onlineState.room.settings.mrWhiteCount + delta);
      socket.emit("update_settings", {
        code: onlineState.code,
        undercoverCount: onlineState.room.settings.undercoverCount,
        mrWhiteCount: next,
        themes: onlineState.room.settings.themes,
        customPairs: onlineState.customPairs
      });
    }
  });
});

// ==========================================
// ONLINE MODE (SOCKET.IO)
// ==========================================

$("btn-create-room").addEventListener("click", () => {
  const name = $("online-name").value.trim();
  socket.emit("create_room", { name });
});

$("btn-join-room").addEventListener("click", () => {
  const name = $("online-name").value.trim();
  const code = $("online-code").value.trim().toUpperCase();
  socket.emit("join_room", { code, name });
});

$("btn-copy-link").addEventListener("click", () => {
  const url = `${window.location.origin}/?code=${onlineState.code}`;
  navigator.clipboard.writeText(url).then(() => {
    showToast("Lien copié !", false);
  });
});

function syncOnlineCustom() {
  saveCustomPairs(onlineState.customPairs);
  if (onlineState.room) {
    socket.emit("update_settings", {
      code: onlineState.code,
      undercoverCount: onlineState.room.settings.undercoverCount,
      mrWhiteCount: onlineState.room.settings.mrWhiteCount,
      themes: onlineState.room.settings.themes,
      customPairs: onlineState.customPairs,
      customOnly: onlineState.customOnly
    });
  }
}

$("online-custom-only").addEventListener("change", (e) => {
  onlineState.customOnly = e.target.checked;
  syncOnlineCustom();
});

$("btn-online-add-pair").addEventListener("click", () => {
  const w1 = $("online-custom-w1").value.trim();
  const w2 = $("online-custom-w2").value.trim();
  if (!w1 || !w2) return showToast("Entre les deux mots.");
  onlineState.customPairs.push([w1, w2]);
  $("online-custom-w1").value = "";
  $("online-custom-w2").value = "";
  renderCustomList("online-custom-list", onlineState.customPairs, syncOnlineCustom);
  syncOnlineCustom();
});

function renderCustomList(listId, pairs, onRemove) {
  const ul = $(listId);
  ul.innerHTML = "";
  pairs.forEach((p, idx) => {
    const li = document.createElement("li");
    const span = document.createElement("span");
    let visible = false;
    span.textContent = `Paire #${idx + 1} (cachée)`;

    const actions = document.createElement("div");
    actions.style.display = "flex";
    actions.style.gap = "6px";
    actions.style.alignItems = "center";

    const toggleBtn = document.createElement("button");
    toggleBtn.className = "btn-ghost";
    toggleBtn.style.padding = "2px 6px";
    toggleBtn.style.fontSize = "0.8rem";
    toggleBtn.textContent = "Voir";
    toggleBtn.addEventListener("click", () => {
      visible = !visible;
      span.textContent = visible ? `${p[0]} / ${p[1]}` : `Paire #${idx + 1} (cachée)`;
      toggleBtn.textContent = visible ? "Cacher" : "Voir";
    });

    const btn = document.createElement("button");
    btn.className = "remove-btn";
    btn.textContent = "×";
    btn.addEventListener("click", () => {
      pairs.splice(idx, 1);
      renderCustomList(listId, pairs, onRemove);
      if (onRemove) onRemove();
    });

    actions.appendChild(toggleBtn);
    actions.appendChild(btn);
    li.appendChild(span);
    li.appendChild(actions);
    ul.appendChild(li);
  });
}

$("btn-online-start").addEventListener("click", () => {
  socket.emit("start_game", { code: onlineState.code });
});

$("online-word-card").addEventListener("click", () => {
  onlineState.wordVisible = !onlineState.wordVisible;
  updateOnlineWordDisplay();
});

function updateOnlineWordDisplay() {
  if (!onlineState.wordVisible) {
    $("online-my-word").textContent = "••••••";
    $("online-my-role-hint").textContent = "Appuie pour afficher";
    return;
  }
  if (onlineState.myRole === "mrwhite") {
    $("online-my-word").textContent = "Mr. White";
    $("online-my-role-hint").textContent = "Tu n'as pas de mot. Fais semblant !";
  } else {
    $("online-my-word").textContent = onlineState.myWord || "...";
    $("online-my-role-hint").textContent = "Décris ce mot sans le dire.";
  }
}

$("btn-online-start-vote").addEventListener("click", () => {
  socket.emit("start_vote", { code: onlineState.code });
});

$("btn-online-mrwhite-submit").addEventListener("click", () => {
  const guess = $("online-mrwhite-input").value.trim();
  if (!guess) return showToast("Entre un mot.");
  socket.emit("mrwhite_guess", { code: onlineState.code, guess });
  $("online-mrwhite-input").value = "";
});

$("btn-online-replay").addEventListener("click", () => {
  socket.emit("reset_game", { code: onlineState.code });
});

socket.on("error_msg", (msg) => showToast(msg));
socket.on("vote_tie", (msg) => {
  onlineState.myVote = null;
  showToast(msg);
});

socket.on("your_role", ({ role, word }) => {
  onlineState.myRole = role;
  onlineState.myWord = word;
  onlineState.wordVisible = true;
  onlineState.myVote = null;
  updateOnlineWordDisplay();
});

socket.on("room_state", (room) => {
  onlineState.code = room.code;
  onlineState.room = room;
  const isHost = room.hostId === socket.id;

  if (room.phase === "lobby") {
    showScreen("screen-online-lobby");
    $("lobby-code").textContent = room.code;
    $("lobby-player-count").textContent = room.players.length;

    const ul = $("lobby-players");
    ul.innerHTML = "";
    room.players.forEach((p) => {
      const li = document.createElement("li");
      li.className = "player-item";
      li.innerHTML = `<span>${p.name}</span>${p.id === room.hostId ? '<span class="badge">Hôte</span>' : ""}`;
      ul.appendChild(li);
    });

    $("lobby-settings").classList.toggle("hidden", !isHost);
    $("lobby-host-actions").classList.toggle("hidden", !isHost);
    $("lobby-wait-msg").classList.toggle("hidden", isHost);
    $("online-uc-val").textContent = room.settings.undercoverCount;
    $("online-mw-val").textContent = room.settings.mrWhiteCount;
    return;
  }

  // Game screens
  showScreen("screen-online-game");
  $("online-round").textContent = room.round;

  const phaseLabels = {
    playing: "Discussion",
    voting: "Vote en cours",
    mrwhite_guess: "Dernière chance Mr. White",
    gameover: "Fin de partie"
  };
  $("online-phase-badge").textContent = phaseLabels[room.phase] || room.phase;

  if (room.lastEliminated) {
    $("online-last-elim").classList.remove("hidden");
    $("online-last-elim").textContent = `${room.lastEliminated.name} a été éliminé (${roleLabel(room.lastEliminated.role)}).`;
  } else {
    $("online-last-elim").classList.add("hidden");
  }

  $("online-discussion-panel").classList.toggle("hidden", room.phase !== "playing");
  $("online-voting-panel").classList.toggle("hidden", room.phase !== "voting");
  $("online-mrwhite-panel").classList.toggle("hidden", room.phase !== "mrwhite_guess");
  $("online-gameover-panel").classList.toggle("hidden", room.phase !== "gameover");
  $("online-word-card").classList.toggle("hidden", room.phase === "gameover");

  if (room.phase === "playing") {
    const ol = $("online-speaking-order");
    ol.innerHTML = "";
    room.speakingOrder.forEach((id) => {
      const pl = room.players.find((p) => p.id === id);
      if (pl && pl.alive) {
        const li = document.createElement("li");
        li.textContent = pl.name;
        ol.appendChild(li);
      }
    });
    $("btn-online-start-vote").classList.toggle("hidden", !isHost);
  }

  if (room.phase === "voting") {
    $("online-vote-progress").textContent = `${room.votesCount} / ${room.aliveCount} ont voté`;
    const grid = $("online-vote-buttons");
    grid.innerHTML = "";
    const me = room.players.find((p) => p.id === socket.id);
    const canVote = me && me.alive;

    room.players
      .filter((p) => p.alive)
      .forEach((p) => {
        const btn = document.createElement("button");
        btn.className = "vote-btn" + (onlineState.myVote === p.id ? " voted" : "");
        btn.textContent = p.name;
        btn.disabled = !canVote;
        btn.addEventListener("click", () => {
          onlineState.myVote = p.id;
          socket.emit("cast_vote", { code: room.code, targetId: p.id });
        });
        grid.appendChild(btn);
      });
  }

  if (room.phase === "mrwhite_guess") {
    const isMeWhite = room.mrWhiteId === socket.id;
    $("online-mrwhite-wait").classList.toggle("hidden", isMeWhite);
    $("online-mrwhite-form").classList.toggle("hidden", !isMeWhite);
  }

  if (room.phase === "gameover" && room.winner) {
    $("online-winner-title").textContent = room.winner.title;
    $("online-winner-reason").textContent = room.winner.reason;
    $("online-reveal-civil").textContent = room.civilWord;
    $("online-reveal-uc").textContent = room.undercoverWord;

    const ul = $("online-final-players");
    ul.innerHTML = "";
    room.players.forEach((p) => {
      const li = document.createElement("li");
      li.className = "player-item" + (p.alive ? "" : " dead");
      li.innerHTML = `<span>${p.name}</span><span>${roleLabel(p.role)}</span>`;
      ul.appendChild(li);
    });

    $("btn-online-replay").classList.toggle("hidden", !isHost);
  }
});

// ==========================================
// LOCAL MODE (PASS & PLAY)
// ==========================================

$("btn-local-add-player").addEventListener("click", addLocalPlayer);
$("local-player-input").addEventListener("keypress", (e) => {
  if (e.key === "Enter") addLocalPlayer();
});

function addLocalPlayer() {
  const name = $("local-player-input").value.trim();
  if (!name) return;
  if (localState.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    return showToast("Ce joueur existe déjà.");
  }
  localState.players.push({ name, alive: true, role: null, word: null });
  $("local-player-input").value = "";
  renderLocalPlayers();
}

function renderLocalPlayers() {
  $("local-player-count").textContent = localState.players.length;
  const ul = $("local-players-list");
  ul.innerHTML = "";
  localState.players.forEach((p, idx) => {
    const li = document.createElement("li");
    li.className = "player-item";
    li.innerHTML = `<span>${p.name}</span>`;
    const btn = document.createElement("button");
    btn.className = "remove-btn";
    btn.textContent = "×";
    btn.addEventListener("click", () => {
      localState.players.splice(idx, 1);
      renderLocalPlayers();
    });
    li.appendChild(btn);
    ul.appendChild(li);
  });
}

$("local-custom-only").addEventListener("change", (e) => {
  localState.customOnly = e.target.checked;
});

$("btn-local-add-pair").addEventListener("click", () => {
  const w1 = $("local-custom-w1").value.trim();
  const w2 = $("local-custom-w2").value.trim();
  if (!w1 || !w2) return showToast("Entre les deux mots.");
  localState.customPairs.push([w1, w2]);
  saveCustomPairs(localState.customPairs);
  $("local-custom-w1").value = "";
  $("local-custom-w2").value = "";
  renderCustomList("local-custom-list", localState.customPairs, () => saveCustomPairs(localState.customPairs));
});

$("btn-local-start").addEventListener("click", startLocalGame);
$("btn-local-replay").addEventListener("click", startLocalGame);

async function startLocalGame() {
  const total = localState.players.length;
  const impostors = localState.undercoverCount + localState.mrWhiteCount;

  if (total < 3) return showToast("Il faut au moins 3 joueurs.");
  if (impostors < 1) return showToast("Il faut au moins 1 Undercover ou Mr. White.");
  if (impostors >= total) return showToast("Trop d'imposteurs par rapport aux joueurs.");

  const res = await fetch("/api/random-pair", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      themes: localState.selectedThemes,
      customPairs: localState.customPairs,
      customOnly: localState.customOnly
    })
  });
  const { civilWord, undercoverWord } = await res.json();

  localState.civilWord = civilWord;
  localState.undercoverWord = undercoverWord;
  localState.round = 1;
  localState.lastEliminated = null;

  const roles = [];
  for (let i = 0; i < localState.undercoverCount; i++) roles.push("undercover");
  for (let i = 0; i < localState.mrWhiteCount; i++) roles.push("mrwhite");
  while (roles.length < total) roles.push("civil");

  // Shuffle roles
  for (let i = roles.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [roles[i], roles[j]] = [roles[j], roles[i]];
  }

  localState.players.forEach((p, idx) => {
    p.alive = true;
    p.role = roles[idx];
    p.word = p.role === "civil" ? civilWord : p.role === "undercover" ? undercoverWord : null;
  });

  // Speaking order
  const indices = localState.players.map((_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  if (localState.players[indices[0]].role === "mrwhite") {
    const nonWhite = indices.findIndex((idx) => localState.players[idx].role !== "mrwhite");
    if (nonWhite > 0) [indices[0], indices[nonWhite]] = [indices[nonWhite], indices[0]];
  }
  localState.speakingOrder = indices;

  localState.revealIndex = 0;
  showLocalReveal();
}

function showLocalReveal() {
  showScreen("screen-local-reveal");
  const player = localState.players[localState.revealIndex];
  $("local-reveal-name").textContent = player.name;
  $("local-reveal-instruction").textContent = "Passe le téléphone à ce joueur.";
  $("local-reveal-word-box").classList.add("hidden");
  $("btn-local-show-word").classList.remove("hidden");
  $("btn-local-next-player").classList.add("hidden");
}

$("btn-local-show-word").addEventListener("click", () => {
  const player = localState.players[localState.revealIndex];
  $("local-reveal-word-box").classList.remove("hidden");
  if (player.role === "mrwhite") {
    $("local-reveal-word").textContent = "Mr. White";
    $("local-reveal-hint").textContent = "Tu n'as pas de mot. Fais semblant !";
  } else {
    $("local-reveal-word").textContent = player.word;
    $("local-reveal-hint").textContent = "Mémorise ce mot sans le montrer.";
  }
  $("btn-local-show-word").classList.add("hidden");
  $("btn-local-next-player").classList.remove("hidden");
});

$("btn-local-next-player").addEventListener("click", () => {
  localState.revealIndex += 1;
  if (localState.revealIndex < localState.players.length) {
    showLocalReveal();
  } else {
    showLocalGame();
  }
});

function showLocalGame() {
  showScreen("screen-local-game");
  $("local-round").textContent = localState.round;

  if (localState.lastEliminated) {
    $("local-last-elim").classList.remove("hidden");
    $("local-last-elim").textContent = `${localState.lastEliminated.name} a été éliminé (${roleLabel(localState.lastEliminated.role)}).`;
  } else {
    $("local-last-elim").classList.add("hidden");
  }

  const ol = $("local-speaking-order");
  ol.innerHTML = "";
  localState.speakingOrder.forEach((idx) => {
    const p = localState.players[idx];
    if (p.alive) {
      const li = document.createElement("li");
      li.textContent = p.name;
      ol.appendChild(li);
    }
  });

  const grid = $("local-vote-buttons");
  grid.innerHTML = "";
  localState.players.forEach((p, idx) => {
    if (!p.alive) return;
    const btn = document.createElement("button");
    btn.className = "vote-btn";
    btn.textContent = p.name;
    btn.addEventListener("click", () => eliminateLocalPlayer(idx));
    grid.appendChild(btn);
  });
}

function eliminateLocalPlayer(idx) {
  const target = localState.players[idx];
  target.alive = false;
  localState.lastEliminated = target;

  if (target.role === "mrwhite") {
    showScreen("screen-local-mrwhite");
    return;
  }

  const winner = checkLocalWin();
  if (winner) {
    showLocalGameOver(winner);
  } else {
    localState.round += 1;
    showLocalGame();
  }
}

$("btn-local-mrwhite-submit").addEventListener("click", () => {
  const guess = $("local-mrwhite-input").value.trim().toLowerCase();
  $("local-mrwhite-input").value = "";
  if (guess && guess === localState.civilWord.toLowerCase()) {
    showLocalGameOver({
      title: "Mr. White a gagné !",
      reason: `Mr. White a trouvé le mot des Civils : "${localState.civilWord}".`
    });
    return;
  }
  const winner = checkLocalWin();
  if (winner) {
    showLocalGameOver(winner);
  } else {
    localState.round += 1;
    showLocalGame();
  }
});

function checkLocalWin() {
  const alive = localState.players.filter((p) => p.alive);
  const uc = alive.filter((p) => p.role === "undercover").length;
  const mw = alive.filter((p) => p.role === "mrwhite").length;

  if (uc === 0 && mw === 0) {
    return {
      title: "Les Civils ont gagné !",
      reason: "Tous les imposteurs ont été éliminés."
    };
  }
  if (alive.length <= 2 && (uc > 0 || mw > 0)) {
    return {
      title: uc > 0 ? "Les Undercovers ont gagné !" : "Mr. White a gagné !",
      reason: "Les imposteurs ont survécu jusqu'au bout."
    };
  }
  return null;
}

function showLocalGameOver(winner) {
  showScreen("screen-local-gameover");
  $("local-winner-title").textContent = winner.title;
  $("local-winner-reason").textContent = winner.reason;
  $("local-reveal-civil").textContent = localState.civilWord;
  $("local-reveal-uc").textContent = localState.undercoverWord;

  const ul = $("local-final-players");
  ul.innerHTML = "";
  localState.players.forEach((p) => {
    const li = document.createElement("li");
    li.className = "player-item" + (p.alive ? "" : " dead");
    li.innerHTML = `<span>${p.name}</span><span>${roleLabel(p.role)}</span>`;
    ul.appendChild(li);
  });
}

init();
