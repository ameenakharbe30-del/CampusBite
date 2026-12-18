// ===============================
// STAFF DASHBOARD PROTECTION
// ===============================

const loggedCanteen =
    localStorage.getItem("staffCanteen");
const staffAuthToken =
    localStorage.getItem("staffAuthToken");


// No login
if (!loggedCanteen || !staffAuthToken) {

    window.location.href = "staff-login.html";

}
