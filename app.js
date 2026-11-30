import { auth, db } from "./firebase.js";

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const authPanel = document.getElementById("authPanel");
const appPanel = document.getElementById("appPanel");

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

let isRegistering = false;

function showMessage(message, isError = false) {
  statusMessage.textContent = message;
  statusMessage.classList.toggle("error", isError);
}

function getFriendlyError(error) {
  const errors = {
    "auth/email-already-in-use": "This email is already registered.",
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/invalid-credential": "Incorrect email or password.",
    "auth/weak-password": "Your password must be at least 6 characters.",
    "auth/network-request-failed": "Network error. Check your internet.",
    "auth/too-many-requests": "Too many attempts. Please try again later.",
    "auth/user-disabled": "This account has been disabled."
  };

  return errors[error.code] || error.message;
}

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

  authSubmit.innerHTML = isRegistering
    ? 'Create Account <span>→</span>'
    : 'Sign In <span>→</span>';

  switchLabel.textContent = isRegistering
    ? "Already have an account?"
    : "New to CineMate?";

  authToggle.textContent = isRegistering
    ? "Sign in"
    : "Create account";

  showMessage("");
});

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const userEmail = email.value.trim();
  const userPassword = password.value;
  const username = displayName.value.trim();

  if (isRegistering && username.length < 2) {
    showMessage("Please enter a name with at least 2 characters.", true);
    return;
  }

  authSubmit.disabled = true;
  authSubmit.textContent = "Please wait...";

  showMessage("");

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

      showMessage("Account created successfully!");
    } else {
      await signInWithEmailAndPassword(
        auth,
        userEmail,
        userPassword
      );

      showMessage("Welcome back!");
    }

  } catch (error) {
    showMessage(getFriendlyError(error), true);

  } finally {
    authSubmit.disabled = false;

    authSubmit.innerHTML = isRegistering
      ? 'Create Account <span>→</span>'
      : 'Sign In <span>→</span>';
  }
});

onAuthStateChanged(auth, (user) => {
  if (user) {
    authPanel.hidden = true;
    appPanel.hidden = false;

    document.getElementById("userName").textContent =
      user.displayName || "Movie Lover";

    document.getElementById("userEmail").textContent =
      user.email || "";

  } else {
    authPanel.hidden = false;
    appPanel.hidden = true;
  }
});

logoutBtn.addEventListener("click", async () => {
  try {
    await signOut(auth);
    isRegistering = false;
    authForm.reset();
    showMessage("");

  } catch (error) {
    alert(getFriendlyError(error));
  }
});
