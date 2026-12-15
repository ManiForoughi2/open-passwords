<p align="center">
  <img src="icons/icon128.png" width="96" height="96" alt="Open Passwords logo">
</p>

<h1 align="center">Open Passwords</h1>

<p align="center">
  A Chrome/Edge/Brave extension that talks to Apple Passwords (iCloud Keychain) on macOS and autofills your logins, without the official extension's headaches.
</p>

---

Apple's official iCloud Passwords extension for Chrome sits at 2.3 out of 5 across ~2,600 ratings. It forgets your session and re-asks for the 6-digit code every few hours, throws an "Enable AutoFill" balloon on top of one-time-code boxes, and fights Chrome's own password manager. I got tired of it and wrote a replacement client.

It speaks the same native-messaging protocol Apple's extension uses (`com.apple.passwordmanager`): an SRP-6a handshake where the 6-digit code your Mac shows you is the shared secret, then an AES-GCM encrypted channel for the password queries. Same vault, same OS authorization, saner client behavior.

It connects to the live vault, asks for the code once, lists the logins for the current site, and fills them.

## What it fixes

| The complaint about Apple's extension | What this does |
|---|---|
| re-prompts for the 6-digit code every restart, sometimes every few hours | a keep-alive alarm holds the MV3 worker and the session alive, so you enter the code once per real session ([background.js](src/background.js)) |
| "Enable AutoFill" balloon on every field, including OTP boxes | the inline dropdown shows up only on genuine login fields. one-time-code boxes get nothing unless the vault actually holds a [verification code](#verification-codes-the-passwords-app-and-a-shortcut) for the site ([content.js](src/content.js)) |
| 100% CPU / typing lag | the content script does zero per-keystroke work, it only reacts when you focus a login field |
| re-downloads every image on hover to scan for QR codes | there's no image or QR scanning here at all |
| fills the wrong field or wrong origin | fills are pinned to the page's origin and skip hidden/clickjacked fields |

You fill two ways: the inline dropdown when you focus a login field, or the toolbar popup. Both run through the same origin-checked, OS-authorized path. New or changed passwords get offered to Apple's own save sheet, nothing is stored without a click.

## The catch you should know about first

This is a sideload-from-GitHub tool. It can't go on the Chrome Web Store, and the reason is in macOS itself.

macOS 14+ ships a native helper called `PasswordManagerBrowserExtensionHelper`. On macOS 15.4 and later that helper only accepts connections from two hard-coded extension IDs, Apple's own Chrome and Edge extensions. Those IDs are compiled into the signed system binary, and it refuses everything else.

So to connect at all, this extension's `manifest.json` carries the public `key` from Apple's extension, which makes Chrome assign it the one ID the helper accepts: `pejdijmoenmkgeppbflobdenhhabjlaj`. That's the only way a Chrome extension reaches the helper on current macOS.

What that means for you:

- it works when loaded unpacked for personal use
- it can't be published to the Web Store, because that ID and key belong to Apple
- you have to disable Apple's official iCloud Passwords extension first, since two extensions can't share one ID in the same profile

For a publishable browser client, Firefox is the path that works, see [au2001/icloud-passwords-firefox](https://github.com/au2001/icloud-passwords-firefox). Chrome is locked to Apple's IDs.

### Why an own-ID version isn't possible

On macOS 15.4+, reading the live vault needs either Apple's native helper (which demands one of Apple's two IDs) or an Apple-only keychain entitlement. I tried every other route and each one dead-ends:

| Route | What happened |
|---|---|
| spawn the helper via a proxy native host | killed by the helper's parent launch constraint, the parent has to be a whitelisted browser |
| own extension ID into the helper | rejected, the allowed IDs are hardcoded in the signed binary |
| `security` CLI / `Security.framework` | returns 0 synchronizable items, it can't see the iCloud vault |
| read `keychain-2.db` directly | the SQLite is readable but the password blobs are encrypted, keys gated by Apple-only entitlements |
| Apple's [`password-manager-resources`](https://github.com/apple/password-manager-resources) contribution process | only authorizes browsers by signing identity through OS updates, no path for a third-party extension |

Borrowing Apple's key is the only way in. The evidence is in [VERIFICATION.md](VERIFICATION.md).

## Requirements

- macOS 14 (Sonoma) or later, signed into iCloud with Passwords on
- Chrome, Edge, or Brave (any Chromium browser that loads unpacked extensions should do, those three are what I've run it on)
- Apple's official iCloud Passwords extension removed or disabled

## Install

```bash
git clone https://github.com/ManiForoughi2/open-passwords.git
```

1. disable Apple's official iCloud Passwords extension (it claims the same ID)
2. open `chrome://extensions` and turn on Developer mode (top right)
3. click Load unpacked and pick the `open-passwords` folder
4. confirm the ID reads `pejdijmoenmkgeppbflobdenhhabjlaj`
5. click the toolbar icon, type the 6-digit code your Mac shows, done
6. go to a site with a saved login and fill it

### Optional: hide the browser's own password manager

The popup can suppress the browser's competing save bubble and autofill dropdown on its own (toggles in the footer). Removing the browser's whole password manager, the omnibox key icon and built-in autofill included, takes a macOS managed policy, and an extension can't write one by itself. So there's a one-time helper:

```bash
./native/install.sh   # registers a tiny native helper, macOS only
```

It copies `openpasswords-policy.py` to `~/Library/Application Support/OpenPasswords` and registers it as a native messaging host with every Chromium browser it finds (Chrome, Brave, Edge, Chromium, Arc, Vivaldi). The same run sets up the pairing-code reader behind **Enter the pairing code for me**, wrapped in a small `Open Passwords Helper.app` so the macOS permission prompt names Open Passwords. Building that wrapper needs Xcode's command line tools (`xcode-select --install`); without them the reader still works and the prompt says Python. Fully quit and reopen your browser (`Cmd+Q`). The **Hide browser password manager entirely** toggle in the popup now works: it builds a configuration profile that sets `PasswordManagerEnabled=false` for those browsers and opens it, you approve it once in System Settings. Turning the toggle off opens the Profiles pane so you can remove it again. `./native/uninstall.sh` removes the helper and its registrations. The helper accepts messages solely from this extension's ID and only ever runs `open` on the profile it wrote.

## Verification codes, the Passwords app, and a shortcut

The helper that ships with recent macOS (verified on macOS 27) speaks a few commands beyond passwords, and v0.48 uses them:

- **Verification codes.** Focus a one-time-code field and the dropdown lists the verification codes Apple Passwords holds for that site (the TOTP generators you set up in the Passwords app, with the account each belongs to). Pick one and the current value is read from the vault (Touch ID if your Mac asks) and typed in, one digit per box on a split six-box widget. Codes that land in Messages show up the same way when the helper announces them. The toolbar popup lists the same codes; if the page has no code field, Fill shows you the value instead.
- **Open in Passwords app.** The popup links straight to this site's entry in the Passwords app, which is where notes live (the browser protocol never carries them). When the helper allows it there is also **New login in Passwords app…**, which opens the app's new-login sheet pre-filled with the site.
- **Set up verification code in Passwords….** On a 2FA setup page that prints an `otpauth://` link or setup key (most do, under "can't scan the QR?"), the popup offers to hand it to the Passwords app so the generator is created there. Only links and visible text are read; there is still no image or QR scanning.
- **Keyboard shortcut.** `Cmd+Shift+.` reopens the dropdown on the focused login or code field, or focuses the login field if nothing is focused. Rebind it at `chrome://extensions/shortcuts`.
- **Enter the pairing code for me** (off by default). The 6-digit code is the encryption secret and only ever appears on the helper's own window, so pairing can't be skipped. With this toggle on, a small native helper reads the code off that window through Accessibility the moment it appears and the extension enters it. It runs only when you ask for a code, from the popup or **Unlock to autofill**, never at browser launch. The window still flashes for well under a second and nobody types anything. The reader looks at Apple's helper window and nothing else. It needs two macOS permissions for Open Passwords Helper: Accessibility and Automation. Switching the toggle on checks both, asks macOS for any that's missing, and shows a button that opens the right Settings page. Re-running `native/install.sh` keeps that approval: the small reader app is only rebuilt when its launcher code changes, since a rebuilt app is a new app to macOS. Needs `native/install.sh`.

Every code sits behind a click, same rule as passwords. A page never gets a code because a field appeared.

## How it works

```
popup.js / content.js
        │  runtime messages
        ▼
background.js  ──  keep-alive alarm keeps the session warm
        │
        ▼
protocol.js  ──  chrome.runtime.connectNative("com.apple.passwordmanager")
        │            GET_CAPABILITIES → m0 (challenge/PIN) → m2 (verify) → queries
        ▼
srp.js + crypto.js   SRP-6a (RFC 5054, 3072-bit) + AES-GCM session
        ▼
PasswordManagerBrowserExtensionHelper (macOS native, talks to iCloud Keychain)
```

## What it doesn't fix

- the macOS authorization prompt. when the helper reads a password, macOS itself asks for Touch ID or your login password. that's the per-credential `RequiresUserAuthenticationToFill` flag set by the vault. Chrome's built-in manager skips it only because it keeps passwords in its own database instead of the iCloud vault, and removing it would mean giving up live vault access. what the extension can do is ask less often: after a fill it keeps that password in memory for 2 minutes, and it counts for every site Apple ties to the login, so github.com and www.github.com share one prompt. **Remember filled passwords** in the popup stretches that to 15 minutes, an hour, or until you quit the browser. longer means fewer prompts and a plaintext copy sitting in memory longer, your call.
- no Linux. same as Apple, the native helper only exists on macOS and Windows.
- no passkey or TOTP management. codes get filled, but you create and edit the generators in the Passwords app.
- it still rides on Apple's helper. if Apple changes or breaks it, like past macOS updates have, this breaks too.

## Troubleshooting

### Your Mac shows a code, but the extension says it is incorrect

A code belongs to one handshake. The helper ends that handshake as soon as it checks a code, right or wrong. A new handshake puts a new code on screen and ends the old one. The old prompt can stay visible after its code is dead.

The extension asks for a code only when no live code exists. After a failed attempt, the message names the code to type next. If your Mac shows two prompts, use the code from the newest one. You can also select **Request a new code** in the popup.

A code expires after 3 minutes. After that, the extension asks your Mac for a new code instead of checking the old one.

## Security notes

- the session key lives only in the worker's memory and is never written to disk
- every password query is AES-GCM encrypted end to end with the helper
- the PIN only derives the SRP shared key, it isn't stored
- reading a password can trigger a Touch ID prompt, that prompt comes from the helper
- a filled password stays in the worker's memory for the **Remember filled passwords** time (2 minutes unless you change it). locking the vault or restarting the browser clears it

## Credits

The protocol implementation is derived from [au2001/icloud-passwords-firefox](https://github.com/au2001/icloud-passwords-firefox) (Apache-2.0). See [`NOTICE`](./NOTICE).

## License

Apache-2.0. See [`LICENSE`](./LICENSE).

Not affiliated with or endorsed by Apple Inc.
