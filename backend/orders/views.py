import json
import html
import logging
import secrets
import urllib.error
import urllib.request
from datetime import datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.db import transaction
from django.db.models import Sum
from django.core.validators import validate_email
from django.core.exceptions import ValidationError
from django.core.mail import send_mail
from django.utils import timezone
from django.contrib.auth.hashers import make_password
from django.core import signing
from django.conf import settings

from .models import Canteen, MenuItem, Order, OrderItem, EmailLoginChallenge

logger = logging.getLogger(__name__)

AUTH_TOKEN_MAX_AGE = 30 * 24 * 60 * 60


def _issue_auth_token(payload):
    return signing.dumps(payload, salt="campusbite.auth")


def _auth_payload(request):
    authorization = request.headers.get("Authorization", "")
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token:
        return None
    try:
        payload = signing.loads(token, salt="campusbite.auth", max_age=AUTH_TOKEN_MAX_AGE)
    except signing.BadSignature:
        return None
    return payload if isinstance(payload, dict) else None


def _send_student_login_code(email, code):
    """Use Brevo over HTTPS when configured; otherwise use Django SMTP."""
    from django.conf import settings

    subject = "Your CampusBite verification code"
    message = (
        f"Your CampusBite sign-in code is {code}. It expires in 10 minutes. "
        "If you did not request it, you can ignore this email."
    )
    safe_code = html.escape(str(code))
    html_message = f"""\
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f5f9;font-family:Arial,Helvetica,sans-serif;color:#172033;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">Your CampusBite sign-in code expires in 10 minutes.</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f3f5f9;padding:32px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background:#ffffff;border:1px solid #e5e8ef;border-radius:18px;overflow:hidden;">
        <tr><td style="height:7px;background:#ff6200;font-size:0;line-height:0;">&nbsp;</td></tr>
        <tr><td style="padding:30px 34px 12px;">
          <div style="font-size:23px;font-weight:800;letter-spacing:-0.5px;color:#111827;">Campus<span style="color:#ff6200;">Bite</span></div>
          <div style="margin-top:25px;font-size:11px;font-weight:700;letter-spacing:1.8px;color:#ff6200;">ACCOUNT SECURITY</div>
          <h1 style="margin:9px 0 8px;font-size:27px;line-height:1.25;color:#172033;">Verify your email</h1>
          <p style="margin:0;font-size:15px;line-height:1.6;color:#5d687b;">Use this one-time code to securely sign in to your CampusBite account.</p>
        </td></tr>
        <tr><td style="padding:20px 34px 8px;">
          <div style="padding:22px 18px;background:#fff7f1;border:1px solid #ffe1cd;border-radius:14px;text-align:center;">
            <div style="font-size:11px;font-weight:700;letter-spacing:1.5px;color:#8a5b42;">YOUR VERIFICATION CODE</div>
            <div style="margin-top:12px;font-size:36px;line-height:1.2;font-weight:800;letter-spacing:9px;color:#f45100;">{safe_code}</div>
          </div>
        </td></tr>
        <tr><td style="padding:16px 34px 0;">
          <p style="margin:0;font-size:14px;line-height:1.6;color:#5d687b;">This code expires in <strong style="color:#172033;">10 minutes</strong>. For your security, never share it with anyone.</p>
        </td></tr>
        <tr><td style="padding:22px 34px 30px;">
          <div style="padding:14px 16px;background:#f7f8fb;border-radius:10px;font-size:13px;line-height:1.6;color:#667085;">If you did not request this code, you can safely ignore this email. Your account remains secure.</div>
          <p style="margin:22px 0 0;font-size:12px;color:#98a1b2;">CampusBite &middot; KMES Campus Canteen</p>
        </td></tr>
      </table>
      <p style="max-width:560px;margin:16px 0 0;font-size:11px;line-height:1.5;color:#98a1b2;text-align:center;">This is an automated security email. Please do not reply.</p>
    </td></tr>
  </table>
</body>
</html>"""
    api_key = getattr(settings, "BREVO_API_KEY", "")
    if api_key:
        if not settings.DEFAULT_FROM_EMAIL:
            raise RuntimeError("DEFAULT_FROM_EMAIL must be a verified Brevo sender")
        payload = json.dumps({
            "sender": {"name": "CampusBite", "email": settings.DEFAULT_FROM_EMAIL},
            "to": [{"email": email}],
            "subject": subject,
            "textContent": message,
            "htmlContent": html_message,
        }).encode("utf-8")
        request = urllib.request.Request(
            "https://api.brevo.com/v3/smtp/email",
            data=payload,
            headers={
                "accept": "application/json",
                "api-key": api_key,
                "content-type": "application/json",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=12) as response:
                if response.status < 200 or response.status >= 300:
                    raise RuntimeError(f"Brevo returned HTTP {response.status}")
        except urllib.error.HTTPError as exc:
            logger.error("Brevo email API returned HTTP %s: %s", exc.code, exc.read(1000).decode("utf-8", "replace"))
            raise
        return

    if settings.DEBUG:
        send_mail(subject, message, None, [email], html_message=html_message, fail_silently=False)
        return
    raise RuntimeError("BREVO_API_KEY is required to send email in production")


def _json_body(request):
    """Parse a bounded JSON request and reject malformed/non-object payloads."""
    if len(request.body) > 64 * 1024:
        raise ValueError("Request body is too large")
    try:
        payload = json.loads(request.body or b"{}")
    except (json.JSONDecodeError, UnicodeDecodeError):
        raise ValueError("Invalid JSON")
    if not isinstance(payload, dict):
        raise ValueError("JSON body must be an object")
    return payload


def kmes_menu(request):

    try:
        canteen = Canteen.objects.get(name="KMES Canteen")

        menu_items = canteen.menu_items.all()

        data = []

        for item in menu_items:

            data.append({
                "id": item.id,
                "name": item.name,
                "price": float(item.price),
                "canteen": canteen.name,
                "available": item.available,
            })

        return JsonResponse(data, safe=False)

    except Canteen.DoesNotExist:

        return JsonResponse(
            {"error": "KMES Canteen not found"},
            status=404
        )




def gm_menu(request):

    try:

        canteen = Canteen.objects.get(
            name="GM College Canteen"
        )

        menu_items = canteen.menu_items.all()

        data = []

        for item in menu_items:

            data.append({

                "id": item.id,

                "name": item.name,

                "price": float(item.price),

                "canteen": canteen.name,

                "available": item.available,

            })

        return JsonResponse(
            data,
            safe=False
        )


    except Canteen.DoesNotExist:

        return JsonResponse(
            {
                "error":
                "GM College Canteen not found"
            },
            status=404
        )






@csrf_exempt
def create_order(request):

    if request.method != "POST":

        return JsonResponse(
            {"error": "Only POST requests are allowed"},
            status=405
        )

    try:

        data = _json_body(request)

        name = data.get("name")
        phone = data.get("phone")
        auth = _auth_payload(request)
        if not auth or auth.get("role") != "student" or not auth.get("email"):
            return JsonResponse({"error": "Please sign in to place an order"}, status=401)
        student_email = auth["email"]
        location = data.get("location")
        payment = data.get("payment")
        canteen_name = data.get("canteen")
        items = data.get("items", [])


        # Check required details

        if not all(isinstance(value, str) for value in (name, phone, location)) or not name.strip() or not phone.strip() or not location.strip():

            return JsonResponse(
                {"error": "Please fill all details"},
                status=400
            )


        if payment not in dict(Order.PAYMENT_CHOICES):

            return JsonResponse(
                {"error": "Please select payment method"},
                status=400
            )

        if payment == "UPI":
            return JsonResponse(
                {"error": "Verified UPI checkout is not configured"},
                status=400
            )


        if not isinstance(items, list) or not items or len(items) > 50:

            return JsonResponse(
                {"error": "Cart is empty"},
                status=400
            )


        # Find canteen

        if not isinstance(canteen_name, str):
            return JsonResponse({"error": "Canteen is required"}, status=400)
        canteen = Canteen.objects.get(name=canteen_name)

        # Validate the complete cart before writing anything. Prices always come
        # from the server and every item must belong to the selected canteen.
        quantities = {}
        for item in items:
            if not isinstance(item, dict):
                return JsonResponse({"error": "Invalid cart item"}, status=400)
            try:
                item_id = int(item.get("id"))
                quantity = int(item.get("quantity"))
            except (TypeError, ValueError):
                return JsonResponse({"error": "Invalid item or quantity"}, status=400)
            if item_id <= 0 or quantity < 1 or quantity > 99:
                return JsonResponse({"error": "Invalid item or quantity"}, status=400)
            quantities[item_id] = quantities.get(item_id, 0) + quantity
            if quantities[item_id] > 99:
                return JsonResponse({"error": "Quantity limit exceeded"}, status=400)
        menu_items = {
            menu_item.id: menu_item
            for menu_item in MenuItem.objects.filter(
                id__in=quantities, canteen=canteen, available=True
            )
        }
        if len(menu_items) != len(quantities):
            return JsonResponse({"error": "One or more menu items are unavailable"}, status=400)
        try:
            validate_email(student_email)
        except ValidationError:
            return JsonResponse({"error": "Invalid signed-in student"}, status=401)
        name, phone, location = name.strip()[:100], phone.strip()[:15], location.strip()[:255]
        service_fee = Decimal("10.00") if location.startswith("Delivery:") else Decimal("0.00")


        # Create order

        with transaction.atomic():
            order = Order.objects.create(

            customer_name=name,

            phone=phone,
            student_email=student_email,

            canteen=canteen,

            location=location,

            payment=payment,

            total=0

        )


            total = Decimal("0.00")


        # Add items

            for item_id, quantity in quantities.items():
                menu_item = menu_items[item_id]
                price = menu_item.price
                total += price * quantity
                OrderItem.objects.create(
                    order=order, menu_item=menu_item,
                    quantity=quantity, price=price
                )


        # Update total

            total += service_fee
            order.total = total
            order.save(update_fields=["total"])


        return JsonResponse({

            "success": True,

            "order_id": order.id,

            "status": order.status,

            "total": float(order.total),

            "service_fee": float(service_fee)

        })


    except Canteen.DoesNotExist:

        return JsonResponse(
            {"error": "Canteen not found"},
            status=404
        )


    except ValueError as error:
        return JsonResponse({"error": str(error)}, status=400)
    except Exception:
        logger.exception("Order creation failed")
        return JsonResponse({"error": "Unable to create order"}, status=500)






def my_orders(request):

    if request.method != "GET":

        return JsonResponse(
            {
                "error": "Only GET requests are allowed"
            },
            status=405
        )

    auth = _auth_payload(request)
    if not auth or auth.get("role") != "student" or not auth.get("email"):
        return JsonResponse({"error": "Please sign in to view your orders"}, status=401)
    student_email = auth["email"].strip().lower()

    orders = Order.objects.filter(
        student_email__iexact=student_email
    ).order_by("-created_at")

    data = []

    for order in orders:

        items = []

        for item in order.items.all():

            items.append({

                "name": item.menu_item.name,

                "quantity": item.quantity,

                "price": float(item.price)

            })

        data.append({

            "id": order.id,

            "customer_name": order.customer_name,

            "phone": order.phone,

            "student_email": order.student_email,

            "canteen": order.canteen.name,

            "location": order.location,

            "payment": order.payment,

            "status": order.status,

            "total": float(order.total),

            "created_at": order.created_at.strftime(
                "%d %b %Y, %I:%M %p"
            ),

            "items": items

        })

    return JsonResponse(
        data,
        safe=False
    )






# ===============================
# WORKER ORDERS
# ===============================

def worker_orders(request):

    if request.method != "GET":

        return JsonResponse(
            {
                "error": "Only GET requests are allowed"
            },
            status=405
        )

    auth = _auth_payload(request)
    if not auth or auth.get("role") != "staff" or not auth.get("canteen"):
        return JsonResponse({"error": "Staff sign-in required"}, status=401)
    canteen_name = auth["canteen"]
    orders = Order.objects.filter(canteen__name=canteen_name).order_by("-created_at")

    data = []

    for order in orders:

        items = []

        for item in order.items.all():

            items.append({

                "name": item.menu_item.name,

                "quantity": item.quantity,

                "price": float(item.price)

            })

        data.append({

            "id": order.id,

            "customer_name":
                order.customer_name,

            "phone":
                order.phone,

            "canteen":
                order.canteen.name,

            "location":
                order.location,

            "payment":
                order.payment,

            "status":
                order.status,

            "total":
                float(order.total),

            "service_fee":
                10.0 if order.location.startswith("Delivery:") else 0.0,

            "created_at":
                order.created_at.strftime(
                    "%d %b %Y, %I:%M %p"
                ),

            "items":
                items

        })

    return JsonResponse(
        data,
        safe=False
    )


def staff_sales_summary(request):
    """Return today's order totals for the signed-in staff member's canteen."""
    if request.method != "GET":
        return JsonResponse({"error": "Only GET requests are allowed"}, status=405)

    auth = _auth_payload(request)
    if not auth or auth.get("role") != "staff" or not auth.get("canteen"):
        return JsonResponse({"error": "Staff sign-in required"}, status=401)

    india = ZoneInfo("Asia/Kolkata")
    today = timezone.now().astimezone(india).date()
    start = datetime.combine(today, time.min, tzinfo=india)
    end = datetime.combine(today + timedelta(days=1), time.min, tzinfo=india)
    orders = Order.objects.filter(
        canteen__name=auth["canteen"],
        created_at__gte=start,
        created_at__lt=end,
    )
    billable_orders = orders.exclude(status="Cancelled")
    total = billable_orders.aggregate(value=Sum("total"))["value"] or Decimal("0.00")

    return JsonResponse({
        "date": today.isoformat(),
        "orders_count": orders.count(),
        "order_value": float(total),
        "completed_count": orders.filter(status="Completed").count(),
        "pending_count": orders.filter(status__in=["Order Placed", "Preparing", "Ready"]).count(),
        "cancelled_count": orders.filter(status="Cancelled").count(),
    })


@csrf_exempt
def staff_menu(request):
    """List and update availability for the signed-in staff member's canteen."""
    auth = _auth_payload(request)
    if not auth or auth.get("role") != "staff" or not auth.get("canteen"):
        return JsonResponse({"error": "Staff sign-in required"}, status=401)

    canteen_name = auth["canteen"]
    if request.method == "GET":
        items = MenuItem.objects.filter(canteen__name=canteen_name).order_by("name", "id")
        return JsonResponse([
            {
                "id": item.id,
                "name": item.name,
                "price": float(item.price),
                "available": item.available,
            }
            for item in items
        ], safe=False)

    if request.method != "POST":
        return JsonResponse({"error": "Only GET and POST requests are allowed"}, status=405)

    try:
        data = _json_body(request)
        item_id = int(data.get("item_id"))
        available = data.get("available")
        if item_id <= 0 or not isinstance(available, bool):
            return JsonResponse({"error": "A valid menu item and availability are required"}, status=400)
        item = MenuItem.objects.get(id=item_id, canteen__name=canteen_name)
        item.available = available
        item.save(update_fields=["available"])
        return JsonResponse({
            "success": True,
            "id": item.id,
            "available": item.available,
        })
    except (TypeError, ValueError):
        return JsonResponse({"error": "Invalid menu item"}, status=400)
    except MenuItem.DoesNotExist:
        return JsonResponse({"error": "Menu item not found for this canteen"}, status=404)
    except Exception:
        logger.exception("Staff menu availability update failed")
        return JsonResponse({"error": "Unable to update menu availability"}, status=500)








# ===============================
# UPDATE ORDER STATUS
# ===============================

@csrf_exempt
def update_order_status(request):

    if request.method != "POST":

        return JsonResponse(
            {
                "error": "Only POST requests are allowed"
            },
            status=405
        )

    try:

        data = _json_body(request)

        auth = _auth_payload(request)
        if not auth or auth.get("role") != "staff" or not auth.get("canteen"):
            return JsonResponse({"error": "Staff sign-in required"}, status=401)

        try:
            order_id = int(data.get("order_id"))
        except (TypeError, ValueError):
            return JsonResponse({"error": "Invalid order ID"}, status=400)
        status = data.get("status")


        # Check data

        if order_id <= 0 or not status:

            return JsonResponse(
                {
                    "error": "Order ID and status are required"
                },
                status=400
            )


        # Check valid status

        valid_statuses = [
            "Order Placed",
            "Preparing",
            "Ready",
            "Completed",
            "Cancelled"
        ]

        if status not in valid_statuses:

            return JsonResponse(
                {
                    "error": "Invalid order status"
                },
                status=400
            )


        # Find order

        order = Order.objects.get(
            id=order_id
        )

        if order.canteen.name != auth["canteen"]:
            return JsonResponse({"error": "This order belongs to another canteen"}, status=403)

        allowed_next_statuses = {
            "Order Placed": {"Preparing", "Cancelled"},
            "Preparing": {"Ready", "Cancelled"},
            "Ready": {"Completed"},
            "Completed": set(),
            "Cancelled": set(),
        }
        if status not in allowed_next_statuses.get(order.status, set()):
            return JsonResponse(
                {"error": f"Cannot change an order from {order.status} to {status}"},
                status=400,
            )


        # Update status

        order.status = status

        order.save()


        return JsonResponse({

            "success": True,

            "order_id": order.id,

            "status": order.status

        })


    except Order.DoesNotExist:

        return JsonResponse(
            {
                "error": "Order not found"
            },
            status=404
        )


    except Exception:

        return JsonResponse(
            {
                "error": "Unable to update order status"
            },
            status=500
        )
    





# ===============================
# STAFF LOGIN
# ===============================

# ===============================
# STAFF LOGIN
# ===============================

@csrf_exempt
def staff_login(request):

    if request.method != "POST":
        return JsonResponse(
            {"error": "Only POST requests are allowed"},
            status=405
        )

    try:

        data = json.loads(request.body)

        username = data.get("username")
        password = data.get("password")
        canteen_name = data.get("canteen")


        if not username or not password or not canteen_name:

            return JsonResponse(
                {"error": "Please fill all login details"},
                status=400
            )


        staff_accounts = {
            "KMES Canteen": (settings.KMES_STAFF_USERNAME, settings.KMES_STAFF_PASSWORD, "worker-home.html"),
            "GM College Canteen": (settings.GM_STAFF_USERNAME, settings.GM_STAFF_PASSWORD, "gm-worker-home.html"),
        }
        expected = staff_accounts.get(canteen_name)
        if expected and (not expected[0] or not expected[1]):
            return JsonResponse({"error": "Staff login is not configured"}, status=503)
        if expected and username == expected[0] and password == expected[1]:
            token = _issue_auth_token({"role": "staff", "canteen": canteen_name})
            return JsonResponse({
                "success": True,
                "canteen": canteen_name,
                "token": token,
                "redirect": expected[2],
            })


        return JsonResponse(
            {"error": "Invalid username, password or canteen"},
            status=401
        )


    except Exception as e:

        return JsonResponse(
            {"error": str(e)},
            status=500
        )






# ===============================
# STUDENT LOGIN
# ===============================

@csrf_exempt
def student_login(request):
    if request.method != "POST":
        return JsonResponse(
            {"error": "Only POST requests are allowed"},
            status=405
        )

    try:
        data = _json_body(request)

        email = data.get("email", "")
        password = data.get("password", "")
        if not isinstance(email, str) or not isinstance(password, str):
            return JsonResponse({"error": "Please enter a valid email and password"}, status=400)
        email = email.strip().lower()

        # Check that both fields are entered
        if not email or not password:
            return JsonResponse(
                {"error": "Please enter your email and password"},
                status=400
            )

        try:
            validate_email(email)
        except ValidationError:
            return JsonResponse({"error": "Enter a valid email address"}, status=400)

        user = User.objects.filter(email__iexact=email).first()
        if user:
            authenticated_user = authenticate(username=user.username, password=password)
            if authenticated_user is None:
                return JsonResponse({"error": "Invalid password"}, status=401)

        # Send the verification code only after the password is accepted.
        now = timezone.now()
        recent = EmailLoginChallenge.objects.filter(email__iexact=email, created_at__gte=now - timedelta(minutes=1)).exists()
        if recent:
            return JsonResponse({"error": "A code was sent recently. Please wait a minute before requesting another."}, status=429)

        code = f"{secrets.randbelow(1_000_000):06d}"
        challenge = EmailLoginChallenge(email=email, password_hash=make_password(password), expires_at=now + timedelta(minutes=10))
        challenge.set_code(code)
        challenge.save()
        try:
            _send_student_login_code(email, code)
        except Exception:
            challenge.delete()
            logger.exception("Unable to send student login verification email")
            return JsonResponse({"error": "Email delivery is not configured. Please contact the site administrator."}, status=503)

        # Do not report a successful login until the code is verified. This
        # also prevents older frontend code from treating the send step as login.
        return JsonResponse({"verification_required": True, "email": email, "message": "Verification code sent"})

    except Exception as e:
        logger.exception("Student login verification request failed")
        return JsonResponse({"error": "Unable to start verification"}, status=500)


@csrf_exempt
def verify_student_login(request):
    if request.method != "POST":
        return JsonResponse({"error": "Only POST requests are allowed"}, status=405)
    try:
        data = _json_body(request)
        email = data.get("email", "")
        code = data.get("code", "")
        if not isinstance(email, str) or not isinstance(code, str):
            return JsonResponse({"error": "Enter a valid email and six-digit code"}, status=400)
        email = email.strip().lower()
        code = code.strip()
        if not email or len(code) != 6 or not code.isdigit():
            return JsonResponse({"error": "Enter the six-digit code"}, status=400)
        challenge = EmailLoginChallenge.objects.filter(email__iexact=email).order_by("-created_at").first()
        if not challenge or challenge.expires_at <= timezone.now():
            return JsonResponse({"error": "Code expired. Please start again."}, status=400)
        if challenge.attempts >= 5:
            challenge.delete()
            return JsonResponse({"error": "Too many incorrect attempts. Please start again."}, status=429)
        if not challenge.check_code(code):
            challenge.attempts += 1
            challenge.save(update_fields=["attempts"])
            return JsonResponse({"error": "Incorrect verification code"}, status=401)

        user = User.objects.filter(email__iexact=email).first()
        if user is None:
            user = User.objects.create_user(username=email, email=email, password=None)
            user.password = challenge.password_hash
            user.save(update_fields=["password"])
        challenge.delete()
        token = _issue_auth_token({"role": "student", "email": email})
        return JsonResponse({"success": True, "email": email, "username": user.username, "token": token, "redirect": "index.html"})
    except Exception:
        logger.exception("Student login code verification failed")
        return JsonResponse({"error": "Unable to verify code"}, status=500)
