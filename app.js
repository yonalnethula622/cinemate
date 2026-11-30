
import { auth, db } from "./firebase.js";

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
  doc,
  runTransaction,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

// ==========================================
// ELEMENTS
// ==========================================

const authPanel = document.getElementById("authPanel");
const dashboardPanel = document.getElementById("dashboardPanel");
const roomPanel = document.getElementById("roomPanel");

const authForm = document.getElementById("authForm");
const authToggle = document.getElementById("authToggle");
const authSubmit = document.getElementById("authSubmit");
const logoutBtn = document.getElementById("logoutBtn");

const formTitle = document.getElementById("formTitle");
const formSubtitle = document.getElementById("formSubtitle");
const switchLabel = document.getElementById("switchLabel");

const nameFieldWrap = document.getElementById("nameFieldWrap");
const displayName = document.getElementById("displayName");

const email = document.getElementById("email");
const password = document.getElementById("password");
const statusMessage = document.getElementById("statusMessage");

const createRoomBtn = document.getElementById("createRoomBtn");
const joinRoomBtn = document.getElementById("joinRoomBtn");

const newRoomName = document.getElementById("newRoomName");
const joinRoomCode = document.getElementById("joinRoomCode");

const dashboardMessage = document.getElementById("dashboardMessage");
const roomMessage = document.getElementById("roomMessage");

const backDashboardBtn = document.getElementById("backDashboardBtn");
const leaveRoomBtn = document.getElementById("leaveRoomBtn");

const copyCodeBtn = document.getElementById("copyCodeBtn");
const copyInviteBtn = document.getElementById("copyInviteBtn");

// ==========================================
// STATE
// ==========================================

let currentUser = null;
let isRegistering = false;
let activeRoomCode = null;
let activeRoomData = null;
let roomUnsubscribe = null;
let roomActionRunning = false;

// ==========================================
// HELPERS
// ==========================================

function message(element, text, error = false) {
  element.textContent = text;
  element.classList.toggle("error", error);
}

function friendlyError(error) {
  const errors = {
    "auth/email-already-in-use": "This email is already registered.",
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/invalid-credential": "Incorrect email or password.",
    "auth/weak-password": "Password must contain at least 6 characters.",
    "auth/network-request-failed": "Network error. Check your internet.",
    "auth/too-many-requests": "Too many attempts. Please try later.",
    "permission-denied": "Permission denied. Check your Firestore rules.",
    "unavailable": "Firebase is temporarily unavailable. Try again."
  };

  return errors[error.code] || error.message || "Something went wrong.";
}

function getUserName(user) {
  return user.displayName ||
    user.email?.split("@")[0] ||
    "Movie Lover";
}

function setBusy(button, busy, originalText) {
  button.disabled = busy;
  button.textContent = busy ? "Please wait..." : originalText;
}

function showDashboard() {
  authPanel.hidden = true;
  dashboardPanel.hidden = false;
  roomPanel.hidden = true;

  if (roomUnsubscribe) {
    roomUnsubscribe();
    roomUnsubscribe = null;
  }

  activeRoomCode = null;
  activeRoomData = null;
}

function showRoom() {
  authPanel.hidden = true;
  dashboardPanel.hidden = true;
  roomPanel.hidden = false;
}

function stopRoomListener() {
  if (roomUnsubscribe) {
    roomUnsubscribe();
    roomUnsubscribe = null;
  }
}

function generateRoomCode() {
  const characters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const random = new Uint32Array(6);
  crypto.getRandomValues(random);

  return Array.from(
    random,
    number => characters[number % characters.length]
  ).join("");
}

async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}

// ==========================================
// AUTHENTICATION
// ==========================================

authToggle.addEventListener("click", () => {
  isRegistering = !isRegistering;

  nameFieldWrap.hidden = !isRegistering;
  displayName.required = isRegistering;

  password.autocomplete = isRegistering
    ? "new-password"
    : "current-password";

  formTitle.textContent = isRegistering
    ? "Create your account"
    : "Welcome to CineMate";

  formSubtitle.textContent = isRegistering
    ? "Join your friends and start watching."
    : "Sign in to enter your cinema.";

  authSubmit.textContent = isRegistering
    ? "Create Account →"
    : "Sign In →";

  switchLabel.textContent = isRegistering
    ? "Already have an account?"
    : "New to CineMate?";

  authToggle.textContent = isRegistering
    ? "Sign in"
    : "Create account";

  message(statusMessage, "");
});

authForm.addEventListener("submit", async event => {
  event.preventDefault();

  const userEmail = email.value.trim();
  const userPassword = password.value;
  const username = displayName.value.trim();

  if (isRegistering && username.length < 2) {
    message(statusMessage, "Enter a name with at least 2 characters.", true);
    return;
  }

  setBusy(authSubmit, true, "");

  try {
    if (isRegistering) {
      const result = await createUserWithEmailAndPassword(
        auth,
        userEmail,
        userPassword
      );

      await updateProfile(result.user, {
        displayName: username
      });

    } else {
      await signInWithEmailAndPassword(
        auth,
        userEmail,
        userPassword
      );
    }

  } catch (error) {
    message(statusMessage, friendlyError(error), true);

  } finally {
    authSubmit.disabled = false;
    authSubmit.textContent = isRegistering
      ? "Create Account →"
      : "Sign In →";
  }
});

