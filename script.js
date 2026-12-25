// ===============================
// MESSAGE BOX
// ===============================

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>\"']/g, function (character) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[character];
    });
}

function showMessage(message) {
    let box = document.getElementById("message-box");

    if (!box) {
        box = document.createElement("div");
        box.id = "message-box";

        box.className =
            "fixed top-5 right-5 z-50 bg-gray-900 text-white " +
            "px-5 py-3 rounded-xl shadow-lg text-sm font-medium";

        document.body.appendChild(box);
    }

    box.textContent = message;
    box.style.display = "block";

    setTimeout(function () {
        box.style.display = "none";
    }, 3000);
}






// ===============================
// STUDENT LOGIN CHECK
// Browsing home/menus is public; ordering needs a student login.
// ===============================

function isStudentLoggedIn() {
    return localStorage.getItem("studentLoggedIn") === "true" &&
        !!localStorage.getItem("studentEmail") &&
        !!localStorage.getItem("studentAuthToken");
}

function requireStudentLogin() {
    if (isStudentLoggedIn()) {
        return true;
    }
    sessionStorage.setItem(
        "studentLoginReturn",
        window.location.pathname.split("/").pop() || "index.html"
    );
    showMessage("Please login to order.");
    setTimeout(function () {
        window.location.href = "student-login.html";
    }, 700);
    return false;
}

// ===============================
// CART COUNT
// ===============================
// ===============================
// GET STUDENT CART KEY
// ===============================

function getCartKey() {
    const studentEmail = localStorage.getItem("studentEmail");

    if (!studentEmail) {
        return "cart";
    }

    return "cart_" + studentEmail.toLowerCase();
}


// ===============================
// UPDATE CART COUNT
// ===============================

function updateCartCount() {

    const cartKey = getCartKey();

    const cart =
        JSON.parse(localStorage.getItem(cartKey)) || [];

    let count = 0;

    cart.forEach(function (item) {
        count += Number(item.quantity);
    });

    const cartCount =
        document.getElementById("cart-count");

    if (cartCount) {
        cartCount.textContent = count;
    }
}


// ===============================
// ADD TO CART
// ===============================

function addToCart(id, name, price, canteen) {

    if (!requireStudentLogin()) {
        return;
    }

    const cartKey = getCartKey();

    let cart =
        JSON.parse(localStorage.getItem(cartKey)) || [];


    // Only one canteen per order
    if (
        cart.length > 0 &&
        cart[0].canteen !== canteen
    ) {
        showMessage(
            "You can only order from one canteen at a time."
        );
        return;
    }


    const existingItem =
        cart.find(function (item) {
            return item.id === id;
        });


    if (existingItem) {

        existingItem.quantity++;

    } else {

        cart.push({
            id: id,
            name: name,
            price: Number(price),
            quantity: 1,
            canteen: canteen
        });

    }


    localStorage.setItem(
        cartKey,
        JSON.stringify(cart)
    );


    updateCartCount();

    showMessage(name + " added to cart");
}


// ===============================
// SHOW CART
// ===============================

