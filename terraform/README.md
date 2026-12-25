# Stockfish Studio — AWS Amplify Terraform

Provisions AWS Amplify Hosting (`WEB_COMPUTE` / Next.js SSR by default, or `WEB` static export) for the single-module application in `web/`.

## Architecture Note: Running the Native C++ Stockfish Binary

AWS Amplify Hosting executes Next.js SSR on managed serverless compute, which is ideal for the web frontend and BFF routes, **not** for keeping a native multi-threaded C++ `stockfish` UCI process and ~80–120 MB `.nnue` file resident in memory.

Recommended production layout:
1. **Frontend (this Terraform stack):** Deploy `web/frontend` on AWS Amplify (`platform = "WEB_COMPUTE"`).
2. **Engine API Backend (`web/Dockerfile`):** Run the single-module Node/Express + compiled Linux AVX2 Stockfish container on AWS App Runner, ECS Fargate, or EC2.
3. Set `next_public_api_url` in `terraform.tfvars` to the backend HTTPS endpoint.

For local development or single-container deployments (`npm start` inside `web/`), `NEXT_PUBLIC_API_URL` stays empty and `server.ts` serves both the Next.js UI and `/api/engine/*` from the same origin.

## Usage

```bash
cd terraform
cp terraform.tfvars.example terraform.tfvars
# Edit terraform.tfvars with your repository URL and optional API URL / domain

# Provide GitHub PAT securely via environment variable
export TF_VAR_github_access_token="ghp_your_token"

terraform init
terraform plan
terraform apply
```

## Outputs

- `amplify_app_id` — Amplify application ID
- `primary_branch_url` — Live HTTPS URL for the configured branch
- `amplify_service_role_arn` — Least-privilege IAM service role ARN
- `cloudwatch_log_group_name` — CloudWatch log group for retention
- `custom_domain_certificate_verification_dns_record` — DNS record if `custom_domain` is set
