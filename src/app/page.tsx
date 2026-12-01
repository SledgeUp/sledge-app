export default function Home() {
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#0b0f0c", color: "#f4f1e8", fontFamily: "system-ui, sans-serif", padding: 24 }}>
      <div style={{ maxWidth: 560 }}>
        <h1 style={{ fontSize: 56, margin: 0, color: "#c6f432", letterSpacing: -2 }}>SLEDGE</h1>
        <p style={{ fontSize: 22, lineHeight: 1.4 }}>Talk is cheap. Sledge with stakes.</p>
        <p style={{ color: "#9aa39b", lineHeight: 1.5 }}>
          Prediction pools for cricket and football friend groups, settled on Solana. Create a question, drop it in the
          group chat as a Blink, and the program pays the winners. No house. Devnet test USDC.
        </p>
      </div>
    </main>
  );
}
