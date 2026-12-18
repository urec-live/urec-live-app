"""Generate static pages. Release builds require confirmed operational details."""
import argparse
import html
import json
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent
parser = argparse.ArgumentParser()
parser.add_argument('--preview', action='store_true')
args = parser.parse_args()
config = json.loads((ROOT / 'config.json').read_text())
email = config['contactEmail']
days = config['deletionDays']
if not args.preview:
    if not email or '@' not in email or not isinstance(days, int) or not 1 <= days <= 90:
        raise SystemExit('Release blocked: configure contactEmail and deletionDays (1–90) in config.json. See README.md.')
email_text = html.escape(email or '[Contact address pending]')
time_text = f'within {days} days after verifying your request' if days else '[Processing timeframe pending]'
mail = 'mailto:' + quote(email, safe='@.') + '?subject=' + quote('UREC Live account deletion request') + '&body=' + quote('Please permanently delete my UREC Live account and associated personal data.\n\nAccount email: \nUsername (if known): \n')
contact = f'<a href="mailto:{quote(email, safe="@.")}">{email_text}</a>' if email else email_text
banner = '<aside class="draft">Preview draft: contact details and operational commitments must be confirmed before publication.</aside>' if args.preview else ''

privacy = '''
<p class="intro">Your workouts are personal. This policy explains what UREC Live collects, why it is used, and how you can request deletion.</p>
<p>Last updated: December 18, 2026. This policy covers the UREC Live app, its supporting services, and this privacy website. UREC Live is responsible for the data described here. Contact: CONTACT.</p>
<h2 id="data">Information we collect</h2>
<dl>
<dt>Account and profile</dt><dd>Email address, username, account identifier, account creation date, access roles, profile visibility and any biography you provide. For password sign-in, we store a password hash. Google sign-in supplies your email and Google account identifier; we do not receive your Google password.</dd>
<dt>Workouts and plans</dt><dd>Exercises, sets, repetitions, weight lifted, duration, distance, workout times, notes, custom exercises and workout plans. We use these records to show history, progress, statistics and personal records.</dd>
<dt>Body measurements</dt><dd>If you enter your height or body weight, we save those measurements and your weigh-in history with your account on our servers, so they are available wherever you sign in. They are private: other members and gym staff cannot see them in the app or the staff dashboard. The app also keeps a copy on your device. Measurements that an earlier version of the app kept only on your device are moved to your account the next time you open them while signed in. They are deleted when you delete your account.</dd>
<dt>Gym activity and support</dt><dd>If you connect to a gym, we process your gym connection, equipment check-ins and check-outs, staff-help requests, equipment issue descriptions and their status and timestamps.</dd>
<dt>Community features</dt><dd>When you use available social features, we process profile information, badges, leaderboard scores, community messages and direct messages, including photos you send where available, participants, timestamps, message reports and member blocks. We use automated text checks and reports to enforce chat rules.</dd>
<dt>Technical information</dt><dd>Authentication tokens, locally cached app data and preferences help maintain your session and load your information. Our servers and hosting providers may process IP addresses, request details, timestamps and error or security logs to deliver and protect the service.</dd>
<dt>Guest mode</dt><dd>You can use parts of UREC Live without an account. Workouts, drafts and routines you log as a guest are stored only on your device and are not sent to our servers unless you later sign in and choose to import them into your account. Deleting the app removes them from your device. If you try the AI preview, our server creates a random guest token, which the app keeps in your device’s secure storage. Our server stores only a one-way hash of that token, together with how many preview answers you have used and whether you have used the voice session, so the preview limit cannot be reset. This record has no name, email address or account attached, and we keep it without an expiry date. Each preview answer is kept on our server for about one hour so an interrupted request can be retried, and its text is then erased. To limit abuse, our server counts new guest tokens per IP address using a one-way hash of the address, and deletes that count within about an hour. Preview questions and voice sessions are shared with AI providers as described in the AI assistant and Matt sections below.</dd>
<dt>Notifications</dt><dd>If you turn on workout nudges, the app registers your device’s Expo push token with UREC Live. When a friend nudges you, our server sends the notification to the Expo push service, which delivers it through Firebase Cloud Messaging (Google) on Android or the Apple Push Notification service on iOS. The notification includes your username and the sender’s username. Turning nudges off or signing out removes the token from our server. We also delete it when you delete your account or when Expo reports that the device is no longer registered.</dd>
<dt>Privacy requests</dt><dd>If you contact us, we receive your email address, message and information needed to verify and resolve your request.</dd>
</dl>
<h2 id="use">How we use information</h2>
<p>We use information to create and authenticate accounts, save and display workouts, operate gym and community features you choose to use, respond to support requests, troubleshoot problems and protect accounts against misuse.</p>
<h2 id="permissions">Camera, photos and device storage</h2>
<p>When you send a photo in chat, the app asks for camera permission to take one, or opens your device’s photo picker so you can choose one; only the photo you choose to send is uploaded. The app resizes it on your device, and our server removes embedded metadata, such as location and camera details, before storing it. You can revoke camera access in your device settings. The app stores session tokens and cached information on your device. Signing out clears account credentials and user-scoped cached resources. Deleting your account is a separate request.</p>
<h2 id="sharing">Who can receive information</h2>
<p>Service providers that host our app services and database process information needed to operate UREC Live. Google processes sign-in information when you choose Google sign-in. If you turn on workout nudges, Expo and Google or Apple process your push token and the notification to deliver it. Authorized gym staff can access information needed to manage equipment and respond to help and issue reports. Other members can see information you choose to make public and messages you share with them. We may disclose information when required by law or necessary to address security threats.</p>
<p>Where GIF and sticker features are available, your searches and a hashed account identifier are sent through our backend to KLIPY to retrieve results. Loading media from its delivery servers may disclose your IP address and request information to those servers. Shared media references, reactions and message reports are stored to provide chat and moderation features.</p>
<p>Photos you send in chat are stored on our app servers or with our storage provider, Cloudflare (R2), depending on how the service is configured. Members who can see the message load its photo through links that expire, and authorized staff can view photos in messages reported to them. Deleting a message hides its photo from other members; the photo is kept for moderation while your account is active.</p>
<p>Where the equipment map is shown with Mapbox, the app loads map styles and tiles from Mapbox. Mapbox processes your IP address, device and request information and the app’s access token to deliver the map and count map loads. The app turns off optional Mapbox telemetry and does not send your location; the floor plan and equipment positions are drawn from data already in the app.</p>
<p>If you allow sharing in the UREC AI assistant, recent conversation messages and retrieved website passages may be sent to Groq to generate answers. If optional search is enabled, a search query derived from your question is sent to Tavily to find relevant official UREC pages. Avoid including sensitive personal information in chatbot messages. Provider processing depends on which features are configured for the service.</p>
<h2 id="matt">Matt voice coaching</h2>
<p>If you choose Allow and start Matt, ElevenLabs receives and processes microphone audio, conversation transcripts, workout context such as exercise names, completed sets and targets, and connected gym and equipment context when available. This lets Matt respond, guide your workout and help log sets. ElevenLabs may retain conversation data according to the voice agent’s configured audio and transcript retention settings.</p>
<p>You can decline and log the workout manually. Use Stop Matt to end the voice session, or revoke microphone access in device settings. Starting Matt again requires permission to share data for the new session.</p>
<p>This privacy website uses no advertising or analytics scripts and loads no third-party fonts. Its hosting provider may process connection and request information to deliver and secure the website. Sending an email request also involves your email provider and ours.</p>
<h2 id="retention">Retention and deletion</h2>
<p>Account information and associated records are retained while your account is active to provide the service. In the app, open Profile → Settings → Delete account to delete your account. If you can’t sign in, contact us to request deletion. We complete verified email requests TIMEFRAME and email you when the process is complete.</p>
<p>Deletion covers your account credentials and profile, workout history and plans, body measurements and weigh-in history, gym associations, social records, messages and chat photos, push notification tokens, and personal identifiers in support reports and activity records. Equipment maintenance records may remain after your personal identifiers are removed. We also request deletion from service providers where applicable.</p>
<p>Guest mode data is not linked to an account, so account deletion does not cover it. Guest workouts stay on your device until you import them or delete the app, and the AI preview record is kept as described under Guest mode.</p>
<p>If a specific record must be retained for a legal obligation, security investigation or fraud prevention, we explain the record, reason and applicable retention period in our response, unless disclosure is legally restricted. We restrict retained information to that purpose. Backup copies may persist until the hosting provider’s backup rotation removes them; we explain the applicable period in our response and reapply deletion if a backup is restored.</p>
<h2 id="choices">Your choices and security</h2>
<p>You can manage blocked chat members in Profile → Settings, change your profile visibility, turn off workout nudges, revoke camera access, sign out, or contact us to request access, correction or deletion of your information. Depending on where you live, additional privacy rights may apply. We verify requests to protect your account. We use password hashing and authenticated access controls; no system can guarantee absolute security.</p>
<h2 id="changes">Changes and contact</h2>
<p>We will update this page and its date when our practices change. For privacy questions or requests, email CONTACT. Do not send your password, sign-in codes or identity documents by email.</p>
'''

