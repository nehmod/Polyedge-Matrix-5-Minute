
# PolyEdge Matrix 5m Pulse

**PolyEdge Matrix** is a professional-grade, real-time analytics dashboard designed specifically for **Polymarket's 5-minute Bitcoin Pulse (Up/Down) markets**. 

It utilizes historical frequency matrices, Fibonacci time zones, and Bollinger Bands to provide traders with high-fidelity probabilities and regime detection for high-frequency expiration windows.

> **⚠️ DISCLAIMER: ANALYTICS ONLY**  
> This application is a **visualization and insight tool**. It **DOES NOT** execute trades, connect to a wallet, or manage funds. It provides data overlays to assist manual decision-making.

---

## 📊 Core Architecture & Features

### 1. The Zone Commander (Regime Detection)
The dashboard divides the 300-second (5-minute) market lifespan into specific Fibonacci time zones to determine market behavior.
- **Start / Chop (300s - 229s)**: Initial volatility and price discovery.
- **Death / Danger (229s - 150s)**: Zones where probability flips are statistically highest.
- **Sweet Spot (150s - 115s)**: Historically the highest correlation period for trend continuation.
- **Risk / Safe (115s - 0s)**: Final countdown where volatility typically decreases and outcomes lock in.

### 2. CLOB Depth & Risk Map (The Heatmap)
A matrix that correlates **Time Elapsed (0-5m)** vs. **Favorite Price Probability**.
- **Green Cells**: High historical win rate (>80%).
- **Yellow/Red Cells**: Lower probability or "Choppy" conditions.
- **Logic**: If the current favorite is trading at 75¢ at minute 3, the matrix looks up the historical win rate for that specific intersection.

### 3. Flip Risk Engine
Calculates the probability of the current "Loser" flipping to become the "Winner" based on current order book depth and remaining time.
- **Stable**: < 20% risk of flip.
- **Volatile**: 20% - 40% risk.
- **Critical**: > 40% risk (Coin flip territory).

### 4. Dual Asset Price Path
Visualizes the price action of the "Up" and "Down" tokens relative to a synthetic Bollinger Band (2 Standard Deviations) specifically tuned for 5-minute volatility.

### 5. DVR / Archive System
- **Auto-Recording**: Automatically archives session data upon market settlement.
- **Replay Mode**: Review past 5-minute pulses tick-by-tick.
- **Local Storage**: Data persists in your browser.

---

## 🛠 System Requirements

To run this application locally, you need:

1.  **Node.js**: Version 18.0.0 or higher.
2.  **NPM**: Version 9.0.0 or higher.
3.  **Modern Browser**: Chrome, Edge, or Brave (for Audio Context and WebSocket support).

---

## 🚀 Installation & Setup

1.  **Clone the repository**:
    ```bash
    git clone <repository-url>
    cd polyedge-matrix
    ```

2.  **Install Dependencies**:
    ```bash
    npm install
    ```

3.  **Run Development Server**:
    ```bash
    npm run dev
    ```

4.  **Build for Production**:
    ```bash
    npm run build
    ```

---

## 🔧 Configuration

The app is pre-configured for **BTC 5m Pulse** markets. 

- **Series ID**: `10368` (BTC 5-Minute Pulse)
- **Slug Pattern**: `btc-updown-5m`
- **Update Frequency**: 1000ms

## 🎧 Audio Cues

- **Ping (Sonar)**: Market has entered the "Sweet Spot".
- **Alert (Sawtooth)**: High "Flip Risk" detected.
- **Lock (Square)**: Win probability > 90%.
- **Rollover (Triangle)**: Old market settled, new market detected.

---

## 🐛 Troubleshooting

**"Searching / Offline" Status**
- The app uses predictive slug generation to find the next 5-minute market (e.g., `btc-updown-5m-1770990600`). If your system clock is significantly desynchronized from UTC, it may fail to find the correct market.
- Ensure your internet connection allows WebSocket connections to `wss://ws-subscriptions-clob.polymarket.com`.

**Audio Not Playing**
- Browsers block auto-playing audio. You must interact with the page (click the Volume toggle) to initialize the Audio Context.
