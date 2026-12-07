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

### Demo Either Contract Version

1. In **Contract version**, choose **V1 Unoptimized** or **V2 Optimized**. The app remembers the deployed address for each version in the browser.
2. If the selected version has no connected address, click **Deploy Contract to Ganache**, then run the campaign flow above. The **Smart Contract** bar displays the address for the selected version.
3. Open Ganache's **Transactions** tab and select a deployment or campaign transaction. Match the contract address shown in the app with the transaction details and check **Gas Used**.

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

## ⛽ 6. Gas Measurement & Optimization Summary (2-Version Benchmark)

We benchmarked **two versions** of the smart contract on the EVM (`solc 0.8.26`, `evmVersion: paris`):
- **Version 1 (Unoptimized Baseline)**: Uses `require(..., "string")` revert messages, repeated `campaigns[campaignId]` storage lookups, and Solidity optimizer disabled.
- **Version 2 (Optimized — `contracts/Crowdfunding.sol`)**: Replaces all revert strings with **13 Custom Errors**, caches the storage pointer (`Campaign storage campaign = campaigns[campaignId]`) and stack variables (`uint256 payoutAmount`), and enables Solidity optimizer (`runs = 200`).

| Operation / Metric | Version 1 (Unoptimized) | Version 2 (Optimized) | Gas Saved (Delta) |
| :--- | :---: | :---: | :---: |
| **Init Bytecode Size** | `6,488 bytes` | `2,927 bytes` | **-3,561 bytes (-54.89%)** |
| **Deploy (Execution Gas)** | `1,313,256 gas` | `600,919 gas` | **-712,337 gas (-54.24%)** |
| **`createCampaign`** *(Tx / Exec)* | `118,121` / `96,717` gas | `117,112` / `95,708` gas | **-1,009 gas** |
| **`contribute` (1st time)** *(Tx / Exec)* | `67,428` / `46,236` gas | `66,645` / `45,453` gas | **-783 gas** |
| **`contribute` (2nd time)** *(Tx / Exec)* | `25,628` / `4,436` gas | `24,845` / `3,653` gas | **-783 gas (-17.65% exec)** |
| **`withdraw`** *(Tx / Exec)* | `56,619` / `35,427` gas | `54,393` / `33,201` gas | **-2,226 gas (-6.28% exec)** |
| **`claimRefund`** *(Tx / Exec)* | `28,196` / `14,040` gas | `27,394` / `13,038` gas | **-802 gas (-7.14% exec)** |
| **Revert (`NotCreator`)** *(Tx / Exec)* | `22,660` / `1,468` gas | `22,227` / `1,035` gas | **-433 gas (-29.50% exec)** |

### Key Optimization Explained
1. **Custom Errors instead of `require` Strings**: Traditional `require(..., "long string")` embeds ASCII error strings directly into contract bytecode and allocates memory dynamically on revert. Replacing them with 4-byte selector **Custom Errors** (`error NotCreator();`) cuts bytecode size by **54.89%**, deployment gas by **54.24%**, and revert execution gas by **29.50%**.
2. **Storage Pointer & Stack Caching**: Assigning `Campaign storage campaign = campaigns[campaignId]` once per function avoids repeated `campaigns.length` bounds checks and `keccak256` slot calculations, saving **2,226 gas** in `withdraw` and **783 gas** per `contribute` call.

---

