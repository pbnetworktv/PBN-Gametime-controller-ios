# PBN Game Time Field Manager — iOS / Codemagic

## Pit screens and captain phones

Match Control includes **Pit screens & phone controls**. Save the event to GameTime, create a read-only pit display link or a captain link for one of the active teams, and copy it to the intended browser. Keep the operator connected and Match Control open. Links expire after 12 hours and can be revoked. Each new match needs its own captain links.

Captain phones have four-second hold controls for towel and remaining team timeouts. Releasing, backgrounding, moving outside the button, or losing a fresh connection resets the hold. Towel flashes red with a large 4–3–2–1 countdown; timeout uses amber. Towel stops play for the operator's point decision; timeout extends the between-point break and consumes the team's allowance. Manual operator controls and voice/beeper announcements remain available.

All devices need internet access in this version. Local-network hosting and physical buttons are not included. A pending phone request is not a confirmed stoppage; call the referee if confirmation does not arrive.

This repository is the iOS TestFlight source for PBN Game Time Field Manager.

- App name: `PBN Game Time Field Manager`
- Bundle ID: `tv.pbnetwork.gametimecontroller`
- Marketing version: `1.0.0`
- Build number: assigned automatically from Codemagic's `BUILD_NUMBER`
- Native runtime: Capacitor 8
- Web directory: `www`
- Supported device family for this first build: iPhone
- Supported orientation: Portrait

## Field Manager workspace

The existing Controller app now brings together fields, leagues and match operations.

- **Venues & community:** field owners request PBN verification before they can manage a venue; verified owners can save and edit updates, preview publication, and unpublish posts. Posts use the existing Game Time community board and notification service.
- **Leagues:** create a league once with a permanent ID, then create saved series, seasons and one-off events. Existing league IDs, branding, payment connections and series are preserved.
- **Match Control:** any member can create a free, one-off practice tournament. Tournaments, agreed scrimmages, challenges and saved device sessions lead into the existing clocks and scoring controls.

Ranked tournaments require a saved league or a venue verified by PBN. Only league and verified venue owners can create series and seasons. Practice tournaments are always free: the API rejects positive entry fees, payment links, reported payments and manual payment verification. Event organizer/type/collection changes lock once entries or official results exist.

Field ownership remains subject to PBN verification. Managing an event at a venue does not grant permission to post as that field. Server permissions continue to govern event control and private event codes. The app keeps its existing bundle ID, links, saved workspaces and NDA product identifier so current users can upgrade.

## Optional walkthroughs and controller practice

The dashboard offers an optional introduction after account and NDA loading. Members can dismiss it and return through Settings → Help & walkthroughs. Venues, Leagues and Match Control also have a Show me around shortcut. The player, venue-owner and league-owner guides visit the real screens, highlight the relevant controls, and can be skipped, resumed or replayed. Progress is stored on the device for the signed-in member.

The preset test scrimmage runs Blue Squad versus Red Squad with a three-minute game clock, three-second training breaks and a race to three. Its guided lesson covers automatic clock starts, pause/resume, Base, Approve, score previews, committing a point, side changes, No points, Undo and Reverse. Members can skip the guide for free practice, restart or exit at any time.

Training uses its own in-memory controller instance with the shared controller renderer and point-decision functions. It receives no API transport or event store and never replaces the active event workspace. A running real match must be paused before training starts. Exiting or switching accounts stops the sample clock and training audio.

## GameTime companion

The Controller uses the member's PBN account, shared event code, opening teams,
schedule and score. GameTime event links open the matching Controller event.
New events can continue on the device when a connection fails; Retry Save keeps
the original creation request and carries the latest local score into GameTime.
Competing shared scores require an explicit operator choice.

Join Event Staff uses a fresh precise location when a member claims a role.
Staff slots and work time come from the shared event service. Rewards use the
existing Paintballs ledger; this client never calculates or credits payouts.
The iOS configuration script supplies both location purpose descriptions
required by the Geolocation plugin. Location is not tracked in the background.

## Local verification

```sh
npm install
npm test
npm run build
```

The native `ios/` directory is intentionally generated on the Codemagic Mac.
It is excluded from Git so every build begins from the committed Capacitor
configuration and cannot contain stale Xcode signing settings.

## Codemagic setup

1. Add this GitHub repository to Codemagic.
2. Create an App Store Connect API key named `PBN Codemagic` with App Manager
   access and add it under Codemagic Team integrations > Developer Portal.
3. Add or generate an Apple Distribution certificate in Codemagic.
4. Add or fetch the App Store provisioning profile matching
   `tv.pbnetwork.gametimecontroller`.
5. Start the `PBN Game Time Field Manager — TestFlight` workflow.

The workflow builds a signed IPA and uploads it to App Store Connect. It does
not automatically submit the app for public App Store review or external beta
review. After Apple processes the first build, add it to an internal TestFlight
group in App Store Connect.

## Security

Never commit `.p8`, `.p12`, `.mobileprovision`, environment files, or provider
credentials. Signing secrets belong only in Codemagic and App Store Connect.


## Permanent deletion

Leagues, saved series and seasons, owned tournaments, scrimmages, challenges,
community posts, and pending/denied/revoked venue verification requests expose
**Delete permanently**. Saved local practices and drafts can also be removed.
The server previews the owned descendants and requires an unchanged preview
and the exact confirmation `DELETE` before deleting records atomically.
Deleting a league includes its series, seasons and events; deleting a series
or season includes its events. Other organizers cannot delete those records.

Deletion removes event codes, staff access, registrations, controller snapshots,
scores, official standings contributions and device workspaces. Unsettled
challenge Paintball reservations are released once; completed payments and
wallet ledger entries are preserved. Minimal ID-only deletion markers prevent
old device saves or retried creation requests from recreating deleted content.
The existing reversible listing controls remain available separately.

Creation forms open above the saved organizer list and focus their name field.

