import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  sendEmailVerification, sendPasswordResetEmail, updateProfile, signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { firebaseConfig, firebaseConfigured } from "./firebase-config.js";

const $ = id => document.getElementById(id);
const form = $("auth-form");
const message = $("auth-message");
const submit = $("auth-submit");
const toggle = $("auth-toggle");
const nameField = $("display-name-field");
const displayName = $("display-name");
const password = $("password");
const confirmPassword = $("confirm-password");
let mode = "register";
let auth = null;
let busy = false;

function showMessage(text, kind = "info") {
  message.textContent = text;
  message.dataset.kind = kind;
}
function setMode(next) {
  mode = next;
  const registering = mode === "register";
  $("auth-title").textContent = registering ? "Create your Zerash account" : "Welcome back";
  $("auth-subtitle").textContent = registering
    ? "Secure access to your Zerash account."
    : "Sign in to continue to your Zerash account.";
  nameField.hidden = !registering;
  $("confirm-field").hidden = !registering;
  $("reset-password").hidden = registering;
  displayName.required = registering;
  confirmPassword.required = registering;
  password.autocomplete = registering ? "new-password" : "current-password";
  confirmPassword.value = "";
  $("auth-submit").textContent = registering ? "Create account" : "Sign in";
  toggle.textContent = registering ? "Already have an account? Sign in" : "New to Zerash? Create an account";
  showMessage("");
}
function friendlyError(error) {
  const known = {
    "auth/email-already-in-use": "An account may already exist for this email. Try signing in or resetting your password.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/weak-password": "Choose a longer password with at least 12 characters.",
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/user-disabled": "This account is currently unavailable.",
    "auth/too-many-requests": "Too many attempts. Please wait before trying again.",
    "auth/network-request-failed": "Network connection failed. Check your connection and try again."
  };
  return known[error.code] || "We couldn't complete that request. Check your details and try again.";
}
function setBusy(value) {
  busy = value;
  submit.disabled = value;
  toggle.disabled = value;
  $("reset-password").disabled = value;
}

$("reveal-password").addEventListener("click", () => {
  const visible = password.type === "password";
  password.type = visible ? "text" : "password";
  confirmPassword.type = visible ? "text" : "password";
  $("reveal-password").textContent = visible ? "Hide" : "Show";
  $("reveal-password").setAttribute("aria-label", visible ? "Hide password" : "Show password");
  $("reveal-password").setAttribute("aria-pressed", String(visible));
});

if (!firebaseConfigured) {
  submit.disabled = true;
  showMessage("Account services are temporarily unavailable. Please try again later.", "warning");
} else {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  onAuthStateChanged(auth, user => {
    if (user) {
      $("signed-in-email").textContent = user.email || "Signed in";
      $("account-state").hidden = false;
      form.hidden = true;
      toggle.hidden = true;
      $("reset-password").hidden = true;
      $("auth-subtitle").textContent = user.emailVerified
        ? "Your email address is verified."
        : "Your email address is not verified yet. Check your inbox for the verification link.";
    } else {
      $("account-state").hidden = true;
      form.hidden = false;
      toggle.hidden = false;
      setBusy(false);
    }
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (busy) return;
    const email = $("email").value.trim().toLowerCase();
    const enteredPassword = password.value;
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showMessage("Enter a valid email address.", "error");
      $("email").focus();
      return;
    }
    if (mode === "register") {
      if (enteredPassword.length < 12) {
        showMessage("Use a password with at least 12 characters.", "error");
        password.focus();
        return;
      }
      if (enteredPassword !== confirmPassword.value) {
        showMessage("The passwords do not match.", "error");
        confirmPassword.focus();
        return;
      }
      if (!displayName.value.trim()) {
        showMessage("Enter a display name.", "error");
        displayName.focus();
        return;
      }
    }
    setBusy(true);
    showMessage(mode === "register" ? "Creating your account…" : "Signing you in…");
    try {
      if (mode === "register") {
        const credential = await createUserWithEmailAndPassword(auth, email, enteredPassword);
        await updateProfile(credential.user, { displayName: displayName.value.trim() });
        await sendEmailVerification(credential.user);
        await signOut(auth);
        form.reset();
        showMessage("Account created. Check your email and verify your address before signing in.", "success");
      } else {
        const credential = await signInWithEmailAndPassword(auth, email, enteredPassword);
        if (!credential.user.emailVerified) {
          await sendEmailVerification(credential.user);
          await signOut(auth);
          showMessage("Email verification is required. We sent a verification link to your inbox.", "warning");
        } else {
          showMessage("Signed in successfully.", "success");
        }
      }
    } catch (error) {
      showMessage(friendlyError(error), "error");
    } finally {
      setBusy(false);
    }
  });

  $("reset-password").addEventListener("click", async () => {
    if (busy) return;
    const email = $("email").value.trim().toLowerCase();
    if (!email) {
      showMessage("Enter your email address first, then request a password reset.", "warning");
      $("email").focus();
      return;
    }
    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, email);
      showMessage("If an account exists for that address, a password-reset email will arrive shortly.", "success");
    } catch (error) {
      if (error.code === "auth/invalid-email") showMessage("Enter a valid email address.", "error");
      else showMessage("If an account exists for that address, a password-reset email will arrive shortly.", "success");
    } finally {
      setBusy(false);
    }
  });

  $("sign-out").addEventListener("click", async () => {
    try { await signOut(auth); showMessage("You have signed out."); }
    catch (_) { showMessage("Sign-out failed. Please try again.", "error"); }
  });
}
toggle.addEventListener("click", () => {
  if (!busy) setMode(mode === "register" ? "login" : "register");
});
setMode("register");