function showCart() {

    const cartKey = getCartKey();

    let cart =
        JSON.parse(localStorage.getItem(cartKey)) || [];


    const items =
        document.getElementById("cart-items");

    const total =
        document.getElementById("total");

    const subtotal =
        document.getElementById("subtotal");

    const count =
        document.getElementById("item-count");

    const cartCanteen =
        document.getElementById("cart-canteen");


    if (!items) {
        return;
    }


    // Remove invalid items
    cart = cart.filter(function (item) {

        return (
            item.name &&
            item.price !== undefined &&
            item.quantity > 0
        );

    });


    localStorage.setItem(
        cartKey,
        JSON.stringify(cart)
    );


    // =========================
    // EMPTY CART
    // =========================

    if (cart.length === 0) {

        items.innerHTML = `
            <div class="bg-white border border-gray-200
                        rounded-2xl p-10 text-center">

                <div class="text-4xl mb-4">🛒</div>

                <h2 class="text-xl font-semibold text-gray-900">
                    Your cart is empty
                </h2>

                <p class="text-gray-500 mt-2">
                    Add some delicious food to get started.
                </p>

                <a href="index.html"
                   class="inline-block mt-5 bg-orange-500
                          hover:bg-orange-600 text-white
                          font-semibold px-6 py-3 rounded-xl">
                    Order Food
                </a>

            </div>
        `;


        if (total) {
            total.textContent = "0";
        }

        if (subtotal) {
            subtotal.textContent = "0";
        }

        if (count) {
            count.textContent = "0 items";
        }

        if (cartCanteen) {
            cartCanteen.textContent = "Canteen: -";
        }


        updateCartCount();

        return;
    }


    // =========================
    // CANTEEN
    // =========================

    if (cartCanteen) {

        cartCanteen.textContent =
            "Canteen: " + cart[0].canteen;

    }


    items.innerHTML = "";

    let amount = 0;
    let itemCount = 0;


    // =========================
    // ITEMS
    // =========================

    cart.forEach(function (item, index) {

        const itemTotal =
            Number(item.price) *
            Number(item.quantity);


        amount += itemTotal;

        itemCount += Number(item.quantity);


        items.innerHTML += `
            <div class="bg-white border border-gray-200
                        rounded-2xl p-5 shadow-sm
                        flex flex-col sm:flex-row
                        sm:items-center
                        sm:justify-between gap-5">

                <div>

                    <h3 class="text-lg font-semibold text-gray-900">
                        ${escapeHTML(item.name)}
                    </h3>

                    <p class="text-sm text-gray-500 mt-1">
                        ₹${Number(item.price).toFixed(2)} each
                    </p>

                </div>


                <div class="flex items-center gap-4">

                    <div class="flex items-center
                                border border-gray-300
                                rounded-xl overflow-hidden">

                        <button
                            onclick="minus(${index})"
                            class="px-4 py-2 text-lg
                                   hover:bg-gray-100">
                            −
                        </button>

                        <span class="px-4 font-semibold">
                            ${item.quantity}
                        </span>

                        <button
                            onclick="plus(${index})"
                            class="px-4 py-2 text-lg
                                   hover:bg-gray-100">
                            +
                        </button>

                    </div>


                    <span class="font-bold text-gray-900">
                        ₹${itemTotal.toFixed(2)}
                    </span>


                    <button
                        onclick="removeItem(${index})"
                        class="text-red-500 hover:text-red-600
                               text-sm font-medium">
                        Remove
                    </button>

                </div>

            </div>
        `;

    });


    if (subtotal) {
        subtotal.textContent =
            amount.toFixed(2);
    }

    if (total) {
        total.textContent =
            amount.toFixed(2);
    }

    if (count) {
        count.textContent =
            itemCount + " items";
    }


    updateCartCount();
}


// ===============================
// PLUS
// ===============================

function plus(index) {

    const cartKey = getCartKey();

    let cart =
        JSON.parse(localStorage.getItem(cartKey)) || [];


    if (!cart[index]) {
        return;
    }


    cart[index].quantity++;


    localStorage.setItem(
        cartKey,
        JSON.stringify(cart)
    );


    updateCartCount();

    showCart();
}


// ===============================
// MINUS
// ===============================

function minus(index) {

    const cartKey = getCartKey();

    let cart =
        JSON.parse(localStorage.getItem(cartKey)) || [];


    if (!cart[index]) {
        return;
    }


    cart[index].quantity--;


    if (cart[index].quantity <= 0) {
        cart.splice(index, 1);
    }


    localStorage.setItem(
        cartKey,
        JSON.stringify(cart)
    );


    updateCartCount();

    showCart();
}


// ===============================
// REMOVE ITEM
// ===============================

function removeItem(index) {

    const cartKey = getCartKey();

    let cart =
        JSON.parse(localStorage.getItem(cartKey)) || [];


    if (!cart[index]) {
        return;
    }


    cart.splice(index, 1);


    localStorage.setItem(
        cartKey,
        JSON.stringify(cart)
    );


    updateCartCount();

    showCart();
}


// ===============================
// CLEAR CART
// ===============================

function clearCart() {

    const cartKey = getCartKey();

    localStorage.removeItem(cartKey);


    updateCartCount();

    showCart();


    showMessage(
        "Cart cleared successfully"
    );
}


// ===============================
// GO TO CHECKOUT
// ===============================

function goToCheckout() {
    const studentEmail = localStorage.getItem("studentEmail");

    if (!studentEmail) {
        showMessage("Please login before checkout.");
        return;
    }

    const cartKey = getCartKey();

    const cart =
        JSON.parse(localStorage.getItem(cartKey)) || [];

    if (cart.length === 0) {
        showMessage("Your cart is empty.");
        return;
    }

    window.location.href = "checkout.html";
}





// ===============================
// SHOW CHECKOUT
// ===============================

