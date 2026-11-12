const fs = require('fs');
const path = require('path');
const { ethers } = require('../frontend/node_modules/ethers');

const GANACHE_RPC_URL = process.env.GANACHE_RPC_URL || 'http://127.0.0.1:7545';

async function main() {
  console.log(`Connecting to Ganache at ${GANACHE_RPC_URL}...`);
  const provider = new ethers.providers.JsonRpcProvider(GANACHE_RPC_URL);

  let accounts;
  try {
    accounts = await provider.listAccounts();
  } catch (err) {
    console.error(`❌ Cannot connect to Ganache at ${GANACHE_RPC_URL}. Please make sure Ganache is running!`);
    process.exit(1);
  }

  if (!accounts || accounts.length === 0) {
    console.error('❌ No accounts found on Ganache.');
    process.exit(1);
  }

  const deployer = accounts[0];
  const signer = provider.getSigner(deployer);
  const network = await provider.getNetwork();
  const balance = await provider.getBalance(deployer);

  console.log(`✓ Deployer Account: ${deployer}`);
  console.log(`✓ Current Balance:  ${ethers.utils.formatEther(balance)} ETH`);
  console.log(`✓ Chain ID:         ${network.chainId}`);

  const artifactPath = path.join(__dirname, '../frontend/src/contracts/Crowdfunding.json');
  const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));

  console.log('🚀 Deploying Crowdfunding.sol to Ganache...');
  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, signer);
  const contract = await factory.deploy({ gasLimit: 3000000 });
  const receipt = await contract.deployTransaction.wait();

  console.log('====================================================');
  console.log(`✅ DEPLOYMENT SUCCESSFUL!`);
  console.log(`📌 Contract Address: ${contract.address}`);
  console.log(`⛽ Gas Used:         ${receipt.gasUsed.toString()} gas`);
  console.log(`🔗 Transaction Hash: ${receipt.transactionHash}`);
  console.log('====================================================');

  const addressConfigPath = path.join(__dirname, '../frontend/src/contracts/contract-address.json');
  const addressConfig = {
    _comment: 'Auto-updated by scripts/deploy-ganache.cjs',
    address: contract.address,
    chainId: network.chainId,
    deployedBy: deployer,
    transactionHash: receipt.transactionHash,
    gasUsed: receipt.gasUsed.toString()
  };

  fs.writeFileSync(addressConfigPath, JSON.stringify(addressConfig, null, 2) + '\n', 'utf8');
  console.log(`💾 Saved contract address to: frontend/src/contracts/contract-address.json`);
}

main().catch((err) => {
  console.error('❌ Deployment failed:', err);
  process.exit(1);
});
