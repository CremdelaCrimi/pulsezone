# PulseZone native Quest app: plan (2026-12-11)

**Goal:** heart rate reaches the game with **no phone**: the player taps "share heart rate" on their watch or wears a chest strap, opens PulseZone on the Quest, and plays.

**Why it needs a native app:** the Quest Browser has no working Web Bluetooth, and Meta's PWA packaging runs inside that same browser. Pairing a strap in Quest Settings gives apps nothing (Meta's Move overlay, the only thing that used it, shut down in March 2025). Only a native Android app on the headset can read a Bluetooth heart-rate device.

## The routes

| Route | Keeps our web game? | Effort (1 dev + Claude) | Verdict |
|---|---|---|---|
| **1. Web game packaged as a Quest app (Meta's PWA packaging) + a small native Bluetooth service in the same app**, handing heart rate to the game over `ws://127.0.0.1` | Yes, all of it | About 2-4 weeks | **Try first.** Unproven on a headset, so start with a 1-2 day test |
| 2. Rewrite in Unity (OpenXR + Meta XR SDK), with a Bluetooth plugin | No. Rewrite in C#; about 3,200 lines of pure logic (core.js, progress, boss, coach lines, kneetrack, movefig, tcx) translate directly; about 8,500 lines of three.js drawing get rebuilt | About 3-5 months | **Fallback** if route 1 fails. Best Meta tooling and Store fit |
| 3. Godot 4 rewrite | No (GDScript), and we'd write the Bluetooth plugin ourselves | About 3-5 months | Worse than Unity for Quest |
| 4. Android WebView / Capacitor wrapper | Would | Small | **Dead end:** WebView has no WebXR |
| 5. Our own browser (fork Wolvic) with a Bluetooth bridge | Yes | Very large, and we'd maintain a browser | No |
| 6. Meta Spatial SDK (Kotlin) | No | Large | Built for mixed-reality panels, not games |

## Route 1 in detail

The app on the headset has two parts:
- **The game:** today's web game, packaged with Meta's Bubblewrap tool (a "Trusted Web Activity"). It still loads from GitHub Pages, so web updates keep shipping instantly without a Store update.
- **A Bluetooth service:** about 300 lines of Kotlin. It finds any heart-rate monitor broadcasting the standard Bluetooth heart-rate signal, remembers it, reconnects by itself, and sends each reading to `ws://127.0.0.1:<port>`.

The game gets a third heart-rate source next to the phone bridge and Pulsoid, called "This headset". It connects to the local service and works the same way the phone bridge does today.

**Player flow, first time:**
1. Install PulseZone from the Store.
2. Allow "Nearby devices".
3. Turn on heart-rate sharing on the watch.
4. Pick the watch in the list.

**Player flow, every later time:** turn on sharing on the watch, then open PulseZone. Heart rate is live; no phone.

**Who this covers:** every device that broadcasts standard Bluetooth heart rate, so roughly half of likely players plus every chest-strap owner.
- Charge 6, Pixel Watch 2 and later, modern Garmin, Polar, COROS, Whoop, Amazfit, all chest straps: yes.
- Apple Watch and Galaxy Watch: still need a broadcaster app on the watch. The phone bridge and Pulsoid stay for them.

### The three unknowns (each one can kill route 1)

1. **Does the service stay alive during the workout?** Quest has historically paused or killed 2D apps when an immersive app takes over. Being inside the same app as the game should help, but nobody has confirmed it. Estimated 45-60% chance it works.
2. **Can the game's page reach `ws://127.0.0.1`?** Chrome's Local Network Access rules apply to the Quest Browser (Chromium 156). Expect a one-time "allow" prompt, which has to come from a button press before entering VR. Estimated 80%.
3. **Will Meta's Store review allow the Bluetooth permissions?** Meta allows them "only for interoperability with a third-party Bluetooth device that can't be otherwise paired" through Quest Settings. Our case is that watches broadcasting heart rate can't feed apps through Quest Settings. Roughly 50/50. If refused, the app still ships on a private alpha or beta channel (invite link), which isn't reviewed.

## Phases

**Phase 0: Go/no-go test (1-2 days).** Needs: Quest in Developer Mode + USB cable, and the Android tools installed on this PC (JDK 17, Android SDK command-line tools, Gradle; about 3 GB, free). None of these are installed yet.
- Build a test app with only the Bluetooth service plus the `127.0.0.1` socket.
- Install it on the Quest over USB.
- Play a 20-minute immersive workout in the browser while it streams heart rate.
- Log any gaps and whether the service gets killed.
- Check whether the "allow local network" prompt appears and is remembered.
- **Pass:** fewer than 5 s of gaps in 20 minutes and no kills. Go to Phase 1.
- **Fail:** stop. Choose between the Unity rewrite and staying on phone bridge + Pulsoid.

**Phase 1: Real app (about 1 week).**
- Package the game with Bubblewrap and put the service in the same project.
- Handle the "Nearby devices" permission screen.
- Add device picking and remembering, plus auto-reconnect.
- Add the "This headset" source to the game; the phone bridge and Pulsoid stay.

**Phase 2: Private release (1-2 weeks).**
- Developer account and organization verification. No fee found; Meta takes 30% of any sales.
- A privacy policy page: heart rate stays on the headset and is never uploaded.
- Run Meta's checks: entitlement check within 10 s of launch; at least 60 fps (72 fps target).
- Invite testers on the alpha channel.

**Phase 3: Store submission.**
- Submit with the Bluetooth justification. Meta says to plan at least 2 weeks for review, and resubmissions are common.
- If Bluetooth is refused, keep the alpha/beta channel and decide whether a Unity build is worth it.

## What I need from Gio to start Phase 0

1. A yes to install the Android tools on this PC.
2. The Quest in Developer Mode, plugged into the PC by USB when we test.
3. One watch or strap set to share heart rate during the test (the Charge 6 works: start an exercise, then Broadcast HR).

Sources: research reports from 2026-12-11 (Meta permissions-review page, Meta PWA packaging docs, Chromium "WebXR is not supported on WebView", Chrome Local Network Access docs, Meta VRC performance and release-channel docs, Quest forum threads on Bluetooth and background apps, BodyPress and VZfit as examples of apps reading straps directly).
