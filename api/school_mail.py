"""Authenticated delivery worker for the school's Convex notification queue."""
import base64
import hashlib
import hmac
import json
import os
import re
from http.server import BaseHTTPRequestHandler
from urllib.error import HTTPError, URLError
from email.message import EmailMessage
from email.policy import SMTP
from urllib.parse import quote, urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener, urlopen
from cryptography.hazmat.primitives.ciphers.aead import AESGCM


def message(job, site):
    data = job["data"]
    kind = job["type"]
    if kind == "security_test":
        return "NPS security alert test", "Enter this code in Admin > Settings > Security alerts within 15 minutes to confirm delivery.\n\n" + data["token"] + "\n\nDo not share this code."
    if kind == "security_change":
        return "NPS staff access changed", "A staff invitation, assignment or account changed. Review Activity history in your school admin panel.\n\n" + site + "/admin/audit"
    if kind in ("student_reset", "student_verify"):
        reset = kind == "student_reset"
        title = "Reset your student password" if reset else "Verify your student email"
        path = "/student/account#" + ("reset" if reset else "verify") + "="
        return title, title + " using this link within 15 minutes.\n\n" + site + path + quote(data["token"], safe="") + "\n\nIf you did not request this email, ignore it. Do not share this link."
    staff_pages = {"school_form_alert": "/admin/forms", "contact_staff_alert": "/admin/contacts",
                   "admission_staff_alert": "/admin/admissions"}
    if kind in staff_pages:
        ref = data.get("reference") or data.get("ticketNumber") or data["applicationNumber"]
        return "New school submission " + ref, "A new submission is ready for review.\n\nReference: " + ref + "\nStaff inbox: " + site + staff_pages[kind]
    if kind == "newsletter_confirmation":
        link = site + "/newsletter/confirm?token=" + quote(data["confirmationToken"], safe="")
        return "Confirm your school newsletter subscription", "Confirm your subscription using this link:\n" + link + "\n\nIf you did not subscribe, you can ignore this email."
    if kind == "newsletter_campaign_delivery":
        link = site + "/newsletter/unsubscribe?token=" + quote(data["unsubscribeToken"], safe="")
        return data["subject"], data["bodyText"] + "\n\nUnsubscribe: " + link
    if kind == "event_confirmation":
        text = data["event"]["title"] + "\nStatus: " + data["status"] + "\nReference: " + data["registrationNumber"]
        if data["status"] in ("registered", "waitlisted"):
            text += "\nCancel registration: " + site + "/events/cancel?token=" + quote(data["cancellationToken"], safe="")
        return "School event registration update", text
    refs = {"contact_receipt": "ticketNumber", "admission_receipt": "applicationNumber", "school_form_receipt": "reference"}
    ref = data[refs[kind]]
    title = data.get("formTitle", "your submission")
    return "School submission received " + ref, "Nepal Police School, Garuda has received " + title + ".\n\nYour reference: " + ref + "\n\nSchool contact: " + site + "/contact"


