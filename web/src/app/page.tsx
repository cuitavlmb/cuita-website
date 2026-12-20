export default function Home() {
  return (
    <main className="home">
      <img src="/logo.png" alt="Namma Raithara Marukatte" width={160} height={160} style={{ borderRadius: 36 }} />
      <h1>ನಮ್ಮ ರೈತರ ಮಾರುಕಟ್ಟೆ</h1>
      <h2 style={{ color: "#2E7D32", marginTop: -8 }}>Namma Raithara Marukatte</h2>
      <p>ರೈತರಿಂದ ನೇರವಾಗಿ ಖರೀದಿಸಿ — Buy directly from Karnataka farmers.</p>
      <p className="muted">Download the Android app to buy and sell.</p>
      <p><a href="/privacy">Privacy Policy / ಗೌಪ್ಯತಾ ನೀತಿ</a></p>
      <p className="muted" style={{ marginTop: 32 }}>by <a href="https://www.cuitatech.com">CUITA Tech Solutions</a></p>
    </main>
  );
}
