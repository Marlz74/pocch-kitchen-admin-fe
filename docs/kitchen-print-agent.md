# Kitchen print agent: setup and troubleshooting

The print agent is a small program that runs in the background on the PC the kitchen printer is plugged into. It prints every kitchen ticket automatically, on any printer, whatever browser the counter and kitchen use, and whether or not anyone has a window open.

## How it works

1. The counter confirms payment and the order moves to **Preparing**.
2. The server queues a ticket for each printer in that kitchen.
3. The agent on the kitchen PC checks for tickets every 3 seconds. It takes one, prints it, and reports **printed** or **failed** to the server.
4. The Kitchen screen still sounds the alert and shows the order, and staff still tap **Ready** there. It no longer prints itself.

What happens when something goes wrong:

| Situation | What happens |
|---|---|
| Printer unplugged, off, paused or out of paper | Tickets wait in the queue and print as soon as the printer is back. The Kitchen screen shows a red **Printer offline** pill and banner. |
| Kitchen PC off or offline | The same: tickets wait, and print when the PC is back. Tickets older than 12 hours are skipped, not printed late. |
| The printer refuses a ticket | The agent tries up to 5 times, then marks it **failed**. The Kitchen screen shows an amber pill, and an admin can retry it in **Organisation → Printers → Tickets**. |
| Order cancelled before it printed | The ticket is skipped. |
| Two agents, or a dropped connection | Each ticket is claimed once, so it never prints twice. A claim with no answer after 2 minutes is offered again. |

A kitchen with no printer set up keeps printing from the Kitchen screen in Chrome, as before (see [kitchen-screen-setup.md](kitchen-screen-setup.md)).

## What you need

- The PC the printer is plugged into, with Windows 10/11, Linux or macOS. It must stay on during service hours.
- The printer's own driver, installed so that a test page prints from the PC. This is what lets the agent work with any printer.
- Network access from that PC to the Kitchen API (HTTPS in production).
- `pocch-print-agent.exe` (Windows), or `pocch-print-agent` (Linux or macOS), built from the `kitchen-print-agent` repository.
- An admin with **Organisation** access, to create the printer and its key.

## One-time setup

### 1. Install the printer

Install the maker's driver and print a Windows test page.

- **Receipt printers** (80 or 58 mm): in the printer's preferences, set the paper to the roll width and turn on "cut after document" if it has one.
- **Label printers** (for example the Xprinter XP-365B): no driver is needed. Choose **Label printer (TSPL)** in step 2 and set the label size.
- **Not sure what you have?** Print the printer's self-test page: turn it off, hold **FEED**, turn it on, and let go when it prints. If the page shows `SIZE`, `GAP` or fonts ending in `.BF2`, it's in label mode, and `SIZE: 51 mm, 29 mm` is the label size.
- Turn on the printer's buzzer if it has one. The printer then beeps for each ticket.

### 2. Create the printer in the admin app

Go to **Organisation → Printers** for the kitchen, then **Add printer**:

