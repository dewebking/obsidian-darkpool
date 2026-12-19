import { createConfig, http } from "wagmi";
import { bscTestnet } from "wagmi/chains";
import { injected } from "wagmi/connectors";
import { BSC_RPC, BSC_RPC_FALLBACK } from "./addresses";

export const wagmiConfig = createConfig({
  chains: [bscTestnet],
  connectors: [injected({ shimDisconnect: true })],
  transports: {
    [bscTestnet.id]: http(BSC_RPC, { batch: true }),
  },
  ssr: false,
});

export const fallbackTransport = http(BSC_RPC_FALLBACK);
