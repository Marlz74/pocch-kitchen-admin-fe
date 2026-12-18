# Kitchen printer and print agent

The print agent is a small program on the PC the kitchen printer is plugged into. It prints every kitchen ticket by itself, on any printer, with or without a browser open. If the printer or PC is off, tickets wait and print when it's back. Current version: **1.1.4**.

## Connect a kitchen printer

1. **Install the printer on the PC.** Install the maker's driver and print a test page. Label printers in label mode (for example Xprinter) don't need a driver.
2. **Add it in the admin app.** **Organisation** → **Printers** (button on the kitchen's row) → **Add printer**.
   - **How it prints:** **Raw ESC/POS** for receipt rolls, **Label printer (TSPL)** for sticker printers, **Printer driver (any printer)** for anything else.
   - **Paper** or **Label size** to match. **Prints:** leave all unticked to print every order.
3. **Copy the key and command.** They're shown **once**. Lost them? Use the key button on the printer to make a new key.
4. **Download the agent** from the same screen (Windows, Mac or Linux tab) and move it to the folder shown there.
5. **Run the command shown on screen.**
   - Windows: Start menu → type `cmd` → right-click **Command Prompt** → **Run as administrator**, paste, Enter.
   - Mac and Linux: open **Terminal**, paste, Enter. **Never use `sudo`.**

   Wait for **Installed**. It now runs in the background and starts with the computer.
6. **Test.** Click **Test** on the printer (or **Test print** on the Kitchen screen). A "TEST TICKET" prints within a few seconds.
7. **Check it's Online.** The printer's card shows **Online**, and the Kitchen screen shows a green **Printer online** pill.

Not the PC's default printer? Run `pocch-print-agent list-printers`, then add `--printer "Exact name"` to the install command.

## Development

On your own machine, save the settings without installing a background service, then run it in a terminal:

```bash
pocch-print-agent setup --server http://localhost:8001 --key <printer-key>
pocch-print-agent run
```

It shows the log on screen. Press **Ctrl+C** to stop.

## Update the agent

When the printer's card shows **Update available**:

1. Download the new version from the same set-up screen and replace the old file in the same folder.
2. Mac and Linux: `chmod +x pocch-print-agent` (Mac: also the `xattr` step from the install command).
3. Run `pocch-print-agent restart`. Settings are kept.

## Useful commands

`status` (is it working?), `list-printers`, `test-print` (prints without the server), `start`, `stop`, `restart`, `uninstall`, `version`.

Log file: `agent.log` in `C:\ProgramData\PocchPrintAgent\` (Windows), `~/.config/pocch-print-agent/` (Linux), `~/Library/Application Support/PocchPrintAgent/` (Mac).

## Troubleshooting

| Problem | Fix |
|---|---|
| Printer shows **Offline** | Is the PC on? Run `pocch-print-agent status` and check the log. |
| "run this without sudo" | Mac/Linux: run the same command again without `sudo`. |
| "failed (run this window as Administrator)" | Windows: reopen Command Prompt with **Run as administrator**. |
| "the server refused this printer's key" | The printer was removed or got a new key. Run the install command again with the current key. |
| "Printed" but no paper comes out | Wrong mode. Print the printer's self-test page (hold **FEED** while turning it on); if it shows `SIZE`/`GAP`, choose **Label printer (TSPL)**. |
| Text off the sticker or blank stickers | Click **Label size check** and fix the size under **Edit**. |
| A ticket failed | Fix the printer, then **Retry** in Organisation → Printers → Tickets, or **Reprint** on the order card. |

More detail (all commands, building and releasing): [print agent README](../../kitchen-print-agent/README.md).
