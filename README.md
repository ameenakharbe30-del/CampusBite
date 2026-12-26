# CampusBite 

CampusBite is a web-based campus canteen ordering system. Students can browse menus, place orders, and track their status. Canteen staff can manage orders and menu availability.

## Live Application

[ameenakharbe30-del.github.io/CampusBite](https://ameenakharbe30-del.github.io/CampusBite/)


## Screenshots

### Home page
![Home page](00-home.png)

### Choose a canteen
![Canteen selection](01-canteens.png)

### Browse the menu
![Menu](02-menu.png)

### Checkout
![Checkout](03-checkout.png)

### Staff dashboard
![Staff dashboard](04-staff-dashboard.png)

### Menu availability (staff)
![Menu availability](05-menu-availability.png)

## Features

- Student sign-in with email verification codes
- Separate menus for KMES and GM College canteens
- Cart, checkout, order history, and status tracking
- Staff dashboards for order and menu management
- Out-of-stock items remain visible, with ordering disabled
- Optional browser notifications for new orders
- Daily order summaries for staff

## Technology

- **Frontend:** HTML, JavaScript, Tailwind CSS
- **Backend:** Python, Django
- **Database:** SQLite by default; PostgreSQL supported through `DATABASE_URL`
- **Email:** Brevo transactional email API
- **Hosting:** GitHub Pages (frontend) and Render (backend)

## Technical Challenges and Solutions

- **Securing student sign-in:** Added email verification codes with expiration and request limits.
- **Delivering verification emails:** Used Brevo's HTTPS API for production email delivery because SMTP was unavailable on the hosting service.
- **Handling unavailable menu items:** Kept out-of-stock items visible, disabled ordering, and added backend checks to reject unavailable items.
- **Separating staff access:** Restricted staff order and menu operations to the canteen associated with each staff login.

## Author

**Ameena Kharbe**
