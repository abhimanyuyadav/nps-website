import io
import os
import json
import base64
import unittest
from unittest.mock import patch
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from api.school_mail import deliver, message

class SchoolMail(unittest.TestCase):
    def test_confirmation_link_and_retry_identity(self):
        key, iv = os.urandom(32), os.urandom(12)
        sealed = base64.urlsafe_b64encode(iv + AESGCM(key).encrypt(iv, b"re_test", b"school-mail-v1")).decode().rstrip("=")
        job = {"type":"newsletter_confirmation","idempotencyKey":"job-123","recipient":"parent@example.test",
               "data":{"confirmationToken":"abc_X-9"},"mail":{"sender":"office@example.test","staff":"head@example.test","sealedKey":sealed}}
        requests = []
        def provider(req,timeout):
            requests.append(req)
            return io.BytesIO(b'{"id":"test-only"}')
        with patch.dict(os.environ, SCHOOL_MAIL_KEY=key.hex(), NEXT_PUBLIC_SITE_URL="https://school.example"):
            deliver(job,provider)
            deliver(job,provider)
        body=json.loads(requests[0].data)
        self.assertIn("https://school.example/newsletter/confirm?token=abc_X-9",body["text"])
        self.assertEqual(body["to"],["parent@example.test"])
        self.assertEqual(requests[0].headers["Idempotency-key"],requests[1].headers["Idempotency-key"])
    def test_staff_alert_uses_private_inbox(self):
        _,body=message({"type":"school_form_alert","data":{"reference":"NPS-F-123","formTitle":"Club","answers":"private answer"}},"https://school.example")
        self.assertIn("/admin/forms",body)
        self.assertNotIn("private answer",body)

    def test_school_account_messages(self):
        for kind, path in [("student_reset", "reset"), ("student_verify", "verify")]:
            _, body = message({"type":kind,"data":{"token":"test+123","url":"https://other.invalid"}}, "https://school.example")
            self.assertIn("https://school.example/student/account#" + path + "=test%2B123", body)
            self.assertNotIn("other.invalid", body)
        _, body = message({"type":"security_test","data":{"token":"demo-code"}}, "https://school.example")
        self.assertIn("demo-code",body)
        _, body = message({"type":"security_change","data":{"name":"private-name"}}, "https://school.example")
        self.assertIn("/admin/audit",body)
        self.assertNotIn("private-name",body)


