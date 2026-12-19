export const BSC_TESTNET_ID = 97;
export const BSC_RPC = "https://bsc-testnet.bnbchain.org";
export const BSC_RPC_FALLBACK = "https://bsc-testnet-rpc.publicnode.com";
export const EXPLORER = "https://testnet.bscscan.com";

export const ZAMA_ADDRESSES = {
  acl: "0x9Adac873Ae2f737AF011f0778305Cff0B220ac36",
  executor: "0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08",
  inputVerifier: "0xDd378841F0125656b97818d9d371e1027Df4c424",
  kmsVerifier: "0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB",
  wrappersRegistry: "0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43",
  cUsdc: (import.meta.env.VITE_CUSDC_ADDRESS ||
    "0xbD875FBC6048461f703691793049Da082CeF9e78") as `0x${string}`,
  usdc: (import.meta.env.VITE_USDC_ADDRESS ||
    "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC") as `0x${string}`,
} as const;

export const OBSIDIAN_ADDRESS = (import.meta.env.VITE_OBSIDIAN_ADDRESS || "") as
  | `0x${string}`
  | "";
