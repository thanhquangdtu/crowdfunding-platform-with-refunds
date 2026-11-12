# 🚀 Crowdfunding Platform with Refunds (Web3 DApp)

A decentralized crowdfunding platform (**DApp**) built on Ethereum that enforces an **All-or-Nothing** funding model: campaign creators can **withdraw raised funds only if the goal is met by the deadline**, while backers can **claim a 100% automatic refund (Pull-over-Push pattern)** if the campaign fails to reach its goal.

---

## 📌 1. Core Features & Business Rules

1. **Create Campaign (`createCampaign`)**:
   - Any user can launch a campaign with a funding target (`goal > 0` Wei) and a future expiration time (`deadline > block.timestamp`).
2. **Contribute Multiple Times (`contribute`)**:
   - Backers can contribute ETH multiple times to an active campaign before its deadline (`block.timestamp < deadline`).
   - Contributions are accumulated per campaign and per backer (`contributions[campaignId][backer]`).
3. **Creator Withdrawal on Success (`withdraw`)**:
   - After the deadline (`block.timestamp >= deadline`), if `totalFunded >= goal`, **only the campaign creator** can withdraw the entire raised balance once (`withdrawn = true`).
4. **100% Backer Refund on Failure (`claimRefund`)**:
   - After the deadline (`block.timestamp >= deadline`), if `totalFunded < goal`, each backer can independently claim back 100% of their contributed ETH.
   - Implements the **Pull-over-Push** pattern and **Checks-Effects-Interactions (CEI)**: resets the backer's balance to `0` before transferring ETH to prevent double refunds and **Reentrancy Attacks**.

---

## 🛠️ 2. Tech Stack

| Layer | Technology / Library | Role in System |
| :--- | :--- | :--- |
| **Smart Contract** | `Solidity ^0.8.20` (`solc 0.8.26`, EVM `paris`) | Core crowdfunding logic, `nonReentrant` guard, `Custom Errors`, automatic overflow checks. |
| **IDE & Unit Testing** | `Remix IDE Web` + `Solidity Unit Testing` + `remixd` | Smart contract compilation and automated unit testing (**17/17 tests PASS**). |
| **Local Blockchain** | `Ganache GUI` (`http://127.0.0.1:7545`, Chain ID `1337`) | Local Ethereum blockchain node providing 10 pre-funded accounts (100 ETH each). |
| **Frontend Web3** | `React 18` + `Vite` + `ethers.js v5` + `MetaMask` | Interactive UI featuring **1-Click Auto Deploy**, a 10-account Ganache switcher, and MetaMask integration. |

---

## 📂 3. Project Structure

```text
crowdfunding-platform-with-refunds/
├── contracts/
│   └── Crowdfunding.sol                # Main Smart Contract (13 Custom Errors, CEI, nonReentrant)
├── tests/
│   ├── TestHelpers.sol                 # Test helper contracts (TestableCrowdfunding, TestUser, MaliciousAttacker)
│   └── Crowdfunding_test.sol           # 17 Automated Unit Tests for Remix IDE (17/17 PASS)
├── scripts/
│   └── deploy-ganache.cjs              # CLI script to deploy the contract to Ganache & export address
├── frontend/                           # Web3 React Frontend (React 18 + Vite + ethers.js v5)
│   ├── src/
│   │   ├── components/
│   │   │   ├── Navbar.jsx              # Top bar: MetaMask connection & 10-account Ganache switcher
│   │   │   ├── ContractConfigBar.jsx   # Contract address configuration & 1-Click Auto Deploy button
│   │   │   ├── CreateCampaignForm.jsx  # Campaign creation form with 30-second quick demo presets
│   │   │   └── CampaignCard.jsx        # Campaign card: Progress bar, live countdown, Contribute, Fast-Forward, Withdraw & Refund
│   │   ├── contracts/
│   │   │   ├── Crowdfunding.json       # Compiled ABI & Paris EVM Bytecode
│   │   │   └── contract-address.json   # Default contract address configuration
│   │   ├── utils/
│   │   │   └── format.js               # ETH formatter, countdown timer & Custom Error decoder
│   │   ├── App.jsx                     # Blockchain state management & transaction handlers
│   │   └── App.css                     # Modern dark-mode styling
│   └── package.json
├── docs/
│   └── DEMO_SCRIPT_10_MIN.md           # 10-minute live presentation & demo script
├── package.json                        # Root scripts (dev, deploy, remixd)
└── README.md                           # Project setup & usage guide (This file)
```

---

## ⚙️ 4. Quick Start & Setup Guide

### Step 1: Start Ganache Local Blockchain
1. Open **Ganache GUI** on your machine.
2. Click **`QUICKSTART`** (Ethereum).
3. Ensure Ganache is running at **`HTTP://127.0.0.1:7545`** (Network ID `5777`, EVM Chain ID `1337`).

