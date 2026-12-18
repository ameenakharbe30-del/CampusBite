async function enableStaffNotifications() {
    if (!("Notification" in window)) {
        alert("This browser does not support desktop notifications.");
        return;
    }

    const permission = await Notification.requestPermission();
    if (permission === "granted") {
        new Notification("CampusBite staff alerts enabled", {
            body: "You will be notified when a new order arrives while this dashboard is open."
        });
        return;
    }

    alert("Notifications are blocked. Allow them for this site in your browser settings.");
}

function notifyStaffNewOrder(order) {
    if (!("Notification" in window) || Notification.permission !== "granted") {
        return;
    }

    const notification = new Notification("New CampusBite order #" + order.id, {
        body: "A new order has arrived. Open the staff dashboard to review it.",
        tag: "campusbite-order-" + order.id
    });

    notification.onclick = function () {
        window.focus();
        notification.close();
    };
}
