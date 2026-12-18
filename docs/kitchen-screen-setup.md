# Kitchen screen and ticket printer: setup

How the kitchen PC shows new orders and sounds an alert when the counter confirms an order's payment.

**Printing:** kitchen tickets are printed by the **print agent**, a background program on the PC the printer is plugged into. It works with any printer and any browser. Set it up with [kitchen-print-agent.md](kitchen-print-agent.md). A kitchen without a print agent prints from this screen in Chrome instead; that fallback is described under [Printing from the browser](#printing-from-the-browser-no-print-agent).

## How it works

1. The counter (coffee shop) confirms payment. The order moves to **Preparing**.
2. The print agent prints the ticket. At the same time, the Kitchen screen shows the order, plays an alert and shows a desktop notification.
3. When the food is done, kitchen staff tap **Ready** and confirm. The counter gets a notification.
4. The counter hands the order over and marks it **Completed**.

Each order prints and alerts only once, even with two Kitchen screens open or after a reconnect. If the printer or PC was off, the missed tickets print as soon as they are back. Every card has a **Reprint** button.

## What you need

- A PC or screen at the kitchen with a modern browser. Chrome is recommended for the kiosk shortcut below.
- A printer set up with the print agent (any type: 80/58 mm receipt, label or office).
- A user with the **Kitchen (prep)** role for this kitchen. This role can only see the Kitchen screen, mark orders Ready and reprint tickets.

## One-time setup

1. **Set up the printer and print agent** with [kitchen-print-agent.md](kitchen-print-agent.md).
2. **Turn on the printer's beep.** Most kitchen printers have a "buzzer on print / cut" setting, through a DIP switch or the maker's setup utility. Turn it on so the printer beeps for each ticket.
3. **Create a Chrome shortcut** that opens the Kitchen screen as its own window:

   ```
   chrome.exe --app=https://<admin-app-address>/kitchen --kiosk-printing --autoplay-policy=no-user-gesture-required --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows
   ```

   What the flags do:

   | Flag | Why |
   |---|---|
   | `--app=…/kitchen` | Opens the Kitchen screen in its own window, without tabs or an address bar. |
   | `--kiosk-printing` | Only needed without a print agent: prints straight to the default printer, with no print dialog. |
   | `--autoplay-policy=no-user-gesture-required` | Lets the alert play without anyone clicking first. |
   | `--disable-background-timer-throttling`, `--disable-renderer-backgrounding`, `--disable-backgrounding-occluded-windows` | Keep the screen fully awake when it's minimised or behind other windows, so orders, alerts and polling don't slow down. |

   Put the shortcut in the Startup folder so the screen opens when the PC starts. Close every other Chrome window before using the shortcut the first time; Chrome only applies flags when it starts.
4. **Turn off sleep and the screen saver**, and set the PC to log in automatically.
5. **Sign in once** with the Kitchen (prep) user. The Kitchen screen opens straight to the board.
6. Click the red **Desktop alerts off — turn on** pill (or **Turn on** in the red banner) and allow notifications. The pill turns green. New orders then pop up with the system sound, even when the window is minimised.
7. Click **Test print**. With a print agent, a "TEST TICKET" prints on the kitchen printer within a few seconds.

## Day to day

The top bar shows the screen's status as coloured pills. **Green** means good, **amber** means it is recovering by itself, and **red** needs someone to act.

| Pill | Green | Amber or red, and what to do |
|---|---|---|
| Connection | **Live** | Amber **Reconnecting…**: the screen still checks for new orders every 30 seconds. If it stays amber, check the PC's internet. |
| Sound | **Sound on** | Red **Sound off — tap anywhere**: tap the screen once, or use the shortcut with the autoplay flag. |
| Desktop alerts | **Desktop alerts on** | Red **Desktop alerts off — turn on**: click it and allow. Pop-ups while the window is minimised only work when this pill is green. Red **blocked**: allow notifications for the site in Chrome settings. |
| Printer | **Printer online · name** | Amber **Printer: N failed** or **needs attention**: the banner says what's wrong; fix the printer, then use Reprint. Red **Printer offline**: tickets are waiting and print when it's back; check the printer and the kitchen PC. Grey **Printing from this browser**: no print agent is set up for this kitchen. |

- A new order sounds the alert at once, even when the window is minimised, and repeats every 4 seconds for 30 seconds. Tap **Seen** to stop it.
- When there are new orders, the window title flashes "(2) New orders" in the taskbar.
- If a ticket is lost or unreadable, tap **Reprint** on the order's card.
- **Full screen** (the square icon) hides everything else on the PC's screen.

## Printing from the browser (no print agent)

Only for a kitchen with no printer in **Organisation → Printers**. The Kitchen screen then prints each ticket through Chrome's printing, to the PC's default printer:

- Start Chrome with the shortcut above, including `--kiosk-printing`, so there's no print dialog.
- Set the printer as the PC's default, with the paper size and margins matching the roll.
- The printer's driver must accept what Chrome sends. A Linux "Generic Text-Only" queue does not, and nothing prints.
- The screen can't tell whether paper came out. Tickets printed while the window was hidden are listed in a yellow strip, **"Printed while this window was hidden — check the printer"**. Tap **Reprint** for any that didn't come out.

This mode depends on Chrome and on the window staying open. Use the print agent for dependable printing.

## If tickets don't print

| Symptom | Check |
|---|---|
| Red **Printer offline** or amber pill | See [kitchen-print-agent.md → Troubleshooting](kitchen-print-agent.md#troubleshooting). |
| A print dialog appears (browser printing) | Chrome was not started with `--kiosk-printing`. Close all Chrome windows and use the shortcut. Better: set up the print agent. |
| Nothing prints, no dialog (browser printing) | The printer is not the default, is off or out of paper, or its driver can't take Chrome's output. Set up the print agent. |
| "Sound off" | Tap the screen once, or use the shortcut with the autoplay flag. Check the PC's volume. |
| No desktop pop-ups | Click the red **Desktop alerts off** pill and allow; it should turn green. If it says "blocked", allow notifications for the site in Chrome settings, and check Windows "Notifications & actions" is on for Chrome. |
| Orders appear but never print (browser printing) | Another Kitchen screen already printed them. Check the other screen, or use Reprint. |
