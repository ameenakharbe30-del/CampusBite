function logoutStaff() {

    localStorage.removeItem("staffCanteen");
localStorage.removeItem("staffAuthToken");

    window.location.href = "staff-login.html";

}
