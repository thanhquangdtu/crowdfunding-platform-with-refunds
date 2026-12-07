import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ConfigProvider,
  Layout,
  Row,
  Col,
  Card,
  Statistic,
  Tabs,
  Empty,
  Button,
  Spin,
  message
} from 'antd';
import { RocketOutlined } from '@ant-design/icons';
import { ethers } from 'ethers';
import Navbar from './components/Navbar';
import ContractConfigBar from './components/ContractConfigBar';
import CreateCampaignForm from './components/CreateCampaignForm';
import CampaignCard from './components/CampaignCard';
import GasComparisonCard from './components/GasComparisonCard';
import contractAddressConfig from './contracts/contract-address.json';
import crowdfundingArtifact from './contracts/Crowdfunding.json';
import unoptimizedArtifact from './contracts/CrowdfundingV1_Unoptimized.json';
import { parseContractError } from './utils/format';
import './App.css';

const { Content } = Layout;

const GANACHE_RPC_URL = 'http://127.0.0.1:7545';
const CONTRACT_VERSIONS = {
  v1: {
    label: 'V1 Unoptimized',
    artifact: unoptimizedArtifact,
    addressKey: 'crowdfunding_contract_address_v1',
    contributionGetter: 'contributions'
  },
  v2: {
    label: 'V2 Optimized',
    artifact: crowdfundingArtifact,
    addressKey: 'crowdfunding_contract_address',
    contributionGetter: 'getContribution'
  }
};
const VERSION_KEY = 'crowdfunding_contract_version';
const VERSION_OPTIONS = Object.entries(CONTRACT_VERSIONS).map(([value, { label }]) => ({ value, label }));

function loadContractAddress(version) {
  const saved = localStorage.getItem(CONTRACT_VERSIONS[version].addressKey);
  if (saved && ethers.utils.isAddress(saved)) return saved;
  if (version === 'v2' && ethers.utils.isAddress(contractAddressConfig.address)) {
    return contractAddressConfig.address;
  }
  return '';
}

let autoDeployInFlight = false;

