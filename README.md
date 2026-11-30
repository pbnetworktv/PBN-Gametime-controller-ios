# PBN Game Time Field Manager — iOS / Codemagic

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

- **Fields & community:** verified field owners can request field access, save and edit updates, preview publication, and unpublish posts. Posts use the existing Game Time community board and notification service.
- **Leagues & events:** tournaments are grouped by their saved league. Registration setup, listing visibility, staff and event scheduling use the existing shared records.
- **Match Control:** tournaments, agreed scrimmages, challenges and saved device sessions lead into the existing clocks and scoring controls.

Field ownership remains subject to PBN verification. Managing an event at a venue does not grant permission to post as that field. Server permissions continue to govern event control and private event codes. The app keeps its existing bundle ID, links, saved workspaces and NDA product identifier so current users can upgrade.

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

