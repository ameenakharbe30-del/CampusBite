const studentLoggedIn = localStorage.getItem("studentLoggedIn");
const studentEmail = localStorage.getItem("studentEmail");
const studentAuthToken = localStorage.getItem("studentAuthToken");

if (studentLoggedIn !== "true" || !studentEmail || !studentAuthToken) {
    window.location.href = "student-login.html";
}