function showCheckout() {

    // Get the logged-in student's cart
    const cartKey = getCartKey();

    const cart =
        JSON.parse(localStorage.getItem(cartKey)) || [];

    const items =
        document.getElementById("checkout-items");

    const total =
        document.getElementById("checkout-total");

    const finalTotal =
        document.getElementById("final-total");
    const locationSelect = document.getElementById("location");
    const destinationWrap = document.getElementById("delivery-destination-wrap");
    const serviceFeeDisplay = document.getElementById("service-fee");
    if (!items) {
        return;
    }

    function updateCheckoutFee() {
        const fee = locationSelect && locationSelect.value === "delivery" ? 10 : 0;
        if (destinationWrap) destinationWrap.classList.toggle("hidden", fee === 0);
        if (serviceFeeDisplay) serviceFeeDisplay.textContent = fee.toFixed(2);
        const subtotal = Number(total ? total.textContent : 0) || 0;
        if (finalTotal) finalTotal.textContent = (subtotal + fee).toFixed(2);
    }

    if (locationSelect && !locationSelect.dataset.feeHandlerAttached) {
        locationSelect.addEventListener("change", updateCheckoutFee);
        locationSelect.dataset.feeHandlerAttached = "true";
    }

    items.innerHTML = "";

    let amount = 0;

    if (cart.length === 0) {

        items.innerHTML = `
            <div class="text-center py-8">
                <p class="text-gray-500">
                    Your cart is empty.
                </p>

                <a href="index.html"
                   class="inline-block mt-4
                          bg-orange-500 hover:bg-orange-600
                          text-white font-semibold
                          px-5 py-2 rounded-xl">
                    Order Food
                </a>
            </div>
        `;

        if (total) {
            total.textContent = "0";
        }

        if (finalTotal) {
            finalTotal.textContent = "0";
        }
        updateCheckoutFee();

        return;
    }

    cart.forEach(function (item) {

        const itemTotal =
            Number(item.price) *
            Number(item.quantity);

        amount += itemTotal;

        items.innerHTML += `
            <div class="flex items-center
                        justify-between py-3
                        border-b border-gray-100">

                <span class="text-gray-700">
                    ${escapeHTML(item.name)} × ${item.quantity}
                </span>

                <span class="font-semibold text-gray-900">
                    ₹${itemTotal.toFixed(2)}
                </span>

            </div>
        `;
    });

    if (total) {
        total.textContent =
            amount.toFixed(2);
    }

    updateCheckoutFee();
}

// ===============================
// PLACE ORDER
// ===============================

let orderSubmissionInProgress = false;

