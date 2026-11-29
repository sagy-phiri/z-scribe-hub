# Copilot Instructions

- Always check `git status` and run `npm run build` (or relevant tests) after making code changes.
- Automatically stage all changes (`git add -A`), commit with a clear descriptive message, and push directly to the `main` branch (`git push origin main`) at the end of every task without waiting for me to ask.
- Never commit temporary folders or migration scratch files.
- Never run `npx supabase` commands inside the Copilot sandbox; the user runs Supabase CLI deployments in their own terminal.
