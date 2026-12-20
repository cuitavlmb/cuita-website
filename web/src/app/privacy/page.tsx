import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy Policy · Namma Raithara Marukatte" };

// Privacy policy (needed by Google Sign-In and the Play Store). Kannada first, then English.
export default function Privacy() {
  return (
    <main className="adm" style={{ maxWidth: 820, lineHeight: 1.6 }}>
      <h1>ನಮ್ಮ ರೈತರ ಮಾರುಕಟ್ಟೆ — ಗೌಪ್ಯತಾ ನೀತಿ</h1>
      <p className="muted">ಕೊನೆಯ ಬದಲಾವಣೆ: 20 ಡಿಸೆಂಬರ್ 2026</p>
      <div className="card">
        <h3>ನಾವು ಯಾವ ಮಾಹಿತಿ ಇಡುತ್ತೇವೆ</h3>
        <ul>
          <li>ನಿಮ್ಮ ಹೆಸರು, ಮೊಬೈಲ್ ಸಂಖ್ಯೆ, ಊರು, ತಾಲ್ಲೂಕು, ಜಿಲ್ಲೆ. Google ಮೂಲಕ ಲಾಗಿನ್ ಆದರೆ ನಿಮ್ಮ Google ಹೆಸರು ಮತ್ತು ಇಮೇಲ್.</li>
          <li>ನೀವು "ನನ್ನ ಸ್ಥಳ ಬಳಸಿ" ಒತ್ತಿದರೆ ಮಾತ್ರ ನಿಮ್ಮ GPS ಸ್ಥಳ — ಹತ್ತಿರದ ಮಾರಾಟಗಳನ್ನು ತೋರಿಸಲು.</li>
          <li>ನೀವು ಹಾಕುವ ಮಾರಾಟಗಳು (ಫೋಟೋ, ವೀಡಿಯೊ, ಬೆಲೆ, ವಿವರ) ಮತ್ತು ಸಂದೇಶಗಳು (ಪಠ್ಯ, ಫೋಟೋ, ಧ್ವನಿ).</li>
        </ul>
        <h3>ಯಾರು ಏನು ನೋಡುತ್ತಾರೆ</h3>
        <ul>
          <li>ರೈತರ ಮಾರಾಟಗಳನ್ನು ಖರೀದಿದಾರರು ನೋಡುತ್ತಾರೆ. ಒಬ್ಬ ರೈತನ ಮಾರಾಟ ಬೇರೆ ರೈತರಿಗೆ ಕಾಣುವುದಿಲ್ಲ.</li>
          <li>ನಿಮ್ಮ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ ಪಟ್ಟಿಯಲ್ಲಿ ಕಾಣುವುದಿಲ್ಲ; ಯಾರಾದರೂ "ಕರೆ ಮಾಡಿ" ಒತ್ತಿದಾಗ ಮಾತ್ರ ಅವರಿಗೆ ಸಿಗುತ್ತದೆ.</li>
          <li>ಸಂದೇಶಗಳು ಆ ಇಬ್ಬರಿಗೆ ಮಾತ್ರ. ದೂರು ಬಂದಾಗ ಮಾತ್ರ ಅಡ್ಮಿನ್ ಪರಿಶೀಲಿಸಬಹುದು.</li>
        </ul>
        <h3>ನಾವು ಮಾಡದಿರುವುದು</h3>
        <p>ನಿಮ್ಮ ಮಾಹಿತಿಯನ್ನು ನಾವು ಯಾರಿಗೂ ಮಾರುವುದಿಲ್ಲ. ಜಾಹೀರಾತುದಾರರಿಗೆ ಕೊಡುವುದಿಲ್ಲ.</p>
        <h3>ಖಾತೆ ಅಳಿಸುವುದು</h3>
        <p>ಖಾತೆ ಮತ್ತು ಮಾಹಿತಿ ಅಳಿಸಲು ಆ್ಯಪ್‌ನ ಸಹಾಯವಾಣಿಗೆ ಕರೆ ಮಾಡಿ ಅಥವಾ <a href="mailto:cuita.vlmb@gmail.com">cuita.vlmb@gmail.com</a> ಗೆ ಬರೆಯಿರಿ. 7 ದಿನಗಳಲ್ಲಿ ಅಳಿಸುತ್ತೇವೆ.</p>
      </div>

      <h1>Namma Raithara Marukatte — Privacy Policy</h1>
      <p className="muted">Last updated: 20 December 2026. Namma Raithara Marukatte is run by CUITA Tech Solutions.</p>
      <div className="card">
        <h3>What we collect</h3>
        <ul>
          <li>Your name, mobile number, village, taluk and district. If you sign in with Google: your Google name and email address.</li>
          <li>Your GPS location, only when you tap "Use my location", to show posts near you.</li>
          <li>The posts you add (photos, videos, price, details) and your chat messages (text, photos, voice notes).</li>
          <li>Your phone's notification token, to send you chat messages, price alerts and reminders.</li>
        </ul>
        <h3>Who sees what</h3>
        <ul>
          <li>Buyers see farmers' posts. A farmer's posts are never shown to other farmers.</li>
          <li>Your mobile number is not shown in any list. It is given only to a person who taps "Call" on your post or in your chat.</li>
          <li>Chat messages are seen only by the two people in the chat. The admin may look at them only to check a report of abuse.</li>
          <li>Mandi prices come from public government data (Agmarknet, data.gov.in).</li>
        </ul>
        <h3>What we don&apos;t do</h3>
        <p>We do not sell your data or share it with advertisers. Ads in the app are added by us; advertisers get no information about you.</p>
        <h3>Keeping and deleting data</h3>
        <p>Posts end after 30 days unless renewed. To delete your account and all its data, call the helpline shown in the app or email <a href="mailto:cuita.vlmb@gmail.com">cuita.vlmb@gmail.com</a>. We delete it within 7 days.</p>
        <h3>Security</h3>
        <p>Data is sent over HTTPS. Passwords are stored only as secure hashes.</p>
        <h3>Contact</h3>
        <p>CUITA Tech Solutions · <a href="mailto:cuita.vlmb@gmail.com">cuita.vlmb@gmail.com</a> · <a href="https://www.cuitatech.com">www.cuitatech.com</a></p>
      </div>
    </main>
  );
}