| Setting | Choose |
|---|---|
| Name | What staff call it, for example "Kitchen bucket" or "Bar". |
| How it prints | **Raw ESC/POS**: receipt printers with a roll. **Label printer (TSPL)**: sticker printers in label mode (Xprinter, TSC, Gprinter). **Printer driver (any printer)**: office printers, or any printer whose maker's driver is installed and prints well. |
| Paper | Receipt and driver modes: 80 mm roll, 58 mm roll, or A4 / office paper. |
| Label size, Gap | Label mode only: the size of one sticker without the gap (from the self-test page's `SIZE`), and the gap, almost always 2 mm. Not sure? Pick 50 × 30. |
| Prints | Leave everything unticked to print every order. Tick **Drink** only for a bar printer, and so on. |
| Copies per order | Usually 1. |

Save. The app shows the printer's **key** and an install command, **once**. Copy the command.

### 3. Install the agent on the kitchen computer

After you save the printer, the admin app shows **Set up <printer name>** with a tab for each kind of computer: **Windows**, **Mac** and **Linux**. Pick the tab for the computer the printer is plugged into. The steps are the same on all three:

1. **Download the POCCH Print Agent** for that computer, using the **Download** button on that tab (see [Where the downloads come from](#where-the-downloads-come-from)).
2. **Move it to a folder.** Use the recommended one, because the command in step 4 goes there:

   | Computer | Recommended folder |
   |---|---|
   | Windows | `C:\Program Files\POCCH Print Agent` |
   | Mac | A folder called `POCCH Print Agent` inside **Applications** |
   | Linux | A folder called `pocch-print-agent` inside your **Home** folder |

3. **Open the command window:**
   - Windows: **Command Prompt as administrator**. Open the Start menu, type `cmd`, right-click **Command Prompt** and choose **Run as administrator**.
   - Mac: **Terminal**. Open Launchpad, type `Terminal` and open it.
   - Linux: **Terminal**.
4. **Copy the command** shown on screen, paste it in, and press Enter. When it says **Installed**, you're done.

The command is one line. It goes to the folder, gets the program ready, checks the key with the server, and installs it as a background service that starts with the computer and restarts itself if it stops. On a Mac it also allows the downloaded program to run, and on Linux it keeps it running after you sign out.

The command contains the printer's key, so it's shown only once. If you lose it, use the key button on the printer to make a new one.

Settings are saved in `C:\ProgramData\PocchPrintAgent\config.json` on Windows, `~/.config/pocch-print-agent/config.json` on Linux and `~/Library/Application Support/PocchPrintAgent/config.json` on a Mac.

**For administrators: a printer that isn't the computer's default.** Run `pocch-print-agent list-printers` in the same folder to see the exact names, then add `--printer "Exact printer name"` to the end of the install command.

#### Where the downloads come from

The admin app serves the downloads itself. They live in the admin app at `public/downloads/print-agent/`:

```
public/downloads/print-agent/
├── version.json                    the version on offer, shown under the button
├── windows/pocch-print-agent.exe
├── macos/pocch-print-agent         one file for every Mac (Apple chip and Intel)
└── linux/pocch-print-agent
```

Nothing has to be set up: they are deployed with the admin app, at `/downloads/print-agent/…` on the same address. To publish a new version, run `make release VERSION=x.y.z` in `kitchen-print-agent`. It tests, builds, and copies the files and `version.json` here. Then commit and deploy the admin app.

When a printer's computer runs an older version than the one on offer, its card shows **Update available**.

The files aren't signed yet, so Windows may show "Windows protected your PC" (click **More info**, then **Run anyway**). A Mac blocks downloaded programs until the install command's `xattr` step allows it; the Mac command already includes that step.

### 4. Test

In the admin app, open **Organisation → Printers** and click **Test**, or click **Test print** on the Kitchen screen. A ticket reading "TEST TICKET" should print within a few seconds. The printer's card shows **Online**, and the Kitchen screen shows a green **Printer online** pill.

For a label printer, also click **Label size check**. It prints a box just inside one sticker. If the box runs off the sticker, or a blank sticker comes out, fix the label size under **Edit**. Long tickets use several stickers; each one after the first starts with the order number.

To test printing on the PC alone, without the server, run `pocch-print-agent test-print`. You can add `--mode escpos` or `--width 58`, or for a label printer `--mode tspl --label 51x29 --gap 2` (add `--size-check` for the box).

## Day to day

Nothing to do. On the Kitchen screen:

| Pill | Meaning |
|---|---|
| Green **Printer online · Kitchen bucket** | All good. |
| Amber **Printer: 2 failed** / **Printer needs attention** | Tickets did not print, or the printer reported a problem; the banner says which. Fix the printer, then use **Reprint** on the card or **Retry** in Organisation → Printers. |
| Red **Printer offline** | The agent has not checked in for 90 seconds, or the printer is offline. Tickets are waiting and print when it's back. |

**Reprint** on an order card sends a new ticket through the agent, marked "REPRINT".

## Settings

| Change | Where |
|---|---|
| Paper width, print mode, copies, categories | Admin app. The agent picks up changes within 5 minutes; restart the service to apply them at once. |
| Which installed printer | Run `install` again with `--printer`. |
| Lost or leaked key | **Organisation → Printers → key icon** makes a new key, and the old one stops working at once. Run `install` again with the new key. |
| Remove a printer | **Organisation → Printers → bin icon**. Its key stops working and waiting tickets are skipped. If it was the last printer, the Kitchen screen prints from the browser again. |

## Commands

| Command | What it does |
|---|---|
| `install --server URL --key KEY [--printer NAME]` | Save settings, check them, and install and start the service. |
| `status` | Show settings, service state, printer state and whether the server accepts the key. |
| `list-printers` | Show installed printers; the default is marked `*`. |
| `test-print [--mode driver\|escpos\|tspl] [--width 58\|80\|210] [--label 51x29 --gap 2 --size-check]` | Print a test ticket (or, with `--size-check`, a label size box) here, without the server. |
| `start`, `stop`, `restart` | Control the service. |
| `uninstall` | Stop and remove the service. Settings are kept. |
| `run` | Run in the open window and show the log. Stop the service first. |

Log file: `C:\ProgramData\PocchPrintAgent\agent.log` on Windows, `~/.config/pocch-print-agent/agent.log` on Linux. It rotates at 5 MB.

## Troubleshooting

| Symptom | Check |
|---|---|
| Printer shows **Offline** in the admin app | Is the PC on, and is the service running? Run `pocch-print-agent status`. Then check the log. |
| "the server refused this printer's key" | The printer was removed, switched off, or given a new key. Run `install` again with a current key. |
| "Printer … not found" | The name in `--printer` doesn't match. Run `list-printers` and install again with the exact name. |
| "Printer … is offline / out of paper / paused" | Fix the printer. Tickets print by themselves once it's ready. |
| Tickets fail with "document-format-not-supported" (Linux/macOS) | The CUPS queue uses a "Generic Text-Only" driver, which can't take PDF. Install the maker's driver, or set the printer to **Raw ESC/POS** if it's a receipt printer. This is what happened with the XP-365B in testing. |
| **"Printed" but no paper comes out** | The computer can't see this. Either the printer is in a different mode and ignores what it's sent (print the self-test page and pick the matching **How it prints**), or its light is red. This was the XP-365B in testing: it was in label mode while set to Raw ESC/POS. |
| Light **blinking red** and beeping | Usually the stickers slipped or the lid is open. Reseat the stickers under the guides, close the lid firmly, and press **FEED**. If it still blinks, hold FEED for a few seconds so it re-learns the gap. |
| Garbled characters or nothing prints in Raw ESC/POS mode | The printer doesn't understand ESC/POS. If it's a label printer in label mode, choose **Label printer (TSPL)**. |
| Label mode: text off the sticker, or blank stickers between tickets | The label size or gap is wrong. Use **Label size check** and correct it under **Edit**. |
| Label mode: text cut off at the right edge | Run **Label size check**. Each row of numbers should be whole. If one is cut off, the printer's letters are wider than the agent expects; tell the developers, with a photo. Agent 1.1.1 already allows for the XP-365B's wider letters. |
| Label mode: **one blank sticker, and the next one printed a little high** | The printer printed so close to the gap that it lost its place, then fed a blank sticker to find the next one. Agent 1.1.1 keeps 2 mm clear of every edge, which stops this. On an older agent, update it. If it still happens, check the label size, then press **FEED** once. |
| Finding an old ticket | Click **Tickets** on the printer. Search by order number (or "test"), filter by status, and use the pages at the bottom. |
| Ticket too small, too wide or cut off (driver mode) | Set the paper size in the printer's preferences to match the **Paper** setting in the admin app. |

## Building the agent

Developers build it from the `kitchen-print-agent` repository with Go 1.26 or newer:

```
make build    # runs vet and tests, then builds dist/windows, dist/linux, dist/macos
```

Set the version with `make build VERSION=1.1.0`. For how it all works (configuration, a Go primer, a code tour, the API contract and extending it), see `kitchen-print-agent/docs/GUIDE.md`.
