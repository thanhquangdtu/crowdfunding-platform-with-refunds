import React, { useState, useEffect } from 'react';
import { ethers } from 'ethers';

export default function ContractConfigBar({
  contractAddress,
  isContractValid,
  onSaveContractAddress,
  onDeployContract,
  isDeploying,
  canDeploy
}) {
  const [inputAddr, setInputAddr] = useState(contractAddress || '');
  const [isEditing, setIsEditing] = useState(!contractAddress);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setInputAddr(contractAddress || '');
    if (contractAddress && isContractValid) {
      setIsEditing(false);
    }
  }, [contractAddress, isContractValid]);

  const handleSave = (e) => {
    e.preventDefault();
    const trimmed = inputAddr.trim();
    if (!ethers.utils.isAddress(trimmed)) {
      setErrorMsg('Invalid contract address (must start with 0x and be 42 characters long).');
      return;
    }
    setErrorMsg('');
    onSaveContractAddress(trimmed);
    setIsEditing(false);
  };

  return (
    <div className={`contract-bar ${isContractValid ? 'contract-valid' : 'contract-invalid'}`}>
      <div className="contract-bar-main">
        <div className="contract-status">
          <span className="status-label">Crowdfunding Contract:</span>
          {contractAddress ? (
            <>
              <code className="contract-code">{contractAddress}</code>
              {isContractValid ? (
                <span className="badge badge-success">✓ Connected on Ganache</span>
              ) : (
                <span className="badge badge-danger">
                  ⚠ No contract bytecode at this address (Click "🚀 Auto Deploy" on the right)
                </span>
              )}
            </>
          ) : (
            <span className="badge badge-warning">
              No Contract Address configured (Click "🚀 Auto Deploy to Ganache" on the right!)
            </span>
          )}
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {canDeploy && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onDeployContract}
              disabled={isDeploying}
            >
              {isDeploying
                ? '⏳ Deploying to Ganache...'
                : isContractValid
                ? '🚀 Deploy New Contract (1-Click)'
                : '🚀 Auto Deploy to Ganache (1-Click)'}
            </button>
          )}
          {!isEditing && (
            <button className="btn btn-outline btn-sm" onClick={() => setIsEditing(true)}>
              Set Address Manually
            </button>
          )}
        </div>
      </div>

      {isEditing && (
        <form className="contract-form" onSubmit={handleSave}>
          <input
            type="text"
            className="input-field"
            placeholder="Paste Contract Address (0x...) or click '🚀 Auto Deploy to Ganache' above"
            value={inputAddr}
            onChange={(e) => setInputAddr(e.target.value)}
          />
          <button type="submit" className="btn btn-primary btn-sm">
            Save & Connect
          </button>
          {contractAddress && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setInputAddr(contractAddress);
                setErrorMsg('');
                setIsEditing(false);
              }}
            >
              Cancel
            </button>
          )}
        </form>
      )}
      {errorMsg && <div className="form-error">{errorMsg}</div>}
    </div>
  );
}
