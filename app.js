import { auth, db } from "./firebase.js";

import {
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  updateProfile, onAuthStateChanged, signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
  doc, runTransaction, onSnapshot, serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

// Elements
const $ = id => document.getElementById(id);
const authPanel = $("authPanel");
const dashboardPanel = $("dashboardPanel");
const roomPanel = $("roomPanel");
const authForm = $("authForm");
const authToggle = $("authToggle");
const authSubmit = $("authSubmit");
const logoutBtn = $("logoutBtn");
const nameFieldWrap = $("nameFieldWrap");
const displayName = $("displayName");
const email = $("email");
const password = $("password");
const statusMessage = $("statusMessage");
const dashboardMessage = $("dashboardMessage");
const roomMessage = $("roomMessage");
const createRoomBtn = $("createRoomBtn");
const joinRoomBtn = $("joinRoomBtn");
const leaveRoomBtn = $("leaveRoomBtn");
const closeRoomBtn = $("closeRoomBtn");

let currentUser = null;
let isRegistering = false;
let activeRoomCode = null;
let activeRoomData = null;
let roomUnsubscribe = null;
let roomActionRunning = false;

function showMessage(element, text, error = false) {
  element.textContent = text || "";
  element.classList.toggle("success", Boolean(text) && !error);
  if (error) element.classList.remove("success");
}
function userName(user = currentUser) {
  return user?.displayName || user?.email?.split("@")[0] || "Movie Lover";
}
function friendlyError(error) {
  const known = {
    "auth/email-already-in-use": "This email is already registered.",
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/weak-password": "Use a password with at least 6 characters.",
    "auth/network-request-failed": "Network error. Check your connection.",
    "auth/too-many-requests": "Too many attempts. Please try again later.",
    "permission-denied": "Permission denied. Check the Firestore rules.",
    "unavailable": "Firebase is temporarily unavailable. Try again."
  };
  return known[error.code] || error.message || "Something went wrong.";
}
function setBusy(button, busy, normalText) {
  button.disabled = busy;
  button.dataset.normalText = normalText;
  button.textContent = busy ? "Please wait..." : normalText;
}
function stopRoomListener() {
  if (roomUnsubscribe) roomUnsubscribe();
  roomUnsubscribe = null;
}
function showDashboard() {
  stopRoomListener();
  activeRoomCode = null;
  activeRoomData = null;
  authPanel.hidden = true;
  dashboardPanel.hidden = false;
  roomPanel.hidden = true;
}
function cleanRoomUrl() {
  const url = new URL(location.href);
  url.searchParams.delete("room");
  history.replaceState({}, "", url);
}
function makeRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const values = new Uint32Array(6);
  crypto.getRandomValues(values);
  return Array.from(values, n => chars[n % chars.length]).join("");
}
async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}
function roomMemberName(room, uid, index) {
  if (uid === room.hostId) return room.hostName || "Host";
  return room.memberNames?.[uid] || `Member ${index + 1}`;
}

// Authentication mode
authToggle.addEventListener("click", () => {
  isRegistering = !isRegistering;
  nameFieldWrap.hidden = !isRegistering;
  displayName.required = isRegistering;
  password.autocomplete = isRegistering ? "new-password" : "current-password";
  $("formTitle").textContent = isRegistering ? "Create your account" : "Sign in";
  $("formSubtitle").textContent = isRegistering
    ? "Join your friends and start your movie nights."
    : "Continue to your private cinema.";
  authSubmit.innerHTML = isRegistering ? "Create account <span>→</span>" : "Sign in <span>→</span>";
  $("switchLabel").textContent = isRegistering ? "Already have an account?" : "New to CineMate?";
  authToggle.textContent = isRegistering ? "Sign in" : "Create an account";
  showMessage(statusMessage, "");
});

authForm.addEventListener("submit", async event => {
  event.preventDefault();
  const enteredName = displayName.value.trim();
  if (isRegistering && enteredName.length < 2) {
    showMessage(statusMessage, "Please enter a name with at least 2 characters.", true);
    return;
  }
  setBusy(authSubmit, true, isRegistering ? "Create account →" : "Sign in →");
  try {
    if (isRegistering) {
      const result = await createUserWithEmailAndPassword(auth, email.value.trim(), password.value);
      await updateProfile(result.user, { displayName: enteredName });
    } else {
      await signInWithEmailAndPassword(auth, email.value.trim(), password.value);
    }
  } catch (error) {
    showMessage(statusMessage, friendlyError(error), true);
  } finally {
    authSubmit.disabled = false;
    authSubmit.innerHTML = isRegistering ? "Create account <span>→</span>" : "Sign in <span>→</span>";
  }
});

logoutBtn.addEventListener("click", async () => {
  try {
    await signOut(auth);
    cleanRoomUrl();
  } catch (error) {
    alert(friendlyError(error));
  }
});

