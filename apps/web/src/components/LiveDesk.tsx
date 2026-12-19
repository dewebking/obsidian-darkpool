import { useMemo, useState } from "react";
import { useAccount, useConnect, useSwitchChain, useWriteContract, useReadContract } from "wagmi";
import { bscTestnet } from "wagmi/chains";
import { useEncrypt, useDecryptValues, useGrantPermit, useHasPermit } from "@zama-fhe/react-sdk";
import { MagneticButton } from "./MagneticButton";
import { erc20Abi, obsidianAbi } from "../lib/abi";
import { EXPLORER, OBSIDIAN_ADDRESS, ZAMA_ADDRESSES } from "../lib/addresses";

export function LiveDesk() {
  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors } = useConnect();
  const { switchChain } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const encrypt = useEncrypt();
  const grantPermit = useGrantPermit();
  const pool = OBSIDIAN_ADDRESS;
  const [price, setPrice] = useState(100);
  const [size, setSize] = useState(10);
  const [sideBuy, setSideBuy] = useState(true);
  const [status, setStatus] = useState("Connect a wallet on BNB Smart Chain Testnet.");
  const [decryptArmed, setDecryptArmed] = useState(false);
  const [txHash, setTxHash] = useState<string>("");

  const { data: usdcHandle } = useReadContract({
    address: pool || undefined,
    abi: obsidianAbi,
    functionName: "confidentialUsdcBalance",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(pool && address) },
  });

  const permit = useHasPermit({
    contractAddresses: pool ? [pool] : [],
  });

  const decryptInputs = useMemo(() => {
    if (!decryptArmed || !pool || !usdcHandle) return [];
    return [{ encryptedValue: usdcHandle, contractAddress: pool }];
  }, [decryptArmed, pool, usdcHandle]);

  const decrypted = useDecryptValues(decryptInputs, {
    enabled: decryptArmed && Boolean(permit.data) && decryptInputs.length > 0,
  });

  const ensureReady = async () => {
    if (!isConnected) {
      const injectedConnector = connectors[0];
      if (!injectedConnector) throw new Error("No injected wallet found");
      await connect({ connector: injectedConnector });
    }
    if (chainId !== bscTestnet.id) {
      await switchChain({ chainId: bscTestnet.id });
    }
    if (!pool) throw new Error("Set VITE_OBSIDIAN_ADDRESS after deploying to BSC Testnet.");
  };

  const run = async (label: string, fn: () => Promise<`0x${string}` | void>) => {
    try {
      setStatus(`${label}…`);
      await ensureReady();
      const hash = await fn();
      if (hash) setTxHash(hash);
      setStatus(`${label} confirmed.`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Transaction failed");
    }
  };

  return (
    <section id="live" className="relative z-10 mx-auto max-w-7xl px-5 py-10 md:px-8">
      <div className="mb-4 rounded-full border border-[#7C5CFF]/30 bg-[#7C5CFF]/10 px-3 py-1 font-mono text-[11px] text-[#d9d0ff] inline-flex">
        LIVE BSC TESTNET · CHAIN 97
      </div>
      <div className="glass rounded-[28px] p-6">
        <h3 className="font-display text-3xl">Live clearing desk</h3>
        <p className="mt-2 max-w-2xl text-sm text-[#9a9aa3]">
          Real `@zama-fhe/sdk@3.9.2` client-side encryption against the hosted testnet relayer. Balances stay
          ciphertext until you explicitly click Decrypt — never on page load.
        </p>
        {!pool && (
          <p className="mt-4 rounded-2xl border border-amber-300/20 bg-amber-300/8 p-3 text-sm text-amber-100">
            Deploy `ObsidianDarkPool` and set `VITE_OBSIDIAN_ADDRESS`. Sandbox remains fully usable without it.
          </p>
        )}
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <MagneticButton
            tone="ghost"
            onClick={() =>
              run("Mint USDCMock", async () => {
                if (!address) return;
                return writeContractAsync({
                  address: ZAMA_ADDRESSES.usdc,
                  abi: erc20Abi,
                  functionName: "mint",
                  args: [address, 1_000_000_000n],
                });
              })
            }
          >
            Mint USDCMock
          </MagneticButton>
          <MagneticButton
            tone="ghost"
            onClick={() =>
              run("Approve + deposit", async () => {
                if (!pool) return;
                await writeContractAsync({
                  address: ZAMA_ADDRESSES.usdc,
                  abi: erc20Abi,
                  functionName: "approve",
                  args: [pool, 1_000_000_000n],
                });
                return writeContractAsync({
                  address: pool,
                  abi: obsidianAbi,
                  functionName: "depositUsdc",
                  args: [50_000_000n],
                });
              })
            }
          >
            Deposit 50 USDC
          </MagneticButton>
          <MagneticButton
            data-testid="decrypt-balance"
            onClick={async () => {
              try {
                await ensureReady();
                if (!pool) return;
                if (!permit.data) await grantPermit.mutateAsync([pool]);
                setDecryptArmed(true);
                setStatus("Decrypt permit signed. Reading confidential vault…");
              } catch (err) {
                setStatus(err instanceof Error ? err.message : "Decrypt failed");
              }
            }}
          >
            Decrypt balance
          </MagneticButton>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <input
            type="number"
            value={price}
            onChange={(e) => setPrice(Number(e.target.value))}
            className="rounded-2xl border border-white/10 bg-black/40 px-4 py-3"
          />
          <input
            type="number"
            value={size}
            onChange={(e) => setSize(Number(e.target.value))}
            className="rounded-2xl border border-white/10 bg-black/40 px-4 py-3"
          />
          <button
            className="rounded-2xl border border-white/10 px-4 py-3"
            onClick={() => setSideBuy((v) => !v)}
          >
            {sideBuy ? "BUY" : "SELL"}
          </button>
        </div>
        <div className="mt-4">
          <MagneticButton
            onClick={() =>
              run("Seal live order", async () => {
                if (!pool || !address) return;
                const encrypted = await encrypt.mutateAsync({
                  values: [
                    { value: BigInt(price), type: "euint64" },
                    { value: BigInt(size), type: "euint64" },
                    { value: sideBuy, type: "ebool" },
                  ],
                  contractAddress: pool,
                  userAddress: address,
                });
                return writeContractAsync({
                  address: pool,
                  abi: obsidianAbi,
                  functionName: "submitOrder",
                  args: [
                    encrypted.encryptedValues[0] as `0x${string}`,
                    encrypted.encryptedValues[1] as `0x${string}`,
                    encrypted.encryptedValues[2] as `0x${string}`,
                    encrypted.inputProof,
                  ],
                });
              })
            }
          >
            Encrypt + submit on-chain
          </MagneticButton>
        </div>
        <div className="mt-4 font-mono text-xs text-[#9a9aa3]">
          Vault handle: {usdcHandle ? String(usdcHandle) : "—"}
          <br />
          Decrypted USDC:{" "}
          {decryptArmed && usdcHandle && decrypted.data
            ? String(decrypted.data[usdcHandle] ?? "pending")
            : "hidden until Decrypt"}
        </div>
        <p className="mt-3 text-sm text-[#c8c8d0]">{status}</p>
        {txHash && (
          <a className="mt-2 inline-block text-sm text-[#7C5CFF]" href={`${EXPLORER}/tx/${txHash}`} target="_blank" rel="noreferrer">
            View on BSCScan testnet
          </a>
        )}
      </div>
    </section>
  );
}
