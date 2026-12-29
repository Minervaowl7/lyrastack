Output assets/lyra/panel.gif
Require node
Set Shell "bash"
Set FontFamily "DejaVu Sans Mono"
Set FontSize 25
Set Width 944
Set Height 418
Set Padding 26
Set WindowBar Colorful
Set BorderRadius 14
Set Theme "GitHub Dark"
Set Framerate 18
Set TypingSpeed 36ms

Hide
Type "clear"
Enter
Sleep 450ms
Show
Type "node scripts/check-panel.mjs --only dsh-crew-x"
Sleep 260ms
Enter
Wait+Screen@8s /"seats"/
Sleep 5s
