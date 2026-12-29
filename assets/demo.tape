# LyraStack — Runnable Charm VHS Terminal Demo Script
# Render with: vhs assets/demo.tape
# Docs: https://github.com/charmbracelet/vhs

Output assets/demo.gif

Require node

Set Shell "bash"
Set FontFamily "JetBrains Mono"
Set FontSize 15
Set Width 1120
Set Height 640
Set Padding 24
Set WindowBar Colorful
Set BorderRadius 12
Set Theme "TokyoNight"
Set TypingSpeed 40ms

Hide
Type "clear"
Enter
Show

Sleep 500ms
Type "# 1. Validate all 61 explicit-only skills and Codex plugin metadata"
Enter
Sleep 400ms
Type "node scripts/validate-plugin.mjs --no-bun-probe"
Enter
Sleep 2500ms

Type "# 2. Preview all 10 workflow roles (zero-dependency portable preset)"
Enter
Sleep 400ms
Type "node scripts/routes.mjs preview --preset portable"
Enter
Sleep 2500ms

Type "# 3. Inspect active user and project role layers"
Enter
Sleep 400ms
Type "node scripts/routes.mjs show"
Enter
Sleep 2000ms

Type "# 4. Preview configured interrogate reviewers without spending tokens"
Enter
Sleep 400ms
Type "node scripts/check-panel.mjs"
Enter
Sleep 2500ms

Type "# Add --live --only dsh-crew-x --start-desktop when authorized for live probes"
Enter
Sleep 1800ms
