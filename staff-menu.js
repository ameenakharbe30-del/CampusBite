const staffMenuEndpoint = "https://campusbite-1as0.onrender.com/api/staff-menu/";
let staffMenuItems = [];
let staffMenuBusy = false;

function escapeStaffMenuText(value) {
    return String(value ?? "").replace(/[&<>\"']/g, function (character) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[character];
    });
}

function renderStaffMenu() {
    const container = document.getElementById("staff-menu-items");
    if (!container) return;
    if (!staffMenuItems.length) {
        container.innerHTML = '<p class="text-sm text-gray-500">No menu items were found for this canteen.</p>';
        return;
    }

    container.innerHTML = staffMenuItems.map(function (item) {
        const available = item.available === true;
        return `
            <article class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 p-4">
                <div class="min-w-0">
                    <h3 class="truncate font-semibold text-gray-900">${escapeStaffMenuText(item.name)}</h3>
                    <p class="mt-1 text-sm text-gray-500">₹${Number(item.price).toFixed(2)}</p>
                    <span class="mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${available ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}">
                        ${available ? "Available" : "Out of stock"}
                    </span>
                </div>
                <button type="button" data-menu-item="${Number(item.id)}" data-next-available="${!available}"
                        class="rounded-lg border px-3 py-2 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-orange-500 ${available ? "border-red-200 text-red-700 hover:bg-red-50" : "border-green-200 text-green-700 hover:bg-green-50"}">
                    ${available ? "Mark out of stock" : "Mark available"}
                </button>
            </article>
        `;
    }).join("");
}

async function loadStaffMenu() {
    const container = document.getElementById("staff-menu-items");
    const message = document.getElementById("staff-menu-message");
    if (!container) return;

    try {
        const response = await fetch(staffMenuEndpoint, {
            headers: { "Authorization": "Bearer " + localStorage.getItem("staffAuthToken") }
        });
        const result = await response.json();
        if (response.status === 401) {
            logoutStaff();
            return;
        }
        if (!response.ok || !Array.isArray(result)) {
            throw new Error(result.error || "Could not load menu items");
        }
        staffMenuItems = result;
        renderStaffMenu();
    } catch (error) {
        console.error("Staff menu load error:", error);
        container.innerHTML = '<p class="text-sm text-red-700">Could not load menu availability. Refresh the page to try again.</p>';
        if (message) message.textContent = error.message;
    }
}

document.addEventListener("click", async function (event) {
    const button = event.target.closest("button[data-menu-item]");
    if (!button || staffMenuBusy) return;

    const message = document.getElementById("staff-menu-message");
    staffMenuBusy = true;
    button.disabled = true;
    button.textContent = "Saving...";
    if (message) message.textContent = "Saving availability...";

    try {
        const response = await fetch(staffMenuEndpoint, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": "Bearer " + localStorage.getItem("staffAuthToken")
            },
            body: JSON.stringify({
                item_id: Number(button.dataset.menuItem),
                available: button.dataset.nextAvailable === "true"
            })
        });
        const result = await response.json();
        if (response.status === 401) {
            logoutStaff();
            return;
        }
        if (!response.ok || !result.success) {
            throw new Error(result.error || "Could not update availability");
        }

        const item = staffMenuItems.find(function (menuItem) {
            return menuItem.id === result.id;
        });
        if (item) item.available = result.available;
        renderStaffMenu();
        if (message) message.textContent = result.available
            ? "Item is available to customers."
            : "Item is now marked out of stock.";
    } catch (error) {
        console.error("Staff menu update error:", error);
        if (message) message.textContent = error.message || "Could not update availability.";
        button.disabled = false;
        button.textContent = button.dataset.nextAvailable === "true"
            ? "Mark available"
            : "Mark out of stock";
    } finally {
        staffMenuBusy = false;
    }
});

loadStaffMenu();
