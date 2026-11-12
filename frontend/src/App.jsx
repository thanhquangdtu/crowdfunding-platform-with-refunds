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

// Lock to prevent duplicate auto-deployment in React 18 StrictMode
let autoDeployInFlight = false;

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
  const [isDeploying, setIsDeploying] = useState(false);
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

  // Real-time 1-second countdown ticker
  useEffect(() => {
    const timer = setInterval(() => {
      setNowSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Synchronize Ganache block timestamp past the campaign deadline before withdraw / refund
  const syncGanacheClockPastDeadline = async (targetDeadline) => {
    try {
      const rpc = new ethers.providers.JsonRpcProvider(GANACHE_RPC_URL);
      const latestBlock = await rpc.getBlock('latest');
      const currentBlockTime = latestBlock ? Number(latestBlock.timestamp) : Math.floor(Date.now() / 1000);
      const deadlineNum = Number(targetDeadline);

      if (currentBlockTime <= deadlineNum) {
        const jumpSeconds = deadlineNum - currentBlockTime + 5;
        await rpc.send('evm_increaseTime', [jumpSeconds]);
        await rpc.send('evm_mine', []);
      } else {
        await rpc.send('evm_mine', []);
      }

      const updatedBlock = await rpc.getBlock('latest');
      if (updatedBlock && updatedBlock.timestamp) {
        setNowSeconds((prev) => Math.max(prev, Number(updatedBlock.timestamp)));
      }
    } catch (err) {
      console.warn('Could not invoke evm_increaseTime/evm_mine on Ganache:', err);
    }
  };

  // Refresh wallet balance & blockchain timestamp
  const refreshAccountAndClock = useCallback(
    async (activeProvider, activeAccount) => {
      if (!activeProvider) return;
      try {
        const net = await activeProvider.getNetwork();
        setChainId(net.chainId);

        const latestBlock = await activeProvider.getBlock('latest');
        if (latestBlock && latestBlock.timestamp) {
          const localNow = Math.floor(Date.now() / 1000);
          setNowSeconds((prev) => Math.max(prev, localNow, Number(latestBlock.timestamp)));
        }

        if (activeAccount) {
          const bal = await activeProvider.getBalance(activeAccount);
          setBalance(ethers.utils.formatEther(bal));
        }
      } catch (err) {
        console.warn('Unable to read network info:', err);
      }
    },
    []
  );

  // Fetch all campaigns from the Smart Contract (returns true if contract bytecode exists)
  const fetchCampaigns = useCallback(
    async (activeProvider = provider, activeAccount = account, targetAddress = contractAddress) => {
      if (!activeProvider || !targetAddress || !ethers.utils.isAddress(targetAddress)) {
        setIsContractValid(false);
        setCampaigns([]);
        return false;
      }

      setIsLoadingCampaigns(true);
      try {
        const code = await activeProvider.getCode(targetAddress);
        if (!code || code === '0x' || code === '0x0') {
          setIsContractValid(false);
          setCampaigns([]);
          setIsLoadingCampaigns(false);
          return false;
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

        setCampaigns(loaded.reverse());
        return true;
      } catch (err) {
        console.error('Failed to load campaigns:', err);
        setIsContractValid(false);
        return false;
      } finally {
        setIsLoadingCampaigns(false);
      }
    },
    [provider, account, contractAddress]
  );

  // 1-Click Auto Deploy Crowdfunding Contract to Ganache
  const handleDeployContract = async (
    customSigner = signer,
    customProvider = provider,
    customAccount = account
  ) => {
    if (!customSigner || !customProvider) {
      showNotice(
        'error',
        'Please click "⚡ Direct Ganache (7545)" or "🦊 Connect MetaMask" before deploying!'
      );
      return null;
    }

    if (!crowdfundingArtifact.bytecode) {
      showNotice('error', 'Bytecode not found in Crowdfunding.json.');
      return null;
    }

    setIsDeploying(true);
    try {
      showNotice('info', '🚀 Deploying Crowdfunding.sol smart contract to Ganache...');
      const factory = new ethers.ContractFactory(
        crowdfundingArtifact.abi,
        crowdfundingArtifact.bytecode,
        customSigner
      );
      const deployedContract = await factory.deploy({ gasLimit: 3000000 });
      await deployedContract.deployTransaction.wait();

      const newAddr = deployedContract.address;
      localStorage.setItem(STORAGE_KEY_CONTRACT, newAddr);
      setContractAddress(newAddr);
      setIsContractValid(true);

      await refreshAccountAndClock(customProvider, customAccount);
      await fetchCampaigns(customProvider, customAccount, newAddr);

      showNotice(
        'success',
        `🎉 Successfully deployed Crowdfunding contract to Ganache at: ${newAddr}! You can now create campaigns.`
      );
      return newAddr;
    } catch (err) {
      console.error('Contract deployment failed:', err);
      showNotice('error', `Deployment Error: ${parseContractError(err)}`);
      return null;
    } finally {
      setIsDeploying(false);
    }
  };

  // 1. Connect via MetaMask
  const handleConnectMetaMask = async () => {
    if (!window.ethereum) {
      showNotice(
        'error',
        'MetaMask is not installed! You can click "⚡ Direct Ganache (7545)" next to it to use the app immediately.'
      );
      return;
    }

    try {
      const web3Provider = new ethers.providers.Web3Provider(window.ethereum, 'any');
      const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
      if (!accounts || accounts.length === 0) {
        showNotice('error', 'No unlocked accounts found in MetaMask.');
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
      showNotice('success', 'Connected to MetaMask wallet successfully!');
    } catch (err) {
      showNotice('error', parseContractError(err));
    }
  };

  // 2. Connect directly to Ganache RPC (http://127.0.0.1:7545) and auto-deploy if needed
  const handleConnectGanacheDirect = async () => {
    try {
      const rpcProvider = new ethers.providers.JsonRpcProvider(GANACHE_RPC_URL);
      const accounts = await rpcProvider.listAccounts();
      if (!accounts || accounts.length === 0) {
        showNotice('error', 'No accounts found on Ganache.');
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

      const savedAddr = localStorage.getItem(STORAGE_KEY_CONTRACT) || contractAddress;
      const valid = await fetchCampaigns(rpcProvider, firstAcc, savedAddr);

      // Auto-deploy a fresh contract if none exists on Ganache yet
      if (!valid && !autoDeployInFlight) {
        autoDeployInFlight = true;
        try {
          await handleDeployContract(rpcSigner, rpcProvider, firstAcc);
        } finally {
          autoDeployInFlight = false;
        }
      } else if (valid) {
        showNotice(
          'success',
          'Connected directly to Ganache (127.0.0.1:7545) and loaded contract successfully!'
        );
      }
    } catch (err) {
      showNotice(
        'error',
        `Cannot connect to Ganache at ${GANACHE_RPC_URL}. Please make sure the Ganache app is running!`
      );
    }
  };

  // Switch active account in Ganache Direct mode
  const handleSelectGanacheAccount = async (newAcc) => {
    if (!provider || connectionMode !== 'ganache') return;
    const rpcSigner = provider.getSigner(newAcc);
    setAccount(newAcc);
    setSigner(rpcSigner);
    await refreshAccountAndClock(provider, newAcc);
    await fetchCampaigns(provider, newAcc, contractAddress);
    showNotice('info', `Switched to wallet ${newAcc}`);
  };

  // Switch MetaMask network to Ganache (Chain ID 1337)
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

  // Listen to MetaMask account / network changes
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

  // Automatically connect to Ganache on initial load
  useEffect(() => {
    handleConnectGanacheDirect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save a new Contract Address manually
  const handleSaveContractAddress = async (newAddr) => {
    localStorage.setItem(STORAGE_KEY_CONTRACT, newAddr);
    setContractAddress(newAddr);
    if (provider) {
      await fetchCampaigns(provider, account, newAddr);
    }
    showNotice('info', `Updated contract address: ${newAddr}`);
  };

  // Refresh all blockchain data
  const handleRefreshAll = async () => {
    if (!provider) return;
    await refreshAccountAndClock(provider, account);
    await fetchCampaigns(provider, account, contractAddress);
    showNotice('info', 'Refreshed data from Blockchain!');
  };

  // Execute Create Campaign
  const handleCreateCampaign = async (goalWei, durationInSeconds) => {
    if (!signer || !isContractValid) {
      showNotice('error', 'Please connect a wallet and ensure a valid Contract is deployed.');
      return;
    }

    setIsCreating(true);
    try {
      const contract = new ethers.Contract(contractAddress, crowdfundingArtifact.abi, signer);
      showNotice('info', 'Sending transaction to create campaign...');
      const tx = await contract.createCampaign(goalWei, durationInSeconds, { gasLimit: 300000 });
      await tx.wait();

      await refreshAccountAndClock(provider, account);
      await fetchCampaigns(provider, account, contractAddress);
      showNotice('success', `Campaign created successfully! (Tx: ${tx.hash.slice(0, 12)}...)`);
    } catch (err) {
      showNotice('error', parseContractError(err));
    } finally {
      setIsCreating(false);
    }
  };

  // Execute Contribute ETH
  const handleContribute = async (campaignId, weiAmount) => {
    if (!signer || !isContractValid) return;

    setBusyActionId(`campaign-${campaignId}`);
    try {
      const contract = new ethers.Contract(contractAddress, crowdfundingArtifact.abi, signer);
      showNotice('info', `Contributing to Campaign #${campaignId}...`);
      const tx = await contract.contribute(campaignId, { value: weiAmount, gasLimit: 300000 });
      await tx.wait();

      await refreshAccountAndClock(provider, account);
      await fetchCampaigns(provider, account, contractAddress);
      showNotice(
        'success',
        `Contributed ${ethers.utils.formatEther(weiAmount)} ETH to Campaign #${campaignId} successfully!`
      );
    } catch (err) {
      showNotice('error', parseContractError(err));
    } finally {
      setBusyActionId('');
    }
  };

  // Fast-forward campaign deadline on Ganache for instant Withdraw / Refund testing
  const handleFastForward = async (campaignId, deadline) => {
    setBusyActionId(`campaign-${campaignId}`);
    try {
      await syncGanacheClockPastDeadline(deadline);
      await refreshAccountAndClock(provider, account);
      await fetchCampaigns(provider, account, contractAddress);
      showNotice(
        'success',
        `⏩ Fast-forwarded Campaign #${campaignId} past its deadline! You can now click Withdraw or Claim Refund.`
      );
    } catch (err) {
      showNotice('error', parseContractError(err));
    } finally {
      setBusyActionId('');
    }
  };

  // Execute Creator Withdraw
  const handleWithdraw = async (campaignId) => {
    if (!signer || !isContractValid) return;

    setBusyActionId(`campaign-${campaignId}`);
    try {
      const targetCampaign = campaigns.find((c) => c.id === campaignId);
      let activeSigner = signer;
      let activeAccount = account;

      // 1. Ensure Ganache block timestamp is past the campaign deadline
      if (targetCampaign) {
        await syncGanacheClockPastDeadline(targetCampaign.deadline);

        // 2. In Ganache Direct mode, automatically switch back to Creator wallet if currently on a Backer wallet
        if (
          connectionMode === 'ganache' &&
          provider &&
          targetCampaign.creator &&
          account.toLowerCase() !== targetCampaign.creator.toLowerCase()
        ) {
          activeAccount = targetCampaign.creator;
          activeSigner = provider.getSigner(activeAccount);
          setAccount(activeAccount);
          setSigner(activeSigner);
        }
      }

      const contract = new ethers.Contract(contractAddress, crowdfundingArtifact.abi, activeSigner);
      showNotice('info', `Withdrawing funds from Campaign #${campaignId}...`);
      const tx = await contract.withdraw(campaignId, { gasLimit: 300000 });
      await tx.wait();

      await refreshAccountAndClock(provider, activeAccount);
      await fetchCampaigns(provider, activeAccount, contractAddress);
      showNotice('success', `🎉 Successfully withdrew all funds from Campaign #${campaignId} to Creator wallet!`);
    } catch (err) {
      showNotice('error', parseContractError(err));
    } finally {
      setBusyActionId('');
    }
  };

  // Execute Backer Claim Refund
  const handleClaimRefund = async (campaignId) => {
    if (!signer || !isContractValid) return;

    setBusyActionId(`campaign-${campaignId}`);
    try {
      const targetCampaign = campaigns.find((c) => c.id === campaignId);
      if (targetCampaign) {
        await syncGanacheClockPastDeadline(targetCampaign.deadline);
      }

      const contract = new ethers.Contract(contractAddress, crowdfundingArtifact.abi, signer);
      showNotice('info', `Processing refund claim for Campaign #${campaignId}...`);
      const tx = await contract.claimRefund(campaignId, { gasLimit: 300000 });
      await tx.wait();

      await refreshAccountAndClock(provider, account);
      await fetchCampaigns(provider, account, contractAddress);
      showNotice('success', `🎉 Refunded your contribution from Campaign #${campaignId} back to your wallet!`);
    } catch (err) {
      showNotice('error', parseContractError(err));
    } finally {
      setBusyActionId('');
    }
  };

  // Filter campaigns by tab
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
          onDeployContract={() => handleDeployContract(signer, provider, account)}
          isDeploying={isDeploying}
          canDeploy={Boolean(signer)}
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
              <h2>📋 Campaigns ({filteredCampaigns.length})</h2>
            </div>

            <div className="filter-tabs">
              {[
                { key: 'ALL', label: 'All' },
                { key: 'ACTIVE', label: 'Active' },
                { key: 'SUCCESS', label: 'Successful' },
                { key: 'FAILED', label: 'Failed (Refundable)' },
                { key: 'MINE', label: 'My Campaigns' }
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
              <h3>No Smart Contract Deployed on Ganache Yet</h3>
              <p style={{ marginBottom: '16px' }}>
                Click the button below to automatically deploy <code>Crowdfunding.sol</code> directly to your Ganache network:
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => handleDeployContract(signer, provider, account)}
                disabled={isDeploying || !signer}
              >
                {isDeploying
                  ? '⏳ Deploying to Ganache...'
                  : '🚀 Auto Deploy Contract to Ganache (1-Click)'}
              </button>
            </div>
          ) : isLoadingCampaigns && campaigns.length === 0 ? (
            <div className="empty-state">Loading campaigns from Blockchain...</div>
          ) : filteredCampaigns.length === 0 ? (
            <div className="empty-state">
              <h3>No Campaigns Found</h3>
              <p>Create your first crowdfunding campaign using the form above!</p>
            </div>
          ) : (
            <div className="campaigns-grid">
              {filteredCampaigns.map((campaign) => (
                <CampaignCard
                  key={campaign.id}
                  campaign={campaign}
                  currentAccount={account}
                  connectionMode={connectionMode}
                  nowSeconds={nowSeconds}
                  onContribute={handleContribute}
                  onWithdraw={handleWithdraw}
                  onClaimRefund={handleClaimRefund}
                  onFastForward={handleFastForward}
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
