let staffHomePreviousIds = [];
let staffHomeFirstLoad = true;
let staffHomeRequestPending = false;

function showStaffHomeAlert(message) {
    const banner = document.getElementById("staff-home-alert");
    const text = document.getElementById("staff-home-alert-text");
    if (!banner || !text) return;

    text.textContent = message;
    banner.classList.remove("hidden");
    window.setTimeout(function () {
        banner.classList.add("hidden");
    }, 7000);
}

async function refreshStaffHome() {
    if (staffHomeRequestPending) return;
    staffHomeRequestPending = true;

    try {
        const canteen = localStorage.getItem("staffCanteen");
        const response = await fetch(
            "https://campusbite-1as0.onrender.com/api/worker-orders/?canteen=" + encodeURIComponent(canteen || ""),
            { headers: { "Authorization": "Bearer " + localStorage.getItem("staffAuthToken") } }
        );
        const orders = await response.json();

        if (response.status === 401) {
            logoutStaff();
            return;
        }
        if (!response.ok || !Array.isArray(orders)) {
            throw new Error(orders.error || "Could not load order summary");
        }

        const counts = {
            "Order Placed": 0,
            Preparing: 0,
            Ready: 0,
            Completed: 0
        };
        orders.forEach(function (order) {
            if (Object.prototype.hasOwnProperty.call(counts, order.status)) {
                counts[order.status] += 1;
            }
        });

        document.getElementById("count-new").textContent = counts["Order Placed"];
        document.getElementById("count-preparing").textContent = counts.Preparing;
        document.getElementById("count-ready").textContent = counts.Ready;
        document.getElementById("count-completed").textContent = counts.Completed;

        if (!staffHomeFirstLoad) {
            orders.forEach(function (order) {
                if (!staffHomePreviousIds.includes(order.id) && order.status === "Order Placed") {
                    showStaffHomeAlert("New order received: #" + order.id);
                    notifyStaffNewOrder(order);
                }
            });
        }
        staffHomePreviousIds = orders.map(function (order) { return order.id; });
        staffHomeFirstLoad = false;

        const updated = document.getElementById("orders-updated");
        if (updated) {
            updated.textContent = "Updated " + new Date().toLocaleTimeString();
        }
    } catch (error) {
        console.error("Staff dashboard summary error:", error);
        const updated = document.getElementById("orders-updated");
        if (updated) updated.textContent = "Could not refresh order counts";
    } finally {
        staffHomeRequestPending = false;
    }
}

refreshStaffHome();
window.setInterval(refreshStaffHome, 10000);
