import json
from unittest.mock import patch

from django.contrib.auth.models import User
from django.test import TestCase

from .models import EmailLoginChallenge


def post(client, url, payload):
    return client.post(url, data=json.dumps(payload), content_type="application/json")


class StudentAuthFlowTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="student@example.com", email="student@example.com", password="secret123"
        )

    def test_returning_user_logs_in_directly_without_otp(self):
        with patch("orders.views._send_student_login_code") as send:
            response = post(self.client, "/api/student-login/",
                            {"email": "student@example.com", "password": "secret123"})
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertTrue(data["success"])
        self.assertTrue(data["token"])
        self.assertNotIn("verification_required", data)
        send.assert_not_called()
        self.assertEqual(EmailLoginChallenge.objects.count(), 0)

    def test_wrong_password_rejected(self):
        response = post(self.client, "/api/student-login/",
                        {"email": "student@example.com", "password": "wrong-pass"})
        self.assertEqual(response.status_code, 401)
        self.assertIn("Invalid password", response.json()["error"])

    def test_unknown_email_told_to_create_account_and_not_created(self):
        response = post(self.client, "/api/student-login/",
                        {"email": "new@example.com", "password": "secret123"})
        self.assertEqual(response.status_code, 404)
        self.assertIn("create an account", response.json()["error"])
        self.assertFalse(User.objects.filter(email="new@example.com").exists())

    def test_register_otp_creates_account_and_logs_in(self):
        sent = {}
        with patch("orders.views._send_student_login_code",
                   side_effect=lambda email, code: sent.update(email=email, code=code)):
            response = post(self.client, "/api/student-register/",
                            {"email": "new@example.com", "password": "secret123"})
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["verification_required"])
        self.assertFalse(User.objects.filter(email="new@example.com").exists())

        response = post(self.client, "/api/student-login/verify/",
                        {"email": "new@example.com", "code": sent["code"]})
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["success"])
        self.assertTrue(User.objects.filter(email="new@example.com").exists())
        response = post(self.client, "/api/student-login/",
                        {"email": "new@example.com", "password": "secret123"})
        self.assertEqual(response.status_code, 200)

    def test_register_existing_email_rejected(self):
        response = post(self.client, "/api/student-register/",
                        {"email": "student@example.com", "password": "secret123"})
        self.assertEqual(response.status_code, 409)

    def test_forgot_password_otp_resets_password(self):
        sent = {}
        with patch("orders.views._send_student_login_code",
                   side_effect=lambda email, code: sent.update(email=email, code=code)):
            response = post(self.client, "/api/student-forgot-password/",
                            {"email": "student@example.com"})
        self.assertEqual(response.status_code, 200)
        self.assertIn("code", sent)

        response = post(self.client, "/api/student-reset-password/",
                        {"email": "student@example.com", "code": sent["code"],
                         "new_password": "newsecret456"})
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["success"])

        old = post(self.client, "/api/student-login/",
                   {"email": "student@example.com", "password": "secret123"})
        self.assertEqual(old.status_code, 401)
        new = post(self.client, "/api/student-login/",
                   {"email": "student@example.com", "password": "newsecret456"})
        self.assertEqual(new.status_code, 200)

    def test_forgot_password_unknown_email_generic_no_code(self):
        with patch("orders.views._send_student_login_code") as send:
            response = post(self.client, "/api/student-forgot-password/",
                            {"email": "ghost@example.com"})
        self.assertEqual(response.status_code, 200)
        self.assertIn("If an account exists", response.json()["message"])
        send.assert_not_called()
        self.assertEqual(EmailLoginChallenge.objects.count(), 0)
