const studentLoggedIn = localStorage.getItem("studentLoggedIn");
const studentEmail = localStorage.getItem("studentEmail");
const studentAuthToken = localStorage.getItem("studentAuthToken");

if (studentLoggedIn !== "true" || !studentEmail || !studentAuthToken) {
    // Remember where the student was headed (cart, profile, orders...)
    // so login can send them straight there afterwards.
    sessionStorage.setItem(
        "studentLoginReturn",
        window.location.pathname.split("/").pop() || "index.html"
    );
    window.location.href = "student-login.html";
}
