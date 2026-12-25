output "amplify_app_id" {
  description = "AWS Amplify application ID."
  value       = aws_amplify_app.stockfish_web.id
}

output "amplify_app_arn" {
  description = "AWS Amplify application ARN."
  value       = aws_amplify_app.stockfish_web.arn
}

output "amplify_default_domain" {
  description = "Default Amplify domain (*.amplifyapp.com)."
  value       = aws_amplify_app.stockfish_web.default_domain
}

output "primary_branch_url" {
  description = "HTTPS URL of the deployed primary branch."
  value       = "https://${aws_amplify_branch.primary.branch_name}.${aws_amplify_app.stockfish_web.default_domain}"
}

output "amplify_service_role_arn" {
  description = "ARN of the IAM service role used by AWS Amplify."
  value       = aws_iam_role.amplify_service_role.arn
}

output "cloudwatch_log_group_name" {
  description = "CloudWatch log group created for Amplify."
  value       = aws_cloudwatch_log_group.amplify.name
}

output "custom_domain_certificate_verification_dns_record" {
  description = "DNS verification CNAME record if a custom domain is configured."
  value       = length(aws_amplify_domain_association.custom) > 0 ? aws_amplify_domain_association.custom[0].certificate_verification_dns_record : null
}