// ==========================================
// AUTH STATE
// ==========================================

onAuthStateChanged(auth, user => {
  currentUser = user;

  if (!user) {
    stopRoomListener();
    activeRoomCode = null;
    activeRoomData = null;

    authPanel.hidden = false;
    dashboardPanel.hidden = true;
    roomPanel.hidden = true;

    document.getElementById("navUsername").textContent = "Welcome";
    return;
  }

  const name = getUserName(user);

  document.getElementById("navUsername").textContent = name;
  document.getElementById("userName").textContent = name;
  document.getElementById("profileInitial").textContent =
    name.charAt(0).toUpperCase();

  showDashboard();

  // Handle shared room invitation links.
  const invitationCode = new URLSearchParams(
    window.location.search
  ).get("room");

  if (invitationCode && /^[A-HJ-NP-Z2-9]{6}$/.test(invitationCode.toUpperCase())) {
    joinRoomCode.value = invitationCode.toUpperCase();
    message(dashboardMessage, "Invitation detected. Click Join Cinema.");
  }
});

logoutBtn.addEventListener("click", async () => {
  try {
    await signOut(auth);
    window.history.replaceState({}, "", window.location.pathname);
  } catch (error) {
    alert(friendlyError(error));
  }
});

// ==========================================
// CREATE ROOM
// ==========================================

createRoomBtn.addEventListener("click", async () => {
  if (!currentUser || roomActionRunning) return;

  const roomName = newRoomName.value.trim();

  if (roomName.length < 3) {
    message(dashboardMessage, "Room name must have at least 3 characters.", true);
    return;
  }

  roomActionRunning = true;
  setBusy(createRoomBtn, true, "");

  try {
    let createdCode = null;

    // Retry if a generated room code already exists.
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generateRoomCode();
      const roomRef = doc(db, "rooms", code);

      try {
        await runTransaction(db, async transaction => {
          const existing = await transaction.get(roomRef);

          if (existing.exists()) {
            throw new Error("ROOM_CODE_COLLISION");
          }

          transaction.set(roomRef, {
            roomName,
            roomCode: code,
            hostId: currentUser.uid,
            hostName: getUserName(currentUser),
            members: [currentUser.uid],
            status: "open",
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          });
        });

        createdCode = code;
        break;

      } catch (error) {
        if (error.message === "ROOM_CODE_COLLISION") {
          continue;
        }
        throw error;
      }
    }

    if (!createdCode) {
      throw new Error("Could not generate a unique room code. Try again.");
    }

    newRoomName.value = "";
    await openRoom(createdCode);

  } catch (error) {
    message(dashboardMessage, friendlyError(error), true);

  } finally {
    roomActionRunning = false;
    createRoomBtn.disabled = false;
    createRoomBtn.textContent = "Create Private Room →";
  }
});

// ==========================================
// JOIN ROOM
// ==========================================

joinRoomBtn.addEventListener("click", async () => {
  if (!currentUser || roomActionRunning) return;

  const code = joinRoomCode.value.trim().toUpperCase();

  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) {
    message(dashboardMessage, "Enter a valid 6-character room code.", true);
    return;
  }

  roomActionRunning = true;
  setBusy(joinRoomBtn, true, "");

  try {
    const roomRef = doc(db, "rooms", code);

    await runTransaction(db, async transaction => {
      const roomSnapshot = await transaction.get(roomRef);

      if (!roomSnapshot.exists()) {
        throw new Error("ROOM_NOT_FOUND");
      }

      const room = roomSnapshot.data();

      if (room.status !== "open") {
        throw new Error("ROOM_CLOSED");
      }

      if (!Array.isArray(room.members)) {
        throw new Error("ROOM_DATA_INVALID");
      }

      if (room.members.includes(currentUser.uid)) {
        return;
      }

      if (room.members.length >= 20) {
        throw new Error("ROOM_FULL");
      }

      transaction.update(roomRef, {
        members: [...room.members, currentUser.uid],
        updatedAt: serverTimestamp()
      });
    });

    joinRoomCode.value = "";
    await openRoom(code);

  } catch (error) {
    const customErrors = {
      ROOM_NOT_FOUND: "Room not found. Check the room code.",
      ROOM_CLOSED: "This room is currently closed.",
      ROOM_FULL: "This room has reached its 20-person limit.",
      ROOM_DATA_INVALID: "This room has invalid data."
    };

    message(
      dashboardMessage,
      customErrors[error.message] || friendlyError(error),
      true
    );

  } finally {
    roomActionRunning = false;
    joinRoomBtn.disabled = false;
    joinRoomBtn.textContent = "Join Cinema →";
  }
});

// ==========================================
// OPEN ROOM AND LIVE UPDATES
// ==========================================

