import { io } from "socket.io-client";
import {
  useState,
  useEffect,
  type FormEvent,
  type ChangeEvent
} from "react";
import {
  Users,
  Trophy,
  Play,
  Shield,
  ArrowLeft,
  LockKeyhole,
  Mail,
  LayoutDashboard,
  FileSpreadsheet,
  PlusCircle,
  LogOut,
  Trash2,
  Eye,
  CheckCircle,
  Clock,
} from "lucide-react";
import "./App.css";
import * as XLSX from "xlsx";

// Use Render in production and localhost during local development.
const API_BASE_URL = (import.meta.env.VITE_API_URL || "http://localhost:4000").replace(/\/$/, "");


function App() {
  const [gameCode, setGameCode] = useState("");
  const [questions, setQuestions] = useState<any[]>(() => {
  const savedQuestions = localStorage.getItem("tugQuizQuestions");
  return savedQuestions ? JSON.parse(savedQuestions) : [];
});

const [uploadError, setUploadError] = useState("");
const [fileName, setFileName] = useState("");
const [bankQuestionCount, setBankQuestionCount] = useState(0);

useEffect(() => {
  localStorage.setItem("tugQuizQuestions", JSON.stringify(questions));
}, [questions]);
  const [page, setPage] = useState<
  "home" | "admin" | "dashboard" | "create" |
  "questions" | "join" | "lobby" | "games" | "playerCreate"
>("home");

const [gameName, setGameName] = useState("");
const [teamSize, setTeamSize] = useState("2");
const [generatedCode, setGeneratedCode] = useState("");
const [questionCount, setQuestionCount] = useState("all");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [playerName, setPlayerName] = useState("");
const [team, setTeam] = useState("A");
const [playerState, setPlayerState] = useState<any>(null);
const [selectedAnswer, setSelectedAnswer] = useState("");
const [submitting, setSubmitting] = useState(false);
const [maxPlayers, setMaxPlayers] = useState(2);
const [submittedQuestionId, setSubmittedQuestionId] = useState("");
const [questionTimeLeft, setQuestionTimeLeft] = useState(30);
useEffect(() => {
  setSelectedAnswer("");
  setSubmittedQuestionId("");
}, [playerState?.question?.id]);
// Visual-only countdown: resets for every new question

useEffect(() => {
  if (
    page !== "lobby" ||
    playerState?.status !== "running" ||
    !playerState?.question ||
    !playerState?.questionEndsAt
  ) {
    return;
  }

  const updateTimer = () => {
    const remaining = Math.max(
      0,
      Math.ceil(
        (playerState.questionEndsAt - Date.now()) / 1000
      )
    );

    setQuestionTimeLeft(remaining);
  };

  updateTimer();

  const interval = window.setInterval(updateTimer, 250);

  return () => window.clearInterval(interval);
}, [
  page,
  playerState?.status,
  playerState?.question?.id,
  playerState?.questionEndsAt
]);


  
const [gameDetails, setGameDetails] = useState<any>(null);
const [gameLoading, setGameLoading] = useState(false);
const [adminGameState, setAdminGameState] = useState<any>(null);
const [stats, setStats] = useState({
  totalPlayers: 0,
  activeGames: 0,
  completedGames: 0
});
  
async function handleQuestionUpload(e: ChangeEvent<HTMLInputElement>) {
  const file = e.target.files?.[0];

  if (!file) return;

  setFileName(file.name);
  setUploadError("");

  try {
    const token = localStorage.getItem("adminToken");

    if (!token) {
      throw new Error("Admin session expired. Please login again.");
    }

    const formData = new FormData();
    formData.append("file", file);

    const response = await fetch(
      `${API_BASE_URL}/api/admin/question-bank/upload`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: formData
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Question upload failed.");
    }

    setBankQuestionCount(data.totalQuestions);

    alert(
      `Upload successful!\nNew questions: ${data.uploaded}\nInvalid rows: ${data.invalid}\nTotal questions: ${data.totalQuestions}`
    );

  } catch (error) {
    setUploadError(
      error instanceof Error
        ? error.message
        : "Unable to upload questions."
    );
  } finally {
    e.target.value = "";
  }
}




useEffect(() => {
  if (page === "questions") {
    fetchQuestionBankCount();
  }
}, [page]);

  async function handleAdminLogin(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();

  try {
    const response = await fetch(`${API_BASE_URL}/api/admin/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        username: email,
        password: password,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Login failed");
    }

    localStorage.setItem("adminToken", data.token);

    alert("Admin login successful!");
    setPage("dashboard");

  } catch (error) {
    alert(error instanceof Error ? error.message : "Something went wrong");
  }
}


async function handleCreateGame() {
  if (!gameName.trim()) {
    alert("Please enter a game name.");
    return;
  }

  if (questions.length === 0) {
    alert("Please upload questions first!");
    return;
  }

  const selectedCount =
    questionCount === "all"
      ? questions.length
      : Number(questionCount);

  if (selectedCount > questions.length) {
    alert(`You only have ${questions.length} questions available!`);
    return;
  }

  const shuffledQuestions = [...questions].sort(
    () => Math.random() - 0.5
  );

  const selectedQuestions = shuffledQuestions.slice(0, selectedCount);

  // Convert frontend questions into the backend format
  const normalizedQuestions = selectedQuestions.map((q) => ({
    id: String(q.id),
    text: q.question,
    options: [
      q.optionA,
      q.optionB,
      q.optionC,
      q.optionD
    ],
    correctAnswer: q.answer
  }));

  try {
    const token = localStorage.getItem("adminToken");

if (!token) {
  alert("Admin session expired. Please login again.");
  setPage("admin");
  return;
}

    

    const response = await fetch(
      `${API_BASE_URL}/api/admin/games`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          maxPlayers: Number(teamSize),
          questions: normalizedQuestions
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Game creation failed.");
    }

    const code = data.game.code;

    const newGame = {
      gameName,
      teamSize: Number(teamSize),
      questionCount: selectedCount,
      questions: selectedQuestions,
      gameCode: code,
      status: data.game.status
    };

    setGeneratedCode(code);

    localStorage.setItem(
      "tugQuizCreatedGame",
      JSON.stringify(newGame)
    );

    alert("Game created successfully!");

  } catch (error) {
    alert(
      error instanceof Error
        ? error.message
        : "Something went wrong."
    );
  }
}

async function handleCreatePlayerGame(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();

  const selectedCount =
    questionCount === "all"
      ? bankQuestionCount
      : Number(questionCount);

  if (!playerName.trim()) {
    alert("Please enter your display name.");
    return;
  }

  if (bankQuestionCount === 0) {
    alert("No questions are available in the question bank.");
    return;
  }

  if (
    !Number.isInteger(selectedCount) ||
    selectedCount < 1 ||
    selectedCount > bankQuestionCount
  ) {
    alert("Please select a valid number of questions.");
    return;
  }

  try {
    setGameLoading(true);

    const response = await fetch(`${API_BASE_URL}/api/games`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
  name: playerName.trim(),
  team,
  questionCount: selectedCount,
  maxPlayers
})
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to create game.");
    }

    sessionStorage.setItem("playerToken", data.token);
    setPlayerState(data.snapshot);
    setGameCode(data.game.code);
    setPage("lobby");

    alert(`Game created successfully! Code: ${data.game.code}`);

  } catch (error) {
    alert(
      error instanceof Error
        ? error.message
        : "Something went wrong."
    );
  } finally {
    setGameLoading(false);
  }
}
async function fetchQuestionBankCount() {
  try {
    const response = await fetch(
      `${API_BASE_URL}/api/question-bank`
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to load questions.");
    }

    setBankQuestionCount(data.availableQuestions);

  } catch (error) {
    console.error("Question bank error:", error);
  }
}
useEffect(() => {
  if (page === "playerCreate") {
    fetchQuestionBankCount();
  }
}, [page]);
async function handlePlayerJoin(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();

  const code = gameCode.trim().toUpperCase();

  if (!code) {
    alert("Please enter a game code.");
    return;
  }

  try {
    const response = await fetch(
      `${API_BASE_URL}/api/games/${code}/join`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          name: playerName.trim(),
          team
        })
      }
      
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to join game.");
    }

    sessionStorage.setItem("playerToken", data.token);
    setPlayerState(data.snapshot);
    setPage("lobby");

  } catch (error) {
    alert(
      error instanceof Error
        ? error.message
        : "Something went wrong."
    );
  }
}
async function handleSubmitAnswer() {
  if (!selectedAnswer) {
    alert("Please select an answer first!");
    return;
  }

  const questionId = String(playerState?.question?.id ?? "");

  if (!questionId || submittedQuestionId === questionId) {
    return;
  }

  const token = sessionStorage.getItem("playerToken");

  if (!token) {
    alert("Player session not found. Please join again.");
    return;
  }

  try {
    setSubmitting(true);

    const response = await fetch(
      `${API_BASE_URL}/api/player/answer`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-player-token": token
        },
        body: JSON.stringify({
          questionId,
          answer: selectedAnswer
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to submit answer.");
    }

    setSubmittedQuestionId(questionId);

    // Use the response snapshot if the backend returns one.
    if (data.next) {
  setPlayerState(data.next);
}

  } catch (error) {
    alert(
      error instanceof Error
        ? error.message
        : "Something went wrong."
    );
  } finally {
    setSubmitting(false);
  }
}
async function handleOpenGames() {
  try {
    setGameLoading(true);

    const token = localStorage.getItem("adminToken");
    const savedGame = JSON.parse(
      localStorage.getItem("tugQuizCreatedGame") || "null"
    );

    if (!token) {
      throw new Error("Please login as admin again.");
    }

    if (!savedGame?.gameCode) {
      throw new Error("No created game found. Please create a game first.");
    }

    const response = await fetch(
      `${API_BASE_URL}/api/admin/games/${savedGame.gameCode}`,
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to load game.");
    }

    setGameDetails(data.game);
    setPage("games");

  } catch (error) {
    alert(error instanceof Error ? error.message : "Something went wrong.");
  } finally {
    setGameLoading(false);
  }
}
async function fetchAdminStats() {
  try {
    const token = localStorage.getItem("adminToken");

    if (!token) {
      throw new Error("Admin session expired. Please login again.");
    }

    const response = await fetch(
      `${API_BASE_URL}/api/admin/stats`,
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to fetch statistics.");
    }

    setStats(data);

  } catch (error) {
    console.error("Statistics error:", error);
  }
}

useEffect(() => {
  if (page !== "dashboard") return;

  // Fetch immediately when dashboard opens
  fetchAdminStats();

  // Refresh statistics every 3 seconds
  const interval = setInterval(() => {
    fetchAdminStats();
  }, 3000);

  // Stop refreshing when leaving dashboard
  return () => clearInterval(interval);

}, [page]);

async function handleStartGame() {
  if (!gameDetails?.code) {
    alert("Game details not found.");
    return;
  }

  try {
    const token = localStorage.getItem("adminToken");
    if (!token) {
  alert("Admin session expired. Please login again.");
  setPage("admin");
  return;
}

    const response = await fetch(
      `${API_BASE_URL}/api/admin/games/${gameDetails.code}/start`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to start game.");
    }

    // Fetch the latest game details
    const updatedResponse = await fetch(
      `${API_BASE_URL}/api/admin/games/${gameDetails.code}`,
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );

    const updatedData = await updatedResponse.json();

    if (!updatedResponse.ok) {
      throw new Error(updatedData.error || "Unable to refresh game.");
    }

    setGameDetails(updatedData.game);
    alert("Game started successfully!");

  } catch (error) {
    alert(error instanceof Error ? error.message : "Something went wrong.");
  }
}
useEffect(() => {
  if (page !== "lobby") return;

  const token = sessionStorage.getItem("playerToken");

  if (!token) return;

  const socket = io(`${API_BASE_URL}`);

  socket.on("connect", () => {
    socket.emit("player:watch", {
  code: playerState.gameCode,
  token
});
  });

  socket.on("player:update", (updatedState) => {
    setPlayerState(updatedState);
  });

  return () => {
    socket.disconnect();
  };
}
, [page]);
useEffect(() => {
  if (page !== "games" || !gameDetails?.code) return;

  const token = localStorage.getItem("adminToken");

  if (!token) return;

  const socket = io(`${API_BASE_URL}`);

  socket.on("connect", () => {
    console.log("Admin socket connected:", socket.id);

    socket.emit("admin:watch", {
  code: gameDetails.code,
  token: localStorage.getItem("adminToken")
});
  });

  socket.on("admin:update", (updatedGame) => {
    console.log("Received admin update:", updatedGame);

    setGameDetails(updatedGame);
  });

  socket.on("connect_error", (error) => {
    console.error("Admin socket connection error:", error);
  });

  return () => {
    socket.disconnect();
  };
}, [page, gameDetails?.code]);
if (page === "join") {
  return (
    <div className="login-page">
      <button
        className="back-btn"
        onClick={() => setPage("home")}
      >
        <ArrowLeft size={18} /> Back to Home
      </button>

      <div className="login-card">
        <div className="login-icon">
          <Users size={32} />
        </div>

        <h1>Join the Battle! ⚔️</h1>

        <p className="login-subtitle">
          Enter your details and get ready to compete.
        </p>

        <form onSubmit={handlePlayerJoin}>
          <label>Game Code</label>

          <div className="login-input">
            <Play size={18} />
            <input
              type="text"
              placeholder="Enter game code"
              value={gameCode}
              onChange={(e) =>
                setGameCode(e.target.value.toUpperCase())
              }
              required
            />
          </div>

          <label>Your Display Name</label>

          <div className="login-input">
            <Users size={18} />
            <input
              type="text"
              placeholder="Enter your name"
              value={playerName}
              onChange={(e) =>
                setPlayerName(e.target.value)
              }
              maxLength={24}
              required
            />
          </div>

          <label>Choose Your Team</label>

          <select
            className="game-config-input"
            value={team}
            onChange={(e) => setTeam(e.target.value)}
          >
            <option value="A">🔵 Team A</option>
            <option value="B">🔴 Team B</option>
          </select>

          <button
            type="submit"
            className="login-submit"
          >
            <Play size={18} /> Join Game
          </button>
        </form>
      </div>
    </div>
  );
}


if (page === "lobby") {
  return (
    <div className="dashboard-page player-page">
      <nav className="dashboard-nav player-nav">
        <h2>⚡ Tug of Quiz</h2>
        <span className="tag">PLAYER LOBBY</span>
      </nav>

      <main className="player-game-main">
        <div className="player-game-header">
          <div>
            <h2>Game Code: {playerState?.gameCode}</h2>
            <p>
              Welcome, {playerState?.player?.name}!
              {" · "}
              {playerState?.player?.team === "A"
                ? "🔵 TEAM A"
                : "🔴 TEAM B"}
            </p>
          </div>
          <span className="player-status">
            {playerState?.status?.toUpperCase()}
          </span>
        </div>

        {playerState?.status === "lobby" && (
          <div className="player-message-card">
            <Trophy size={42} />
            <h2>You're In! 🎉</h2>
            <p>Waiting for the admin to start the battle...</p>
          </div>
        )}

        {playerState?.status === "running" && (
          <div className="player-game-layout">

            {/* LEFT: QUESTION AND ANSWERS */}
            <section className="player-question-card">
              <div className="question-topline">
  <span>🔥 LIVE QUIZ</span>

  <span>
    QUESTION {playerState.question?.number} /{" "}
    {playerState.question?.total}
  </span>

  <span
    className={`question-timer ${
      questionTimeLeft <= 10 ? "timer-warning" : ""
    }`}
  >
    <Clock size={16} />
    00:{String(questionTimeLeft).padStart(2, "0")}
  </span>
</div>

<div className="question-timer-track">
  <div
    className={`question-timer-fill ${
      questionTimeLeft <= 10 ? "timer-warning-fill" : ""
    }`}
    style={{
      width: `${(questionTimeLeft / 30) * 100}%`
    }}
  />
</div>

              <h1 className="player-question-title">
                {playerState.question?.text}
              </h1>

              <div className="player-answer-options">
                {playerState.question?.options?.map(
                  (option: string, index: number) => {
                    const answerLetter = String.fromCharCode(65 + index);

                    return (
                      <button
                        type="button"
                        key={index}
                        className={`player-answer-option ${
                          selectedAnswer === answerLetter ? "selected" : ""
                        }`}
                        onClick={() => setSelectedAnswer(answerLetter)}
                        disabled={
                          submitting ||
                          submittedQuestionId ===
                            String(playerState.question?.id) || questionTimeLeft === 0
                        }
                      > 
                        <span>{answerLetter}</span>
                        {option}
                      </button>
                    );
                  }
                )}
              </div>

              <button
                type="button"
                className="player-submit-btn"
                onClick={handleSubmitAnswer}
                disabled={
                  !selectedAnswer ||
                  submitting ||
                  submittedQuestionId ===
                    String(playerState.question?.id)
                }
              >
                {submitting
                  ? "Submitting..."
                  : submittedQuestionId ===
                      String(playerState.question?.id)
                    ? "Answer Submitted ✓"
                    : "Submit Answer"}
              </button>

              {submittedQuestionId === String(playerState.question?.id) && (
                <p className="answer-waiting-message">
                  Answer submitted! Waiting for the next question...
                </p>
              )}
            </section>

            {/* RIGHT: LIVE TUG OF WAR ARENA */}
            <section className="player-arena-card">
              <div className="player-arena-title">
                <h2>⚔️ Live Battle</h2>
                <span>REAL-TIME</span>
              </div>

              <div className="pro-arena player-compact-arena">
                <div className="pro-scoreboard">
                  <div className="pro-team blue-pro">
                    <div>
                      <small>TEAM A</small>
                      <h2>{playerState?.scores?.A ?? 0}</h2>
                    </div>
                  </div>

                  <div className="versus">VS</div>

                  <div className="pro-team red-pro">
                    <div>
                      <small>TEAM B</small>
                      <h2>{playerState?.scores?.B ?? 0}</h2>
                    </div>
                  </div>
                </div>

                <div className="arena-heading">
                  <span>LIVE BATTLE</span>
                  <p>
                    {playerState?.ropePosition < 0
                      ? "TEAM A HAS THE ADVANTAGE"
                      : playerState?.ropePosition > 0
                        ? "TEAM B HAS THE ADVANTAGE"
                        : "BATTLE IS EVEN"}
                  </p>
                </div>

                <div className="pro-battlefield">
                  <div className="battle-side blue-side">
                    <div className="fighter">♟</div>
                    <div className="fighter fighter-secondary">♟</div>
                  </div>

                  <div className="pro-rope">
                    <div className="rope-glow"></div>
                    <div className="rope-body"></div>

                    <div
                      className="rope-marker"
                      style={{
                        left: `${
                          50 + (playerState?.ropePosition ?? 0) * 35
                        }%`
                      }}
                    >
                      ◆
                    </div>
                  </div>

                  <div className="battle-side red-side">
                    <div className="fighter">♟</div>
                    <div className="fighter fighter-secondary">♟</div>
                  </div>
                </div>

                <div className="arena-footer">
                  <span>BLUE SQUAD</span>
                  <span>RED SQUAD</span>
                </div>
              </div>
            </section>
          </div>
        )}

        {playerState?.status === "finished" && (
          <div className="game-result">
            <h1>🏆 GAME OVER! 🏆</h1>

            {playerState.result?.winner ? (
              <>
                <h2>
                  {playerState.result.winner === "A"
                    ? "🔵 TEAM A WINS!"
                    : "🔴 TEAM B WINS!"}
                </h2>

                <p>
                  {playerState.result.winner === playerState.player.team
                    ? "Congratulations! Your team won! 🎉"
                    : "Good game! Better luck next time! 💪"}
                </p>
              </>
            ) : (
              <h2>🤝 IT'S A DRAW!</h2>
            )}

            <div className="final-scores">
              <h3>Final Scores</h3>
              <p>🔵 Team A: {playerState.result?.scores?.A ?? 0}</p>
              <p>🔴 Team B: {playerState.result?.scores?.B ?? 0}</p>
            </div>
          </div>
        )}

        {playerState?.status === "paused" && (
          <div className="player-message-card">
            <h2>⏸️ Game Paused by Admin</h2>
            <p>Please wait for the admin to resume the game.</p>
          </div>
        )}

        {playerState?.status === "cancelled" && (
          <div className="player-message-card">
            <h2>Game Cancelled by Admin</h2>
          </div>
        )}
      </main>
    </div>
  );
}
if (page === "playerCreate") {
  return (
    <div className="login-page">

      <button
        className="back-btn"
        onClick={() => setPage("home")}
      >
        <ArrowLeft size={18} /> Back to Home
      </button>

      <div className="login-card">

        <div className="login-icon">
          <Users size={32} />
        </div>

        <h1>Create Your Battle! ⚔️</h1>

        <p className="login-subtitle">
          Set up your game and invite your friends.
        </p>

        <form onSubmit={handleCreatePlayerGame}>

          <label>Your Display Name</label>

          <div className="login-input">
            <Users size={18} />
            <input
              type="text"
              placeholder="Enter your name"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              maxLength={24}
              required
            />
          </div>

          <label>Choose Your Team</label>

          <select
  className="game-config-input"
  value={team}
  onChange={(e) => setTeam(e.target.value)}
>
  <option value="A">🔵 Team A</option>
  <option value="B">🔴 Team B</option>
</select>

<label>Players Per Team</label>

<select
  className="game-config-input"
  value={maxPlayers}
  onChange={(e) => setMaxPlayers(Number(e.target.value))}
>
  <option value={1}>1 Player</option>
  <option value={2}>2 Players</option>
  <option value={3}>3 Players</option>
  <option value={4}>4 Players</option>
  <option value={5}>5 Players</option>
</select>

<label>Number of Questions</label>

          <select
            className="game-config-input"
            value={questionCount}
            onChange={(e) => setQuestionCount(e.target.value)}
          >
            <option value="5">5 Questions</option>
            <option value="10">10 Questions</option>
            <option value="15">15 Questions</option>
            <option value="20">20 Questions</option>
            <option value="all">All Available Questions</option>
          </select>

          <p>
            Available Questions: {bankQuestionCount}
          </p>

          <button
            type="submit"
            className="login-submit"
            disabled={gameLoading}
          >
            <Play size={18} />
            {gameLoading ? "Creating Game..." : "Create Game"}
          </button>

        </form>
      </div>
    </div>
  );
}
if (page === "create") {
  return (
    <div className="dashboard-page">
      <nav className="dashboard-nav">
        <h2>⚡ Tug of Quiz</h2>
        <button className="logout-btn" onClick={() => setPage("dashboard")}>
          <ArrowLeft size={18} /> Dashboard
        </button>
      </nav>

      <main className="create-game-container">
        <h1>Create New Game 🎮</h1>
        <p>Configure your quiz battle before inviting players.</p>

        <div className="create-game-card">
          <label>Game Name</label>
          <input
            className="game-config-input"
            type="text"
            placeholder="Enter game name"
            value={gameName}
            onChange={(e) => setGameName(e.target.value)}
          />

          <label>Players per Team</label>
          <select
            className="game-config-input"
            value={teamSize}
            onChange={(e) => setTeamSize(e.target.value)}
          >
            <option value="1">1 Player</option>
            <option value="2">2 Players</option>
            <option value="3">3 Players</option>
            <option value="4">4 Players</option>
            <option value="5">5 Players</option>
          </select>

          
<label>Number of Questions</label>

<select
  className="game-config-input"
  value={questionCount}
  onChange={(e) => setQuestionCount(e.target.value)}
>
  <option value="10">10 Questions</option>
  <option value="20">20 Questions</option>
  <option value="50">50 Questions</option>
  <option value="all">All Questions</option>
</select>

<p>Available Questions: {bankQuestionCount}</p>
<button
  className="create-game-btn"
  onClick={handleCreateGame}
>
  <PlusCircle size={19} /> Generate Game Code
</button>

          {generatedCode && (
            <div className="generated-code">
              <h3>Your Game Code</h3>
              <h1>{generatedCode}</h1>
              <p>Share this code with your players.</p>
              <button
                onClick={() => navigator.clipboard.writeText(generatedCode)}
              >
                Copy Game Code
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
if (page === "games") {
  return (
    <div className="dashboard-page">
      <nav className="dashboard-nav">
        <h2>⚡ Tug of Quiz</h2>

        <button
          className="logout-btn"
          onClick={() => setPage("dashboard")}
        >
          <ArrowLeft size={18} /> Dashboard
        </button>
      </nav>

      <main className="dashboard-content">
        <div className="dashboard-heading">
          <div>
            <span className="tag">GAME CONTROL</span>
            <h1>Manage Your Game 🎮</h1>
            <p>Monitor players and control your quiz battle.</p>
          </div>
        </div>

        {gameDetails && (
          <div className="dashboard-panel">
            <h2>Game Information</h2>

            <h3>Game Code: {gameDetails.code}</h3>

            <p>
              Status: <strong>{gameDetails.status}</strong>
            </p>

{gameDetails.status === "finished" && (
  <div className="game-result">
    <h1>🏆 GAME OVER!</h1>

    {gameDetails.result?.winner ? (
      <>
        <h2>
          {gameDetails.result.winner === "A"
            ? "🔵 TEAM A WINS!"
            : "🔴 TEAM B WINS!"}
        </h2>
      </>
    ) : (
      <h2>🤝 IT'S A DRAW!</h2>
    )}

    <div className="final-scores">
      <h3>Final Scores</h3>
      <p>🔵 Team A: {gameDetails.result?.scores?.A ?? 0}</p>
      <p>🔴 Team B: {gameDetails.result?.scores?.B ?? 0}</p>
    </div>
  </div>
)}

            <p>
              Questions: {gameDetails.questionCount}
            </p>

            <div className="dashboard-sections">
              <div className="dashboard-panel">
                <h2>🔵 Team A</h2>
                <h3>
                  {gameDetails.teams?.A?.length || 0} Players
                </h3>

                {gameDetails.teams?.A?.map(
                  (player: any) => (
                    <p key={player.id || player.name}>
                      {player.name}
                    </p>
                  )
                )}
              </div>

              <div className="dashboard-panel">
                <h2>🔴 Team B</h2>
                <h3>
                  {gameDetails.teams?.B?.length || 0} Players
                </h3>

                {gameDetails.teams?.B?.map(
                  (player: any) => (
                    <p key={player.id || player.name}>
                      {player.name}
                    </p>
                  )
                )}
              </div>
            </div>

{/* ADMIN LIVE ARENA */}
<div className="admin-arena-section">
  <h2>⚔️ Live Battle Monitor</h2>
  <p>Watch the tug-of-war battle in real time.</p>

  <div className="pro-arena">

    <div className="pro-scoreboard">
      <div className="pro-team blue-pro">
        <div>
          <small>TEAM A</small>
          <h2>{gameDetails.scores?.A ?? 0}</h2>
        </div>
      </div>

      <div className="versus">VS</div>

      <div className="pro-team red-pro">
        <div>
          <small>TEAM B</small>
          <h2>{gameDetails.scores?.B ?? 0}</h2>
        </div>
      </div>
    </div>

    <div className="arena-heading">
      <span>
        {gameDetails.status === "running"
          ? "LIVE BATTLE"
          : gameDetails.status.toUpperCase()}
      </span>

      <p>
        {(gameDetails.ropePosition ?? 0) < 0
          ? "TEAM A HAS THE ADVANTAGE"
          : (gameDetails.ropePosition ?? 0) > 0
            ? "TEAM B HAS THE ADVANTAGE"
            : "BATTLE IS EVEN"}
      </p>
    </div>

    <div className="pro-battlefield">
      <div className="battle-side blue-side">
        <div className="fighter">♟</div>
        <div className="fighter fighter-secondary">♟</div>
      </div>

      <div className="pro-rope">
        <div className="rope-glow"></div>
        <div className="rope-body"></div>

        <div
          className="rope-marker"
          style={{
            left: `${50 + (gameDetails.ropePosition ?? 0) * 35}%`
          }}
        >
          ◆
        </div>
      </div>

      <div className="battle-side red-side">
        <div className="fighter">♟</div>
        <div className="fighter fighter-secondary">♟</div>
      </div>
    </div>

    <div className="arena-footer">
      <span>BLUE SQUAD</span>
      <span>RED SQUAD</span>
    </div>

  </div>
</div>

            <button
              className="create-game-btn"
              onClick={handleStartGame}
              disabled={gameDetails.status !== "lobby"}
            >
              <Play size={19} />
              {gameDetails.status === "lobby"
                ? "START GAME"
                : `GAME ${gameDetails.status.toUpperCase()}`}
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
if (page === "questions") {
  return (
    <div className="dashboard-page">
      <nav className="dashboard-nav">
        <h2>⚡ Tug of Quiz</h2>

        <button
          className="logout-btn"
          onClick={() => setPage("dashboard")}
        >
          <ArrowLeft size={18} /> Dashboard
        </button>
      </nav>

      <main className="dashboard-content">
        <div className="dashboard-heading">
          <div>
            <span className="tag">ADMIN PANEL</span>
            <h1>Question Bank 📚</h1>
            <p>Upload and manage your quiz questions.</p>
          </div>
        </div>

        <div className="dashboard-panel">
          <FileSpreadsheet size={30} />
          <h3>Upload Questions</h3>
          <p>
            Select an Excel (.xlsx) or CSV (.csv) file
            containing your questions.
          </p>

          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleQuestionUpload}
          />

          {fileName && <p>Selected file: {fileName}</p>}

          {uploadError && (
            <p style={{ color: "red" }}>{uploadError}</p>
          )}

          <p>
            Required columns: Question, Option A, Option B,
            Option C, Option D, Answer.
          </p>
        </div>

        <div className="dashboard-panel">
          <h3>
            <CheckCircle size={22} /> Uploaded Questions
          </h3>

          <h2>{bankQuestionCount}</h2>
          <p>Total valid questions</p>

          <button
            onClick={() => {
              setQuestions([]);
              setFileName("");
              setUploadError("");
            }}
            disabled={questions.length === 0}
          >
            <Trash2 size={17} /> Clear All Questions
          </button>
        </div>

        {questions.length > 0 && (
          <div className="dashboard-panel">
            <h3><Eye size={22} /> Question Preview</h3>

            {questions.map((q, index) => (
              <div
                key={q.id}
                style={{
                  borderBottom: "1px solid #ddd",
                  padding: "16px 0"
                }}
              >
                <h4>
                  {index + 1}. {q.question}
                </h4>

                <p>A. {q.optionA}</p>
                <p>B. {q.optionB}</p>
                <p>C. {q.optionC}</p>
                <p>D. {q.optionD}</p>

                <p style={{ color: "green" }}>
                  Correct Answer: {q.answer}
                </p>

                <button
                  onClick={() =>
                    setQuestions((previous) =>
                      previous.filter((item) => item.id !== q.id)
                    )
                  }
                >
                  <Trash2 size={16} /> Delete Question
                </button>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

if (page === "dashboard") {
  return (
    <div className="dashboard-page">
      <nav className="dashboard-nav">
        <h2>⚡ Tug of Quiz</h2>

        <button
          className="logout-btn"
          onClick={() => {
  localStorage.removeItem("adminToken");
  setEmail("");
  setPassword("");
  setPage("home");
}}
        >
          <LogOut size={18} /> Logout
        </button>
      </nav>

      <main className="dashboard-content">
        <div className="dashboard-heading">
          <div>
            <span className="tag">ADMIN PANEL</span>
            <h1>Welcome, Admin!</h1>
            <p>Manage your quiz games from one place.</p>
          </div>

          <button
  className="create-game-btn"
  onClick={() => setPage("create")}
>
  <PlusCircle size={19} /> Create New Game
</button>
        </div>

        <div className="dashboard-stats">
          <div className="stat-card">
            <Users size={25} />
            <h2>{stats.totalPlayers}</h2>
            <p>Total Players</p>
          </div>

          <div className="stat-card">
            <Play size={25} />
            <h2>{stats.activeGames}</h2>
            <p>Active Games</p>
          </div>

          <div className="stat-card">
            <Trophy size={25} />
            <h2>{stats.completedGames}</h2>
            <p>Completed Games</p>
          </div>
        </div>

        <div className="dashboard-sections">
          <div className="dashboard-panel">
            <LayoutDashboard size={25} />
            <h3>Game Management</h3>
            <p>Create, configure and control your quiz games.</p>
            <button onClick={handleOpenGames} disabled={gameLoading}>
  {gameLoading ? "Loading..." : "Manage Games"}
</button>
          </div>

          <div className="dashboard-panel">
            <FileSpreadsheet size={25} />
            <h3>Question Bank</h3>
            <p>Upload and manage your quiz questions.</p>
            <button onClick={() => setPage("questions")}>
  Manage Questions
</button>
          </div>
        </div>
      </main>
    </div>
  );
}

  if (page === "admin") {
    return (
      <div className="login-page">
        <button className="back-btn" onClick={() => setPage("home")}>
          <ArrowLeft size={18} /> Back to Home
        </button>

        <div className="login-card">
          <div className="login-icon">
            <Shield size={32} />
          </div>

          <h1>Admin Login</h1>
          <p className="login-subtitle">
            Sign in to manage your Tug of Quiz games.
          </p>

          <form onSubmit={handleAdminLogin}>
            <label>Admin Username</label>
            <div className="login-input">
              <Mail size={18} />
              <input
                type="text"
                placeholder="Enter admin username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <label>Password</label>
            <div className="login-input">
              <LockKeyhole size={18} />
              <input
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="login-submit">
              <Shield size={18} /> Sign In
            </button>
          </form>

          <p className="login-footer">
            Authorized administrators only.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <nav className="navbar">
        <h2>⚡ Tug of Quiz</h2>
        <button className="admin-btn" onClick={() => setPage("admin")}>
          <Shield size={18} /> Admin
        </button>
      </nav>

      <main className="hero">
        <div className="hero-content">
          <span className="tag">THE ULTIMATE QUIZ BATTLE</span>

          <h1>
            THINK FAST.
            <br />
            <span>PULL HARDER!</span>
          </h1>

          <p>
            Challenge your friends, answer questions,
            and pull your team to victory!
          </p>

          <div className="join-box">
            <input
              type="text"
              placeholder="Enter game code"
              value={gameCode}
              onChange={(e) => setGameCode(e.target.value)}
            />

            <button
  onClick={() => {
    if (!gameCode.trim()) {
      alert("Please enter a game code!");
      return;
    }

    setPage("join");
  }}
>
  <Play size={18} /> Join Game
</button>
          </div>
<div style={{
  display: "flex",
  gap: "15px",
  marginTop: "20px",
  flexWrap: "wrap"
}}>
  <button
    className="create-game-btn"
    onClick={() => setPage("playerCreate")}
  >
    <PlusCircle size={19} /> Create Game
  </button>
</div>

<div className="features">
  <span><Users size={18} /> 2 Teams</span>
  <span><Trophy size={18} /> Compete & Win</span>
</div>
          
        </div>

        <div className="game-preview">
          <div className="team team-a">
            <span>🔵</span>
            <h3>TEAM A</h3>
          </div>

          <div className="rope-area">
            <div className="rope">〰️〰️〰️〰️</div>
            <div className="center-line"></div>
            <span className="center-label">VS</span>
          </div>

          <div className="team team-b">
            <span>🔴</span>
            <h3>TEAM B</h3>
          </div>

          <div className="trophy">🏆</div>
        </div>
      </main>

      <footer>
        Made for friends. Built for champions. 🏆
      </footer>
    </div>
  );
}

export default App;
