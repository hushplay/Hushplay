# Add email login to your own copy (optional)

Keep your keys out of the repository.

1. Create a free Supabase project and run `backend/supabase.sql` in its SQL Editor.
2. **Authentication > Emails > SMTP settings**: add an email sender (Brevo, Resend, SES…). Templates stay locked until you do.
3. **Templates**: in *Magic link or OTP* and *Confirm sign up*, put `Your code is {{ .Token }}`.
4. In `extension/config.js`, add the project URL and publishable key (never a secret key) and set `emailCodesReady: true`. `requireLogin: true` blocks nothing until people sign in.

Try it without Supabase: `ruby tools/dev-auth-server.rb`, then use `http://127.0.0.1:54321` and key `test`.

The check runs on the user's own machine, so it can't stop a determined person from removing it.
