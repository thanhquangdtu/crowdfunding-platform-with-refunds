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
          <span className="brand-subtitle">Gây quỹ cộng đồng & Hoàn tiền tự động</span>
        </div>
      </div>

      <div className="navbar-actions">
        {chainId && (
          <div className={`network-badge ${isGanacheChain ? 'network-ok' : 'network-warn'}`}>
            <span className="dot" />
            {isGanacheChain
              ? `Ganache (Chain ID: ${chainId})`
              : `Sai mạng (Chain ID: ${chainId})`}
            {!isGanacheChain && connectionMode === 'metamask' && (
              <button className="btn-xs" onClick={onSwitchNetwork}>
                Chuyển sang Ganache
              </button>
            )}
          </div>
        )}

        {connectionMode === 'ganache' && ganacheAccounts.length > 0 && (
          <div className="account-switcher">
            <label className="switcher-label">Đổi ví Ganache:</label>
            <select
              className="account-select"
              value={account || ''}
              onChange={(e) => onSelectGanacheAccount(e.target.value)}
            >
              {ganacheAccounts.map((addr, idx) => (
                <option key={addr} value={addr}>
                  Ví #{idx} ({shortenAddress(addr)})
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
            <button className="btn-icon" onClick={onRefresh} title="Làm mới dữ liệu">
              ↻
            </button>
          </div>
        ) : (
          <div className="connect-buttons">
            <button className="btn btn-primary" onClick={onConnectMetaMask}>
              🦊 Kết nối MetaMask
            </button>
            <button
              className="btn btn-secondary"
              onClick={onConnectGanacheDirect}
              title="Kết nối trực tiếp tới Ganache http://127.0.0.1:7545 không cần qua popup MetaMask"
            >
              ⚡ Kết nối thẳng Ganache (7545)
            </button>
          </div>
        )}

        {account && (
          <div className="mode-toggle">
            {connectionMode === 'metamask' ? (
              <button
                className="btn-link"
                onClick={onConnectGanacheDirect}
                title="Đổi sang dùng trực tiếp 10 ví của Ganache"
              >
                Đổi sang Ganache RPC
              </button>
            ) : (
              <button
                className="btn-link"
                onClick={onConnectMetaMask}
                title="Đổi sang dùng ví MetaMask"
              >
                Đổi sang MetaMask
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
}

