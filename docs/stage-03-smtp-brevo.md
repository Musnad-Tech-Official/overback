# Brevo SMTP setup (proposal, 2026-12-05)

Preferred free provider: Brevo, 300 email sends/day, no card required for the free tier. A 30-day theoretical maximum is 9,000; unused daily credits do not roll over. Transactional mail can be queued when daily capacity is exhausted; an old OTP must never be treated as valid because of queue delay. Verify account activation and sender-domain ownership before any deployment. Alternatives: Resend 3,000/month and 100/day; SMTP2GO 1,000/month and 200/day; MailerSend 500/month and 100/day after approval.

References: https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan ; https://help.brevo.com/hc/en-us/articles/208589409-About-Brevo-s-pricing-plans ; https://resend.com/pricing ; https://www.smtp2go.com/faq/ ; https://www.mailersend.com/help/plans-features-and-limits

Setup (operator only; no secrets in Git, Docs or chat):
1. Create/use the company's free Brevo account; activate transactional mail. Authenticate a company-owned sender domain or dedicated subdomain using the DNS records supplied by Brevo. Keep existing mail DNS intact; avoid duplicate DMARC records. Choose a verified sender address, e.g. no-reply@auth.<owned-domain> (placeholder only).
2. In Brevo Settings > SMTP & API > SMTP, create an Overback-specific SMTP key. In Supabase Auth > SMTP Settings, enable custom SMTP, host smtp-relay.brevo.com, port 587 (STARTTLS), username the displayed SMTP login, password the dedicated SMTP key, sender email the verified address, sender name Overback | أوفر باك. Never use a general API key or account password.
3. Enable confirm email; retain the Arabic confirmation and recovery OTP templates from supabase/templates, configure short OTP expiry, minimum password length 12, sensible per-address and project rate limits, and backend abuse protection. Disable transactional link tracking for auth. Start with a conservative quota (Supabase default custom SMTP 30/hour); ensure aggregate daily traffic stays below Brevo 300/day. UI cooldown is not a security or quota boundary.
4. Test delivery and expiry/replay with controlled recipients only. Keep both deployment OTP flags false until end-to-end testing succeeds. Do not send live emails as part of CI. Verify provider logs and Gmail/Outlook delivery; test actual Yemen delivery independently. If no domain is owned, pause rather than buy one without approval.

Docs: https://developers.brevo.com/docs/smtp-integration ; https://help.brevo.com/hc/en-us/articles/7959631848850-Create-and-manage-your-SMTP-keys ; https://help.brevo.com/hc/en-us/articles/10905415650322-Which-SMTP-port-should-I-use-Port-587-465-or-2525 ; https://help.brevo.com/hc/en-us/articles/12163873383186-Authenticate-your-domain-with-Brevo-Brevo-code-DKIM-DMARC ; https://supabase.com/docs/guides/auth/auth-smtp

No provider account, sender, DNS, SMTP credentials or hosted templates were configured in this commit.
