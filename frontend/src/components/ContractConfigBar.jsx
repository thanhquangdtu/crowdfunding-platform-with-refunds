import React, { useState, useEffect } from 'react';
import { ethers } from 'ethers';

export default function ContractConfigBar({
  contractAddress,
  isContractValid,
  onSaveContractAddress
}) {
  const [inputAddr, setInputAddr] = useState(contractAddress || '');
  const [isEditing, setIsEditing] = useState(!contractAddress);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setInputAddr(contractAddress || '');
    if (!contractAddress) {
      setIsEditing(true);
    }
  }, [contractAddress]);

  const handleSave = (e) => {
    e.preventDefault();
    const trimmed = inputAddr.trim();
    if (!ethers.utils.isAddress(trimmed)) {
      setErrorMsg('Địa chỉ hợp đồng không hợp lệ (phải bắt đầu bằng 0x và đủ 42 ký tự).');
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
          <span className="status-label">Hợp đồng Crowdfunding:</span>
          {contractAddress ? (
            <>
              <code className="contract-code">{contractAddress}</code>
              {isContractValid ? (
                <span className="badge badge-success">✓ Đã kết nối trên Ganache</span>
              ) : (
                <span className="badge badge-danger">
                  ⚠ Chưa tìm thấy bytecode tại địa chỉ này (Hãy kiểm tra đã Deploy trên Ganache chưa)
                </span>
              )}
            </>
          ) : (
            <span className="badge badge-warning">
              Chưa cấu hình địa chỉ Contract (Hãy dán địa chỉ sau khi Deploy trên Remix)
            </span>
          )}
        </div>

        {!isEditing && (
          <button className="btn btn-outline btn-sm" onClick={() => setIsEditing(true)}>
            Đổi địa chỉ Contract
          </button>
        )}
      </div>

      {isEditing && (
        <form className="contract-form" onSubmit={handleSave}>
          <input
            type="text"
            className="input-field"
            placeholder="Dán địa chỉ Contract vừa deploy trên Remix (VD: 0x...)"
            value={inputAddr}
            onChange={(e) => setInputAddr(e.target.value)}
          />
          <button type="submit" className="btn btn-primary btn-sm">
            Lưu & Kết nối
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
              Hủy
            </button>
          )}
        </form>
      )}
      {errorMsg && <div className="form-error">{errorMsg}</div>}
    </div>
  );
}