onAuthStateChanged(auth, user => {
  currentUser = user;
  logoutBtn.hidden = !user;
  if (!user) {
    stopRoomListener();
    activeRoomCode = null;
    activeRoomData = null;
    authPanel.hidden = false;
    dashboardPanel.hidden = true;
    roomPanel.hidden = true;
    $("navUsername").textContent = "Welcome";
    return;
  }

  const name = userName(user);
  $("navUsername").textContent = name;
  $("userName").textContent = name;
  $("profileInitial").textContent = name.charAt(0).toUpperCase();
  showDashboard();

  const inviteCode = new URLSearchParams(location.search).get("room");
  if (inviteCode && /^[A-HJ-NP-Z2-9]{6}$/i.test(inviteCode)) {
    $("joinRoomCode").value = inviteCode.toUpperCase();
    showMessage(dashboardMessage, "Invitation found. Join the room using the code above.");
  }
});

// Create a room
createRoomBtn.addEventListener("click", async () => {
  if (!currentUser || roomActionRunning) return;
  const roomName = $("newRoomName").value.trim();
  if (roomName.length < 3) {
    showMessage(dashboardMessage, "Room name must be at least 3 characters.", true);
    return;
  }

  roomActionRunning = true;
  setBusy(createRoomBtn, true, "Create private room →");
  try {
    let createdCode = null;
    for (let attempt = 0; attempt < 6; attempt++) {
      const code = makeRoomCode();
      const ref = doc(db, "rooms", code);
      try {
        await runTransaction(db, async transaction => {
          const existing = await transaction.get(ref);
          if (existing.exists()) throw new Error("ROOM_CODE_COLLISION");
          transaction.set(ref, {
            roomName,
            roomCode: code,
            hostId: currentUser.uid,
            hostName: userName(),
            members: [currentUser.uid],
            memberNames: { [currentUser.uid]: userName() },
            status: "open",
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          });
        });
        createdCode = code;
        break;
      } catch (error) {
        if (error.message === "ROOM_CODE_COLLISION") continue;
        throw error;
      }
    }
    if (!createdCode) throw new Error("Could not create a room code. Please try again.");
    $("newRoomName").value = "";
    await openRoom(createdCode);
  } catch (error) {
    showMessage(dashboardMessage, friendlyError(error), true);
  } finally {
    roomActionRunning = false;
    setBusy(createRoomBtn, false, "Create private room →");
  }
});

// Join a room
joinRoomBtn.addEventListener("click", async () => {
  if (!currentUser || roomActionRunning) return;
  const code = $("joinRoomCode").value.trim().toUpperCase();
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) {
    showMessage(dashboardMessage, "Enter a valid 6-character room code.", true);
    return;
  }

  roomActionRunning = true;
  setBusy(joinRoomBtn, true, "Join cinema →");
  try {
    const ref = doc(db, "rooms", code);
    await runTransaction(db, async transaction => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists()) throw new Error("ROOM_NOT_FOUND");
      const room = snapshot.data();
      if (room.status !== "open") throw new Error("ROOM_CLOSED");
      if (!Array.isArray(room.members)) throw new Error("ROOM_DATA_INVALID");
      if (room.members.includes(currentUser.uid)) return;
      if (room.members.length >= 20) throw new Error("ROOM_FULL");
      const names = { ...(room.memberNames || {}), [currentUser.uid]: userName() };
      transaction.update(ref, {
        members: [...room.members, currentUser.uid],
        memberNames: names,
        updatedAt: serverTimestamp()
      });
    });
    $("joinRoomCode").value = "";
    await openRoom(code);
  } catch (error) {
    const custom = {
      ROOM_NOT_FOUND: "Room not found. Check the code and try again.",
      ROOM_CLOSED: "This room has been closed by its host.",
      ROOM_FULL: "This room is full (20 people maximum).",
      ROOM_DATA_INVALID: "This room has invalid data."
    };
    showMessage(dashboardMessage, custom[error.message] || friendlyError(error), true);
  } finally {
    roomActionRunning = false;
    setBusy(joinRoomBtn, false, "Join cinema →");
  }
});

// Open room and listen for live changes
async function openRoom(code) {
  stopRoomListener();
  activeRoomCode = code;
  authPanel.hidden = true;
  dashboardPanel.hidden = true;
  roomPanel.hidden = false;
  $("roomTitle").textContent = "Loading room...";
  $("roomCodeDisplay").textContent = code;
  $("roomCodeInline").textContent = code;
  showMessage(roomMessage, "");

  const ref = doc(db, "rooms", code);
  roomUnsubscribe = onSnapshot(ref, snapshot => {
    if (!snapshot.exists()) {
      stopRoomListener();
      showDashboard();
      showMessage(dashboardMessage, "This room is no longer available.", true);
      cleanRoomUrl();
      return;
    }
    const room = snapshot.data();
    if (room.status === "closed") {
      stopRoomListener();
      showDashboard();
      showMessage(dashboardMessage, "The host has closed this room.", true);
      cleanRoomUrl();
      return;
    }
    if (!Array.isArray(room.members) || !room.members.includes(currentUser.uid)) {
      stopRoomListener();
      showDashboard();
      showMessage(dashboardMessage, "You are no longer a member of this room.", true);
      cleanRoomUrl();
      return;
    }
    activeRoomData = room;
    renderRoom(room);
  }, error => showMessage(roomMessage, friendlyError(error), true));

  const url = new URL(location.href);
  url.searchParams.set("room", code);
  history.replaceState({}, "", url);
}