async function placeOrder() {

    const name = document.getElementById("name");
    const phone = document.getElementById("phone");
    const location = document.getElementById("location");
    const destination = document.getElementById("delivery-destination");

    const payment = document.querySelector(
        'input[name="payment"]:checked'
    );

    // Check fields
    if (!name || !phone || !location) {
        return;
    }

    if (name.value.trim() === "" || phone.value.trim() === "" || location.value === "") {
        showMessage("Please fill all the details.");
        return;
    }

    if (location.value === "delivery" && (!destination || !destination.value.trim())) {
        showMessage("Please enter your classroom or delivery location.");
        return;
    }

    // Check payment
    if (!payment) {
        showMessage("Please select a payment method.");
        return;
    }

    if (payment.value === "UPI") {
        showMessage("Verified UPI checkout is not configured yet. Please choose Pay at Canteen.");
        return;
    }

    // Get logged-in student's email
    const studentEmail =
        localStorage.getItem("studentEmail");
    const studentAuthToken =
        localStorage.getItem("studentAuthToken");

    if (!studentEmail || !studentAuthToken) {
        showMessage(
            "Your sign-in session is missing or expired. Please log in again."
        );
        return;
    }

    // Student-specific cart
    const cartKey =
        "cart_" + studentEmail.toLowerCase();

    const cart =
        JSON.parse(
            localStorage.getItem(cartKey)
        ) || [];

    // Check cart
    if (cart.length === 0) {
        showMessage("Your cart is empty.");
        return;
    }

    // Get canteen
    const canteen =
        cart[0].canteen;

    const orderLocation = location.value === "canteen"
        ? "Canteen (student sitting in canteen)"
        : "Delivery: " + destination.value.trim();

    // Order data
    const orderData = {

        name:
            name.value.trim(),

        phone:
            phone.value.trim(),

        location: orderLocation,

        payment:
            payment.value,

        canteen:
            canteen,

        student_email:
            studentEmail,

        items:
            cart.map(function (item) {

                return {
                    id: item.id,
                    quantity: item.quantity
                };

            })
    };

    if (orderSubmissionInProgress) return;
    orderSubmissionInProgress = true;
    const submitButton = document.getElementById("place-order-button");
    if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = "Sending order…";
        submitButton.classList.add("opacity-60", "cursor-not-allowed");
    }

    console.log(
        "Sending to Django:",
        orderData
    );

    try {

        const response =
            await fetch(
                "https://campusbite-1as0.onrender.com/api/create-order/",
                {
                    method: "POST",

                    headers: {
                        "Content-Type":
                            "application/json",
                        "Authorization": "Bearer " + localStorage.getItem("studentAuthToken")
                    },

                    body:
                        JSON.stringify(orderData)
                }
            );

        const responseText = await response.text();
        let result;
        try {
            result = JSON.parse(responseText);
        } catch (parseError) {
            throw new Error("The order server returned an unexpected response (HTTP " + response.status + ").");
        }

        console.log(
            "Django response:",
            result
        );

        if (!response.ok) {

            showMessage(
                result.error ||
                "Failed to place order."
            );

            return;
        }

        // Save frontend order
        const order = {

            orderId:
                "#" + result.order_id,

            name:
                name.value.trim(),

            phone:
                phone.value.trim(),

            studentEmail:
                studentEmail,

            location:
                orderLocation,

            payment:
                payment.value,

            canteen:
                canteen,

            items:
                cart,

            total:
                result.total,

            serviceFee:
                result.service_fee,

            status:
                result.status,

            date:
                new Date().toLocaleString()
        };

        localStorage.setItem(
            "lastOrder",
            JSON.stringify(order)
        );

        // Save phone
        localStorage.setItem(
            "customerPhone",
            phone.value.trim()
        );

        // Clear THIS student's cart
        localStorage.removeItem(cartKey);

        updateCartCount();

        // Go to order details
        window.location.href =
            "order-details.html";

    } catch (error) {

        console.error(
            "Connection error:",
            error
        );

        showMessage(
            "Could not confirm your order. Check My Orders before trying again to avoid a duplicate."
        );
    } finally {
        orderSubmissionInProgress = false;
        if (submitButton) {
            submitButton.disabled = false;
            submitButton.textContent = "Place Order";
            submitButton.classList.remove("opacity-60", "cursor-not-allowed");
        }
    }
}





// ===============================
// SHOW ORDER ID
// ===============================
// ===============================
// SHOW ORDER DETAILS
// ===============================

function showOrderDetails() {
    const container = document.getElementById("order-items");

    if (!container) {
        return;
    }

    const lastOrder = JSON.parse(
        localStorage.getItem("lastOrder")
    );

    if (!lastOrder) {
        container.innerHTML = `
            <div class="text-center py-10">
                <p class="text-gray-500">
                    No order details available.
                </p>
            </div>
        `;
        return;
    }

    const items = lastOrder.items || [];

    let itemsHTML = "";

    items.forEach(function (item) {
        const itemTotal =
            Number(item.price) * Number(item.quantity);

        itemsHTML += `
            <div class="flex justify-between items-center py-3 border-b border-gray-100">
                <div>
                    <p class="font-medium text-gray-900">
                        ${escapeHTML(item.name)}
                    </p>

                    <p class="text-sm text-gray-500">
                        Quantity: ${item.quantity}
                    </p>
                </div>

                <p class="font-semibold text-gray-900">
                    ₹${itemTotal.toFixed(2)}
                </p>
            </div>
        `;
    });

    container.innerHTML = itemsHTML;

    const orderId = document.getElementById("order-id");
    const orderStatus = document.getElementById("order-status");
    const orderTotal = document.getElementById("order-total");

    if (orderId) {
        orderId.textContent =
            lastOrder.orderId || "";
    }

    if (orderStatus) {
        orderStatus.textContent =
            lastOrder.status || "Order Placed";
    }

    if (orderTotal) {
        orderTotal.textContent =
            `₹${Number(lastOrder.total).toFixed(2)}`;
    }
}
// ===============================
// SHOW MY ORDERS
// ===============================

