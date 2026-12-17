const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");
const { WORD_PACKS, getRandomWordPair } = require("./words");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.post("/api/random-pair", (req, res) => {
  const { themes, customPairs, customOnly } = req.body || {};
  res.json(getRandomWordPair(themes, customPairs, Boolean(customOnly)));
});

app.get("/api/themes", (req, res) => {
  const themes = Object.entries(WORD_PACKS).map(([id, data]) => ({
    id,
    label: data.label,
    count: data.pairs.length
  }));
  res.json(themes);
});

const rooms = new Map();

function generateRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  let code = "";
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getPublicRoomState(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    phase: room.phase, // 'lobby', 'playing', 'voting', 'mrwhite_guess', 'gameover'
    round: room.round,
    settings: room.settings,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      alive: p.alive,
      role: room.phase === "gameover" || !p.alive ? p.role : null,
      word: room.phase === "gameover" ? p.word : null,
      hasVoted: Boolean(room.votes[p.id])
    })),
    speakingOrder: room.speakingOrder,
    votesCount: Object.keys(room.votes).length,
    aliveCount: room.players.filter((p) => p.alive).length,
    lastEliminated: room.lastEliminated,
    winner: room.winner,
    civilWord: room.phase === "gameover" ? room.civilWord : null,
    undercoverWord: room.phase === "gameover" ? room.undercoverWord : null,
    mrWhiteId: room.mrWhitePendingId
  };
}

function checkWinCondition(room) {
  const alive = room.players.filter((p) => p.alive);
  const aliveCivils = alive.filter((p) => p.role === "civil").length;
  const aliveUndercovers = alive.filter((p) => p.role === "undercover").length;
  const aliveMrWhite = alive.filter((p) => p.role === "mrwhite").length;

  if (aliveUndercovers === 0 && aliveMrWhite === 0) {
    return {
      team: "civils",
      title: "Les Civils ont gagné !",
      reason: "Tous les imposteurs ont été éliminés."
    };
  }

  if (alive.length <= 2 && (aliveUndercovers > 0 || aliveMrWhite > 0)) {
    if (aliveUndercovers > 0 && aliveMrWhite === 0) {
      return {
        team: "undercover",
        title: "Les Undercovers ont gagné !",
        reason: "Un Undercover a survécu jusqu'au bout."
      };
    }
    if (aliveMrWhite > 0 && aliveUndercovers === 0) {
      return {
        team: "mrwhite",
        title: "Mr. White a gagné !",
        reason: "Mr. White a survécu jusqu'au bout."
      };
    }
    return {
      team: "impostors",
      title: "Les Imposteurs ont gagné !",
      reason: "Les imposteurs sont majoritaires."
    };
  }

  if (aliveUndercovers >= aliveCivils && aliveCivils > 0 && aliveMrWhite === 0 && alive.length <= 2) {
    return {
      team: "undercover",
      title: "Les Undercovers ont gagné !",
      reason: "Les Undercovers ont atteint la majorité."
    };
  }

  return null;
}

