(function () {
    const API_URL = "https://campusbite-1as0.onrender.com/api/staff-sales-summary/";
    let requestPending = false;

    async function refreshDailySalesSummary() {
        if (requestPending) return;
        requestPending = true;
        const message = document.getElementById("sales-summary-message");

        try {
            const response = await fetch(API_URL, {
                headers: {
                    Authorization: "Bearer " + (localStorage.getItem("staffAuthToken") || "")
                }
            });
            const data = await response.json();

            if (response.status === 401) {
                logoutStaff();
                return;
            }
            if (!response.ok) throw new Error(data.error || "Could not load today's sales summary");

            document.getElementById("sales-order-value").textContent =
                new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(data.order_value || 0);
            document.getElementById("sales-orders-count").textContent = data.orders_count;
            document.getElementById("sales-completed-count").textContent = data.completed_count;
            document.getElementById("sales-pending-count").textContent = data.pending_count;
            document.getElementById("sales-cancelled-count").textContent = data.cancelled_count;
            document.getElementById("sales-summary-date").textContent = new Date(data.date + "T00:00:00+05:30").toLocaleDateString("en-IN", {
                day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata"
            });
            if (message) message.textContent = "Updated " + new Date().toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" });
        } catch (error) {
            console.error("Daily sales summary error:", error);
            if (message) message.textContent = "Could not load today’s summary. It will retry automatically.";
        } finally {
            requestPending = false;
        }
    }

    refreshDailySalesSummary();
    window.setInterval(refreshDailySalesSummary, 60000);
})();