class GmailAlerts(unittest.TestCase):
    def setUp(self):
        config = dict(sender="school@example.test", client_id="sample-client",
                      client_secret="sample-secret", refresh_token="sample-refresh")
        env = patch.dict(os.environ, {"NPS_SECURITY_GMAIL": json.dumps(config),
                                      "NEXT_PUBLIC_SITE_URL": "https://school.example.test"})
        env.start()
        self.addCleanup(env.stop)
        self.requests = []
        self.auth = {"access_token": "sample-access", "token_type": "Bearer",
                     "scope": "https://www.googleapis.com/auth/gmail.send"}
        self.result = {"id": "accepted"}

    def dispatch(self, request, timeout):
        self.requests.append(request)
        response = self.auth if request.full_url == "https://oauth2.googleapis.com/token" else self.result
        return io.BytesIO(json.dumps(response).encode())

    def job(self, kind="security_test", recipient="first@example.test"):
        return dict(type=kind, recipient=recipient, mail={"provider": "gmail"},
                    idempotencyKey="example-" + recipient, data={"token": "0123456789ab", "name": "private"})

    def test_gmail_messages_and_recipients_are_isolated(self):
        from email import policy
        from email.parser import BytesParser
        for address in ("first@example.test", "second@example.test"):
            for kind in ("security_test", "security_change"):
                deliver(self.job(kind, address), self.dispatch)
                refresh, send = self.requests[-2:]
                self.assertEqual(refresh.full_url, "https://oauth2.googleapis.com/token")
                self.assertIn(b"grant_type=refresh_token", refresh.data)
                self.assertEqual(send.full_url, "https://gmail.googleapis.com/gmail/v1/users/me/messages/send")
                self.assertEqual(send.headers["Authorization"], "Bearer sample-access")
                mime = base64.urlsafe_b64decode(json.loads(send.data)["raw"])
                msg = BytesParser(policy=policy.default).parsebytes(mime)
                self.assertEqual(msg["To"], address)
                self.assertEqual(msg["From"], "school@example.test")
                self.assertNotIn(b"private", mime)
                self.assertNotIn(b"sample-", mime)
                self.assertEqual("0123456789ab" in msg.get_content(), kind == "security_test")
                self.assertEqual("/admin/audit" in msg.get_content(), kind == "security_change")

    def test_gmail_rejects_non_alerts_bad_address_and_bad_code_before_network(self):
        for job in (self.job("student_reset"), self.job("contact_receipt"), self.job("contact_staff_alert"),
                    self.job(recipient="first@example.test\r\nBcc:other@example.test"),
                    self.job(recipient="one@example.test,two@example.test"), dict(self.job(), data={"token":"bad"})):
            with self.assertRaises(ValueError):
                deliver(job, self.dispatch)
        self.assertEqual(self.requests, [])

    def test_gmail_rejects_other_permissions_and_unconfirmed_delivery(self):
        self.auth["scope"] = "https://mail.google.com/"
        with self.assertRaises(ValueError):
            deliver(self.job(), self.dispatch)
        self.assertEqual(len(self.requests), 1)
        self.auth["scope"] = "https://www.googleapis.com/auth/gmail.send"
        self.result = {}
        with self.assertRaises(OSError):
            deliver(self.job(), self.dispatch)

    def test_gmail_forms_only_send_fixed_templates_to_the_intended_recipient(self):
        from email import policy
        from email.parser import BytesParser
        for kind in ("contact_receipt", "contact_staff_alert", "newsletter_confirmation"):
            job = self.job(kind, "reader@example.test")
            job["mail"] = dict(provider="gmail_forms", sender="school@example.test", staff="staff@example.test")
            job["data"] = dict(ticketNumber="NPS-C-20261226-A1B2C3D4", confirmationToken="abc-test-only",
                               formTitle="Private Title", message="Private Body")
            deliver(job, self.dispatch)
            raw = base64.urlsafe_b64decode(json.loads(self.requests[-1].data)["raw"])
            msg = BytesParser(policy=policy.default).parsebytes(raw)
            expected = "staff@example.test" if kind == "contact_staff_alert" else "reader@example.test"
            self.assertEqual(msg["To"], expected)
            self.assertEqual(msg["From"], "school@example.test")
            self.assertNotIn("Private", msg.get_content())
            self.assertEqual("abc-test-only" in msg.get_content(), kind == "newsletter_confirmation")
            self.assertEqual("/admin/contacts" in msg.get_content(), kind == "contact_staff_alert")

    def test_form_sender_scope_and_validation(self):
        mail = dict(provider="gmail_forms", sender="school@example.test")
        for kind in ("security_change", "student_reset", "admission_receipt", "event_confirmation",
                     "newsletter_campaign_delivery", "school_form_alert", "contact_receipt",
                     "newsletter_confirmation", "contact_staff_alert"):
            with self.subTest(kind=kind), self.assertRaises(ValueError):
                deliver(dict(self.job(kind), mail=mail), self.dispatch)
        valid = dict(self.job("contact_receipt"), mail=mail, data={"ticketNumber": "NPS-C-20261226-A1B2C3D4"})
        for bad in (dict(valid, mail=dict(mail, sender="other@example.test")),
                    dict(valid, recipient="test@example.test,extra@example.test"),
                    dict(valid, type="contact_staff_alert")):
            with self.assertRaises(ValueError):
                deliver(bad, self.dispatch)
        self.assertEqual(self.requests, [])

    def test_labeled_delivery_check_is_sender_only(self):
        from email import policy
        from email.parser import BytesParser
        job = dict(self.job("newsletter_confirmation"), deliveryTest=True,
                   mail=dict(provider="gmail_forms", sender="school@example.test"),
                   data={"confirmationToken": "TEST-sample"})
        with self.assertRaises(ValueError):
            deliver(job, self.dispatch)
        self.assertEqual(self.requests, [])
        deliver(dict(job, recipient="school@example.test"), self.dispatch)
        raw = base64.urlsafe_b64decode(json.loads(self.requests[-1].data)["raw"])
        msg = BytesParser(policy=policy.default).parsebytes(raw)
        self.assertTrue(msg["Subject"].startswith("[NPS delivery test]"))
        self.assertIn("Staging test only", msg.get_content())
