import React, { useState, useEffect, useCallback } from 'react';
import { ethers } from 'ethers';
import Navbar from './components/Navbar';
import ContractConfigBar from './components/ContractConfigBar';
import CreateCampaignForm from './components/CreateCampaignForm';
import CampaignCard from './components/CampaignCard';
import contractAddressConfig from './contracts/contract-address.json';
import crowdfundingArtifact from './contracts/Crowdfunding.json';
import { parseContractError } from './utils/format';
import './App.css';

const GANACHE_RPC_URL = 'http://127.0.0.1:7545';
const STORAGE_KEY_CONTRACT = 'crowdfunding_contract_address';

export default function App() {
  const [provider, setProvider] = useState(null);
  const [signer, setSigner] = useState(null);
  const [account, setAccount] = useState('');
  const [balance, setBalance] = useState('0');
  const [chainId, setChainId] = useState(null);
  const [connectionMode, setConnectionMode] = useState(''); // 'metamask' | 'ganache'
  const [ganacheAccounts, setGanacheAccounts] = useState([]);

  const [contractAddress, setContractAddress] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY_CONTRACT);
    if (saved && ethers.utils.isAddress(saved)) return saved;
    if (contractAddressConfig.address && ethers.utils.isAddress(contractAddressConfig.address)) {
      return contractAddressConfig.address;
    }
    return '';
  });

  const [isContractValid, setIsContractValid] = useState(false);
  const [campaigns, setCampaigns] = useState([]);
  const [isLoadingCampaigns, setIsLoadingCampaigns] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [busyActionId, setBusyActionId] = useState('');
  const [notification, setNotification] = useState(null); // { type: 'success'|'error'|'info', message: '' }
  const [nowSeconds, setNowSeconds] = useState(() => Math.floor(Date.now() / 1000));
  const [filterState, setFilterState] = useState('ALL');

  const showNotice = (type, message) => {
    setNotification({ type, message });
  };

  // Đồng hồ đếm ngược 1 giây/lần
  useEffect(() => {
    const timer = setInterval(() => {
      setNowSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Cập nhật thông tin số dư ví & thời gian block
  const refreshAccountAndClock = useCallback(
    async (activeProvider, activeAccount) => {
      if (!activeProvider) return;
      try {
        const net = await activeProvider.getNetwork();
        setChainId(net.chainId);

        const latestBlock = await activeProvider.getBlock('latest');
        if (latestBlock && latestBlock.timestamp) {
          const localNow = Math.floor(Date.now() / 1000);
          // Nếu thời gian block được tua nhanh (advanceTime), ưu tiên mốc lớn hơn
          setNowSeconds(Math.max(localNow, Number(latestBlock.timestamp)));
        }

        if (activeAccount) {
          const bal = await activeProvider.getBalance(activeAccount);
          setBalance(ethers.utils.formatEther(bal));
        }
      } catch (err) {
        console.warn('Không thể đọc thông tin mạng:', err);
      }
    },
    []
  );

  // Tải danh sách chiến dịch từ Smart Contract
  const fetchCampaigns = useCallback(
    async (activeProvider = provider, activeAccount = account, targetAddress = contractAddress) => {
      if (!activeProvider || !targetAddress || !ethers.utils.isAddress(targetAddress)) {
        setIsContractValid(false);
        setCampaigns([]);
        return;
      }

      setIsLoadingCampaigns(true);
      try {
        const code = await activeProvider.getCode(targetAddress);
        if (!code || code === '0x' || code === '0x0') {
          setIsContractValid(false);
          setCampaigns([]);
          setIsLoadingCampaigns(false);
          return;
        }

        setIsContractValid(true);
        const contract = new ethers.Contract(targetAddress, crowdfundingArtifact.abi, activeProvider);
        const countBN = await contract.getCampaignsCount();
        const count = countBN.toNumber();

        const loaded = [];
        for (let i = 0; i < count; i++) {
          const data = await contract.getCampaign(i);
          let myContrib = ethers.BigNumber.from(0);
          if (activeAccount && ethers.utils.isAddress(activeAccount)) {
            myContrib = await contract.getContribution(i, activeAccount);
          }
          loaded.push({
            id: i,
            creator: data.creator,
            goal: data.goal.toString(),
            deadline: data.deadline.toNumber(),
            totalFunded: data.totalFunded.toString(),
            withdrawn: data.withdrawn,
            myContribution: myContrib.toString()
          });
        }

        // Hiển thị chiến dịch mới nhất lên đầu
        setCampaigns(loaded.reverse());
      } catch (err) {
        console.error('Lỗi tải danh sách chiến dịch:', err);
        setIsContractValid(false);
      } finally {
        setIsLoadingCampaigns(false);
      }
    },
    [provider, account, contractAddress]
  );

  // 1. Kết nối qua ví MetaMask
  const handleConnectMetaMask = async () => {
    if (!window.ethereum) {
      showNotice(
        'error',
        'Trình duyệt chưa cài đặt ví MetaMask! Bạn có thể bấm nút "⚡ Kết nối thẳng Ganache (7545)" bên cạnh để dùng ngay.'
      );
      return;
    }

    try {
      const web3Provider = new ethers.providers.Web3Provider(window.ethereum, 'any');
      const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
      if (!accounts || accounts.length === 0) {
        showNotice('error', 'Không tìm thấy tài khoản nào được mở khóa trên MetaMask.');
        return;
      }

      const activeAcc = accounts[0];
      const web3Signer = web3Provider.getSigner();

      setProvider(web3Provider);
      setSigner(web3Signer);
      setAccount(activeAcc);
      setConnectionMode('metamask');
      setGanacheAccounts([]);

      await refreshAccountAndClock(web3Provider, activeAcc);
      await fetchCampaigns(web3Provider, activeAcc, contractAddress);
      showNotice('success', 'Đã kết nối thành công với ví MetaMask!');
    } catch (err) {
      showNotice('error', parseContractError(err));
    }
  };

  // 2. Kết nối trực tiếp tới Ganache RPC (http://127.0.0.1:7545)
  const handleConnectGanacheDirect = async () => {
    try {
      const rpcProvider = new ethers.providers.JsonRpcProvider(GANACHE_RPC_URL);
      const accounts = await rpcProvider.listAccounts();
      if (!accounts || accounts.length === 0) {
        showNotice('error', 'Không tìm thấy tài khoản nào trên Ganache.');
        return;
      }

      const firstAcc = accounts[0];
      const rpcSigner = rpcProvider.getSigner(firstAcc);

      setProvider(rpcProvider);
      setSigner(rpcSigner);
      setAccount(firstAcc);
      setGanacheAccounts(accounts);
      setConnectionMode('ganache');

      await refreshAccountAndClock(rpcProvider, firstAcc);
      await fetchCampaigns(rpcProvider, firstAcc, contractAddress);
      showNotice(
        'success',
        'Đã kết nối trực tiếp tới Ganache (127.0.0.1:7545)! Bạn có thể đổi nhanh giữa 10 ví trên thanh công cụ.'
      );
    } catch (err) {
      showNotice(
        'error',
        `Không thể kết nối tới Ganache tại ${GANACHE_RPC_URL}. Hãy đảm bảo ứng dụng Ganache đang bật!`
      );
    }
  };

  // Đổi tài khoản nhanh khi đang ở chế độ Ganache Direct
  const handleSelectGanacheAccount = async (newAcc) => {
    if (!provider || connectionMode !== 'ganache') return;
    const rpcSigner = provider.getSigner(newAcc);
    setAccount(newAcc);
    setSigner(rpcSigner);
    await refreshAccountAndClock(provider, newAcc);
    await fetchCampaigns(provider, newAcc, contractAddress);
    showNotice('info', `Đã chuyển sang ví ${newAcc}`);
  };

  // Chuyển mạng MetaMask sang Ganache (Chain ID 1337)
  const handleSwitchNetwork = async () => {
    if (!window.ethereum) return;
    try {
      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: '0x539' }] // 1337 in hex
      });
    } catch (switchError) {
      if (switchError.code === 4902) {
        try {
          await window.ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [
              {
                chainId: '0x539',
                chainName: 'Ganache Local',
                rpcUrls: [GANACHE_RPC_URL],
                nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 }
              }
            ]
          });
        } catch (addErr) {
          showNotice('error', parseContractError(addErr));
        }
      } else {
        showNotice('error', parseContractError(switchError));
      }
    }
  };

  // Lắng nghe sự kiện đổi tài khoản / đổi mạng trên MetaMask
  useEffect(() => {
    if (!window.ethereum || connectionMode !== 'metamask') return;

    const handleAccountsChanged = async (accounts) => {
      if (accounts.length === 0) {
        setAccount('');
        setSigner(null);
      } else {
        const newAcc = accounts[0];
        setAccount(newAcc);
        if (provider) {
          setSigner(provider.getSigner());
          await refreshAccountAndClock(provider, newAcc);
          await fetchCampaigns(provider, newAcc, contractAddress);
        }
      }
    };

    const handleChainChanged = () => {
      window.location.reload();
    };

    window.ethereum.on('accountsChanged', handleAccountsChanged);
    window.ethereum.on('chainChanged', handleChainChanged);

    return () => {
      if (window.ethereum.removeListener) {
        window.ethereum.removeListener('accountsChanged', handleAccountsChanged);
        window.ethereum.removeListener('chainChanged', handleChainChanged);
      }
    };
  }, [connectionMode, provider, contractAddress, refreshAccountAndClock, fetchCampaigns]);

  // Tự động thử kết nối Ganache khi mới mở trang để hiển thị dữ liệu ngay lập tức
  useEffect(() => {
    handleConnectGanacheDirect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lưu địa chỉ Contract mới
  const handleSaveContractAddress = async (newAddr) => {
    localStorage.setItem(STORAGE_KEY_CONTRACT, newAddr);
    setContractAddress(newAddr);
    if (provider) {
      await fetchCampaigns(provider, account, newAddr);
    }
    showNotice('info', `Đã cập nhật địa chỉ hợp đồng: ${newAddr}`);
  };

  // Làm mới toàn bộ dữ liệu
  const handleRefreshAll = async () => {
    if (!provider) return;
    await refreshAccountAndClock(provider, account);
    await fetchCampaigns(provider, account, contractAddress);
    showNotice('info', 'Đã làm mới dữ liệu từ Blockchain!');
  };

  // Thực thi Tạo chiến dịch
  const handleCreateCampaign = async (goalWei, durationInSeconds) => {
    if (!signer || !isContractValid) {
      showNotice('error', 'Vui lòng kết nối ví và đảm bảo địa chỉ Contract hợp lệ.');
      return;
    }

    setIsCreating(true);
    try {
      const contract = new ethers.Contract(contractAddress, crowdfundingArtifact.abi, signer);
      showNotice('info', 'Đang gửi giao dịch tạo chiến dịch...');
      const tx = await contract.createCampaign(goalWei, durationInSeconds);
      await tx.wait();

      await refreshAccountAndClock(provider, account);
      await fetchCampaigns(provider, account, contractAddress);
      showNotice('success', `Tạo chiến dịch mới thành công! (Tx: ${tx.hash.slice(0, 12)}...)`);
    } catch (err) {
      showNotice('error', parseContractError(err));
    } finally {
      setIsCreating(false);
    }
  };

  // Thực thi Góp quỹ
  const handleContribute = async (campaignId, weiAmount) => {
    if (!signer || !isContractValid) return;

    setBusyActionId(`campaign-${campaignId}`);
    try {
      const contract = new ethers.Contract(contractAddress, crowdfundingArtifact.abi, signer);
      showNotice('info', `Đang gửi giao dịch góp quỹ vào Chiến dịch #${campaignId}...`);
      const tx = await contract.contribute(campaignId, { value: weiAmount });
      await tx.wait();

      await refreshAccountAndClock(provider, account);
      await fetchCampaigns(provider, account, contractAddress);
      showNotice(
        'success',
        `Góp ${ethers.utils.formatEther(weiAmount)} ETH vào Chiến dịch #${campaignId} thành công!`
      );
    } catch (err) {
      showNotice('error', parseContractError(err));
    } finally {
      setBusyActionId('');
    }
  };

  // Thực thi Rút tiền (Creator)
  const handleWithdraw = async (campaignId) => {
    if (!signer || !isContractValid) return;

    setBusyActionId(`campaign-${campaignId}`);
    try {
      const contract = new ethers.Contract(contractAddress, crowdfundingArtifact.abi, signer);
      showNotice('info', `Đang xử lý rút tiền từ Chiến dịch #${campaignId}...`);
      const tx = await contract.withdraw(campaignId);
      await tx.wait();

      await refreshAccountAndClock(provider, account);
      await fetchCampaigns(provider, account, contractAddress);
      showNotice('success', `Rút toàn bộ quỹ từ Chiến dịch #${campaignId} về ví thành công!`);
    } catch (err) {
      showNotice('error', parseContractError(err));
    } finally {
      setBusyActionId('');
    }
  };

  // Thực thi Hoàn tiền (Backer)
  const handleClaimRefund = async (campaignId) => {
    if (!signer || !isContractValid) return;

    setBusyActionId(`campaign-${campaignId}`);
    try {
      const contract = new ethers.Contract(contractAddress, crowdfundingArtifact.abi, signer);
      showNotice('info', `Đang xử lý yêu cầu hoàn tiền từ Chiến dịch #${campaignId}...`);
      const tx = await contract.claimRefund(campaignId);
      await tx.wait();

      await refreshAccountAndClock(provider, account);
      await fetchCampaigns(provider, account, contractAddress);
      showNotice('success', `Hoàn tiền từ Chiến dịch #${campaignId} về ví của bạn thành công!`);
    } catch (err) {
      showNotice('error', parseContractError(err));
    } finally {
      setBusyActionId('');
    }
  };

  // Lọc danh sách chiến dịch
  const filteredCampaigns = campaigns.filter((c) => {
    const isExpired = Number(nowSeconds) >= Number(c.deadline);
    const isGoalMet = ethers.BigNumber.from(c.totalFunded).gte(ethers.BigNumber.from(c.goal));

    if (filterState === 'ACTIVE') return !isExpired;
    if (filterState === 'SUCCESS') return isExpired && isGoalMet;
    if (filterState === 'FAILED') return isExpired && !isGoalMet;
    if (filterState === 'MINE') {
      return account && c.creator.toLowerCase() === account.toLowerCase();
    }
    return true;
  });

  return (
    <div className="app-container">
      <Navbar
        account={account}
        balance={balance}
        chainId={chainId}
        connectionMode={connectionMode}
        ganacheAccounts={ganacheAccounts}
        onConnectMetaMask={handleConnectMetaMask}
        onConnectGanacheDirect={handleConnectGanacheDirect}
        onSelectGanacheAccount={handleSelectGanacheAccount}
        onSwitchNetwork={handleSwitchNetwork}
        onRefresh={handleRefreshAll}
      />

      <main className="main-content">
        <ContractConfigBar
          contractAddress={contractAddress}
          isContractValid={isContractValid}
          onSaveContractAddress={handleSaveContractAddress}
        />

        {notification && (
          <div className={`alert-toast alert-${notification.type}`}>
            <span>{notification.message}</span>
            <button className="toast-close" onClick={() => setNotification(null)}>
              ×
            </button>
          </div>
        )}

        <CreateCampaignForm
          onCreateCampaign={handleCreateCampaign}
          isSubmitting={isCreating}
          disabled={!account || !isContractValid}
        />

        <section className="campaigns-section">
          <div className="campaigns-header">
            <div>
              <h2>📋 Danh Sách Chiến Dịch ({filteredCampaigns.length})</h2>
            </div>

            <div className="filter-tabs">
              {[
                { key: 'ALL', label: 'Tất cả' },
                { key: 'ACTIVE', label: 'Đang gây quỹ' },
                { key: 'SUCCESS', label: 'Thành công' },
                { key: 'FAILED', label: 'Thất bại (Hoàn tiền)' },
                { key: 'MINE', label: 'Của tôi' }
              ].map((tab) => (
                <button
                  key={tab.key}
                  className={`filter-tab ${filterState === tab.key ? 'active' : ''}`}
                  onClick={() => setFilterState(tab.key)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {!isContractValid ? (
            <div className="empty-state">
              <h3>Chưa kết nối Hợp đồng Smart Contract trên Ganache</h3>
              <p>
                Hãy Deploy hợp đồng <code>Crowdfunding.sol</code> từ Remix IDE vào mạng{' '}
                <strong>Dev - Ganache Provider (http://127.0.0.1:7545)</strong>, sau đó copy địa chỉ{' '}
                <code>0x...</code> dán vào thanh cấu hình ở trên.
              </p>
            </div>
          ) : isLoadingCampaigns && campaigns.length === 0 ? (
            <div className="empty-state">Đang tải danh sách chiến dịch từ Blockchain...</div>
          ) : filteredCampaigns.length === 0 ? (
            <div className="empty-state">
              <h3>Chưa có chiến dịch nào</h3>
              <p>Hãy tạo chiến dịch gây quỹ đầu tiên ở biểu mẫu phía trên!</p>
            </div>
          ) : (
            <div className="campaigns-grid">
              {filteredCampaigns.map((campaign) => (
                <CampaignCard
                  key={campaign.id}
                  campaign={campaign}
                  currentAccount={account}
                  nowSeconds={nowSeconds}
                  onContribute={handleContribute}
                  onWithdraw={handleWithdraw}
                  onClaimRefund={handleClaimRefund}
                  busyActionId={busyActionId}
                />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