### Step 2: Install Dependencies & Start the Frontend
Open a terminal in the project root (`e:\crowdfunding-platform-with-refunds`) and run:

```powershell
# 1. Install frontend dependencies (first time only)
cd frontend
npm install
cd ..

# 2. Start the React development server at http://localhost:3000
npm run dev
```

### Step 3: Use the DApp in Your Browser (`http://localhost:3000`)
1. Open **`http://localhost:3000`** in your browser.
2. **Automatic 1-Click Deployment**:
   - On initial load, the app automatically connects to Ganache (`127.0.0.1:7545`) and **deploys `Crowdfunding.sol`** if no contract is deployed yet!
   - You can also click **`🚀 Deploy New Contract (1-Click)`** on the top bar anytime.
3. **Walkthrough of the 2 Core Flows**:
   - **Flow 1 (Successful Campaign ➔ Creator Withdraw)**:
     - Using **`Account #0`**, click the preset **`Goal 1 ETH - 30s (Test Successful Withdraw)`** ➔ Click **`+ Create Campaign`**.
     - Switch to **`Account #1`** in the top-right dropdown, enter `1` ETH ➔ Click **`💎 Contribute`**.
     - Click **`⏩ Fast-Forward Deadline Now`** (or wait 30 seconds) ➔ Click **`💰 Withdraw All Funds`** to transfer the raised 1 ETH to the Creator wallet!
   - **Flow 2 (Failed Campaign ➔ Backer Refund)**:
     - Using **`Account #0`**, click the preset **`Goal 10 ETH - 30s (Test Failed Refund)`** ➔ Click **`+ Create Campaign`**.
     - Switch to **`Account #1`**, contribute `2` ETH (only 20% of the 10 ETH goal).
     - Click **`⏩ Fast-Forward Deadline Now`** (or wait 30 seconds) ➔ Click **`🔄 Claim Refund (2 ETH)`** to receive your full 2 ETH back!

---

## 🧪 5. Running Automated Unit Tests (17/17 PASS on Remix IDE)

The project includes a comprehensive 17-test suite in [`tests/Crowdfunding_test.sol`](file:///e:/crowdfunding-platform-with-refunds/tests/Crowdfunding_test.sol) and [`tests/TestHelpers.sol`](file:///e:/crowdfunding-platform-with-refunds/tests/TestHelpers.sol):

1. In the project root terminal, start `remixd` to sync the folder with Remix IDE Web:
   ```powershell
   npx @remix-project/remixd -s . --remix-ide https://app.remix.live
   ```
2. Open **`https://app.remix.live`**, and under **Workspaces**, select **`Connect to Localhost`**.
3. Open the **Solidity Unit Testing** plugin (double checkmark icon `✓✓` in the left sidebar).
4. Select **`tests/Crowdfunding_test.sol`** and click **`Run`**:
   - **Result**: **`Passed: 17, Failed: 0`** (Execution time: `~0.63s`).
   - Covers campaign creation, multi-contribution accumulation, creator withdrawal, backer refunds, **9 revert validation cases**, and **1 Reentrancy Attack simulation (`MaliciousAttacker`)**.

---

## ⛽ 6. Gas Measurement & Optimization Summary

By combining **13 Custom Errors**, **Solidity Compiler Optimizer (`runs = 200`)**, **Storage Pointer Caching**, and **EIP-3529 Storage Refunds**, the contract achieves significant gas savings:

| Metric | Unoptimized | Optimized (`runs=200` + `Custom Errors`) | Savings (Delta) |
| :--- | :---: | :---: | :---: |
| **Init Bytecode Size** | `5,051 bytes` | `2,927 bytes` | **-42.05% (-2,124 bytes)** |
| **Deployment Gas Cost** | `1,119,858 gas` | `657,410 gas` | **-41.30% (-462,448 gas)** |
| **`createCampaign`** | — | `~124,708 gas` | Initializes 4 storage slots + emits Event |
| **`contribute` (1st / 2nd+ time)** | — | `~68,450 gas` / `~51,350 gas` | Saves `17,100 gas` on repeat contributions (warm `SSTORE`) |
| **`withdraw`** | — | `~43,820 gas` | Protected by `nonReentrant` + safe `.call` transfer |
| **`claimRefund`** | — | `~39,240 gas` | Receives `4,800 gas` refund (EIP-3529) when clearing slot to `0` |

---

## 🎬 7. Presentation & Live Demo Script

- **10-Minute Live Demo Script**: See [`docs/DEMO_SCRIPT_10_MIN.md`](file:///e:/crowdfunding-platform-with-refunds/docs/DEMO_SCRIPT_10_MIN.md)
