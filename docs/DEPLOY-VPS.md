# Putting the demo on a VPS (Hostinger, plain http, no domain)

Run every command below **on the server** (over SSH), not on your own computer. The sequence was rehearsed on a clean copy.

What you get: the student app at `http://SERVER-IP:13000` and the staff console at `http://SERVER-IP:13001/staff-login`. The API gateway stays private on the server.

This is a **demo setup**: test mode is on (the sign-in code is shown on the screen, because there is no SMS provider), and there is no https. Anyone who knows the address can sign in as any student, so share it only with people you trust.

## 1. Check the server

```text
docker --version
docker compose version
free -h
df -h /
docker ps --format 'table {{.Names}}\t{{.Ports}}'
ss -tlnp | grep -E ':(13000|13001|18080)\b' || echo "ports are free"
```

Building needs about 4 GB of memory. If `free -h` shows less than 4 GB in total and there is no swap (`swapon --show` prints nothing), add some:

```text
fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile && echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

## 2. Get the latest code

Push your changes from your own computer first. Then, on the server:

```text
cd ~/AptiProject100
git status
git pull
```

If it says `not a git repository`, copy the code over instead. Run this **on your own computer**, from the project folder, with the real address:

```text
rsync -av --exclude node_modules --exclude .env --exclude .git ./ root@SERVER-IP:~/AptiProject100/
```

## 3. Write the settings file

This makes fresh secrets and a new database password, and sets the demo logins. Copy all of it in one go:

```text
cd ~/AptiProject100
[ -f .env ] && cp .env .env.bak-$(date +%s)
IP=$(curl -4 -s ifconfig.me); echo "server address: $IP"
cat > .env <<EOF
GATEWAY_PORT=18080
GATEWAY_BIND=127.0.0.1
WEB_PORT=13000
WEB_ADMIN_PORT=13001
JWT_SECRET=$(openssl rand -hex 32)
INTERNAL_KEY=$(openssl rand -hex 24)
PROXY_KEY=$(openssl rand -hex 24)
DB_USER=postgres
DB_PASSWORD=$(openssl rand -hex 16)
CORS_ORIGINS=*
ADMIN_EMAIL=admin1@gmail.com
ADMIN_NAME=Administrator
ADMIN_PASSWORD=Admin1123@
COOKIE_SECURE=false
COMPOSE_FILE=docker-compose.yml:compose/platform.yml:compose/learning.yml:compose/apps.yml
ALLOW_SELF_SIGNUP=false
STUDENT_EMAIL_MODE=college
STUDENT_APP_URL=http://$IP:13000
STAFF_SIGNIN_URL=http://$IP:13001/staff-login
PUBLIC_WEB_URL=http://$IP:13000
OTP_DEV_MODE=true
TRUSTED_HOPS=0
LIVE_CAPACITY=150
EOF
chmod 600 .env
```

To choose the database password yourself, replace the `DB_PASSWORD=` line with your own value (letters and numbers only), **before the first start**.

The other demo passwords follow the same pattern as the admin's: `trainer1@gmail.com` has `Trainer1123@`, and so on for author, reviewer and coordinator. They are set in `scripts/dummy-accounts.js` and are created in step 6.

## 4. Make sure the databases are new

A database keeps the password it was first created with. If this project was started on the server before, remove its old data. This deletes only this project's data, nothing else on the server:

```text
docker volume ls | grep aptiproject
```

If that prints nothing, go to step 5. If it lists volumes:

```text
docker compose down -v
```

## 5. Build and start

The first build takes about 5 to 15 minutes. Running it in the background keeps it going if your connection drops:

```text
cd ~/AptiProject100
nohup docker compose up -d --build > ~/apti-build.log 2>&1 &
tail -f ~/apti-build.log
```

Stop watching with Ctrl+C when the log stops moving (the build keeps running). Then:

```text
docker compose ps
```

## 6. Wait until ready, then add the demo data

```text
until curl -sf http://127.0.0.1:18080/health/services; do sleep 3; done; echo
docker run --rm --network host -v "$PWD":/app -w /app node:22-alpine node scripts/seed-dummy-accounts.js
docker run --rm --network host -v "$PWD":/app -w /app node:22-alpine node scripts/seed-sample-lesson.js
```

This creates the trainer, author, reviewer and coordinator, the demo batch and the demo student (mobile `9000000001`), and a sample lesson. The admin is created by the server itself from `.env`. It is safe to run again.

## 7. Open the ports

```text
ufw status
ufw allow 13000/tcp
ufw allow 13001/tcp
```

If `ufw status` says `inactive`, skip the two `allow` lines. If the Hostinger panel has a firewall, also allow TCP 13000 and 13001 there.

## 8. Check it

```text
IP=$(curl -4 -s ifconfig.me)
curl -s -o /dev/null -w "student app %{http_code}\n" http://127.0.0.1:13000/signin
curl -s -o /dev/null -w "staff console %{http_code}\n" http://127.0.0.1:13001/staff-login
echo "Student: http://$IP:13000    Staff: http://$IP:13001/staff-login"
```

Both should say `200`. Then open the two addresses in a browser on any device.

| Role | Login | Where |
|---|---|---|
| Admin | `admin1@gmail.com` | staff console |
| Trainer | `trainer1@gmail.com` | staff console |
| Content author | `author1@gmail.com` | staff console |
| Content reviewer | `reviewer1@gmail.com` | staff console |
| Programme coordinator | `coordinator1@gmail.com` | staff console |
| Student | mobile `9000000001` | student app: tap Send code, then Use this code |

## Everyday commands

| To | Command |
|---|---|
| See what is running | `cd ~/AptiProject100 && docker compose ps` |
| Follow a log | `docker compose logs -f --tail 100 api-gateway` (or `auth-service`, `web`, ...) |
| Update after you push new code | `cd ~/AptiProject100 && git pull && docker compose up -d --build` |
| Restart one part | `docker compose restart auth-service` |
| Stop (keeps the data) | `docker compose down` |
| Start again | `docker compose up -d` |
| Wipe everything and start new | `docker compose down -v`, then steps 4 to 6 |

Back up all databases:

```text
cd ~/AptiProject100; mkdir -p ~/apti-backups
for p in auth:auth content:content author-editing:author_editing quizpractice:quizpractice assessment:assessment live-classroom:live_classroom analyticsprogress:analyticsprogress; do s=${p%%:*}; d=${p##*:}_db; docker compose exec -T ${s}-service-db pg_dump -U postgres $d | gzip > ~/apti-backups/$d-$(date +%F).sql.gz; done; ls -lh ~/apti-backups
```

## If something goes wrong

| Problem | What to do |
|---|---|
| A port is already in use | Change `WEB_PORT` or `WEB_ADMIN_PORT` in `.env`, and the same number in the three address lines, then `docker compose up -d` |
| The build stops or is "Killed" | Not enough memory: add swap (step 1), then run step 5 again |
| The addresses do not open from outside | Check step 7 and the Hostinger firewall; the `curl` checks in step 8 must say 200 first |
| A service is not healthy | `docker compose ps`, then `docker compose logs --tail 80 <service>` |
| "Admin login failed" while adding demo data | Step 5 has not finished, or the databases were not new (step 4) |

## Later: make it safer

Test mode must be switched off for real students, once an SMS provider exists: set `OTP_DEV_MODE=false` in `.env`, then `docker compose up -d`. Until then students cannot sign in with it off. https needs a domain name. Without one, the staff console cannot keep its offline features and passwords travel unencrypted, so keep the demo private.
