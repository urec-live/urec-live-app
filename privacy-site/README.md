# UREC Live privacy website

Static HTML and CSS for a public HTTPS host. The same generator publishes a native copy of the privacy policy, which is accessible in the app before sign-in and under Profile → Settings.

## Update and preview

From the app repository, run:

```sh
python3 privacy-site/build.py
python3 -m http.server 4173 --directory privacy-site/public --bind 127.0.0.1
```

Review the generated HTML and `constants/privacyPolicy.json`. Use `--preview` to mark HTML as a draft without updating the native policy. The generator reads the support email and manual deletion timeframe from `config.json`. The website provides an email fallback for people who cannot use the in-app deletion flow.

## Publish

Deploy `privacy-site/public` to the approved HTTPS host. The files use absolute paths within that host and need no SPA rewrites. Confirm the root support page, `/privacy/`, and `/delete-account/` are publicly accessible without sign-in. Enter the privacy and support URLs in App Store Connect.

Before releasing, verify the live data flows and ElevenLabs agent settings for audio saving, transcript retention and any configured model providers. Update the policy and App Store privacy disclosures with confirmed production practices, including retention. Check that the public support mailbox and provider deletion process are staffed. Run another iPhone test to verify the AI consent and decline paths using the release build.
