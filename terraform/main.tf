data "aws_caller_identity" "current" {}

data "aws_iam_policy_document" "amplify_assume_role" {
  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["amplify.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "amplify_service_role" {
  name               = "${var.app_name}-${var.environment}-amplify-role"
  assume_role_policy = data.aws_iam_policy_document.amplify_assume_role.json
}

data "aws_iam_policy_document" "amplify_logging" {
  statement {
    sid    = "AllowCloudWatchLogs"
    effect = "Allow"
    actions = [
      "logs:CreateLogGroup",
      "logs:CreateLogStream",
      "logs:DescribeLogGroups",
      "logs:PutLogEvents",
    ]
    resources = [
      "arn:aws:logs:${var.aws_region}:${data.aws_caller_identity.current.account_id}:log-group:/aws/amplify/${var.app_name}-*",
      "arn:aws:logs:${var.aws_region}:${data.aws_caller_identity.current.account_id}:log-group:/aws/amplify/${var.app_name}-*:*",
    ]
  }
}

resource "aws_iam_role_policy" "amplify_logging" {
  name   = "${var.app_name}-${var.environment}-logs-policy"
  role   = aws_iam_role.amplify_service_role.id
  policy = data.aws_iam_policy_document.amplify_logging.json
}

resource "aws_cloudwatch_log_group" "amplify" {
  name              = "/aws/amplify/${var.app_name}-${var.environment}"
  retention_in_days = var.log_retention_days
}

locals {
  base_env_vars = {
    AMPLIFY_MONOREPO_APP_ROOT = var.monorepo_app_root
    NODE_ENV                  = "production"
    NEXT_PUBLIC_API_URL       = var.next_public_api_url
    STOCKFISH_REFERENCE_BENCH = tostring(var.reference_bench_signature)
    _LIVE_UPDATES             = jsonencode([{ pkg = "node", type = "nvm", version = "22" }])
  }

  build_spec = <<-EOT
    version: 1
    applications:
      - appRoot: ${var.monorepo_app_root}
        frontend:
          phases:
            preBuild:
              commands:
                - npm ci
            build:
              commands:
                - npm run build
          artifacts:
            baseDirectory: ${var.platform == "WEB" ? "frontend/out" : "frontend/.next"}
            files:
              - '**/*'
          cache:
            paths:
              - node_modules/**/*
              - frontend/.next/cache/**/*
  EOT
}

resource "aws_amplify_app" "stockfish_web" {
  name         = "${var.app_name}-${var.environment}"
  repository   = var.repository_url
  access_token = var.github_access_token
  platform     = var.platform

  iam_service_role_arn        = aws_iam_role.amplify_service_role.arn
  enable_auto_branch_creation = var.enable_auto_branch_creation
  enable_branch_auto_deletion = var.enable_auto_branch_creation

  build_spec = local.build_spec

  environment_variables = merge(local.base_env_vars, var.extra_environment_variables)

  # Ensure Next.js routes and static assets resolve properly under both SSR and static modes
  dynamic "custom_rule" {
    for_each = var.platform == "WEB" ? [1] : []
    content {
      source = "</^[^.]+$|\\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json|webp)$)([^.]+$)/>"
      status = "200"
      target = "/index.html"
    }
  }

  dynamic "custom_rule" {
    for_each = var.platform == "WEB" ? [1] : []
    content {
      source = "/<*>"
      status = "404-200"
      target = "/index.html"
    }
  }

  auto_branch_creation_config {
    enable_auto_build           = var.enable_auto_branch_creation
    enable_pull_request_preview = var.enable_pull_request_preview
    framework                   = var.platform == "WEB_COMPUTE" ? "Next.js - SSR" : "Next.js - SSG"
    stage                       = "DEVELOPMENT"
  }

  lifecycle {
    ignore_changes = [
      # Avoid unnecessary token drift when token is rotated or managed outside Terraform state
      access_token,
    ]
  }
}

resource "aws_amplify_branch" "primary" {
  app_id      = aws_amplify_app.stockfish_web.id
  branch_name = var.branch_name
  framework   = var.platform == "WEB_COMPUTE" ? "Next.js - SSR" : "Next.js - SSG"
  stage       = var.environment == "prod" ? "PRODUCTION" : "DEVELOPMENT"

  enable_auto_build           = true
  enable_pull_request_preview = var.enable_pull_request_preview

  environment_variables = {
    NEXT_PUBLIC_API_URL = var.next_public_api_url
  }
}

resource "aws_amplify_domain_association" "custom" {
  count       = var.custom_domain != "" ? 1 : 0
  app_id      = aws_amplify_app.stockfish_web.id
  domain_name = var.custom_domain

  sub_domain {
    branch_name = aws_amplify_branch.primary.branch_name
    prefix      = var.domain_prefix
  }
}
