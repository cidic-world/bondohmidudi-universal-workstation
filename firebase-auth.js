import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  sendEmailVerification, updateProfile, signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { firebaseConfig, firebaseConfigured } from "./firebase-config.js";

const $ = id => document.getElementById(id);
const form = $("auth-form");
const message = $("auth-message");
const submit = $("auth-submit");
const toggle = $("auth-toggle");
const nameField = $("display-name-field");
const displayName = $("display-name");
let mode = "register";
let auth = null;

function showMessage(text, kind = "info") {
  message.textContent = text;
  message.dataset.kind = kind;
}
function setMode(next) {
  mode = next;
  const registering = mode === "register";
  $("auth-title").textContent = registering ? "Create your Zerash account" : "Welcome back";
  $("auth-subtitle").textContent = registering
    ? "Register to manage your individual subscription."
    : "Sign in to continue to your Zerash membership.";
  nameField.hidden = !registering;
  displayName.required = registering;
  $("auth-submit").textContent = registering ? "Create account" : "Sign in";
  toggle.textContent = registering ? "Already have an account? Sign in" : "New to Zerash? Create an account";
  showMessage("");
}
function friendlyError(error) {
  const known = {
    "auth/email-already-in-use": "An account already exists for this email. Try signing in.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/weak-password": "Choose a stronger password with at least 6 characters.",
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/user-disabled": "This account is currently disabled.",
    "auth/too-many-requests": "Too many attempts. Please wait and try again."
  };
  return known[error.code] || "We couldn't complete that request. Check your details and try again.";
}

if (!firebaseConfigured) {
  submit.disabled = true;
  showMessage("Firebase is not configured yet. Follow the setup instructions below, then reload this page.", "warning");
} else {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  onAuthStateChanged(auth, user => {
    if (user) {
      $("signed-in-email").textContent = user.email || "Signed in";
      $("account-state").hidden = false;
      $("auth-form").hidden = true;
      $("auth-toggle").hidden = true;
      $("auth-subtitle").textContent = "Your account is ready. Subscription payment and entitlement activation are not connected yet.";
    } else {
      $("account-state").hidden = true;
      $("auth-form").hidden = false;
      $("auth-toggle").hidden = false;
    }
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    submit.disabled = true;
    showMessage(mode === "register" ? "Creating your account…" : "Signing you in…");
    try {
      const email = $("email").value.trim();
      const password = $("password").value;
      if (mode === "register") {
        const credential = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(credential.user, { displayName: displayName.value.trim() });
        await sendEmailVerification(credential.user);
        await signOut(auth);
        showMessage("Account created. A verification email has been sent. Verify your email, then sign in before proceeding to paid membership.", "success");
      } else {
        const credential = await signInWithEmailAndPassword(auth, email, password);
        if (!credential.user.emailVerified) {
          await sendEmailVerification(credential.user);
          showMessage("Please verify your email. We sent another verification link.", "warning");
          await signOut(auth);
        } else {
          showMessage("Signed in successfully.", "success");
        }
      }
    } catch (error) {
      showMessage(friendlyError(error), "error");
    } finally {
      submit.disabled = false;
    }
  });
  $("sign-out").addEventListener("click", async () => {
    try { await signOut(auth); showMessage("You have signed out."); }
    catch (_) { showMessage("Sign-out failed. Please try again.", "error"); }
  });
}
toggle.addEventListener("click", () => setMode(mode === "register" ? "login" : "register"));
setMode("register");
