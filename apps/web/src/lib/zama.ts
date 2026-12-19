import { createConfig as createZamaConfig } from "@zama-fhe/react-sdk/wagmi";
import { bscTestnet } from "@zama-fhe/sdk/chains";
import { web } from "@zama-fhe/sdk/web";
import { wagmiConfig } from "./wagmi";

export const zamaConfig = createZamaConfig({
  chains: [bscTestnet],
  wagmiConfig,
  relayers: { [bscTestnet.id]: web() },
});
