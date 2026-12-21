# SMS intake (short code)

People text a short code; the operator's SMS centre passes each message to the backend over
SMPP, and the backend replies the same way.

| Someone texts | What happens | Reply |
|---|---|---|
| `ጥቆማ <what happened>` or `TIP <...>` | Anonymous tip, channel SMS | Reference number and tracking code |
| `ቅሬታ <what happened>` or `COMPLAINT <...>` | Complaint with the sender's number, channel SMS | Reference number and tracking code |
| A tracking code on its own | Status check | Reference number and status |
| Anything else | Nothing is created | How to use the number |

Replies are in Amharic if the message was. Staff see SMS reports in the normal list and fill in
the type and department when they register them; an SMS complaint has a phone number but no name.

**Case updates.** Someone who sent a *complaint* by SMS gets a text, in the language they wrote
in, when an officer registers, rejects or marks the case a duplicate, asks for more information,
resolves it, or reopens it. The text carries the officer's information request or public response
(up to 300 characters). It is built from the case when it is sent. If the link is down, it waits
and goes out when the link is back, if that happens within 3 days. Tips never get updates: there
is no number to send to.

**Status in the app.** Settings shows administrators whether the link is connected (or why not),
and counts for the last day and week: messages by type, replies, updates and delivery results.

**Privacy.** Tips keep no phone number. The `sms_message` table keeps only counts and delivery
results, with no numbers, hashes of numbers, or text; an update is linked to its complaint (which
already holds the number), never to a tip. Rate limits and repeat detection are held in
memory. The operator still knows which number texted the short code; say so where the number is
published.

## Going live

1. **From the operator** (for system ID `SMPP_SYSTEM_ID`): the short code, routed to this SMPP
   account; the server's IP allowlisted; transceiver bind; any `system_type`; Unicode (UCS-2)
   messages and delivery reports switched on; the allowed messages per second.
2. **Network check on the server** (connects only, sends nothing):
   ```bash
   nc -zv -w 5 <SMPP_HOST> <SMPP_PORT>
   ```
3. **Settings** in the server's `.env` (type the password there yourself; never commit it):
   ```
   SMPP_HOST=...
   SMPP_PORT=...
   SMPP_SYSTEM_ID=...
   SMPP_PASSWORD=...
   SMS_SHORT_CODE=...
   # How the short code is numbered when the app texts first (case updates). Ask the operator;
   # replies copy the incoming message, so they need nothing. Complainants' numbers are sent as
   # 2519XXXXXXXX with TON 1 / NPI 1.
   SMS_SHORT_CODE_TON=0
   SMS_SHORT_CODE_NPI=0
   ```
   Then recreate the backend so it reads them: `docker compose up -d backend`.
4. **Check the log**: `docker logs cms-backend 2>&1 | grep SmppLink`
   - `Bound to the SMS centre; SMS intake is on`: working.
   - `refused the bind` with a status code: wrong system ID or password, or IP not allowlisted.
   - `link closed` repeating: the server cannot reach the SMS centre (step 2).
5. **Test with a real phone**: send `hello` (help), a `TIP ...`, then the tracking code from the
   reply. The tip appears in the staff list with channel SMS. Then send a `COMPLAINT ...` and
   register it in the app: the phone should get a "Registered" text. Settings → SMS should show
   Connected and the counts.
6. **Afterwards**: change the SMPP password if it was shared by chat or email; put the short code
   on the start page's SMS note; run only one backend with SMS settings, as most operators allow
   one bind per account.

## Trying it locally

A simulator stands in for the SMS centre (dev only):

```bash
cd backend && npm run build
APP_ENV=dev SMS_SHORT_CODE=8000 node dist/cli/smpp-simulator.js
# in another terminal, from the repository root:
SMPP_HOST=host.docker.internal SMPP_SYSTEM_ID=local SMPP_PASSWORD=local SMS_SHORT_CODE=8000 \
  npm run docker:local
curl -X POST localhost:2780/mo -H 'Content-Type: application/json' \
  -d '{"from":"+251911234567","text":"TIP the store keeper asks farmers for money"}'
curl localhost:2780/mt   # the replies
```
