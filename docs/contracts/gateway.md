# API gateway: request limits and sign-in protection

## Limits (`gateway/src/limits.js`)
| What | Counted per | Default | Setting |
|---|---|---|---|
| Everyday requests, signed in | **person** (from the checked token) | 300 a minute | `USER_RATE_LIMIT` |
| Everyday requests, not signed in | address | 600 a minute | `ANON_RATE_LIMIT` |
| Password sign-in and sign-up | address | 100 in 15 minutes | `LOGIN_RATE_LIMIT` (the older `AUTH_RATE_LIMIT` is used if this is not set) |
| One-time codes (send and check), guardian consent codes | address | 600 in 15 minutes | `OTP_RATE_LIMIT` |
| Public enquiry forms | address | 30 in 15 minutes | `FORM_RATE_LIMIT` |

Health checks are not limited. A refusal is `429` with a `Retry-After` header: `{ error: "rate_limited", message }` on `/v1`, `{ error, code: "RATE_LIMITED" }` elsewhere. IPv6 addresses are counted per /64 block.
Counts live in the gateway's memory: **running more than one gateway needs a shared store** (for example Redis).

## Whose address
Browsers reach the API through the two web apps' own servers, so the gateway cannot use the connection's address for them. Each app sends the visitor's address in `x-client-ip` together with `x-proxy-key`; the gateway believes it only when the key matches `PROXY_KEY`, and forwards the checked address to services in `x-client-ip`.
- **Staff console (nginx):** sends `$remote_addr`, replacing anything the browser sent.
- **Student app (Next.js):** with no load balancer in front (`TRUSTED_HOPS=0`, the default) it uses the connection's own address, recorded by `frontend/apps/web/socket-address.js`; `X-Forwarded-For` is ignored because the visitor can type it.

## Account lockout (auth-service, password sign-in)
10 wrong passwords in 15 minutes pause the account **for that address**; 50 from all addresses together pause it for everyone. Reply: `429 ACCOUNT_LOCKED`. Unknown accounts behave the same, so replies do not reveal which exist. An administrator's password reset lifts the pause. One-time codes have their own limits (5 sends an hour per number or email, 3 wrong tries).

## Before production
1. Set a long random `PROXY_KEY` (the default is for development only).
2. If load balancers sit in front: set `TRUSTED_HOPS` on the student app to their number, and configure nginx's `real_ip_header` / `set_real_ip_from` so `$remote_addr` is the visitor.
3. Do not expose the gateway's port directly unless intended: callers there are counted by their own address.

## Tests
`cd gateway && npm run test:e2e` starts a second gateway with tiny limits, checks every rule above, and removes it.
