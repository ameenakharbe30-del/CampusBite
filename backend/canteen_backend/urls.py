from django.contrib import admin
from django.urls import path
from django.http import JsonResponse

from orders.views import (
    kmes_menu,
    gm_menu,
    create_order,
    my_orders,
    worker_orders,
    staff_menu,
    staff_sales_summary,
    update_order_status,
    staff_login,
    student_login,
    verify_student_login,
    student_register,
    student_forgot_password,
    student_reset_password
)




def home(request):
    return JsonResponse({
        "message": "KMES Campus Canteen Backend is running!",
        "available_urls": [
            "/admin/",
            "/api/kmes-menu/",
            "/api/gm-menu/",
            "/api/create-order/",
            "/api/my-orders/",
            "/api/worker-orders/",
            "/api/staff-menu/",
            "/api/staff-sales-summary/",
            "/api/update-order-status/"
        ]
    })


urlpatterns = [

    path("", home),

    path(
        "admin/",
        admin.site.urls
    ),

    path(
        "api/kmes-menu/",
        kmes_menu
    ),

    path(
        "api/gm-menu/",
        gm_menu
    ),

    path(
        "api/create-order/",
        create_order
    ),

    path(
        "api/my-orders/",
        my_orders
    ),

    path(
        "api/worker-orders/",
        worker_orders
    ),

    path(
        "api/staff-menu/",
        staff_menu
    ),

    path(
        "api/staff-sales-summary/",
        staff_sales_summary
    ),

    path(
        "api/update-order-status/",
        update_order_status
    ),

    path(
    "api/staff-login/",
    staff_login
),
    path(
    "api/student-login/",
    student_login
),
    path("api/student-login/verify/", verify_student_login),
    path("api/student-register/", student_register),
    path("api/student-forgot-password/", student_forgot_password),
    path("api/student-reset-password/", student_reset_password),

]
