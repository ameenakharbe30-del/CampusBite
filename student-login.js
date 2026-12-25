const loginForm = document.getElementById("student-login-form");
const loginError = document.getElementById("login-error");
const verificationStep = document.getElementById("verification-step");
let verificationEmail = "";
let awaitingCode = false;

// Wake the hosted API while the student fills in the form. Free hosted
// instances may be suspended after inactivity, which otherwise adds the
// cold-start delay to the login button click.
fetch("https://campusbite-1as0.onrender.com/", { method: "GET", cache: "no-store" })
    .catch(() => {});

loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const email = document.getElementById("student-email").value.trim();
    const password = document.getElementById("password").value;

    loginError.classList.add("hidden");
    loginError.textContent = "";

    try {
        const response = await fetch(
            awaitingCode ? "https://campusbite-1as0.onrender.com/api/student-login/verify/" : "https://campusbite-1as0.onrender.com/api/student-login/",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    email: awaitingCode ? verificationEmail : email,
                    ...(awaitingCode ? { code: document.getElementById("verification-code").value.trim() } : { password })
                })
            }
        );

        const data = await response.json();

        if (response.ok && data.verification_required) {
            verificationEmail = data.email;
            awaitingCode = true;
            verificationStep.classList.remove("hidden");
            document.getElementById("verification-code").required = true;
            document.getElementById("password").disabled = true;
            document.getElementById("student-email").disabled = true;
            loginForm.querySelector('button[type="submit"]').textContent = "Verify and continue";
            document.getElementById("verification-code").focus();
        } else if (response.ok && data.success) {

            // Save logged-in student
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

        } else {

            loginError.textContent =
                data.error || "Unable to login";

            if (data.error && data.error.startsWith("A code was sent recently")) {
                // A previous request already sent a code; keep the user on
                // the verification step so they can enter that existing code.
                verificationEmail = email;
                awaitingCode = true;
                verificationStep.classList.remove("hidden");
                const codeInput = document.getElementById("verification-code");
                codeInput.required = true;
                codeInput.focus();
                document.getElementById("password").disabled = true;
                document.getElementById("student-email").disabled = true;
                loginForm.querySelector('button[type="submit"]').textContent = "Verify and continue";
            } else if (data.error && data.error.startsWith("Code expired")) {
                awaitingCode = false;
                verificationStep.classList.add("hidden");
                document.getElementById("verification-code").required = false;
                document.getElementById("password").disabled = false;
                document.getElementById("student-email").disabled = false;
                loginForm.querySelector('button[type="submit"]').textContent = "Send verification code";
            }

            loginError.classList.remove("hidden");
        }

    } catch (error) {

        console.error(error);

        loginError.textContent =
            "Unable to connect to the server. Please try again.";

        loginError.classList.remove("hidden");
    }
});