deletion = '''
<p class="intro">Request permanent deletion of your UREC Live account and associated personal data.</p>
<section class="request" aria-labelledby="request-title"><h2 id="request-title">Start your deletion request</h2>
<p>In the app, open Profile → Settings → Delete account and follow the confirmation steps. If you can’t sign in or no longer have the app, you can also request deletion by email.</p>
BUTTON
<p>Or email CONTACT with the subject <strong>UREC Live account deletion request</strong>.</p>
<p>The button opens your email app. Review and send the email to submit your request; clicking the button alone does not submit it. If no email app opens, use the address above in your usual email service.</p></section>
<h2>What to include</h2>
<ol><li>Send the request from the email address registered to your UREC Live account.</li><li>Ask us to delete your account and associated personal data. Include your username if you know it.</li><li>We verify account ownership by email before deletion. If you cannot access your registered email, contact us to discuss verification.</li></ol>
<p>Never send your password, sign-in codes, payment information or identity documents.</p>
<h2>What happens next</h2>
<p>We complete deletion TIMEFRAME and send a confirmation email. Deletion is permanent: your account and workout history cannot be recovered through the app. Uninstalling the app or signing out does not delete your account. Deleting UREC Live does not delete your Google account.</p>
<h2>Data covered by your request</h2>
<p>Your account credentials and profile; workout history, sets, notes and plans; body measurements and weigh-in history; gym associations; badges and leaderboard records; social messages and chat photos; and personal identifiers in help requests, equipment reports and activity records are included. Equipment maintenance records may remain after your personal identifiers are removed. We request deletion from applicable service providers as well.</p>
<h2>Possible exceptions</h2>
<p>Records required for a legal obligation, security investigation or fraud prevention may be retained for that purpose. We tell you what is retained, why and for how long, unless legally restricted. Backup copies may remain until the hosting provider’s backup rotation removes them; we explain that period in our response. Copies of messages independently saved by other users are outside our control.</p>
<p>Read the <a href="/privacy/#retention">privacy policy’s retention section</a> for more information, or contact CONTACT with questions.</p>
'''

