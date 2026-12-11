import { createPublicClient, http } from "viem";
import { bsc } from "viem/chains";
export const bscClient = createPublicClient({ chain: bsc, transport: http(process.env.BSC_RPC || "https://bsc-dataseed.bnbchain.org") });