def provider_key(sealed):
    raw = base64.urlsafe_b64decode(sealed + "=" * (-len(sealed) % 4))
    key = bytes.fromhex(os.environ["SCHOOL_MAIL_KEY"])
    return AESGCM(key).decrypt(raw[:12], raw[12:], b"school-mail-v1").decode()


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def _send_gmail(job, dispatch):
    config = json.loads(os.environ["NPS_SECURITY_GMAIL"])
    sender = config["sender"]
    kind, mail = job["type"], job["mail"]
    if mail["provider"] == "gmail_forms":
        if kind not in ("contact_receipt", "contact_staff_alert", "newsletter_confirmation"):
            raise ValueError("Unapproved form message")
        if mail.get("sender") != sender:
            raise ValueError("Unexpected sender")
        recipient = mail.get("staff") if kind == "contact_staff_alert" else job.get("recipient")
        data = job["data"]
        if kind == "newsletter_confirmation":
            if not re.fullmatch(r"[a-zA-Z0-9_.:@/-]{8,160}", data.get("confirmationToken", "")):
                raise ValueError("Invalid confirmation")
        elif not re.fullmatch(r"NPS-C-[0-9]{8}-[A-Z0-9]{8}", data.get("ticketNumber", "")):
            raise ValueError("Invalid ticket")
        # Do not let any public form field become email content.
        field = "confirmationToken" if kind == "newsletter_confirmation" else "ticketNumber"
        job = {**job, "data": {field: data[field]}}
    elif kind in ("security_test", "security_change"):
        recipient = job["recipient"]
    else:
        raise ValueError("Unexpected security message")
    for address in (sender, recipient):
        if not isinstance(address, str) or not re.fullmatch(r"[^\s<>,;@\x00-\x1f]+@[^\s<>,;@\x00-\x1f]+\.[^\s<>,;@\x00-\x1f]+", address):
            raise ValueError("Invalid email address")
    if job["type"] == "security_test" and not re.fullmatch(r"[a-f0-9]{12}", job["data"]["token"]):
        raise ValueError("Invalid security test")
    subject, body = message(job, os.environ["NEXT_PUBLIC_SITE_URL"].rstrip("/"))
    if job.get("deliveryTest") is True:
        if mail["provider"] != "gmail_forms" or recipient != sender:
            raise ValueError("Delivery checks must stay in the sender inbox")
        subject = "[NPS delivery test] " + subject
        body = "Staging test only. No action is needed. The sample link or reference is inactive.\n\n" + body
    msg = EmailMessage(policy=SMTP)
    msg["From"] = sender
    msg["To"] = recipient
    msg["Subject"] = subject
    # Retain the same identifier if a delivery times out and is retried.
    digest = hashlib.sha256(job["idempotencyKey"].encode()).hexdigest()
    msg["Message-ID"] = "<" + digest + "@" + sender.split("@")[1] + ">"
    msg.set_content(body)
    fields = {key: config[key] for key in ("client_id", "client_secret", "refresh_token")}
    fields["grant_type"] = "refresh_token"
    refresh = Request("https://oauth2.googleapis.com/token", data=urlencode(fields).encode())
    with dispatch(refresh, timeout=4) as response:
        auth = json.load(response)
    if not auth.get("access_token") or auth.get("token_type", "").lower() != "bearer":
        raise OSError("Gmail authorization failed")
    if auth.get("scope") and auth["scope"] != "https://www.googleapis.com/auth/gmail.send":
        raise ValueError("Unexpected Gmail permissions")
    raw = base64.urlsafe_b64encode(msg.as_bytes()).decode("ascii")
    request = Request("https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
                      data=json.dumps({"raw": raw}).encode(),
                      headers={"Content-Type": "application/json",
                               "Authorization": "Bearer " + auth["access_token"]})
    with dispatch(request, timeout=5) as response:
        if not json.load(response).get("id"):
            raise OSError("Gmail did not confirm acceptance")


def deliver(job, dispatch=urlopen):
    mail = job["mail"]
    if mail.get("provider") in ("gmail", "gmail_forms"):
        # Never forward a refresh token or bearer token to a redirect target.
        return _send_gmail(job, build_opener(_NoRedirect).open if dispatch is urlopen else dispatch)
    subject, body = message(job, os.environ["NEXT_PUBLIC_SITE_URL"].rstrip("/"))
    recipient = mail["staff"] if job["type"] in {"school_form_alert", "contact_staff_alert", "admission_staff_alert"} else job["recipient"]
    for address in (recipient, mail["sender"]):
        if not isinstance(address, str) or not re.fullmatch(r"[^\s<>,;@]+@[^\s<>,;@]+\.[^\s<>,;@]+", address):
            raise ValueError("Invalid email configuration")
    content = {"from": mail["sender"], "to": [recipient], "subject": " ".join(subject.splitlines())[:200], "text": body}
    request = Request("https://api.resend.com/emails", method="POST", data=json.dumps(content).encode(),
                      headers={"Content-Type": "application/json", "User-Agent": "NPS-School-Mail/1",
                               "Authorization": "Bearer " + provider_key(mail["sealedKey"]),
                               "Idempotency-Key": hashlib.sha256(job["idempotencyKey"].encode()).hexdigest()})
    with dispatch(request, timeout=8) as response:
        if not json.load(response).get("id"):
            raise OSError("Email provider did not confirm acceptance")


class handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_POST(self):
        expected = os.environ.get("NOTIFICATION_WEBHOOK_SECRET", "")
        supplied = self.headers.get("Authorization", "")
        if not expected or not hmac.compare_digest(supplied.encode(), ("Bearer " + expected).encode()):
            self.send_error(401)
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 256_000:
                self.send_error(413)
                return
            deliver(json.loads(self.rfile.read(size)))
        except HTTPError as err:
            self.send_error(429 if err.code == 429 else 503 if err.code >= 500 else 422, "Email provider declined delivery")
            return
        except (URLError, TimeoutError, OSError):
            self.send_error(503, "Email service temporarily unavailable")
            return
        except Exception:
            self.send_error(422, "Invalid school email settings or message")
            return
        self.send_response(204)
        self.end_headers()