export default function App() {
  const [messageApi, contextHolder] = message.useMessage();

  const [provider, setProvider] = useState(null);
  const [signer, setSigner] = useState(null);
  const [account, setAccount] = useState('');
  const [balance, setBalance] = useState('0');
  const [chainId, setChainId] = useState(null);
  const [connectionMode, setConnectionMode] = useState(''); // 'metamask' | 'ganache'
  const [ganacheAccounts, setGanacheAccounts] = useState([]);

  const [version, setVersion] = useState(() => localStorage.getItem(VERSION_KEY) === 'v1' ? 'v1' : 'v2');
  const selectedVersion = useRef(version);
  const campaignRequest = useRef(0);
  const contractVersion = CONTRACT_VERSIONS[version];
  const { artifact, addressKey } = contractVersion;
  const [contractAddress, setContractAddress] = useState(() => loadContractAddress(version));

  const [isContractValid, setIsContractValid] = useState(false);
  const [isDeploying, setIsDeploying] = useState(false);
  const [campaigns, setCampaigns] = useState([]);
  const [isLoadingCampaigns, setIsLoadingCampaigns] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [busyActionId, setBusyActionId] = useState('');
  const [nowSeconds, setNowSeconds] = useState(() => Math.floor(Date.now() / 1000));
  const [filterState, setFilterState] = useState('ALL');

  const showNotice = useCallback(
    (type, text) => {
      if (type === 'success') messageApi.success(text);
      else if (type === 'error') messageApi.error(text, 5);
      else messageApi.info(text);
    },
    [messageApi]
  );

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
  const refreshAccountAndClock = useCallback(async (activeProvider, activeAccount) => {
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
  }, []);

  // Fetch all campaigns from Smart Contract
  const fetchCampaigns = useCallback(
    async (
      activeProvider = provider,
      activeAccount = account,
      targetAddress = contractAddress,
      targetVersion = version
    ) => {
      if (targetVersion !== selectedVersion.current) return false;
      const requestId = ++campaignRequest.current;

      if (!activeProvider || !targetAddress || !ethers.utils.isAddress(targetAddress)) {
        setIsContractValid(false);
        setCampaigns([]);
        setIsLoadingCampaigns(false);
        return false;
      }

      setIsLoadingCampaigns(true);
      try {
        const code = await activeProvider.getCode(targetAddress);
        if (!code || code === '0x' || code === '0x0') {
          if (requestId === campaignRequest.current) {
            setIsContractValid(false);
            setCampaigns([]);
          }
          return false;
        }

        const { artifact: targetArtifact, contributionGetter: readContribution } = CONTRACT_VERSIONS[targetVersion];
        const contract = new ethers.Contract(targetAddress, targetArtifact.abi, activeProvider);
        const countBN = await contract.getCampaignsCount();
        const count = countBN.toNumber();
        const backer = activeAccount && ethers.utils.isAddress(activeAccount)
          ? activeAccount
          : ethers.constants.AddressZero;
        if (targetVersion === 'v1') {
          const v2Contract = new ethers.Contract(targetAddress, crowdfundingArtifact.abi, activeProvider);
          // Only V2 exposes getContribution. V1 reverts with empty data for that selector.
          const hasV2Getter = await v2Contract.getContribution(0, backer).then(
            () => true,
            (error) => {
              if (error.code === ethers.errors.CALL_EXCEPTION && error.data === '0x') return false;
              throw error;
            }
          );
          if (hasV2Getter) throw new Error('This address contains a V2 contract.');
        }
        const firstContribution = await contract[readContribution](0, backer);

        const loaded = [];
        for (let i = 0; i < count; i++) {
          const data = await contract.getCampaign(i);
          const myContrib = i === 0 ? firstContribution : await contract[readContribution](i, backer);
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

        if (requestId === campaignRequest.current) {
          setIsContractValid(true);
          setCampaigns(loaded.reverse());
        }
        return true;
      } catch (err) {
        console.error('Failed to load campaigns:', err);
        if (requestId === campaignRequest.current) {
          setIsContractValid(false);
          setCampaigns([]);
        }
        return false;
      } finally {
        if (requestId === campaignRequest.current) setIsLoadingCampaigns(false);
      }
    },
    [provider, account, contractAddress, version]
  );

  // Deploy Crowdfunding Contract to Ganache
  const handleDeployContract = async (
    customSigner = signer,
    customProvider = provider,
    customAccount = account
  ) => {
    if (version !== selectedVersion.current) return null;
    if (!customSigner || !customProvider) {
      showNotice('error', 'Please connect to Ganache or MetaMask before deploying.');
      return null;
    }

    setIsDeploying(true);
    try {
      const net = await customProvider.getNetwork();
      if (net.chainId !== 1337 && net.chainId !== 5777) {
        showNotice(
          'error',
          `Safety Block: Wallet is on Chain ID ${net.chainId} (not Ganache). Switch MetaMask to Ganache (1337).`
        );
        return null;
      }

      const factory = new ethers.ContractFactory(
        artifact.abi,
        artifact.bytecode,
        customSigner
      );
      const deployedContract = await factory.deploy({ gasLimit: 3000000 });
      await deployedContract.deployTransaction.wait();

      const newAddr = deployedContract.address;
      localStorage.setItem(addressKey, newAddr);
      setContractAddress(newAddr);
      setIsContractValid(false);
      setCampaigns([]);

      await refreshAccountAndClock(customProvider, customAccount);
      await fetchCampaigns(customProvider, customAccount, newAddr);

      showNotice('success', `${contractVersion.label} deployed at ${newAddr}`);
      return newAddr;
    } catch (err) {
      console.error('Contract deployment failed:', err);
      showNotice('error', `Deployment failed: ${parseContractError(err)}`);
      return null;
    } finally {
      setIsDeploying(false);
    }
  };

  // Connect via MetaMask
  const handleConnectMetaMask = async () => {
    if (!window.ethereum) {
      showNotice('error', 'MetaMask is not installed. Use "Connect Ganache (7545)" instead.');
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
      const net = await web3Provider.getNetwork();
      if (net.chainId !== 1337 && net.chainId !== 5777) {
        showNotice(
          'error',
          `MetaMask is on Chain ID ${net.chainId}. Please switch MetaMask to Ganache (1337) or click "Use Ganache RPC".`
        );
        return;
      }

      await fetchCampaigns(web3Provider, activeAcc, contractAddress);
      showNotice('success', 'Connected to MetaMask on Ganache.');
    } catch (err) {
      showNotice('error', parseContractError(err));
    }
  };

  // Connect directly to Ganache RPC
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

      const savedAddr = loadContractAddress(version);
      const valid = await fetchCampaigns(rpcProvider, firstAcc, savedAddr);

      if (!valid && !autoDeployInFlight) {
        autoDeployInFlight = true;
        try {
          await handleDeployContract(rpcSigner, rpcProvider, firstAcc);
        } finally {
          autoDeployInFlight = false;
        }
      }
    } catch (err) {
      showNotice('error', `Cannot connect to Ganache at ${GANACHE_RPC_URL}. Make sure Ganache is running.`);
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
  };

  // Switch MetaMask network to Ganache (Chain ID 1337)
  const handleSwitchNetwork = async () => {
    if (!window.ethereum) return;
    try {
      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: '0x539' }]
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

  // Connect to Ganache on mount
  useEffect(() => {
    handleConnectGanacheDirect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectVersion = (nextVersion) => {
    if (nextVersion === selectedVersion.current || isDeploying || isCreating || busyActionId) return;
    selectedVersion.current = nextVersion;
    ++campaignRequest.current;
    localStorage.setItem(VERSION_KEY, nextVersion);
    const nextAddress = loadContractAddress(nextVersion);
    setVersion(nextVersion);
    setContractAddress(nextAddress);
    setIsContractValid(false);
    setCampaigns([]);
    setFilterState('ALL');
    fetchCampaigns(provider, account, nextAddress, nextVersion);
  };

  const handleSaveContractAddress = async (newAddr) => {
    if (provider) {
      const valid = await fetchCampaigns(provider, account, newAddr);
      if (version !== selectedVersion.current) return false;
      if (!valid) {
        await fetchCampaigns(provider, account, contractAddress);
        showNotice('error', `Could not connect to ${contractVersion.label} at ${newAddr}.`);
        return false;
      }
    }
    localStorage.setItem(addressKey, newAddr);
    setContractAddress(newAddr);
    showNotice('info', `Updated contract address: ${newAddr}`);
    return true;
  };

  const handleRefreshAll = async () => {
    if (!provider) return;
    await refreshAccountAndClock(provider, account);
    await fetchCampaigns(provider, account, contractAddress);
    showNotice('info', 'Refreshed data from Blockchain.');
  };

  const handleCreateCampaign = async (goalWei, durationInSeconds) => {
    if (!signer || !isContractValid) {
      showNotice('error', 'Please connect a wallet and ensure a valid Contract is deployed.');
      return;
    }

    setIsCreating(true);
    try {
      const contract = new ethers.Contract(contractAddress, artifact.abi, signer);
      const tx = await contract.createCampaign(goalWei, durationInSeconds, { gasLimit: 300000 });
      await tx.wait();

      await refreshAccountAndClock(provider, account);
      await fetchCampaigns(provider, account, contractAddress);
      showNotice('success', 'Campaign created successfully.');
    } catch (err) {
      showNotice('error', parseContractError(err));
    } finally {
      setIsCreating(false);
    }
  };

  const handleContribute = async (campaignId, weiAmount) => {
    if (!signer || !isContractValid) return;

    setBusyActionId(`campaign-${campaignId}`);
    try {
      const contract = new ethers.Contract(contractAddress, artifact.abi, signer);
      const tx = await contract.contribute(campaignId, { value: weiAmount, gasLimit: 300000 });
      await tx.wait();

      await refreshAccountAndClock(provider, account);
      await fetchCampaigns(provider, account, contractAddress);
      showNotice(
        'success',
        `Contributed ${ethers.utils.formatEther(weiAmount)} ETH to Campaign #${campaignId}.`
      );
    } catch (err) {
      showNotice('error', parseContractError(err));
    } finally {
      setBusyActionId('');
    }
  };

  const handleFastForward = async (campaignId, deadline) => {
    setBusyActionId(`campaign-${campaignId}`);
    try {
      await syncGanacheClockPastDeadline(deadline);
      await refreshAccountAndClock(provider, account);
      await fetchCampaigns(provider, account, contractAddress);
      showNotice('info', `Fast-forwarded Campaign #${campaignId} past deadline.`);
    } catch (err) {
      showNotice('error', parseContractError(err));
    } finally {
      setBusyActionId('');
    }
  };

  const handleWithdraw = async (campaignId) => {
    if (!signer || !isContractValid) return;

    setBusyActionId(`campaign-${campaignId}`);
    try {
      const targetCampaign = campaigns.find((c) => c.id === campaignId);
      let activeSigner = signer;
      let activeAccount = account;

      if (targetCampaign) {
        await syncGanacheClockPastDeadline(targetCampaign.deadline);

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

      const contract = new ethers.Contract(contractAddress, artifact.abi, activeSigner);
      const tx = await contract.withdraw(campaignId, { gasLimit: 300000 });
      await tx.wait();

      await refreshAccountAndClock(provider, activeAccount);
      await fetchCampaigns(provider, activeAccount, contractAddress);
      showNotice('success', `Withdrew funds from Campaign #${campaignId}.`);
    } catch (err) {
      showNotice('error', parseContractError(err));
    } finally {
      setBusyActionId('');
    }
  };

  const handleClaimRefund = async (campaignId) => {
    if (!signer || !isContractValid) return;

    setBusyActionId(`campaign-${campaignId}`);
    try {
      const targetCampaign = campaigns.find((c) => c.id === campaignId);
      if (targetCampaign) {
        await syncGanacheClockPastDeadline(targetCampaign.deadline);
      }

      const contract = new ethers.Contract(contractAddress, artifact.abi, signer);
      const tx = await contract.claimRefund(campaignId, { gasLimit: 300000 });
      await tx.wait();

      await refreshAccountAndClock(provider, account);
      await fetchCampaigns(provider, account, contractAddress);
      showNotice('success', `Refunded contribution from Campaign #${campaignId}.`);
    } catch (err) {
      showNotice('error', parseContractError(err));
    } finally {
      setBusyActionId('');
    }
  };

  // Summary counts
  const activeCount = campaigns.filter((c) => Number(nowSeconds) < Number(c.deadline)).length;
  const successCount = campaigns.filter(
    (c) =>
      Number(nowSeconds) >= Number(c.deadline) &&
      ethers.BigNumber.from(c.totalFunded).gte(ethers.BigNumber.from(c.goal))
  ).length;
  const failedCount = campaigns.filter(
    (c) =>
      Number(nowSeconds) >= Number(c.deadline) &&
      ethers.BigNumber.from(c.totalFunded).lt(ethers.BigNumber.from(c.goal))
  ).length;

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
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: '#1677ff',
          borderRadius: 6
        }
      }}
    >
      {contextHolder}
      <Layout className="app-layout">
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

        <Content className="app-content">
          <ContractConfigBar
            key={version}
            version={version}
            versionOptions={VERSION_OPTIONS}
            onSelectVersion={handleSelectVersion}
            canSelectVersion={!isDeploying && !isCreating && !busyActionId && !isLoadingCampaigns}
            contractAddress={contractAddress}
            isContractValid={isContractValid}
            isLoadingContract={isLoadingCampaigns}
            onSaveContractAddress={handleSaveContractAddress}
            onDeployContract={() => handleDeployContract(signer, provider, account)}
            isDeploying={isDeploying}
            canDeploy={Boolean(signer)}
          />

          <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
            <Col xs={12} sm={6}>
              <Card size="small">
                <Statistic title="Total Campaigns" value={campaigns.length} />
              </Card>
            </Col>
            <Col xs={12} sm={6}>
              <Card size="small">
                <Statistic title="Active" value={activeCount} valueStyle={{ color: '#1677ff' }} />
              </Card>
            </Col>
            <Col xs={12} sm={6}>
              <Card size="small">
                <Statistic
                  title="Successful"
                  value={successCount}
                  valueStyle={{ color: '#52c41a' }}
                />
              </Card>
            </Col>
            <Col xs={12} sm={6}>
              <Card size="small">
                <Statistic title="Failed" value={failedCount} valueStyle={{ color: '#ff4d4f' }} />
              </Card>
            </Col>
          </Row>

          <CreateCampaignForm
            onCreateCampaign={handleCreateCampaign}
            isSubmitting={isCreating}
            disabled={!account || !isContractValid}
          />

          <Card>
            <Tabs
              activeKey={filterState}
              onChange={setFilterState}
              items={[
                { key: 'ALL', label: `All (${campaigns.length})` },
                { key: 'ACTIVE', label: `Active (${activeCount})` },
                { key: 'SUCCESS', label: `Successful (${successCount})` },
                { key: 'FAILED', label: `Failed (${failedCount})` },
                { key: 'MINE', label: 'My Campaigns' }
              ]}
            />

            {isLoadingCampaigns && campaigns.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 0' }}>
                <Spin tip="Loading campaigns from Blockchain..." />
              </div>
            ) : !isContractValid ? (
              <Empty
                description={`No ${contractVersion.label} contract connected`}
                style={{ padding: '32px 0' }}
              >
                <Button
                  type="primary"
                  icon={<RocketOutlined />}
                  onClick={() => handleDeployContract(signer, provider, account)}
                  loading={isDeploying}
                  disabled={!signer}
                >
                  Deploy Contract to Ganache
                </Button>
              </Empty>
            ) : filteredCampaigns.length === 0 ? (
              <Empty description="No campaigns found" style={{ padding: '32px 0' }} />
            ) : (
              <Row gutter={[16, 16]}>
                {filteredCampaigns.map((campaign) => (
                  <Col key={campaign.id} xs={24} md={12} lg={8}>
                    <CampaignCard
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
                  </Col>
                ))}
              </Row>
            )}
          </Card>
          <GasComparisonCard />
        </Content>
      </Layout>
    </ConfigProvider>
  );
}