class PolicyText(HTMLParser):
    """Extract the policy headings and paragraphs for the native screen."""
    def __init__(self):
        super().__init__()
        self.blocks = []
        self.parts = []

    def handle_starttag(self, tag, attrs):
        if tag in ("h2", "p", "dt", "dd"):
            self.parts = []

    def handle_data(self, data):
        self.parts.append(data)

    def handle_endtag(self, tag):
        if tag in ("h2", "p", "dt", "dd"):
            self.blocks.append({"kind": tag, "text": "".join(self.parts).strip()})
            self.parts = []


if not args.preview:
    policy_text = PolicyText()
    policy_text.feed(privacy.replace("CONTACT", contact).replace("TIMEFRAME", time_text))
    (ROOT.parent / "constants" / "privacyPolicy.json").write_text(
        json.dumps({"supportEmail": email, "blocks": policy_text.blocks}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

home = '''<p class="intro">Understand how UREC Live uses your information and take control of your account.</p><div class="links"><a href="/privacy/"><h2>Privacy policy</h2><p>What we collect, how it is used, and your choices.</p></a><a href="/delete-account/"><h2>Delete your account</h2><p>Request deletion of your account and associated data.</p></a></div><p>Questions? Contact CONTACT.</p>'''
button = f'<a class="button" href="{html.escape(mail, quote=True)}">Request account deletion by email</a>' if email else '<p><strong>Request email pending confirmation.</strong></p>'
for path, title, body in [('index.html', 'Privacy & account support', home), ('privacy/index.html', 'Privacy policy', privacy), ('delete-account/index.html', 'Delete your account', deletion)]:
    body = body.replace('CONTACT', contact).replace('TIMEFRAME', time_text).replace('BUTTON', button)
    page = f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="description" content="UREC Live privacy information and account-deletion requests."><title>{title} | UREC Live</title><link rel="stylesheet" href="/styles.css"></head>
<body><a class="skip" href="#main">Skip to content</a>{banner}<header><a class="brand" href="/">UREC <span>Live</span></a><nav aria-label="Main"><a href="/privacy/">Privacy</a><a href="/delete-account/">Account deletion</a></nav></header><main id="main"><h1>{title}</h1>{body}</main><footer><a href="/">UREC Live</a><p>Privacy questions and account support, in one place.</p></footer></body></html>'''
    (ROOT / 'public' / path).write_text(page, encoding="utf-8")
print('Generated preview pages.' if args.preview else 'Generated publication pages.')
