# Domain, HTTPS & Mobile Camera Compatibility Guide

**Requirement:** Support HTTPS for secure `HttpOnly` authentication cookies, Chapa webhooks, password reset links, and mobile browser camera QR scanning (`getUserMedia` requires a secure `https://` origin)—**without purchasing a domain or paying `$18+/mo` for an Application Load Balancer**.

---

## 1. Zero-Cost & Minimal-Cost HTTPS Options Compared

| Option | Domain Cost | AWS LB Cost | Certificate Cost | Works for Mobile QR Camera & Chapa? | Setup Effort |
| --- | --- | --- | --- | --- | --- |
| **Option 1: Amazon CloudFront CDN fronting EC2 (`*.cloudfront.net`)** *(Recommended when no domain owned)* | **`$0`** | **`$0`** | **`$0` (AWS managed)** | **YES** (Valid public HTTPS URL `https://dxxxx.cloudfront.net`) | 10 min |
| **Option 2: Existing Domain / Free Subdomain + Let's Encrypt on EC2 Nginx (`nginx.ssl.conf`)** | **`$0`** (existing domain) | **`$0`** | **`$0` (Certbot)** | **YES** (`301` HTTP->HTTPS, HSTS, full TLS 1.3) | 15 min |
| **Option 3: AWS API Gateway HTTPS (`*.execute-api.region.amazonaws.com`)** | **`$0`** | Only used in Config B | **`$0`** | API only (frontend still needs CloudFront/S3/Nginx HTTPS) | Config B only |

---

## 2. Option 1 Setup — Free HTTPS via Amazon CloudFront (`$0` Domain & `$0` ALB)

CloudFront includes **1 TB egress + 10M HTTPS requests/month permanently under AWS Always Free**.

1. In AWS Console -> **CloudFront -> Create distribution**:
   - **Origin domain:** Enter your EC2 **Public IPv4 DNS hostname** (e.g., `ec2-x-x-x-x.eu-central-1.compute.amazonaws.com`). *(Do NOT enter raw IPv4; AWS accepts EC2 public DNS directly!)*
   - **Protocol:** `HTTP only` (Port `80` — edge client->CloudFront stays full **HTTPS**, avoiding self-signed origin issues; lock EC2 port `80` SG to AWS CloudFront Managed Prefix List once verified if desired).
   - **Default Cache Behavior:**
     - **Viewer protocol policy:** **`Redirect HTTP to HTTPS`**
     - **Allowed HTTP methods:** `GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE`
     - **Cache policy:** `CachingOptimized` (default for static HTML/JS/CSS)
   - **Add a Second Behavior (`/api/*`):**
     - **Path pattern:** `/api/*`
     - **Viewer protocol policy:** `Redirect HTTP to HTTPS`
     - **Allowed HTTP methods:** `GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE`
     - **Cache policy:** **`CachingDisabled`** (CRITICAL so API responses, auth, and live seat polls are never cached!)
     - **Origin request policy:** **`AllViewer`** (forwards `Authorization`, `Cookie`, `X-CSRF-Token`, `Host`, and `Origin` headers to Nginx/Express!)
2. Copy the assigned distribution URL (e.g., `https://d123example.cloudfront.net`) and set it in `.env.production`:
   ```ini
   FRONTEND_URL=https://d123example.cloudfront.net
   CORS_ORIGINS=https://d123example.cloudfront.net
   ```
   And configure Chapa webhook URL to: `https://d123example.cloudfront.net/api/v1/payments/webhook`.

---

## 3. Option 2 Setup — Existing Subdomain + Let's Encrypt on EC2 Nginx

If you already own a domain (or have an organization subdomain like `busgo.university.edu.et`), point an DNS `A` record to your EC2 IPv4 and use [`infrastructure/nginx/nginx.ssl.conf`](../infrastructure/nginx/nginx.ssl.conf):
1. Ensure ports `80` and `443` are open in EC2 Security Group.
2. Run Certbot via Docker (`certbot/certbot`) or AL2023 `dnf install certbot` to write certs into `/etc/letsencrypt/live/<your-domain>/`.
3. Mount `/etc/letsencrypt` and `nginx.ssl.conf` into the `frontend` Nginx container; schedule weekly `certbot renew --quiet && docker compose -f docker-compose.prod.yml restart frontend`.

---

## 4. Verification Checklist After Enabling HTTPS

- Visiting `http://...` redirects (`301`) cleanly to `https://...` with zero mixed-content warnings.
- Browser devtools confirms `refreshToken` / `csrfToken` cookies set cleanly (`HttpOnly`, `SameSite=Lax`, and Origin check matches `FRONTEND_URL`).
- Opening `/inspector/scan` on a mobile smartphone (`Safari` iOS / `Chrome` Android) grants camera permission (`getUserMedia`) over HTTPS and falls back to manual reference entry seamlessly.
- Refreshing any SPA route directly (e.g., `https://.../operator/trips`, `/admin/monitoring`, `/passenger/bookings`) returns HTTP `200` via Nginx `try_files $uri $uri/ /index.html`.
