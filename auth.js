// Match the current hostname (127.0.0.1 or localhost) so Flask session cookies work
const AUTH_BACKEND_ORIGIN =
  window.location.port === "5000"
    ? ""
    : `http://${window.location.hostname || "127.0.0.1"}:5000`;

const AUTH_API = `${AUTH_BACKEND_ORIGIN}/api`;

const messageBox = document.getElementById("auth-message");
const registerForm = document.getElementById("register-form");
const loginForm = document.getElementById("login-form");

function showMessage(text, type = "error") {
  if (!messageBox) return;
  messageBox.textContent = text;
  messageBox.className = `form-feedback ${type}`;
  messageBox.style.display = "block";
}

function clearMessage() {
  if (!messageBox) return;
  messageBox.textContent = "";
  messageBox.className = "form-feedback";
  messageBox.style.display = "none";
}

async function authRequest(endpoint, options = {}) {
  let response;

  try {
    response = await fetch(`${AUTH_API}${endpoint}`, {
      credentials: "include",
      ...options,
    });
  } catch {
    throw new Error(
      `Unable to connect to the server. Make sure Flask is running on ${AUTH_BACKEND_ORIGIN || window.location.origin}.`
    );
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      (data && data.error) || `Request failed with status ${response.status}.`
    );
  }

  return data;
}

// Redirect to dashboard if the user is already logged in
async function redirectIfLoggedIn() {
  try {
    await authRequest("/me");
    window.location.replace("index.html");
  } catch {
    // Not logged in; stay on login/register page
  }
}

// Handle Registration Form
if (registerForm) {
  const nameInput = document.getElementById("reg-name");
  const emailInput = document.getElementById("reg-email");
  const passwordInput = document.getElementById("reg-password");
  const confirmInput = document.getElementById("reg-confirm-password");
  const registerBtn = document.getElementById("register-btn");

  registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearMessage();

    const name = nameInput.value.trim();
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    const confirmPassword = confirmInput.value;

    if (!name || !email || !password || !confirmPassword) {
      showMessage("Please fill in all fields.");
      return;
    }

    if (password.length < 6) {
      showMessage("Password must be at least 6 characters long.");
      passwordInput.focus();
      return;
    }

    if (password !== confirmPassword) {
      showMessage("Passwords do not match.");
      confirmInput.focus();
      return;
    }

    registerBtn.disabled = true;
    try {
      await authRequest("/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password,
          confirm_password: confirmPassword,
        }),
      });

      window.location.href = "login.html?registered=1";
    } catch (error) {
      showMessage(error.message);
    } finally {
      registerBtn.disabled = false;
    }
  });
}

// Handle Login Form
if (loginForm) {
  const emailInput = document.getElementById("login-email");
  const passwordInput = document.getElementById("login-password");
  const loginBtn = document.getElementById("login-btn");

  const params = new URLSearchParams(window.location.search);
  if (params.get("registered") === "1") {
    showMessage("Account created successfully! Please log in.", "success");
  } else if (params.get("logged_out") === "1") {
    showMessage("You have been logged out.", "success");
  }

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearMessage();

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
      showMessage("Please enter both your email and password.");
      return;
    }

    loginBtn.disabled = true;
    try {
      await authRequest("/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      window.location.replace("index.html");
    } catch (error) {
      showMessage(error.message);
    } finally {
      loginBtn.disabled = false;
    }
  });
}

redirectIfLoggedIn();
