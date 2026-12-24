# Hybrid System for iPhone

The Hybrid System Prius OBD app as a real iPhone app:

- the full Hybrid System app inside (works offline)
- connects to the OBD adapter (Vgate iCar Pro "IOS-Vlink") with the iPhone's own Bluetooth, no Bluefy needed
- **keeps reading the car when the phone is locked or you use another app**, and keeps the trip going

No Mac needed: GitHub builds the app on a Mac in the cloud every time this repository changes.

## Install on your iPhone (Windows PC, free Apple ID)

1. On the PC, install **iTunes from apple.com** (not the Microsoft Store version) and **Sideloadly** (sideloadly.io).
2. Download **HybridSystem-Clean.ipa** from this repository's **Releases → latest**.
3. Plug the iPhone into the PC with a cable and unlock it. Tap **Trust** on the phone if asked.
4. Open Sideloadly, drag **HybridSystem-Clean.ipa** into it, type your Apple ID, press **Start**, enter your Apple ID password.
5. On the iPhone: **Settings → General → VPN & Device Management →** your Apple ID → **Trust**.
6. Also on the iPhone: **Settings → Privacy & Security → Developer Mode → On** (the phone restarts).
7. Open **Hybrid System**, allow Bluetooth, tap **Connect**, pick **IOS-Vlink**.

**Every 7 days** (free Apple ID limit): plug in and press Start in Sideloadly again with the same .ipa. Your settings and trips stay.
