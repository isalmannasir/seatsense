#!/usr/bin/env bash
# Blocks irreversible or production commands before they run. Exit code 2 = block and tell the agent why.
cmd=$(jq -r '.tool_input.command // ""')
block() { echo "BLOCKED by house guardrail: $1. Escalate to the Tech Lead or Muhammad." >&2; exit 2; }
echo "$cmd" | grep -Eq 'git push .*(--force|-f)( |$)'          && block "force push"
echo "$cmd" | grep -Eq 'git push [^ ]+ main( |$)'               && block "push to main"
echo "$cmd" | grep -Eq 'rm -rf (/|~|\.\.|\*)'                    && block "broad delete"
echo "$cmd" | grep -Eiq '\b(drop|truncate) +(table|database|schema)\b' && block "destructive SQL"
echo "$cmd" | grep -Eq '(vercel .*--prod|fly deploy|railway up .*production|terraform apply)' && block "production deploy"
echo "$cmd" | grep -Eq '(\.env|\.pem|id_rsa)'                    && block "secret file access"
echo "$cmd" | grep -Eq '(--no-verify|\.skip\(|test\.only|--passWithNoTests)' && block "skipping checks or tests"
exit 0
