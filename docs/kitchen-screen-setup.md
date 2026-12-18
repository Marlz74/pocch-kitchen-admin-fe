# Kitchen screen setup

The Kitchen screen shows new orders as soon as the counter confirms payment, sounds an alert, and lets kitchen staff tap **Ready**. Tickets are printed by the [print agent](kitchen-print-agent.md).

## Set it up

1. **Create a user** with the **Kitchen staff** role for this kitchen (any role with `orders.kitchen` works).
2. **Set up the printer** with [kitchen-print-agent.md](kitchen-print-agent.md).
3. **Make a Chrome shortcut** that opens the screen in its own window, and put it in the Startup folder:

   ```
   chrome.exe --app=https://<admin-app-address>/kitchen --autoplay-policy=no-user-gesture-required --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows
   ```

   Close all Chrome windows before first use. Add `--kiosk-printing` only if the kitchen has no print agent.
4. **Turn off sleep and the screen saver**, and set the PC to log in automatically.
5. **Sign in** with the Kitchen staff user. It's remembered on this PC.
6. **Turn on alerts.** Click the red **Desktop alerts off — turn on** pill and allow notifications. Tap the screen once if it says **Sound off**.
7. **Click Test print.** A "TEST TICKET" should print. Use the square icon for **Full screen**.

## What it does

- New orders arrive live. The alert repeats every 4 seconds for 30 seconds; tap **Seen** to stop it.
- The board also refreshes every 60 seconds when **Live**, and every 30 seconds when **Reconnecting…**.
- Timer refreshes pause while the window is hidden and catch up as soon as it's shown.
- **Reprint** on any card prints the ticket again.

## Troubleshooting

| Problem | Fix |
|---|---|
| Amber **Reconnecting…** | Orders still arrive every 30 seconds. Check the PC's internet. |
| Red **Sound off** | Tap the screen once, or use the shortcut. Check the volume. |
| No desktop pop-ups | Click the red alerts pill and allow. If "blocked", allow notifications for the site in Chrome settings. |
| Red **Printer offline** or amber printer pill | See [print agent troubleshooting](kitchen-print-agent.md#troubleshooting). |
| Grey **Printing from this browser** | No printer is set up for this kitchen. Add one with the print agent. |