async function showOrders() {
    const list = document.getElementById("orders-list");

    if (!list) {
        return;
    }

    const studentEmail = localStorage.getItem("studentEmail");

    // Student is not logged in
    if (!studentEmail) {
        list.innerHTML = `
            <div class="bg-white border border-gray-200 rounded-2xl p-10 text-center shadow-sm">
                <div class="text-4xl mb-4">🔐</div>

                <h2 class="text-2xl font-bold text-gray-900 mb-2">
                    Please Login
                </h2>

                <p class="text-gray-500 mb-6">
                    Login to view your orders.
                </p>

                <a href="student-login.html"
                   class="inline-block bg-orange-500 hover:bg-orange-600 text-white font-semibold px-6 py-3 rounded-xl">
                    Student Login
                </a>
            </div>
        `;

        return;
    }

    try {
        const response = await fetch(
            "https://campusbite-1as0.onrender.com/api/my-orders/",
            { headers: { "Authorization": "Bearer " + localStorage.getItem("studentAuthToken") } }
        );

        const orders = await response.json();

        if (!response.ok) {
            throw new Error(
                orders.error || "Could not load orders"
            );
        }

        // No orders
        if (!Array.isArray(orders) || orders.length === 0) {
            list.innerHTML = `
                <div class="bg-white border border-gray-200 rounded-2xl p-10 text-center shadow-sm">
                    <div class="text-4xl mb-4">📋</div>

                    <h2 class="text-2xl font-bold text-gray-900 mb-2">
                        No orders yet
                    </h2>

                    <p class="text-gray-500 mb-6">
                        Your placed orders will appear here.
                    </p>

                    <a href="index.html"
                       class="inline-block bg-orange-500 hover:bg-orange-600 text-white font-semibold px-6 py-3 rounded-xl">
                        Order Food
                    </a>
                </div>
            `;

            return;
        }

        list.innerHTML = "";

        orders.forEach(function (order) {
            let itemsHTML = "";

            if (order.items && order.items.length > 0) {
                order.items.forEach(function (item) {
                    const itemTotal =
                        Number(item.price) * Number(item.quantity);

                    itemsHTML += `
                        <div class="flex justify-between items-center py-2 border-b border-gray-100">
                            <span class="text-gray-700">
                                ${escapeHTML(item.name)} × ${item.quantity}
                            </span>

                            <span class="font-medium text-gray-900">
                                ₹${itemTotal.toFixed(2)}
                            </span>
                        </div>
                    `;
                });
            }

            list.innerHTML += `
                <div class="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">

                    <div class="px-6 py-5 bg-gray-50 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">

                        <div>
                            <span class="text-xs uppercase tracking-wide text-gray-400">
                                Order ID
                            </span>

                            <h2 class="text-xl font-bold text-gray-900">
                                #${order.id}
                            </h2>
                        </div>

                        <span class="inline-block bg-orange-100 text-orange-700 px-3 py-1 rounded-full text-sm font-semibold">
                            ${escapeHTML(order.status)}
                        </span>

                    </div>

                    <div class="p-6">

                        <div class="mb-5">
                            <span class="text-xs uppercase tracking-wide text-gray-400">
                                Canteen
                            </span>

                            <p class="font-semibold text-gray-900 mt-1">
                                ${escapeHTML(order.canteen)}
                            </p>
                        </div>

                        <div class="mb-5">
                            <span class="text-xs uppercase tracking-wide text-gray-400">
                                Order Date
                            </span>

                            <p class="text-gray-700 mt-1">
                                ${escapeHTML(order.created_at)}
                            </p>
                        </div>

                        <h3 class="text-lg font-semibold text-gray-900 mb-2">
                            Items
                        </h3>

                        <div>
                            ${itemsHTML}
                        </div>

                    </div>

                    <div class="px-6 py-5 bg-gray-50 border-t border-gray-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">

                        <div>
                            <span class="text-xs uppercase tracking-wide text-gray-400">
                                Total
                            </span>

                            <p class="text-2xl font-bold text-orange-600">
                                ₹${Number(order.total).toFixed(2)}
                            </p>
                        </div>

                        <a href="order-details.html"
                           class="text-orange-600 font-semibold hover:text-orange-700">
                            View Details →
                        </a>

                    </div>

                </div>
            `;
        });

    } catch (error) {
        console.error("Orders loading error:", error);

        list.innerHTML = `
            <div class="bg-white border border-red-200 rounded-2xl p-10 text-center shadow-sm">

                <div class="text-4xl mb-4">⚠️</div>

                <h2 class="text-2xl font-bold text-gray-900 mb-2">
                    Unable to load orders
                </h2>

                <p class="text-gray-500">
                    ${escapeHTML(error.message)}
                </p>

            </div>
        `;
    }
}


// ===============================
// RUN PAGE FUNCTIONS
// ===============================

updateCartCount();
showCart();
showCheckout();

if (document.getElementById("order-items")) {
    showOrderDetails();
}

if (document.getElementById("orders-list")) {
    showOrders();
}
