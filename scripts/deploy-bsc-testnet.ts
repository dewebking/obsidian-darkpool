import { network } from "hardhat";

const USDC_MOCK = "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC";
const CUSDC_MOCK = "0xbD875FBC6048461f703691793049Da082CeF9e78";

async function main() {
  const { ethers } = await network.create();
  const [deployer] = await ethers.getSigners();
  if (!deployer) {
    throw new Error("No deployer. Set PRIVATE_KEY in the environment.");
  }

  console.log("Deployer:", deployer.address);
  console.log("Network: BNB Smart Chain Testnet (chainId 97)");
  console.log("USDCMock:", USDC_MOCK);
  console.log("cUSDCMock:", CUSDC_MOCK);

  const pool = await ethers.deployContract("ObsidianDarkPool", [USDC_MOCK, CUSDC_MOCK]);
  await pool.waitForDeployment();
  const address = await pool.getAddress();

  console.log("ObsidianDarkPool:", address);
  console.log(`Explorer: https://testnet.bscscan.com/address/${address}`);
  console.log("Set VITE_OBSIDIAN_ADDRESS to this address before running the live desk.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
