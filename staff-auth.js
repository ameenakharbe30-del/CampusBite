// ===============================
// STAFF DASHBOARD PROTECTION
// ===============================

const loggedCanteen =
    localStorage.getItem("staffCanteen");
const staffAuthToken =
    localStorage.getItem("staffAuthToken");

const currentPage = window.location.pathname.split("/").pop().toLowerCase();
const requiredCanteen = currentPage.startsWith("gm-worker")
    ? "GM College Canteen"
    : currentPage.startsWith("worker")
        ? "KMES Canteen"
        : null;


// No login
if (!loggedCanteen || !staffAuthToken || (requiredCanteen && loggedCanteen !== requiredCanteen)) {

    window.location.href = "staff-login.html";

}
