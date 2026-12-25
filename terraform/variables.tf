variable "aws_region" {
  description = "AWS region where the Amplify app and supporting resources are deployed."
  type        = string
  default     = "us-east-1"
}

variable "app_name" {
  description = "Name of the AWS Amplify application."
  type        = string
  default     = "stockfish-studio"
}

variable "environment" {
  description = "Deployment environment label (e.g. dev, staging, prod)."
  type        = string
  default     = "prod"

  validation {
    condition     = contains(["dev", "staging", "prod"], var.environment)
    error_message = "environment must be one of: dev, staging, prod."
  }
}

variable "repository_url" {
  description = "Git repository URL connected to AWS Amplify (e.g. https://github.com/org/Stockfish)."
  type        = string
}

variable "github_access_token" {
  description = "GitHub personal access token for Amplify repository webhook integration. Provide via TF_VAR_github_access_token or Secrets Manager."
  type        = string
  sensitive   = true
  default     = null
}

variable "branch_name" {
  description = "Primary Git branch to build and deploy."
  type        = string
  default     = "main"
}

variable "monorepo_app_root" {
  description = "Subdirectory containing the single-module Next.js + Node.js application."
  type        = string
  default     = "web"
}

variable "platform" {
  description = "Amplify hosting platform: WEB_COMPUTE for Next.js SSR, or WEB for static export."
  type        = string
  default     = "WEB_COMPUTE"

  validation {
    condition     = contains(["WEB", "WEB_COMPUTE"], var.platform)
    error_message = "platform must be either WEB or WEB_COMPUTE."
  }
}

variable "next_public_api_url" {
  description = "Base URL of the Stockfish Node/Express API backend (e.g. https://api.example.com). Leave empty for same-origin single-module hosting."
  type        = string
  default     = ""
}

variable "reference_bench_signature" {
  description = "Expected Stockfish depth-13 bench node signature displayed in the Bench Explorer UI."
  type        = number
  default     = 2812857
}

variable "custom_domain" {
  description = "Optional custom root domain to attach to the Amplify app (e.g. chess.example.com). Leave empty to use default *.amplifyapp.com domain."
  type        = string
  default     = ""
}

variable "domain_prefix" {
  description = "Subdomain prefix when custom_domain is set (use empty string for apex domain)."
  type        = string
  default     = ""
}

variable "enable_auto_branch_creation" {
  description = "Automatically create Amplify preview environments for matching branches."
  type        = bool
  default     = false
}

variable "enable_pull_request_preview" {
  description = "Enable pull request preview deployments on the primary branch."
  type        = bool
  default     = true
}

variable "log_retention_days" {
  description = "Retention period in days for Amplify CloudWatch log group."
  type        = number
  default     = 30
}

variable "extra_environment_variables" {
  description = "Additional environment variables injected into the Amplify app."
  type        = map(string)
  default     = {}
}

variable "tags" {
  description = "Additional AWS resource tags."
  type        = map(string)
  default     = {}
}
