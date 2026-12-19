# Obsidian

**The first trustless on-chain dark pool and encrypted OTC clearinghouse on BNB Smart Chain**, powered by **Zama FHE**.

Built for the BNB Privacy Hackathon — Zama Confidential Onchain Finance track.

![Hero 3D shader](docs/screenshots/hero_3d_shader.png)

## Why Obsidian

Public AMMs publish every bid. Searchers reconstruct intent from the mempool and tax size. Traditional dark pools hide the tape, but they ask traders to trust an operator.

Obsidian keeps the book dark **and** trustless:

- Limit price, size, and buy/sell side are submitted as FHE ciphertexts.
- Matching runs entirely inside FHE: crossing check, midpoint `(bid + ask) / 2`, min fill, and branchless `FHE.select` settlement.
- Observers see handles, order ids, and trader addresses — never plaintext prices or sizes.
- Blind OTC lets two institutions negotiate walk-away prices that never appear on-chain.

## Screenshots

| Dark pool desk | MEV Spy vs FHE Core |
| --- | --- |
| ![Sealed order](docs/screenshots/dark_pool_sealed_order.png) | ![MEV Spy](docs/screenshots/mev_spy_view.png) |

| Blind OTC settled | Mobile |
| --- | --- |
| ![Blind OTC](docs/screenshots/blind_otc_settled.png) | ![Mobile](docs/screenshots/mobile_hero.png) |

## Architecture

```
Trader wallet
  └─ @zama-fhe/sdk@3.9.2  (client-side FHE encrypt, explicit decrypt)
        └─ ObsidianDarkPool.sol  (@fhevm/solidity@0.14.9, ZamaMultiChainConfig)
              ├─ Confidential vault   euint64 USDC + OBS inventory
              ├─ Dark pool            encrypted orders + FHE midpoint match
              └─ Blind OTC            encrypted max/min, midpoint or refund
                    └─ Zama Protocol on BSC Testnet (chain 97)
```

| Layer | Stack |
| --- | --- |
| Contracts | Solidity `0.8.27`, `@fhevm/solidity@0.14.9`, Hardhat 3 + `@fhevm/hardhat-plugin-v3` |
| Frontend | React, Vite, TypeScript, Tailwind, Three.js custom GLSL, `motion`, Lenis |
| Wallet / FHE | wagmi + viem, `@zama-fhe/sdk@3.9.2`, `@zama-fhe/react-sdk@3.9.2`, `bscTestnet` + `web()` relayer |

### Confidentiality model

| Data | Stored as | Who can decrypt |
| --- | --- | --- |
| Vault USDC / OBS balances | `euint64` | The vault owner, after an explicit EIP-712 permit |
| Order price, remaining size, side | `euint64` / `ebool` | The order owner |
| Last fill size and clearing price | `euint64` | The two matched traders |
| OTC max / min / midpoint | `euint64` | Buyer and/or seller as granted |
| Match / settle events | ids + addresses only | Public, but they contain no amounts |
| Public `depositUsdc(amount)` | ERC-20 transfer | Everyone — cash-in is public by ERC-20 design |
| Finalized USDC withdrawal | publicly decrypted `uint64` | Everyone — cash-out to public USDC requires a KMS proof |

Matching is permissionless. A failed cross still writes new handles and emits `OrdersMatched`, so a spy cannot distinguish a fill from a no-op by watching control flow. `FHE.allow` / `FHE.allowThis` are set on every stored handle. v0.14 `FHE.fromExternal` does **not** grant automatic transient access; this protocol never forwards user inputs to another FHE contract without an explicit allow.

Decryption is never triggered on page load. The live desk decrypts only after the user clicks **Decrypt**.

## Run locally

```bash
npm install
npm test
npm run dev
```

Open `http://localhost:5173`.

- **Sandbox desk** works immediately — no wallet, no tBNB. Seal buy/sell orders, run FHE matching, toggle MEV Spy, and settle a blind OTC deal.
- **Live BSC** needs MetaMask/Rabby on chain 97, a deployed `ObsidianDarkPool`, and `VITE_OBSIDIAN_ADDRESS`.

COOP/COEP headers are set in `apps/web/vite.config.ts` so the browser can run multi-threaded FHE encryption.

## Deploy to BSC Testnet

Verified Zama addresses on chain 97:

| Contract | Address |
| --- | --- |
| ACL | `0x9Adac873Ae2f737AF011f0778305Cff0B220ac36` |
| FHEVMExecutor | `0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08` |
| InputVerifier | `0xDd378841F0125656b97818d9d371e1027Df4c424` |
| KMSVerifier | `0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB` |
| Wrappers registry | `0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43` |
| USDCMock | `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC` |
| cUSDCMock | `0xbD875FBC6048461f703691793049Da082CeF9e78` |

```bash
cp .env.example .env
# set PRIVATE_KEY
npx hardhat compile
npm run deploy:bsc-testnet
```

Then set `VITE_OBSIDIAN_ADDRESS` to the deployed address and rebuild the frontend.

RPC: `https://bsc-testnet.bnbchain.org` (fallback `https://bsc-testnet-rpc.publicnode.com`)  
Explorer: `https://testnet.bscscan.com`  
Relayer: `https://relayer.testnet.zama.org` (no API key)

## Vercel

`vercel.json` builds `apps/web` and sets:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

Set `VITE_OBSIDIAN_ADDRESS` in the Vercel project environment.

## Tests

```bash
npm test
```

Coverage includes encrypted deposits and withdrawals, crossing and non-crossing matches, midpoint math, partial fills, cancellation, blind OTC match and no-match, and access control (unauthorized cancel / decrypt).