io.on("connection", (socket) => {
  socket.on("create_room", ({ name }) => {
    const cleanName = (name || "").trim().slice(0, 20);
    if (!cleanName) {
      return socket.emit("error_msg", "Entre un pseudo valide.");
    }

    const code = generateRoomCode();
    const room = {
      code,
      hostId: socket.id,
      phase: "lobby",
      round: 1,
      settings: {
        undercoverCount: 1,
        mrWhiteCount: 0,
        themes: ["nourriture", "animaux", "quotidien"],
        customPairs: [],
        customOnly: false
      },
      players: [
        {
          id: socket.id,
          name: cleanName,
          alive: true,
          role: null,
          word: null
        }
      ],
      speakingOrder: [],
      votes: {},
      civilWord: null,
      undercoverWord: null,
      lastEliminated: null,
      mrWhitePendingId: null,
      winner: null
    };

    rooms.set(code, room);
    socket.join(code);
    socket.data.roomCode = code;
    io.to(code).emit("room_state", getPublicRoomState(room));
  });

  socket.on("join_room", ({ code, name }) => {
    const cleanCode = (code || "").trim().toUpperCase();
    const cleanName = (name || "").trim().slice(0, 20);

    if (!cleanName) {
      return socket.emit("error_msg", "Entre un pseudo valide.");
    }
    const room = rooms.get(cleanCode);
    if (!room) {
      return socket.emit("error_msg", "Salle introuvable. Vérifie le code.");
    }
    if (room.phase !== "lobby") {
      return socket.emit("error_msg", "La partie a déjà commencé.");
    }
    if (room.players.some((p) => p.name.toLowerCase() === cleanName.toLowerCase())) {
      return socket.emit("error_msg", "Ce pseudo est déjà utilisé dans la salle.");
    }

    room.players.push({
      id: socket.id,
      name: cleanName,
      alive: true,
      role: null,
      word: null
    });

    socket.join(cleanCode);
    socket.data.roomCode = cleanCode;
    io.to(cleanCode).emit("room_state", getPublicRoomState(room));
  });

  socket.on("update_settings", ({ code, undercoverCount, mrWhiteCount, themes, customPairs, customOnly }) => {
    const room = rooms.get(code);
    if (!room || room.hostId !== socket.id || room.phase !== "lobby") return;

    room.settings = {
      undercoverCount: Math.max(0, Number(undercoverCount) || 0),
      mrWhiteCount: Math.max(0, Number(mrWhiteCount) || 0),
      themes: Array.isArray(themes) ? themes : room.settings.themes,
      customPairs: Array.isArray(customPairs) ? customPairs : room.settings.customPairs,
      customOnly: Boolean(customOnly)
    };

    io.to(code).emit("room_state", getPublicRoomState(room));
  });

  socket.on("start_game", ({ code }) => {
    const room = rooms.get(code);
    if (!room || room.hostId !== socket.id) return;

    const totalPlayers = room.players.length;
    const { undercoverCount, mrWhiteCount, themes, customPairs, customOnly } = room.settings;
    const impostors = undercoverCount + mrWhiteCount;

    if (totalPlayers < 3) {
      return socket.emit("error_msg", "Il faut au moins 3 joueurs pour commencer.");
    }
    if (impostors < 1) {
      return socket.emit("error_msg", "Il faut au moins 1 Undercover ou 1 Mr. White.");
    }
    if (impostors >= totalPlayers) {
      return socket.emit("error_msg", "Trop d'imposteurs par rapport au nombre de joueurs.");
    }

    const { civilWord, undercoverWord } = getRandomWordPair(themes, customPairs, customOnly);
    room.civilWord = civilWord;
    room.undercoverWord = undercoverWord;
    room.round = 1;
    room.votes = {};
    room.lastEliminated = null;
    room.mrWhitePendingId = null;
    room.winner = null;

    const roles = [];
    for (let i = 0; i < undercoverCount; i++) roles.push("undercover");
    for (let i = 0; i < mrWhiteCount; i++) roles.push("mrwhite");
    while (roles.length < totalPlayers) roles.push("civil");

    const shuffledRoles = shuffle(roles);

    room.players.forEach((p, idx) => {
      p.alive = true;
      p.role = shuffledRoles[idx];
      if (p.role === "civil") p.word = civilWord;
      else if (p.role === "undercover") p.word = undercoverWord;
      else p.word = null;

      io.to(p.id).emit("your_role", {
        role: p.role,
        word: p.word
      });
    });

    // Speaking order: try not to put Mr. White first
    let order = shuffle(room.players.map((p) => p.id));
    const firstPlayer = room.players.find((p) => p.id === order[0]);
    if (firstPlayer && firstPlayer.role === "mrwhite") {
      const nonWhiteIdx = order.findIndex((id) => {
        const pl = room.players.find((p) => p.id === id);
        return pl && pl.role !== "mrwhite";
      });
      if (nonWhiteIdx > 0) {
        [order[0], order[nonWhiteIdx]] = [order[nonWhiteIdx], order[0]];
      }
    }
    room.speakingOrder = order;
    room.phase = "playing";

    io.to(code).emit("room_state", getPublicRoomState(room));
  });

  socket.on("start_vote", ({ code }) => {
    const room = rooms.get(code);
    if (!room || room.hostId !== socket.id || room.phase !== "playing") return;

    room.votes = {};
    room.phase = "voting";
    io.to(code).emit("room_state", getPublicRoomState(room));
  });

  socket.on("cast_vote", ({ code, targetId }) => {
    const room = rooms.get(code);
    if (!room || room.phase !== "voting") return;

    const voter = room.players.find((p) => p.id === socket.id && p.alive);
    const target = room.players.find((p) => p.id === targetId && p.alive);
    if (!voter || !target) return;

    room.votes[socket.id] = targetId;

    const alivePlayers = room.players.filter((p) => p.alive);
    if (Object.keys(room.votes).length < alivePlayers.length) {
      io.to(code).emit("room_state", getPublicRoomState(room));
      return;
    }

    // Tally votes
    const counts = {};
    Object.values(room.votes).forEach((id) => {
      counts[id] = (counts[id] || 0) + 1;
    });

    let maxVotes = 0;
    let topIds = [];
    for (const [id, count] of Object.entries(counts)) {
      if (count > maxVotes) {
        maxVotes = count;
        topIds = [id];
      } else if (count === maxVotes) {
        topIds.push(id);
      }
    }

    if (topIds.length > 1) {
      // Tie: reset votes and notify
      room.votes = {};
      io.to(code).emit("vote_tie", "Égalité ! Votez à nouveau.");
      io.to(code).emit("room_state", getPublicRoomState(room));
      return;
    }

    const eliminatedId = topIds[0];
    const eliminated = room.players.find((p) => p.id === eliminatedId);
    eliminated.alive = false;
    room.lastEliminated = {
      id: eliminated.id,
      name: eliminated.name,
      role: eliminated.role
    };
    room.votes = {};

    if (eliminated.role === "mrwhite") {
      room.phase = "mrwhite_guess";
      room.mrWhitePendingId = eliminated.id;
      io.to(code).emit("room_state", getPublicRoomState(room));
      return;
    }

    const winner = checkWinCondition(room);
    if (winner) {
      room.winner = winner;
      room.phase = "gameover";
    } else {
      room.round += 1;
      room.phase = "playing";
    }

    io.to(code).emit("room_state", getPublicRoomState(room));
  });

  socket.on("mrwhite_guess", ({ code, guess }) => {
    const room = rooms.get(code);
    if (!room || room.phase !== "mrwhite_guess" || socket.id !== room.mrWhitePendingId) return;

    const cleanGuess = (guess || "").trim().toLowerCase();
    const targetWord = (room.civilWord || "").trim().toLowerCase();

    room.mrWhitePendingId = null;

    if (cleanGuess && cleanGuess === targetWord) {
      room.winner = {
        team: "mrwhite",
        title: "Mr. White a gagné !",
        reason: `Mr. White a trouvé le mot des Civils : "${room.civilWord}".`
      };
      room.phase = "gameover";
    } else {
      const winner = checkWinCondition(room);
      if (winner) {
        room.winner = winner;
        room.phase = "gameover";
      } else {
        room.round += 1;
        room.phase = "playing";
      }
    }

    io.to(code).emit("room_state", getPublicRoomState(room));
  });

  socket.on("reset_game", ({ code }) => {
    const room = rooms.get(code);
    if (!room || room.hostId !== socket.id) return;

    room.phase = "lobby";
    room.round = 1;
    room.votes = {};
    room.lastEliminated = null;
    room.mrWhitePendingId = null;
    room.winner = null;
    room.players.forEach((p) => {
      p.alive = true;
      p.role = null;
      p.word = null;
    });

    io.to(code).emit("room_state", getPublicRoomState(room));
  });

  socket.on("disconnect", () => {
    const code = socket.data.roomCode;
    if (!code) return;
    const room = rooms.get(code);
    if (!room) return;

    room.players = room.players.filter((p) => p.id !== socket.id);
    if (room.players.length === 0) {
      rooms.delete(code);
      return;
    }

    if (room.hostId === socket.id) {
      room.hostId = room.players[0].id;
    }

    io.to(code).emit("room_state", getPublicRoomState(room));
  });
});

server.listen(PORT, () => {
  console.log(`Serveur Undercover lancé sur http://localhost:${PORT}`);
});
