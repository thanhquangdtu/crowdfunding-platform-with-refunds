import React from 'react';
import { shortenAddress } from '../utils/format';

export default function Navbar({
  account,
  balance,
  chainId,
  connectionMode,
  ganacheAccounts,
  onConnectMetaMask,
  onConnectGanacheDirect,
  onSelectGanacheAccount,
  onSwitchNetwork,
  onRefresh
}) {
  const isGanacheChain = chainId === 1337 || chainId === 5777;

  return (
    <header className="navbar">
      <div className="navbar-brand">
        <div className="logo-icon">⚡</div>
        <div>
          <h1 className="brand-title">Crowdfund DApp</h1>
          <span className="brand-subtitle">Decentralized Crowdfunding & Automatic Refunds</span>
        </div>
      </div>

      <div className="navbar-actions">
        {chainId && (
          <div className={`network-badge ${isGanacheChain ? 'network-ok' : 'network-warn'}`}>
            <span className="dot" />
            {isGanacheChain
              ? `Ganache (Chain ID: ${chainId})`
              : `Wrong Network (Chain ID: ${chainId})`}
            {!isGanacheChain && connectionMode === 'metamask' && (
              <button className="btn-xs" onClick={onSwitchNetwork}>
                Switch to Ganache
              </button>
            )}
          </div>
        )}

        {connectionMode === 'ganache' && ganacheAccounts.length > 0 && (
          <div className="account-switcher">
            <label className="switcher-label">Ganache Wallet:</label>
            <select
              className="account-select"
              value={account || ''}
              onChange={(e) => onSelectGanacheAccount(e.target.value)}
            >
              {ganacheAccounts.map((addr, idx) => (
                <option key={addr} value={addr}>
                  Account #{idx} ({shortenAddress(addr)})
                </option>
              ))}
            </select>
          </div>
        )}

        {account ? (
          <div className="wallet-info">
            <div className="wallet-balance">{Number(balance).toFixed(4)} ETH</div>
            <div className="wallet-address" title={account}>
              {connectionMode === 'metamask' ? '🦊 ' : '🧪 '}
              {shortenAddress(account)}
            </div>
            <button className="btn-icon" onClick={onRefresh} title="Refresh Blockchain Data">
              ↻
            </button>
          </div>
        ) : (
          <div className="connect-buttons">
            <button className="btn btn-primary" onClick={onConnectMetaMask}>
              🦊 Connect MetaMask
            </button>
            <button
              className="btn btn-secondary"
              onClick={onConnectGanacheDirect}
              title="Connect directly to Ganache at http://127.0.0.1:7545 without MetaMask popups"
            >
              ⚡ Direct Ganache (7545)
            </button>
          </div>
        )}

        {account && (
          <div className="mode-toggle">
            {connectionMode === 'metamask' ? (
              <button
                className="btn-link"
                onClick={onConnectGanacheDirect}
                title="Switch to direct 10-account Ganache mode"
              >
                Use Ganache RPC
              </button>
            ) : (
              <button
                className="btn-link"
                onClick={onConnectMetaMask}
                title="Switch to MetaMask browser wallet"
              >
                Use MetaMask
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
