# Kannel HTTP bridge

This integration keeps the complaint SMS business rules in `SmsService` and makes Kannel the
only SMPP client.

## Incoming SMS

Kannel's `sms-service` `get-url` calls `GET /api/sms/kannel/incoming` with `from`, `text`, and a shared `token`. The backend validates the token, calls `SmsService.handle(from, text)`, and returns the reply as `text/plain`. Kannel uses the response body as the SMS reply to the original sender.

Example Kannel service:

```ini
group = sms-service
keyword = default
get-url = "http://127.0.0.1:5010/api/sms/kannel/incoming?token=REPLACE_WITH_LONG_RANDOM_TOKEN&from=%p&text=%a&coding=%c&charset=%C"
```

Kannel passes an Amharic SMS (UCS-2) in `%a` as raw UTF-16BE bytes. `coding=%c&charset=%C` tell the
backend how the text was sent; without them it recognises UTF-16BE by itself. Replies that need
Unicode carry an `X-Kannel-Coding: 2` header so Kannel sends them as UCS-2 rather than "???".

Replace `REPLACE_WITH_LONG_RANDOM_TOKEN` with the same strong secret configured in the backend's `KANNEL_CALLBACK_TOKEN` environment variable.

The Docker Compose configuration publishes the backend port on host loopback using `127.0.0.1:5010:5010`. Since Kannel runs on the same Ubuntu host, it can reach the callback at `http://127.0.0.1:5010/api/sms/kannel/incoming`.

Port 5010 must remain restricted to host loopback. Do not expose it publicly or change the mapping to `0.0.0.0:5010:5010`.
## Outgoing SMS

The backend sends case updates by POSTing form data to Kannel's configured `sendsms-port` URL.

Set these variables in the root `.env` file:

```env
KANNEL_SENDSMS_URL=http://172.19.0.1:13013/cgi-bin/sendsms
KANNEL_USERNAME=
KANNEL_PASSWORD=
KANNEL_FROM=6031
KANNEL_CALLBACK_TOKEN=
```

- `KANNEL_SENDSMS_URL`: Kannel HTTP sendsms endpoint.
- `KANNEL_USERNAME` and `KANNEL_PASSWORD`: Kannel HTTP authentication credentials. Supply these privately; never commit actual credentials.
- `KANNEL_FROM`: Approved SMS sender address/short code (6031, subject to confirmation with Ethio Telecom).
- `KANNEL_CALLBACK_TOKEN`: Shared secret used to authenticate incoming SMS callbacks.

The request uses `coding=2` for Unicode/Amharic messages.

For the current Ubuntu Docker deployment, the verified Docker host-gateway address is `172.19.0.1`. The backend container has successfully reached Kannel at:

`http://172.19.0.1:13013/cgi-bin/sendsms`

The Compose file also configures `host.docker.internal` as a host-gateway alias. If the Docker network changes, verify connectivity and update the URL accordingly.

Keep Kannel's HTTP listener restricted to the backend host/network. Do not expose port `13013` publicly.


## Security and testing

- Generate a long random `KANNEL_CALLBACK_TOKEN`; keep it private and put the same value in the
  Kannel callback URL and backend `.env`.
- Keep Kannel's sendsms username/password private and restrict the HTTP listener to the backend
  host/network. Do not expose port 13013 to the public internet.
- Do not re-enable `SMPP_HOST`, `SMPP_SYSTEM_ID`, or `SMPP_PASSWORD` in the application. Kannel
  should be the only SMPP transceiver for the short code.
- Kannel HTTP acceptance is recorded as `ACCEPTED`; handset delivery confirmation is not yet
  correlated through Kannel DLR callbacks in this first bridge version.
