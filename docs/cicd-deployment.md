# Automatic CI/CD Deployment Workflow & Branch Strategy

**Workflows:** [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) + [`.github/actions/aws-deploy/action.yml`](../.github/actions/aws-deploy/action.yml)

---

## 1. Branch & GitHub Environment Strategy

| Branch | Trigger Event | GitHub Environment | Actions Executed |
| --- | --- | --- | --- |
| **Feature / Bug Branches (`testing/*`, `deployment/*`)** | PR into `develop` or `main` | None | `lint-test-build` ONLY (Compose validation, IAM JSON check, `npm ci`, Postgres/LocalStack migrations + seeds, 56 Jest tests, ESLint + Vitest + Vite build, high/critical `npm audit`, production Docker builds for Backend/Frontend/Lambdas). Zero AWS deployment! |
| **`develop`** | Push to `develop` (or manual dispatch) | **`staging`** | Runs `lint-test-build`, then deploys to **Staging EC2** ONLY when `vars.DEPLOY_ENABLED == 'true'` and `vars.AWS_ROLE_TO_ASSUME` is configured (no AWS keys stored in Secrets!). |
| **`main`** | Push to `main` (PR merge after review) | **`production`** (**Required manual reviewers enabled**) | Runs `lint-test-build`, waits for GitHub Environment **production reviewer approval**, pushes commit-SHA ECR images, applies reviewed migrations once, deploys via SSM with automatic container rollback on health failure. |

> **Important Guardrail:** Commits NEVER run `provision-aws.ps1` or create new paid AWS infrastructure automatically—deployments strictly update containers/Lambdas inside pre-approved infrastructure while preserving PostgreSQL & S3 data.

---

## 2. One-Time GitHub Repository Setup (`Settings -> Environments`)

Create two GitHub Environments: **`staging`** and **`production`** (enable **Required reviewers** on `production` and optionally on `staging`).

Configure **Environment Variables (`vars`)** cleanly per environment:
- `DEPLOY_ENABLED`: `'true'` (keep `'false'` or unset until EC2 + DB are ready!)
- `AWS_ROLE_TO_ASSUME`: `arn:aws:iam::<ACCOUNT_ID>:role/busgo-github-deploy-role`
- `AWS_REGION`: `eu-central-1`
- `PROJECT_PREFIX`: `busgo-staging` (for staging) / `busgo-prod` (for production)
- `EC2_INSTANCE_ID`: `i-0xxxxxxxxxxxxxxxxx` (must carry EC2 tag `BusGoDeploy=true`)
- `TARGET_PLATFORM`: `linux/arm64` (for `t4g.small`) or `linux/amd64` (for `t3.micro`/`t3.small`)
- `VITE_API_BASE_URL`: `/api/v1`
- `PUBLIC_BASE_URL`: `https://<your-cloudfront-or-domain>`
- `DEPLOY_LAMBDAS`: `'true'` or `'false'` (controls whether SQS Lambda code bundles also update on deploy)

---

## 3. Daily Developer Redeployment Workflow (PowerShell / Terminal)

After initial infrastructure & EC2 `.env.production` setup is complete, every future code update deploys automatically cleanly:

```powershell
# 1. Test locally first
git checkout develop
# ... edit code ...
git add .
git commit -m "Update application feature"
git push origin develop
```

1. **Staging Auto-Update:** Pushing to `develop` triggers CI (`lint-test-build`) -> builds & tags commit-SHA Docker images on GitHub Runners (zero CPU hit on EC2!) -> pushes to ECR -> runs `npm run migrate` & `npm run bootstrap-admin` once -> pulls prebuilt images on EC2 via SSM -> restarts containers cleanly without touching DB data -> verifies `http://127.0.0.1/api/v1/health?strict=true` and `PUBLIC_BASE_URL`.
2. **Production Release via Pull Request:** Once verified on Staging, open a Pull Request from `develop` -> `main`, review & merge, then approve the **`production`** deployment gate in GitHub Actions UI.
3. **Automatic Rollback:** If the post-deploy health check fails on EC2, `.github/actions/aws-deploy/action.yml` immediately reverts containers to `.previous_image_tag` without rolling back database migrations.
