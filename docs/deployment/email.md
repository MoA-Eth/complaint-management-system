# Email notifications for staff

Every in-app notification (the bell) is also sent by email to the staff member it is for:
team leads, officers, senior managers, committee members. Examples: a new complaint, a case
assigned to you, a case waiting for your decision, a case past its target date.

- New-report notifications are sent immediately after the report is committed. Other notifications
  are picked up about every 30 seconds; several notices for one person in that time arrive as one email.
- When a report is submitted, active team leads and case officers receive a notice. Senior managers
  continue to receive the existing new-report notice.
- An email says only what happened, the reference number and a link to the case. It never
  includes what the report is about, because tips are confidential and email can be forwarded
  or stored elsewhere. Staff sign in to see the details.
- If the mail server is down, emails are retried until the notification is an hour old. The
  in-app notification is never affected.
- Disabled accounts get no email.

## Turning it on

Ask the Ministry's IT for an SMTP server the app server (10.10.20.152) can reach, a sender address,
and a login if the server needs one. Then add to the server's `.env` (type the password there
yourself; never commit it):

```
SMTP_HOST=mail.example.gov.et
SMTP_PORT=587                 # 587 with STARTTLS; 465 with SMTP_SECURE=true
SMTP_SECURE=false
SMTP_USER=...                 # leave out if the server needs no login
SMTP_PASSWORD=...
MAIL_FROM="Complaints system <complaints@example.gov.et>"
APP_URL=https://complaints.example.gov.et   # the address staff open; used for links
```

Then run `docker compose up -d backend` and check the log:

```bash
docker logs cms-backend 2>&1 | grep NotificationEmailer
```

- `Notification emails are on`: set up. Do something that notifies someone (for example, assign
  a case) and check their inbox within a minute.
- `Notification email not sent; will retry` with a reason: wrong host or port, login refused, or
  the mail server rejects the sender. Fix it in `.env` and recreate the backend.

When first turned on, notifications from the previous hour are also emailed.

## Using Mulualem.wordofa.r@gmail.com

Enable 2-Step Verification for the Google account and create an App Password. Put these values in
the server's `.env`; enter the App Password directly there and do not commit it:

```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=Mulualem.wordofa.r@gmail.com
SMTP_PASSWORD=<Google App Password>
MAIL_FROM=Mulualem.wordofa.r@gmail.com
APP_URL=https://complaints.example.gov.et
```