function renderRoom(room) {
  $("roomTitle").textContent = room.roomName || "Movie night";
  $("roomCodeDisplay").textContent = room.roomCode || activeRoomCode;
  $("roomCodeInline").textContent = room.roomCode || activeRoomCode;
  $("memberCount").textContent = `${room.members.length}/20`;
  $("hostNameDisplay").textContent = room.hostName || "Room host";

  const list = $("membersList");
  list.replaceChildren();
  room.members.forEach((uid, index) => {
    const host = uid === room.hostId;
    const mine = uid === currentUser.uid;
    const name = roomMemberName(room, uid, index);
    const item = document.createElement("div");
    item.className = "member-item";
    const avatar = document.createElement("div");
    avatar.className = "member-avatar";
    avatar.textContent = name.charAt(0).toUpperCase();
    const details = document.createElement("div");
    const memberName = document.createElement("div");
    memberName.className = "member-name";
    memberName.textContent = `${name}${mine ? " (You)" : ""}`;
    const role = document.createElement("span");
    role.className = "member-role";
    role.textContent = host ? "Room host" : "Participant";
    details.append(memberName, role);
    item.append(avatar, details);
    list.append(item);
  });

  const isHost = currentUser.uid === room.hostId;
  leaveRoomBtn.hidden = isHost;
  closeRoomBtn.hidden = !isHost;
}

// Copy room code and invitation
$("copyCodeBtn").addEventListener("click", async () => {
  if (!activeRoomCode) return;
  const ok = await copyText(activeRoomCode);
  showMessage(roomMessage, ok ? "Room code copied." : "Copy failed. Please copy the code manually.", !ok);
});
$("copyInviteBtn").addEventListener("click", async () => {
  if (!activeRoomCode) return;
  const url = new URL(location.href);
  url.searchParams.set("room", activeRoomCode);
  const ok = await copyText(url.toString());
  showMessage(roomMessage, ok ? "Invitation link copied. Send it to your friends." : "Copy failed. Please copy the link from your browser.", !ok);
});

// Participant leaves
leaveRoomBtn.addEventListener("click", async () => {
  if (!activeRoomCode || !currentUser || roomActionRunning) return;
  roomActionRunning = true;
  leaveRoomBtn.disabled = true;
  try {
    const ref = doc(db, "rooms", activeRoomCode);
    await runTransaction(db, async transaction => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists()) return;
      const room = snapshot.data();
      if (room.hostId === currentUser.uid) throw new Error("The host must close the room instead.");
      const nextMembers = room.members.filter(uid => uid !== currentUser.uid);
      const nextNames = { ...(room.memberNames || {}) };
      delete nextNames[currentUser.uid];
      transaction.update(ref, {
        members: nextMembers,
        memberNames: nextNames,
        updatedAt: serverTimestamp()
      });
    });
    stopRoomListener();
    activeRoomCode = null;
    activeRoomData = null;
    cleanRoomUrl();
    showDashboard();
  } catch (error) {
    showMessage(roomMessage, friendlyError(error), true);
  } finally {
    roomActionRunning = false;
    leaveRoomBtn.disabled = false;
  }
});

// Host closes the room
closeRoomBtn.addEventListener("click", async () => {
  if (!activeRoomCode || !currentUser || roomActionRunning) return;
  if (!confirm("Close this cinema for everyone? This cannot be undone.")) return;
  roomActionRunning = true;
  closeRoomBtn.disabled = true;
  try {
    const ref = doc(db, "rooms", activeRoomCode);
    await runTransaction(db, async transaction => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists()) return;
      const room = snapshot.data();
      if (room.hostId !== currentUser.uid) throw new Error("Only the host can close this room.");
      transaction.update(ref, { status: "closed", updatedAt: serverTimestamp() });
    });
    stopRoomListener();
    activeRoomCode = null;
    activeRoomData = null;
    cleanRoomUrl();
    showDashboard();
    showMessage(dashboardMessage, "Your room has been closed.");
  } catch (error) {
    showMessage(roomMessage, friendlyError(error), true);
  } finally {
    roomActionRunning = false;
    closeRoomBtn.disabled = false;
  }
});

// Back button: participants leave; host returns to lobby without closing.
$("backDashboardBtn").addEventListener("click", async () => {
  if (!activeRoomCode || !currentUser) return;
  if (activeRoomData?.hostId === currentUser.uid) {
    if (!confirm("You are the host. Close the room for everyone before leaving?")) return;
    closeRoomBtn.click();
  } else {
    leaveRoomBtn.click();
  }
});
