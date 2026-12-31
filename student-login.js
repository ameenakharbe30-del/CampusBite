const loginForm = document.getElementById("student-login-form");
const loginError = document.getElementById("login-error");
const verificationStep = document.getElementById("verification-step");
const newPasswordStep = document.getElementById("new-password-step");
const emailInput = document.getElementById("student-email");
const passwordInput = document.getElementById("password");
const codeInput = document.getElementById("verification-code");
const newPasswordInput = document.getElementById("new-password");
const submitButton = loginForm.querySelector('button[type="submit"]');
const heading = document.getElementById("auth-heading");
const subheading = document.getElementById("auth-subheading");
const toggleRegister = document.getElementById("toggle-register");
const toggleForgot = document.getElementById("toggle-forgot");

const API = "https://campusbite-1as0.onrender.com";

// mode: "login" (email+password, no code), "register" (email+password,
// then email code), "forgot" (email, then code + new password).
let mode = "login";
let awaitingCode = false;
let verificationEmail = "";

// Wake the hosted API while the student fills in the form. Free hosted
// instances may be suspended after inactivity, which otherwise adds the
// cold-start delay to the login button click.
fetch(API + "/", { method: "GET", cache: "no-store" }).catch(() => {});

function setMode(nextMode) {
    mode = nextMode;
    awaitingCode = false;
    verificationStep.classList.add("hidden");
    newPasswordStep.classList.add("hidden");
    codeInput.required = false;
    newPasswordInput.required = false;
    emailInput.disabled = false;
    passwordInput.disabled = false;
    passwordInput.closest("div").classList.toggle("hidden", mode === "forgot");
    passwordInput.required = mode !== "forgot";
    loginError.classList.add("hidden");

    if (mode === "register") {
        heading.textContent = "Create Account";
        subheading.textContent = "We will email you a code to verify your email";
        passwordInput.placeholder = "Create your password (min 6 characters)";
        submitButton.textContent = "Send verification code";
        toggleRegister.textContent = "Already have an account? Log in";
        toggleForgot.classList.add("hidden");
    } else if (mode === "forgot") {
        heading.textContent = "Forgot Password";
        subheading.textContent = "Enter your email and we will send a reset code";
        submitButton.textContent = "Send reset code";
        toggleRegister.textContent = "Back to log in";
        toggleForgot.classList.add("hidden");
    } else {
        heading.textContent = "Student Login";
        subheading.textContent = "Log in with your email and password";
        passwordInput.placeholder = "Enter your password";
        submitButton.textContent = "Log in";
        toggleRegister.textContent = "New student? Create account";
        toggleForgot.classList.remove("hidden");
    }
}

toggleRegister.addEventListener("click", () => setMode(mode === "login" ? "register" : "login"));
toggleForgot.addEventListener("click", () => setMode("forgot"));

function showCodeStep(email) {
    verificationEmail = email;
    awaitingCode = true;
    verificationStep.classList.remove("hidden");
    codeInput.required = true;
    emailInput.disabled = true;
    passwordInput.disabled = true;
    if (mode === "forgot") {
        newPasswordStep.classList.remove("hidden");
        newPasswordInput.required = true;
        submitButton.textContent = "Reset password";
    } else {
        submitButton.textContent = "Verify and create account";
    }
    codeInput.focus();
}

function finishLogin(data) {
    localStorage.setItem("studentEmail", data.email);
    localStorage.setItem("studentUsername", data.username);
    localStorage.setItem("studentLoggedIn", "true");
    localStorage.setItem("studentAuthToken", data.token);

    // Go back to the page that asked for login (cart, profile,
    // menu...), otherwise the homepage the API suggests.
    const returnPage = sessionStorage.getItem("studentLoginReturn");
    sessionStorage.removeItem("studentLoginReturn");
    window.location.href =
        returnPage && /^[a-z0-9-]+\.html$/i.test(returnPage)
            ? returnPage
            : data.redirect;
}

loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    loginError.classList.add("hidden");
    loginError.textContent = "";

    let url;
    let body;
    if (awaitingCode && mode === "forgot") {
        url = API + "/api/student-reset-password/";
        body = { email: verificationEmail, code: codeInput.value.trim(), new_password: newPasswordInput.value };
    } else if (awaitingCode) {
        url = API + "/api/student-login/verify/";
        body = { email: verificationEmail, code: codeInput.value.trim() };
    } else if (mode === "register") {
        url = API + "/api/student-register/";
        body = { email, password };
    } else if (mode === "forgot") {
        url = API + "/api/student-forgot-password/";
        body = { email };
    } else {
        url = API + "/api/student-login/";
        body = { email, password };
    }

    try {
        const response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body)
        });
        const data = await response.json();

        if (response.ok && data.success) {
            finishLogin(data);
        } else if (response.ok && data.verification_required) {
            showCodeStep(data.email || email);
            if (data.message) {
                loginError.textContent = data.message;
                loginError.classList.remove("hidden");
            }
        } else {
            loginError.textContent = data.error || "Unable to continue";
            if (data.error && data.error.startsWith("A code was sent recently") && mode !== "login") {
                // A previous request already sent a code; let them enter it.
                showCodeStep(email);
            } else if (data.error && data.error.startsWith("Code expired")) {
                setMode(mode);
            }
            loginError.classList.remove("hidden");
        }
    } catch (error) {
        console.error(error);
        loginError.textContent = "Unable to connect to the server. Please try again.";
        loginError.classList.remove("hidden");
    }
});