async function openRoom(code) {
  stopRoomListener();

  activeRoomCode = code;
  showRoom();

  document.getElementById("roomTitle").textContent = "Loading room...";
  document.getElementById("roomCodeDisplay").textContent = code;

  const roomRef = doc(db, "rooms", code);

  roomUnsubscribe = onSnapshot(
    roomRef,
    snapshot => {
      if (!snapshot.exists()) {
        stopRoomListener();
        showDashboard();
        message(dashboardMessage, "This room no longer exists.", true);
        return;
      }

      const room = snapshot.data();

      if (!room.members.includes(currentUser.uid)) {
        stopRoomListener();
        showDashboard();
        message(dashboardMessage, "You are no longer a member of this room.", true);
        return;
      }

      activeRoomData = room;
      renderRoom(room);
    },
    error => {
      message(roomMessage, friendlyError(error), true);
    }
  );

  const newUrl = new URL(window.location.href);
  newUrl.searchParams.set("room", code);
  window.history.replaceState({}, "", newUrl);
}

// ==========================================
// RENDER ROOM
// ==========================================

function renderRoom(room) {
  document.getElementById("roomTitle").textContent = room.roomName;
  document.getElementById("roomCodeDisplay").textContent = room.roomCode;

  document.getElementById("memberCount").textContent =
    `${room.members.length}/20`;

  document.getElementById("hostNameDisplay").textContent =
    room.hostName || "Room Host";

  const membersList = document.getElementById("membersList");
  membersList.replaceChildren();

  room.members.forEach((uid, index) => {
    const isHost = uid === room.hostId;
    const isMe = uid === currentUser.uid;

    const item = document.createElement("div");
    item.className = "member-item";

    const avatar = document.createElement("div");
    avatar.className = "member-avatar";
    avatar.textContent = isHost
      ? (room.hostName || "H").charAt(0).toUpperCase()
      : isMe ? getUserName(currentUser).charAt(0).toUpperCase() : "M";

    const details = document.createElement("div");

    const name = document.createElement("div");
    name.className = "member-name";

    name.textContent = isHost
      ? `${room.hostName || "Host"}${isMe ? " (You)" : ""}`
      : isMe ? `${getUserName(currentUser)} (You)` : `Member ${index + 1}`;

    const role = document.createElement("span");
    role.className = "member-role";
    role.textContent = isHost ? "Room Host" : "Participant";

    details.append(name, role);
    item.append(avatar, details);
    membersList.appendChild(item);
  });

  leaveRoomBtn.hidden = currentUser.uid === room.hostId;
}

// ==========================================
// INVITATION AND COPY
// ==========================================

copyCodeBtn.addEventListener("click", async () => {
  if (!activeRoomCode) return;

  const copied = await copyText(activeRoomCode);

  message(
    roomMessage,
    copied ? "Room code copied!" : "Could not copy. Please copy the code manually.",
    !copied
  );
});

copyInviteBtn.addEventListener("click", async () => {
  if (!activeRoomCode) return;

  const inviteURL = new URL(window.location.href);
  inviteURL.searchParams.set("room", activeRoomCode);

  const copied = await copyText(inviteURL.toString());

  message(
    roomMessage,
    copied ? "Invitation link copied! Share it with your friends." :
      "Could not copy the link. Please copy it from your browser.",
    !copied
  );
});

// ==========================================
// LEAVE ROOM
// ==========================================

leaveRoomBtn.addEventListener("click", async () => {
  if (!activeRoomCode || !currentUser || roomActionRunning) return;

  if (activeRoomData?.hostId === currentUser.uid) {
    message(roomMessage, "The host cannot leave yet. Room closing will be added later.", true);
    return;
  }

  roomActionRunning = true;
  leaveRoomBtn.disabled = true;

  try {
    const roomRef = doc(db, "rooms", activeRoomCode);

    await runTransaction(db, async transaction => {
      const snapshot = await transaction.get(roomRef);

      if (!snapshot.exists()) return;

      const room = snapshot.data();

      if (room.hostId === currentUser.uid) {
        throw new Error("The host cannot leave this room.");
      }

      transaction.update(roomRef, {
        members: room.members.filter(uid => uid !== currentUser.uid),
        updatedAt: serverTimestamp()
      });
    });

    stopRoomListener();
    activeRoomCode = null;
    activeRoomData = null;

    const cleanURL = new URL(window.location.href);
    cleanURL.searchParams.delete("room");
    window.history.replaceState({}, "", cleanURL);

    showDashboard();

  } catch (error) {
    message(roomMessage, friendlyError(error), true);

  } finally {
    roomActionRunning = false;
    leaveRoomBtn.disabled = false;
  }
});

// ==========================================
// BACK TO DASHBOARD
// ==========================================

backDashboardBtn.addEventListener("click", () => {
  if (activeRoomData?.hostId === currentUser?.uid) {
    message(roomMessage, "As the host, you cannot leave the room yet.", true);
    return;
  }

  // For a participant, going back also removes them from the room.
  leaveRoomBtn.click();
});

// ==========================================
// INVITATION LINK ON DIRECT VISIT
// ==========================================

// If a signed-in user opens an invitation link,
// the room code is automatically placed in the join field.
